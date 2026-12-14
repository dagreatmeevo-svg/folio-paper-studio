import { useEffect, useState } from 'react';
import { z } from 'zod';
import { ArrowDown, ArrowUp, GripVertical, X } from 'lucide-react';
import type { PaperDoc } from '../types';
import type { Project } from './Workspace';
import { countWords } from '../lib/diffUtil';
import { download, snapshot, versions, seal, unseal, type Snapshot } from '../lib/storage';
import { Changes } from './Revision';
import { pulse } from '../lib/device';

type PaperProps = { paper: PaperDoc; edit: (p: PaperDoc) => void; notify: (s: string) => void };
export function Versions({ paper, edit, notify }: PaperProps) {
  const [list, load] = useState<Snapshot[]>([]),
    [selected, select] = useState<Snapshot>();
  const refresh = () =>
    versions(paper.id)
      .then(load)
      .catch(() => notify('Cannot read saved versions.'));
  useEffect(() => {
    void refresh();
  }, [paper.id, paper.content]);
  const save = async () => {
    try {
      await snapshot(paper, 'Manual checkpoint');
      await refresh();
      notify('Version saved');
    } catch {
      notify('Could not save version');
    }
  };
  return (
    <section className="tools compact">
      <h3>Saved versions</h3>
      <button onClick={save}>Save a checkpoint</button>
      <small>
        Up to 24 versions on this device. Compare a version with your current text before restoring.
      </small>
      {list.map((v) => (
        <button key={v.time} onClick={() => select(v)}>
          {v.label} · {new Date(v.time).toLocaleString()}
        </button>
      ))}
      {selected && (
        <div className="comparison">
          <strong>{selected.title}</strong>
          <Changes before={paper.content} after={selected.content} />
          <div className="row">
            <button onClick={() => select(undefined)}>Cancel</button>
            <button
              className="accent"
              onClick={async () => {
                try {
                  await snapshot(paper, 'Before restore');
                  edit({ ...paper, content: selected.content, title: selected.title });
                  select(undefined);
                  notify('Version restored');
                } catch {
                  notify('Could not save current version');
                }
              }}
            >
              Restore version
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
const task = z.object({ title: z.string().trim().min(1), due: z.string() });
const shared = z.object({
  id: z.string(),
  title: z.string(),
  content: z.string(),
  updatedAt: z.number(),
});
const report = z.object({ id: z.string(), updatedAt: z.number(), tasks: z.array(task).min(1) });
async function send(data: unknown, pass: string, name: string) {
  await download(new Blob([await seal(data, pass)], { type: 'application/octet-stream' }), name);
}
export function ReviewExchange({
  paper,
  edit,
  notify,
  close,
}: Partial<PaperProps> & { close?: () => void }) {
  const [pass, password] = useState(''),
    [copy, load] = useState<z.infer<typeof shared>>();
  const [feedback, write] = useState(''),
    [due, setDue] = useState(''),
    [message, say] = useState('');
  async function action(fn: () => Promise<void>) {
    try {
      say('');
      await fn();
    } catch {
      say('Could not process this file. Check the file type and passphrase.');
    }
  }
  return (
    <div className="tools compact">
      {close && (
        <button onClick={close}>
          <X size={16} />
          Close review
        </button>
      )}
      <h3>{paper ? 'Supervisor feedback' : 'Review a shared paper'}</h3>
      <p>
        {paper
          ? 'Share only the title and paper text. Your supervisor can open the encrypted file from Folio’s sign-in screen and return feedback.'
          : 'Open a .folio-review file from the author. Return your comments in an encrypted file.'}{' '}
        Share the passphrase separately.
      </p>
      <input
        type="password"
        autoComplete="new-password"
        placeholder="Review passphrase · 12+ characters"
        value={pass}
        onChange={(e) => password(e.target.value)}
      />
      {paper && (
        <button
          disabled={pass.length < 12}
          onClick={() =>
            action(async () => {
              await send(shared.parse(paper), pass, 'Paper.folio-review');
              say('Review copy prepared.');
            })
          }
        >
          Export review copy
        </button>
      )}
      <label>
        {paper ? 'Import feedback' : 'Open review copy'}
        <input
          type="file"
          disabled={pass.length < 12}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            void action(async () => {
              const data = await unseal(await file.text(), pass);
              if (!paper) {
                load(shared.parse(data));
                write('');
                return;
              }
              const r = report.parse(data);
              if (r.id !== paper.id) {
                say('This feedback belongs to another paper.');
                return;
              }
              if (
                !confirm(
                  (r.updatedAt !== paper.updatedAt
                    ? 'Your paper may have changed since export. '
                    : '') +
                    'Add ' +
                    r.tasks.length +
                    ' feedback items?',
                )
              )
                return;
              edit?.({
                ...paper,
                tasks: [
                  ...(paper.tasks || []),
                  ...r.tasks.map((t) => ({ ...t, id: crypto.randomUUID(), done: false })),
                ],
              });
              notify?.('Feedback added');
            });
          }}
        />
      </label>
      {copy && (
        <>
          <h2>{copy.title}</h2>
          <p className="source" dir="auto">
            {copy.content}
          </p>
          <textarea
            placeholder="One comment per line"
            rows={5}
            value={feedback}
            onChange={(e) => write(e.target.value)}
          />
          <label>
            Suggested deadline
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <button
            disabled={!feedback.trim() || pass.length < 12}
            onClick={() =>
              action(async () => {
                await send(
                  {
                    id: copy.id,
                    updatedAt: copy.updatedAt,
                    tasks: feedback
                      .split('\n')
                      .filter((t) => t.trim())
                      .map((title) => ({ title, due })),
                  },
                  pass,
                  'Comments.folio-feedback',
                );
                say('Feedback prepared.');
              })
            }
          >
            Export feedback
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
export function Planning(props: PaperProps) {
  const { paper, edit } = props;
  const [title, type] = useState(''),
    [due, date] = useState('');
  const tasks = paper.tasks || [],
    words = countWords(paper.content);
  return (
    <section className="tools compact">
      <details>
        <summary>
          Writing goal · {words} {paper.goal ? '/ ' + paper.goal : ''} words
        </summary>
        <input
          aria-label="Word goal"
          type="number"
          min={1}
          placeholder="Target word count"
          value={paper.goal || ''}
          onChange={(e) => edit({ ...paper, goal: Math.max(0, Number(e.target.value)) })}
        />
        {paper.goal ? <progress max={paper.goal} value={words} /> : null}
      </details>
      <details>
        <summary>Feedback · {tasks.filter((t) => !t.done).length} open</summary>
        {tasks.map((t) => (
          <div className="row" key={t.id}>
            <label className="tick">
              <input
                type="checkbox"
                checked={t.done}
                onChange={() =>
                  edit({
                    ...paper,
                    tasks: tasks.map((x) => (x === t ? { ...x, done: !x.done } : x)),
                  })
                }
              />
              <span>
                {t.title} {t.due && ' · ' + t.due}
              </span>
            </label>
            <button
              aria-label="Remove task"
              onClick={() => {
                if (confirm('Remove this feedback item?'))
                  edit({ ...paper, tasks: tasks.filter((x) => x !== t) });
              }}
            >
              <X size={15} />
            </button>
          </div>
        ))}
        <input placeholder="Revision task" value={title} onChange={(e) => type(e.target.value)} />
        <label>
          Due date
          <input type="date" value={due} onChange={(e) => date(e.target.value)} />
        </label>
        <button
          disabled={!title.trim()}
          onClick={() => {
            edit({
              ...paper,
              tasks: [...tasks, { id: crypto.randomUUID(), title, due, done: false }],
            });
            type('');
            date('');
          }}
        >
          Add task
        </button>
        <ReviewExchange {...props} />
      </details>
    </section>
  );
}
export function Chapters({
  project,
  docs,
  save,
  open,
}: {
  project: Project;
  docs: PaperDoc[];
  save: (p: Project) => void;
  open: (id: string) => void;
}) {
  const ids = [...new Set([...(project.order || []), ...docs.map((d) => d.id)])].filter((id) =>
    docs.some((d) => d.id === id),
  );
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= ids.length) return;
    const order = [...ids];
    order.splice(to, 0, ...order.splice(from, 1));
    save({ ...project, order });
    pulse();
  }
  return (
    <details className="tools">
      <summary>Chapter order · {ids.length} papers</summary>
      {ids.map((id, i) => (
        <div
          className="row chapter"
          key={id}
          draggable
          onDragStart={(e) => e.dataTransfer.setData('text/plain', id)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            move(ids.indexOf(e.dataTransfer.getData('text/plain')), i);
          }}
        >
          <GripVertical size={16} />
          <button onClick={() => open(id)}>
            {i + 1}. {docs.find((d) => d.id === id)?.title || 'Untitled'}
          </button>
          <button aria-label="Move up" disabled={!i} onClick={() => move(i, i - 1)}>
            <ArrowUp size={15} />
          </button>
          <button
            aria-label="Move down"
            disabled={i === ids.length - 1}
            onClick={() => move(i, i + 1)}
          >
            <ArrowDown size={15} />
          </button>
        </div>
      ))}
    </details>
  );
}
