import { useState, useEffect, useMemo, useRef } from 'react';
import { ArrowRight, Check, LockKeyhole, Sparkles, X, Undo2 } from 'lucide-react';
import type { AppSettings, RewriteOption, PaperDoc } from '../types';
import { runPaperAction, consult } from '../lib/gemini';
import { countWords, computeWordDiff } from '../lib/diffUtil';
import { localEdits, guidance, edits, protectedItems, conflicts } from '../lib/revision';

export function Changes({ before, after }: { before: string; after: string }) {
  return (
    <div dir="auto" className="changes">
      {computeWordDiff(before, after).map((d, i) =>
        d.added ? <ins key={i}>{d.value}</ins> : d.removed ? <del key={i}>{d.value}</del> : d.value,
      )}
    </div>
  );
}
type Props = {
  settings: AppSettings;
  original: string;
  proposal?: string;
  close: () => void;
  apply: (text: string) => void;
  paper?: PaperDoc;
  notify: (s: string) => void;
};
const goals = ['Natural voice', 'Tighter', 'More detail', 'Academic', 'Arabic ↔ English'];
export function Revision({ original, proposal, apply, settings, close, paper }: Props) {
  const suggestions = useRef<HTMLDivElement>(null);
  const [intent, describe] = useState('');
  const [includeMemory, contextualize] = useState(false);
  const [draft, setDraft] = useState(original);
  const [past, remember] = useState<string[]>([]);
  const [goal, pick] = useState(goals[0]);
  const [target, aim] = useState('');
  const [terms, protect] = useState(localStorage.getItem('folio_terms') || '');
  const [examples, learn] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem('folio_voice') || '[]'),
  );
  const [share, setShare] = useState(false);
  const [options, suggest] = useState<RewriteOption[]>(
    proposal
      ? [{ label: 'Suggestion', text: proposal, note: 'Choose individual changes below.' }]
      : [],
  );
  const [chosen, choose] = useState(0);
  const [busy, wait] = useState(false),
    [error, fail] = useState('');
  const [review, preview] = useState(false);
  useEffect(() => {
    if (options.length) suggestions.current?.scrollIntoView({ block: 'nearest' });
  }, [options]);
  const locked = protectedItems(original, terms);
  const problems = conflicts(original, draft, terms);
  const option = options[chosen];
  const parts = option ? edits(draft, option.text) : [];
  const invalid = !draft.trim() || problems.length > 0;
  function change(text: string) {
    remember((p) => [...p.slice(-29), draft]);
    setDraft(text);
    preview(false);
  }
  async function ask() {
    if (!navigator.onLine || (!settings.apiKey && !settings.customBaseUrl)) {
      fail(
        'AI suggestions need a connection and a provider in Settings. You can still edit and compare locally.',
      );
      return;
    }
    wait(true);
    fail('');
    choose(0);
    suggest([]);
    try {
      const response = await runPaperAction({
        ...settings,
        memory: includeMemory ? paper?.memory : undefined,
        action: goal === goals[4] ? 'translate' : 'custom',
        selectedText: draft,
        contextSentence: original,
        discipline:
          settings.discipline +
          '\nPreserve these exact terms and references: ' +
          locked.join(' | '),
        customPrompt: `Help me revise in my own voice. Goal: ${goal}. Author priority: ${intent.slice(0, 300)}. Offer a minimal edit first. Keep the author's vocabulary and sentence rhythm where clear. Preserve uncertainty, evidence and all protected items verbatim. Avoid generic transitions, filler and stock phrases. Never add evidence. Explain each specific change. ${target ? 'Aim for ' + target + ' words.' : ''}
   ${share ? 'Use only the voice of these approved examples, never their facts: ' + examples.join('\n') : ''}`,
      });
      if (response.kind === 'translate')
        suggest([
          {
            label: 'Translation',
            text: response.translated,
            note: response.note || 'Review technical terms.',
          },
        ]);
      else if (response.kind === 'rewrite' && response.options.some((o) => o.text))
        suggest(response.options.filter((o) => typeof o.text === 'string' && o.text.trim()));
      else fail('No usable alternatives. Try a shorter passage.');
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const dismiss = () => {
    if (draft === original || confirm('Discard this draft and return to the original?')) close();
  };
  return (
    <div
      className="modal-backdrop workshop"
      onKeyDown={(e) => {
        if (e.key === 'Escape') dismiss();
      }}
    >
      <section
        className="revision tools"
        role="dialog"
        aria-modal="true"
        aria-label="Guided revision"
      >
        <header>
          <div>
            <h2>{review ? 'Review changes' : 'Guided revision'}</h2>
            <small>
              {countWords(original)} → {countWords(draft)} words
            </small>
          </div>
          <button aria-label="Close revision" onClick={dismiss}>
            <X />
          </button>
        </header>
        <div className="rev-scroll">
          {review ? (
            <>
              <Changes before={original} after={draft} />
              <p>Read this aloud. Does it still sound like you and make the same claim?</p>
              <label className="tick">
                <input
                  type="checkbox"
                  checked={examples.includes(draft)}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [draft, ...examples].slice(0, 3)
                      : examples.filter((s) => s !== draft);
                    learn(next);
                    localStorage.setItem('folio_voice', JSON.stringify(next));
                    window.dispatchEvent(new Event('folio-change'));
                  }}
                />
                Remember this wording as one of my three style examples
              </label>
            </>
          ) : (
            <>
              <div className="pair">
                <div>
                  <strong>Original</strong>
                  <p className="source" dir="auto">
                    {original}
                  </p>
                </div>
                <label>
                  Your version
                  <textarea
                    aria-label="Your version"
                    rows={5}
                    value={draft}
                    dir="auto"
                    onChange={(e) => change(e.target.value)}
                  />
                </label>
              </div>
              <div className="pointers">
                {guidance(draft).map((h) => (
                  <p key={h}>{h}</p>
                ))}
                {localEdits(draft).map((item) => (
                  <button key={item.original} onClick={() => change(item.result)}>
                    {item.original}
                    <ArrowRight size={14} />
                    {item.replacement}
                  </button>
                ))}
              </div>
              <details open={!!problems.length}>
                <summary>
                  <LockKeyhole size={14} /> {locked.length} protected{' '}
                  {locked.length === 1 ? 'item' : 'items'} · Manage terms
                </summary>
                <input
                  value={terms}
                  aria-label="Protected terms"
                  placeholder="Terms or equations, separated by commas"
                  onChange={(e) => {
                    protect(e.target.value);
                    localStorage.setItem('folio_terms', e.target.value);
                    window.dispatchEvent(new Event('folio-change'));
                  }}
                />
                <p>
                  {locked.join(' · ') ||
                    'Folio checks common citation, number and equation patterns. Add technical terms here.'}
                </p>
              </details>
              {problems.length > 0 && (
                <p role="alert">
                  Restore the original values and order before continuing. Check{' '}
                  {problems.join(' · ')}.
                </p>
              )}
              <div className="row">
                <select
                  aria-label="Revision goal"
                  value={goal}
                  onChange={(e) => {
                    pick(e.target.value);
                    suggest([]);
                  }}
                >
                  {goals.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  max="800"
                  aria-label="Target words"
                  placeholder="Target words"
                  value={target}
                  onChange={(e) => aim(e.target.value)}
                />
              </div>
              <small>Suggestions send both versions to {settings.provider}.</small>
              <button
                className="accent"
                disabled={
                  busy || !draft.trim() || countWords(draft) > 220 || countWords(original) > 220
                }
                onClick={ask}
              >
                <Sparkles size={16} />
                {busy ? 'Thinking…' : 'Suggest edits'}
              </button>
              <details>
                <summary>Guide the suggestions</summary>
                <input
                  maxLength={300}
                  placeholder="e.g. Keep my first phrase and soften the claim"
                  value={intent}
                  onChange={(e) => describe(e.target.value)}
                />
                {paper?.memory && (
                  <label className="tick">
                    <input
                      type="checkbox"
                      checked={includeMemory}
                      onChange={(e) => contextualize(e.target.checked)}
                    />
                    Include paper context and relevant references
                  </label>
                )}
              </details>
              {examples.length > 0 && (
                <label className="tick">
                  <input
                    type="checkbox"
                    checked={share}
                    onChange={(e) => setShare(e.target.checked)}
                  />
                  Include my approved style examples
                </label>
              )}
              {(countWords(draft) > 220 || countWords(original) > 220) && (
                <p>Choose a shorter passage for AI suggestions (up to 220 words).</p>
              )}
              {error && <p role="alert">{error}</p>}
              {option && (
                <div className="alternatives" ref={suggestions}>
                  <div className="row">
                    {options.map((o, i) => (
                      <button key={i} aria-pressed={i === chosen} onClick={() => choose(i)}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                  <p>{option.note}</p>
                  <Changes before={draft} after={option.text} />
                  <small>Try individual edits in your draft. You can undo each one.</small>
                  {parts.slice(0, 20).map((part, i) => (
                    <button
                      className="edit-bit"
                      key={i}
                      onClick={() =>
                        change(draft.slice(0, part.start) + part.after + draft.slice(part.end))
                      }
                    >
                      <span>{part.before || 'Insert'}</span>
                      <ArrowRight size={15} />
                      <b>{part.after || 'Remove'}</b>
                    </button>
                  ))}
                  {parts.length > 0 && (
                    <button onClick={() => change(option.text)}>
                      Try full alternative in draft
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
        <footer>
          {review ? (
            <button onClick={() => preview(false)}>Keep editing</button>
          ) : (
            <button
              disabled={!past.length}
              onClick={() => {
                setDraft(past.at(-1)!);
                remember(past.slice(0, -1));
              }}
            >
              <Undo2 size={16} />
              Undo
            </button>
          )}
          {review ? (
            <button className="accent" disabled={invalid} onClick={() => apply(draft)}>
              <Check size={16} />
              {paper ? 'Apply to selection' : 'Use my revision'}
            </button>
          ) : (
            <button
              className="accent"
              disabled={invalid || draft === original}
              onClick={() => preview(true)}
            >
              Review changes <ArrowRight size={16} />
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}

export function Studio({
  settings,
  active,
  create,
  notify,
  shared,
  clearShared,
}: {
  shared: string;
  clearShared: () => void;
  settings: AppSettings;
  active: PaperDoc;
  create: (s: string) => void;
  notify: (s: string) => void;
}) {
  const [tab, pick] = useState('Rephrase');
  const [text, type] = useState(''),
    [question, ask] = useState('');
  const [open, launch] = useState(false);
  const [answer, reply] = useState(''),
    [busy, wait] = useState(false);
  const [conversation, chat] = useState<string[]>([]);
  const [usePaper, useSource] = useState(false);
  const source = usePaper ? active.content : text;
  const [previous, save] = useState('');
  const [index, step] = useState<number | null>(0);
  const units = useMemo(
    () =>
      typeof Intl.Segmenter === 'function'
        ? Array.from(
            new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text),
          ).filter((s) => s.segment.trim())
        : [],
    [text],
  );
  const unit = index === null || units.length < 2 ? undefined : units[index];
  const start = unit ? unit.index + unit.segment.length - unit.segment.trimStart().length : 0;
  const excerpt = unit ? unit.segment.trim() : text;
  useEffect(() => {
    if (!shared) return;
    if (!text || confirm('Replace the current Studio passage with shared text?')) {
      pick('Rephrase');
      useSource(false);
      step(0);
      type(shared);
      reply('');
      chat([]);
      save('');
    }
    clearShared();
  }, [shared]);
  async function submit() {
    wait(true);
    reply('');
    try {
      const result = await consult(
        settings,
        source,
        tab === 'Review' ? '' : question,
        conversation,
      );
      if (tab === 'Ask') {
        chat((prev) => [...prev, question, result]);
        ask('');
      } else reply(result);
    } catch (e) {
      reply((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="tools studio-tools">
      <div className="row">
        {['Rephrase', 'Review', 'Ask'].map((t) => (
          <button
            key={t}
            aria-pressed={t === tab}
            disabled={busy}
            onClick={() => {
              pick(t);
              reply('');
              useSource(false);
              chat([]);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <h2>
        {tab === 'Rephrase'
          ? 'One passage at a time'
          : tab === 'Review'
            ? 'Academic review'
            : 'Ask your paper'}
      </h2>
      <p>
        {tab === 'Rephrase'
          ? 'Start with a sentence or short paragraph. Revise it yourself, then compare alternatives.'
          : tab === 'Review'
            ? 'Get feedback on clarity, logic and evidence. Your text stays unchanged.'
            : 'Ask a question and check the supporting passages against your text.'}
      </p>
      {tab !== 'Rephrase' && (
        <label className="tick">
          <input
            type="checkbox"
            disabled={busy}
            checked={usePaper}
            onChange={(e) => {
              useSource(e.target.checked);
              reply('');
              chat([]);
            }}
          />
          Use the last open paper · {active.title}
        </label>
      )}
      {!usePaper && (
        <textarea
          aria-label="Passage"
          rows={6}
          disabled={busy}
          dir="auto"
          value={text}
          onChange={(e) => {
            type(e.target.value);
            step(0);
            save('');
            chat([]);
            reply('');
          }}
          placeholder="Paste your passage here…"
        />
      )}
      <small>{countWords(source)} words</small>
      {tab === 'Rephrase' ? (
        <>
          {units.length > 1 && (
            <div className="walk">
              <label className="tick">
                <input
                  type="checkbox"
                  checked={!!unit}
                  onChange={(e) => step(e.target.checked ? 0 : null)}
                />
                Work sentence by sentence
              </label>
              {unit && index !== null && (
                <>
                  <div className="row">
                    <button disabled={!index} onClick={() => step(index - 1)}>
                      Previous
                    </button>
                    {index + 1} of {units.length}
                    <button disabled={index >= units.length - 1} onClick={() => step(index + 1)}>
                      Next
                    </button>
                  </div>
                  <p dir="auto" className="source">
                    {excerpt}
                  </p>
                </>
              )}
            </div>
          )}
          <div className="row">
            <button className="accent" disabled={!text.trim()} onClick={() => launch(true)}>
              Start revision
            </button>
            <button
              disabled={!text}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(text);
                  notify('Copied');
                } catch {
                  notify('Copy the text manually');
                }
              }}
            >
              Copy
            </button>
            <button disabled={!text.trim()} onClick={() => create(text)}>
              Save as paper
            </button>
            {previous && (
              <button
                onClick={() => {
                  type(previous);
                  step(null);
                  save('');
                }}
              >
                Undo revision
              </button>
            )}
          </div>
          {open && (
            <Revision
              {...{ settings, notify }}
              original={excerpt}
              apply={(value) => {
                save(text);
                type(text.slice(0, start) + value + text.slice(start + excerpt.length));
                launch(false);
              }}
              close={() => launch(false)}
            />
          )}
        </>
      ) : (
        <>
          {conversation.map((m, i) => (
            <p className={i % 2 ? 'source' : 'question'} key={i}>
              {m}
            </p>
          ))}
          {tab === 'Ask' && (
            <input
              placeholder="What evidence supports this claim?"
              value={question}
              onChange={(e) => ask(e.target.value)}
            />
          )}
          <small>
            Send {usePaper ? 'this paper' : 'this passage'}
            {tab === 'Ask' ? ' and recent questions' : ''} to {settings.provider}. Verify every
            suggestion.
          </small>
          <button
            className="accent"
            onClick={submit}
            disabled={busy || !source.trim() || (tab === 'Ask' && !question.trim())}
          >
            {busy ? 'Working…' : tab === 'Review' ? 'Request feedback' : 'Ask question'}
          </button>
          {answer && (
            <p className="source" role="status">
              {answer}
            </p>
          )}
        </>
      )}
    </section>
  );
}
