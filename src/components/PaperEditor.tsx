import React, { useMemo, useRef } from 'react';
import {
  Sparkles,
  MousePointerClick,
  PenLine,
  Search,
  Maximize2,
  Minimize2,
  ChevronUp,
  ChevronDown,
  X,
} from 'lucide-react';
import type { EditorMode, SelectionState } from '../types';
import { extractContextSentence, hasArabicChars, isSingleWordSelection } from '../lib/diffUtil';

interface PaperEditorProps {
  words: number;
  focus: boolean;
  toggleFocus: () => void;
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

function splitAcademicSentences(pText: string, pStart: number): { start: number; end: number }[] {
  const ranges: { start: number; end: number }[] = [];
  let cursor = 0;

  for (let i = 0; i < pText.length; i++) {
    const ch = pText[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;

    // Never split decimals like 14.2% or version numbers like 2.1
    if (
      ch === '.' &&
      i > 0 &&
      i + 1 < pText.length &&
      /\d/.test(pText[i - 1]) &&
      /\d/.test(pText[i + 1])
    ) {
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
          trimmed,
        ));

    const sentences: ParsedSentence[] = [];
    const sentRanges = isHeading
      ? [{ start: pStart, end: pEnd }]
      : splitAcademicSentences(pText, pStart);

    for (const r of sentRanges) {
      const sTrimmed = content.slice(r.start, r.end);
      const tokens: ParsedToken[] = [];
      const tokRegex = /([\p{L}\p{N}\p{M}]+(?:[-'’][\p{L}\p{N}\p{M}]+)*|[^\p{L}\p{N}\p{M}]+)/gu;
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
  words,
  focus,
  toggleFocus,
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
  const sheet = useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (!selection?.isSingleWord || window.innerWidth >= 960) return;
    const frame = requestAnimationFrame(() => {
      if (mode === 'polish') {
        sheet.current?.querySelector('.selected-word')?.scrollIntoView({ block: 'nearest' });
      } else if (mode === 'edit') {
        const el = textareaRef.current;
        if (
          el &&
          (el.selectionStart !== selection.start || el.selectionEnd !== selection.end) &&
          document.activeElement !== el
        ) {
          el.setSelectionRange(selection.start, selection.end);
          // Measure wrapped text up to the new selection without focusing the keyboard.
          const mirror = document.createElement('div');
          mirror.style.cssText =
            'position:absolute;visibility:hidden;pointer-events:none;white-space:pre-wrap;overflow-wrap:break-word;top:0';
          const style = getComputedStyle(el);
          mirror.style.font = style.font;
          mirror.style.lineHeight = style.lineHeight;
          mirror.style.width = el.clientWidth + 'px';
          mirror.textContent = content.slice(0, selection.end);
          document.body.appendChild(mirror);
          const y = el.getBoundingClientRect().top + mirror.offsetHeight;
          mirror.remove();
          const container = sheet.current;
          if (container) {
            const rect = container.getBoundingClientRect();
            if (y < rect.top + 40 || y > rect.bottom - 75)
              container.scrollTop += y - rect.top - rect.height / 2;
          }
        }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [selection, mode]);
  const [finding, find] = React.useState(false);
  const [query, search] = React.useState('');
  const [index, jump] = React.useState(0);
  const [size, resize] = React.useState(() => {
    try {
      return Number(localStorage.getItem('folio_type')) || 18;
    } catch {
      return 18;
    }
  });
  const hits = useMemo(() => {
    if (!finding || !query) return [];
    const literal = Array.from(query, (c) => '\\u{' + c.codePointAt(0)!.toString(16) + '}').join(
      '',
    );
    return [...content.matchAll(new RegExp(literal, 'giu'))].map((match) => match.index!);
  }, [query, content, finding]);
  const current = hits.length ? index % hits.length : 0;
  const highlight = useRef<HTMLElement>(null);
  React.useLayoutEffect(() => {
    if (hits.length) highlight.current?.scrollIntoView({ block: 'center' });
  }, [hits, current]);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  React.useLayoutEffect(() => {
    const adjust = () => {
      const el = titleRef.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    adjust();
    const observer = new ResizeObserver(adjust);
    if (titleRef.current?.parentElement) observer.observe(titleRef.current.parentElement);
    window.addEventListener('resize', adjust);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', adjust);
    };
  }, [title, mode]);

  const paragraphs = useMemo(
    () => (mode !== 'edit' ? parsePaperStructure(content) : []),
    [content, mode],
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
      triggerAutoWord && single,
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
      true,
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
      false,
    );
  };

  return (
    <>
      {/* Sheet mode switcher & subtle hint */}
      <div className="sheet-subbar">
        <div className="mode-segmented" role="tablist" aria-label="Editor mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'edit'}
            className={`mode-tab ${mode === 'edit' ? 'active' : ''}`}
            onClick={() => {
              find(false);
              onModeChange('edit');
            }}
          >
            <PenLine size={14} />
            <span>Write</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'polish'}
            className={`mode-tab ${mode === 'polish' ? 'active' : ''}`}
            onClick={() => {
              find(false);
              onModeChange('polish');
            }}
          >
            <MousePointerClick size={14} />
            <span>Polish</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'read'}
            className={mode === 'read' ? 'mode-tab active' : 'mode-tab'}
            onClick={() => {
              find(false);
              onModeChange('read');
            }}
          >
            Read
          </button>
        </div>

        <div className="paper-tools">
          <button
            aria-label="Find in paper"
            aria-pressed={finding}
            onClick={() => {
              find(!finding);
              onSelectRange(null);
            }}
          >
            <Search size={17} />
          </button>
          <button
            title="Text size"
            aria-label="Cycle text size"
            onClick={() => {
              const next = size >= 22 ? 16 : size + 2;
              resize(next);
              try {
                localStorage.setItem('folio_type', String(next));
              } catch {}
            }}
          >
            Aa
          </button>
          <button aria-label={focus ? 'Exit focus mode' : 'Focus mode'} onClick={toggleFocus}>
            {focus ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
          </button>
        </div>
      </div>
      {finding && (
        <div
          className="finder"
          onKeyDown={(e) => {
            if (e.key === 'Escape') find(false);
            if (e.key === 'Enter' && hits.length)
              jump((current + (e.shiftKey ? -1 : 1) + hits.length) % hits.length);
          }}
        >
          <input
            type="search"
            aria-label="Find in paper"
            autoFocus
            placeholder="Find in paper"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              jump(0);
            }}
          />
          <small aria-live="polite">
            {hits.length ? current + 1 : 0}/{hits.length}
          </small>
          <button
            disabled={!hits.length}
            aria-label="Previous match"
            onClick={() => jump((current + hits.length - 1) % hits.length)}
          >
            <ChevronUp />
          </button>
          <button
            disabled={!hits.length}
            aria-label="Next match"
            onClick={() => jump((current + 1) % hits.length)}
          >
            <ChevronDown />
          </button>
          <button aria-label="Close find" onClick={() => find(false)}>
            <X />
          </button>
        </div>
      )}
      <div
        className="sheet-column"
        ref={sheet}
        style={{ '--text-size': size + 'px' } as React.CSSProperties}
      >
        <div className="sheet-card">
          {/* Editable Paper Title (auto-wrapping) */}
          <textarea
            readOnly={mode === 'read'}
            dir="auto"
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

          <div className="reading-stats">
            {words.toLocaleString()} words
            {words > 0 && <> · {Math.ceil(words / 200)} min read</>}
          </div>
          {/* Body */}
          {finding ? (
            <div className="paper-preview" dir="auto">
              {hits.length ? (
                <>
                  {content.slice(0, hits[current])}
                  <mark ref={highlight}>
                    {content.slice(hits[current], hits[current] + query.length)}
                  </mark>
                  {content.slice(hits[current] + query.length)}
                </>
              ) : (
                content
              )}
            </div>
          ) : mode === 'read' ? (
            <article className="paper-preview reader" aria-label="Reading view">
              {paragraphs.length === 0
                ? 'No text yet. Switch to Write to start.'
                : paragraphs.map(({ isHeading, start, end }) =>
                    isHeading ? (
                      <h2 key={start} dir="auto">
                        {content.slice(start, end)}
                      </h2>
                    ) : (
                      <p dir="auto" key={start}>
                        {content.slice(start, end)}
                      </p>
                    ),
                  )}
            </article>
          ) : mode === 'edit' ? (
            <textarea
              aria-label="Paper body"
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
              placeholder="Start writing or paste your manuscript here…"
              spellCheck
              dir="auto"
            />
          ) : (
            <div className="polish-view" dir="auto">
              {paragraphs.length === 0 ? (
                <p className="polish-empty">
                  Your manuscript is empty. Switch to Write or import a .docx file to begin.
                </p>
              ) : (
                paragraphs.map((para, pIdx) => (
                  <div
                    dir="auto"
                    key={pIdx}
                    className={`polish-para ${para.isHeading ? 'is-heading' : ''}`}
                  >
                    {para.sentences.map((sent, sIdx) => {
                      const isSentenceSelected =
                        selection && selection.start === sent.start && selection.end === sent.end;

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
                              className={`sentence-pick-btn ${isSentenceSelected ? 'active' : ''}`}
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
                                className={`polish-word ${isWordSelected ? 'selected-word' : ''}`}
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
    </>
  );
};
