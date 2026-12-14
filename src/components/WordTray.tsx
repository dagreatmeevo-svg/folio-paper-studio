import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Languages,
  PencilLine,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { SelectionState, SynonymsResult, SynonymItem } from '../types';
import { smartMatchReplacement, extractContextSentence, hasArabicChars } from '../lib/diffUtil';
import { conflicts } from '../lib/revision';
import {
  lookup,
  nearbyWord,
  wordPreview,
  matchesInPaper,
  readBank,
  writeBank,
} from '../lib/wordChoices';

type Props = {
  content: string;
  selection: SelectionState;
  result: SynonymsResult | null;
  loading: boolean;
  error: string | null;
  canAsk: boolean;
  ask: () => void;
  configure: () => void;
  apply: (word: string, label: string) => void;
  select: (sel: SelectionState | null) => void;
  revise: () => void;
  translate: () => void;
};
export function WordTray({
  content,
  selection,
  result,
  loading,
  error,
  canAsk,
  ask,
  configure,
  apply,
  select,
  revise,
  translate,
}: Props) {
  const { text, start, end } = selection;
  const key = text.trim().toLowerCase();
  const [saved, save] = useState(() => readBank().find(([source]) => source === key)?.[1] || []);
  const [choice, choose] = useState('');
  const [custom, typing] = useState(false);
  const [warning, warn] = useState('');
  const strip = useRef<HTMLDivElement>(null);
  const selected = custom ? choice.trim() : smartMatchReplacement(text, choice.trim());
  const options = useMemo(() => {
    const map = new Map<string, SynonymItem | undefined>();
    const add = (word: string, item?: SynonymItem) => {
      if (typeof word !== 'string' || !word.trim() || word.length > 70 || word.includes('\n'))
        return;
      const value = smartMatchReplacement(text, word.trim());
      if (value.toLowerCase() !== text.toLowerCase() && (!map.has(value) || item))
        map.set(value, item);
    };
    saved.forEach((w) => add(w));
    result?.items.forEach((item) => {
      if (item) add(item.word, item);
    });
    lookup(text).forEach((w) => add(w));
    return map;
  }, [saved, text, result]);
  const { before, after } = useMemo(() => wordPreview(content, start, end), [content, start, end]);
  const occurrences = useMemo(() => matchesInPaper(content, text), [content, text]);
  const ordinal = occurrences.findIndex((o) => o.start === start);
  const previous = useMemo(() => nearbyWord(content, start, end, false), [content, start, end]);
  const next = useMemo(() => nearbyWord(content, start, end, true), [content, start, end]);
  const meta = options.get(selected);
  const favorite = saved.some((w) => w.toLowerCase() === selected.toLowerCase());
  function bookmark() {
    const updated = favorite
      ? saved.filter((w) => w.toLowerCase() !== selected.toLowerCase())
      : [selected, ...saved].slice(0, 16);
    try {
      writeBank(key, updated);
      save(updated);
      warn('');
    } catch {
      warn('Can’t save this word on this device.');
    }
  }
  function move(span: typeof next) {
    if (!span) return;
    select({
      ...span,
      contextSentence: extractContextSentence(content, span.start, span.end),
      isSingleWord: true,
      isArabic: hasArabicChars(span.text),
    });
  }
  function swap() {
    if (!selected || selected === text || content.slice(start, end) !== text) return;
    const updated = content.slice(0, start) + selected + content.slice(end);
    if (conflicts(content, updated, localStorage.getItem('folio_terms') || '').length) {
      warn('That would change a protected term, citation or value.');
      return;
    }
    apply(selected, 'Word choice · ' + text + ' → ' + selected);
  }
  useEffect(() => {
    const el = strip.current;
    if (el && !custom)
      el.querySelector<HTMLElement>('[aria-pressed=true]')?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      });
  }, [choice, custom]);
  return (
    <section
      className="word-tray"
      aria-label="Synonyms"
      onKeyDown={(e) => {
        if (e.key === 'Escape') select(null);
      }}
    >
      <div className="word-head">
        <button aria-label="Previous word" disabled={!previous} onClick={() => move(previous)}>
          <ChevronLeft />
        </button>
        <strong dir="auto">{text}</strong>
        <button aria-label="Next word" disabled={!next} onClick={() => move(next)}>
          <ChevronRight />
        </button>
        <button className="ask-words" disabled={loading} onClick={canAsk ? ask : configure}>
          <Sparkles />
          {loading ? 'Looking…' : !canAsk ? 'AI settings' : result ? 'Refresh' : 'AI synonyms'}
        </button>
        <button aria-label="Close synonyms" onClick={() => select(null)}>
          <X />
        </button>
      </div>
      <div className="word-strip" ref={strip}>
        {[...options.keys()].map((word) => (
          <button
            key={word}
            aria-pressed={!custom && word === choice}
            dir="auto"
            onClick={() => {
              typing(false);
              choose(word);
              warn('');
            }}
          >
            {saved.some((s) => s.toLowerCase() === word.toLowerCase()) && (
              <Star fill="currentColor" />
            )}
            {word}
          </button>
        ))}
        <button
          className="write-own"
          aria-pressed={custom}
          onClick={() => {
            typing(true);
            choose('');
            warn('');
          }}
        >
          <PencilLine />
          My wording
        </button>
      </div>
      {custom && (
        <input
          autoFocus
          maxLength={70}
          dir="auto"
          aria-label="Your replacement"
          placeholder="Type your word or phrase"
          value={choice}
          onChange={(e) => {
            choose(e.target.value);
            warn('');
          }}
        />
      )}
      {choice.trim() && (
        <>
          <p className="word-preview" dir="auto" aria-live="polite">
            {before}
            <mark>{selected}</mark>
            {after}
          </p>
          {(meta?.arabicGloss || meta?.nuance) && (
            <small className="word-gloss">
              {typeof meta.arabicGloss === 'string' && <b dir="rtl">{meta.arabicGloss} </b>}
              {typeof meta.nuance === 'string' && meta.nuance}
            </small>
          )}
        </>
      )}
      {/^(significant|significantly|correlation|accurate|precision)$/i.test(text) && (
        <small>Check the statistical meaning before changing this term.</small>
      )}
      {warning && <small role="alert">{warning}</small>}
      {error && (
        <small role="alert">
          Couldn’t load AI words.{' '}
          {navigator.onLine ? 'Check your provider settings.' : 'You’re offline.'}
        </small>
      )}
      {result && !result.items.length && (
        <small>No contextual matches. Try your own wording.</small>
      )}
      {selected ? (
        <div className="word-foot">
          <button
            aria-pressed={favorite}
            aria-label={favorite ? 'Unsave word' : 'Save word'}
            onClick={bookmark}
          >
            <Star fill={favorite ? 'currentColor' : 'none'} />
            {favorite ? 'Saved' : 'Save'}
          </button>
          <button className="use-word" onClick={swap} disabled={selected === text}>
            <Check />
            Replace
          </button>
        </div>
      ) : (
        <div className="word-foot">
          {occurrences.length > 1 && ordinal !== -1 ? (
            <button
              className="word-jump"
              aria-label="Next occurrence"
              onClick={() => move(occurrences[(ordinal + 1) % occurrences.length])}
            >
              {ordinal + 1} of {occurrences.length} · Next use
            </button>
          ) : (
            <span>
              {loading
                ? 'Finding matches…'
                : result?.items.length
                  ? 'Tap to preview'
                  : options.size
                    ? 'Local · Tap to preview'
                    : 'Try AI or type your own'}
            </span>
          )}
          <button onClick={revise}>Revise</button>
          <button aria-label="Translate selection" onClick={translate}>
            <Languages />
          </button>
        </div>
      )}
    </section>
  );
}
