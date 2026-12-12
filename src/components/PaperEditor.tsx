import React, { useMemo, useRef } from 'react';
import { MousePointerClick, PenLine, Sparkles } from 'lucide-react';
import type { EditorMode, SelectionState } from '../types';
import {
  extractContextSentence,
  hasArabicChars,
  isSingleWordSelection,
} from '../lib/diffUtil';

interface PaperEditorProps {
  title: string;
  onTitleChange: (title: string) => void;
  content: string;
  onContentChange: (content: string) => void;
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  selection: SelectionState | null;
  onSelectRange: (sel: SelectionState | null, triggerAutoWord?: boolean) => void;
  onQuickShortcut: (action: 'synonyms' | 'rephrase' | 'grammar' | 'translate') => void;
}

interface ParsedToken {
  text: string;
  start: number;
  end: number;
  isWord: boolean;
}

interface ParsedSentence {
  text: string;
  start: number;
  end: number;
  tokens: ParsedToken[];
}

interface ParsedParagraph {
  start: number;
  end: number;
  isHeading: boolean;
  sentences: ParsedSentence[];
}

const ABBREV_END =
  /(?:^|[\s(])(?:et\s+al|e\.g|i\.e|vs|fig|figs|eq|eqs|tab|sec|dr|prof|mr|mrs|ms|st|no|vol|pp|p|approx|ca|cf|inc|ltd)\.$/i;

function splitAcademicSentences(
  pText: string,
  pStart: number
): { start: number; end: number }[] {
  const ranges: { start: number; end: number }[] = [];
  let cursor = 0;

  for (let i = 0; i < pText.length; i++) {
    const ch = pText[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;

    // Never split decimals like 14.2% or version numbers like 2.1
    if (ch === '.' && i > 0 && i + 1 < pText.length && /\d/.test(pText[i - 1]) && /\d/.test(pText[i + 1])) {
      continue;
    }

    // Include closing quotes/brackets immediately after punctuation, e.g. [1]. or ).
    let endIdx = i + 1;
    while (endIdx < pText.length && /[)"'\]”’]/.test(pText[endIdx])) {
      endIdx++;
    }

    const atEnd = endIdx >= pText.length;
    const nextIsSpace = !atEnd && /\s/.test(pText[endIdx]);
    if (!atEnd && !nextIsSpace) continue;

    // Avoid splitting after common academic abbreviations like "et al.", "Fig.", "e.g."
    const chunkSoFar = pText.slice(cursor, i + 1);
    if (ch === '.' && ABBREV_END.test(chunkSoFar)) {
      continue;
    }

    const slice = pText.slice(cursor, endIdx);
    if (slice.trim()) {
      const lead = slice.length - slice.trimStart().length;
      const trail = slice.length - slice.trimEnd().length;
      ranges.push({
        start: pStart + cursor + lead,
        end: pStart + endIdx - trail,
      });
    }
    cursor = endIdx;
    i = endIdx - 1;
  }

  if (cursor < pText.length) {
    const tail = pText.slice(cursor);
    if (tail.trim()) {
      const lead = tail.length - tail.trimStart().length;
      const trail = tail.length - tail.trimEnd().length;
      ranges.push({
        start: pStart + cursor + lead,
        end: pStart + pText.length - trail,
      });
    }
  }

  return ranges;
}

function parsePaperStructure(content: string): ParsedParagraph[] {
  const paragraphs: ParsedParagraph[] = [];
  const paraRegex = /[^\n]+/g;
  let pMatch: RegExpExecArray | null;

  while ((pMatch = paraRegex.exec(content)) !== null) {
    const pText = pMatch[0];
    const pStart = pMatch.index;
    const pEnd = pStart + pText.length;
    const trimmed = pText.trim();

    const isHeading =
      /^#{1,3}\s+/.test(trimmed) ||
      (trimmed.length <= 68 &&
        !/[.!?]$/.test(trimmed) &&
        /^(Abstract|Introduction|Background|Related Work|Methodology|Methods|Materials and Methods|Results|Discussion|Conclusion|Conclusions|References|Acknowledgments|\d+(\.\d+)*\.?\s+\S)/i.test(
          trimmed
        ));

    const sentences: ParsedSentence[] = [];
    const sentRanges = isHeading
      ? [{ start: pStart, end: pEnd }]
      : splitAcademicSentences(pText, pStart);

    for (const r of sentRanges) {
      const sTrimmed = content.slice(r.start, r.end);
      const tokens: ParsedToken[] = [];
      const tokRegex = /([\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*|[^\p{L}\p{N}]+)/gu;
      let tMatch: RegExpExecArray | null;
      while ((tMatch = tokRegex.exec(sTrimmed)) !== null) {
        const tokText = tMatch[0];
        const tStart = r.start + tMatch.index;
        const tEnd = tStart + tokText.length;
        const isWord = /[\p{L}]/u.test(tokText);
        tokens.push({ text: tokText, start: tStart, end: tEnd, isWord });
      }

      sentences.push({
        text: sTrimmed,
        start: r.start,
        end: r.end,
        tokens,
      });
    }

    paragraphs.push({
      start: pStart,
      end: pEnd,
      isHeading,
      sentences,
    });
  }

  return paragraphs;
}

export const PaperEditor: React.FC<PaperEditorProps> = ({
  title,
  onTitleChange,
  content,
  onContentChange,
  mode,
  onModeChange,
  selection,
  onSelectRange,
  onQuickShortcut,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  React.useLayoutEffect(() => {
    const adjust = () => {
      const el = titleRef.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    adjust();
    window.addEventListener('resize', adjust);
    return () => window.removeEventListener('resize', adjust);
  }, [title, mode]);

  const paragraphs = useMemo(
    () => (mode === 'polish' ? parsePaperStructure(content) : []),
    [content, mode]
  );

  const emitSelectionFromTextarea = (triggerAutoWord = false) => {
    const el = textareaRef.current;
    if (!el) return;
    let start = el.selectionStart;
    let end = el.selectionEnd;

    if (start === end) {
      onSelectRange(null, false);
      return;
    }

    // Trim accidental leading/trailing spaces on double-click selections
    const raw = content.slice(start, end);
    const leadWs = raw.length - raw.trimStart().length;
    const trailWs = raw.length - raw.trimEnd().length;
    start += leadWs;
    end -= trailWs;

    const text = content.slice(start, end);
    if (!text.trim()) {
      onSelectRange(null, false);
      return;
    }

    const single = isSingleWordSelection(text);
    onSelectRange(
      {
        start,
        end,
        text,
        contextSentence: extractContextSentence(content, start, end),
        isSingleWord: single,
        isArabic: hasArabicChars(text),
      },
      triggerAutoWord && single
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.altKey && selection) {
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        onQuickShortcut('synonyms');
      } else if (k === 'r') {
        e.preventDefault();
        onQuickShortcut('rephrase');
      } else if (k === 'g') {
        e.preventDefault();
        onQuickShortcut('grammar');
      } else if (k === 't') {
        e.preventDefault();
        onQuickShortcut('translate');
      }
    }
  };

  const handleTapWord = (tok: ParsedToken) => {
    onSelectRange(
      {
        start: tok.start,
        end: tok.end,
        text: tok.text,
        contextSentence: extractContextSentence(content, tok.start, tok.end),
        isSingleWord: true,
        isArabic: hasArabicChars(tok.text),
      },
      true
    );
  };

  const handleTapSentence = (sent: ParsedSentence) => {
    onSelectRange(
      {
        start: sent.start,
        end: sent.end,
        text: sent.text,
        contextSentence: sent.text,
        isSingleWord: false,
        isArabic: hasArabicChars(sent.text),
      },
      false
    );
  };

  return (
    <div className="sheet-column">
      <div className="sheet-card">
        {/* Sheet mode switcher & subtle hint */}
        <div className="sheet-subbar">
          <div className="mode-segmented" role="tablist" aria-label="Editor mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'edit'}
              className={`mode-tab ${mode === 'edit' ? 'active' : ''}`}
              onClick={() => onModeChange('edit')}
            >
              <PenLine size={14} />
              <span>Write & Select</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'polish'}
              className={`mode-tab ${mode === 'polish' ? 'active' : ''}`}
              onClick={() => onModeChange('polish')}
            >
              <MousePointerClick size={14} />
              <span>Tap to Polish</span>
            </button>
          </div>

          <span className="sheet-hint">
            {mode === 'edit'
              ? 'Highlight a word for synonyms, or a sentence to rephrase, shift tense, or translate'
              : 'Tap any word for instant synonyms, or tap the sentence chip to select a whole sentence'}
          </span>
        </div>

        {/* Editable Paper Title (auto-wrapping) */}
        <textarea
          ref={titleRef}
          rows={1}
          className="paper-title-input"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          placeholder="Paper title..."
          aria-label="Paper title"
        />

        {/* Body */}
        {mode === 'edit' ? (
          <textarea
            ref={textareaRef}
            className="paper-textarea"
            value={content}
            onChange={(e) => {
              onContentChange(e.target.value);
              if (selection) onSelectRange(null, false);
            }}
            onSelect={() => emitSelectionFromTextarea(false)}
            onDoubleClick={() => {
              requestAnimationFrame(() => emitSelectionFromTextarea(true));
            }}
            onKeyDown={handleKeyDown}
            placeholder="Paste your research paper here, or import a .docx / .txt file from the top bar..."
            spellCheck
            dir="auto"
          />
        ) : (
          <div className="polish-view" dir="auto">
            {paragraphs.length === 0 ? (
              <p className="polish-empty">
                Your manuscript is empty. Switch to Write & Select or import a .docx file to begin.
              </p>
            ) : (
              paragraphs.map((para, pIdx) => (
                <div
                  key={pIdx}
                  className={`polish-para ${para.isHeading ? 'is-heading' : ''}`}
                >
                  {para.sentences.map((sent, sIdx) => {
                    const isSentenceSelected =
                      selection &&
                      selection.start === sent.start &&
                      selection.end === sent.end;

                    return (
                      <span
                        key={sIdx}
                        className={`polish-sentence ${
                          isSentenceSelected ? 'selected-sentence' : ''
                        }`}
                      >
                        {!para.isHeading && (
                          <button
                            type="button"
                            className={`sentence-pick-btn ${
                              isSentenceSelected ? 'active' : ''
                            }`}
                            title="Select entire sentence"
                            onClick={() => handleTapSentence(sent)}
                          >
                            <Sparkles size={11} />
                          </button>
                        )}
                        {sent.tokens.map((tok, tIdx) => {
                          if (!tok.isWord) {
                            return <span key={tIdx}>{tok.text}</span>;
                          }
                          const isWordSelected =
                            selection &&
                            selection.start === tok.start &&
                            selection.end === tok.end;

                          return (
                            <button
                              key={tIdx}
                              type="button"
                              className={`polish-word ${
                                isWordSelected ? 'selected-word' : ''
                              }`}
                              onClick={() => handleTapWord(tok)}
                            >
                              {tok.text}
                            </button>
                          );
                        })}{' '}
                      </span>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
