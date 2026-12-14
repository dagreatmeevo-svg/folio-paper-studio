import { useEffect, useRef, useState } from 'react';
import { entries, set, del } from 'idb-keyval';
import type { PaperDoc, ReferenceItem } from '../types';
import { store, encode, decode, type Pdf, type Mark } from '../lib/storage';
import { EMPTY_MEMORY } from './ProjectMemoryModal';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export function References({
  docs,
  active,
  edit,
  notify,
}: {
  docs: PaperDoc[];
  active: PaperDoc;
  edit: (p: PaperDoc) => void;
  notify: (s: string) => void;
}) {
  const [id, pick] = useState(active.id),
    [doi, type] = useState(''),
    [style, choose] = useState('apa'),
    [citation, write] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false);
  const paper = docs.find((d) => d.id === id) || active;
  const memory = paper.memory || EMPTY_MEMORY;
  const refs = memory.references;
  function save(references: ReferenceItem[]) {
    edit({ ...paper, memory: { ...memory, references }, updatedAt: Date.now() });
  }
  async function lookup() {
    const key = doi.trim().replace(/^https?:\/\/(dx\.)?doi.org\//i, '');
    if (!/^10\.\d{4,9}\/\S+$/i.test(key)) {
      fail('Enter a DOI such as 10.1038/nphys1170.');
      return;
    }
    wait(true);
    fail('');
    try {
      const res = await fetch('https://doi.org/' + encodeURIComponent(key).replace('%2F', '/'), {
        headers: { Accept: 'text/x-bibliography; style=' + style },
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(20000),
      });
      const line = (await res.text()).trim();
      if (!res.ok || !line || line.length > 5000 || /^[<{]/.test(line)) throw Error();
      write(line.replace(/^(?:\[1\]|1\.)\s*/, ''));
    } catch {
      fail(
        'Could not format that DOI. Check the DOI and connection or enter the citation manually.',
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="tools">
      <h2>Literature matrix</h2>
      <label>
        Paper
        <select value={paper.id} onChange={(e) => pick(e.target.value)}>
          {docs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>
      </label>
      <details>
        <summary>Add reference</summary>
        <input
          placeholder="DOI or DOI link"
          value={doi}
          disabled={busy}
          onChange={(e) => type(e.target.value)}
        />
        <div className="row">
          <select
            aria-label="Citation style"
            disabled={busy}
            value={style}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="apa">APA</option>
            <option value="ieee">IEEE</option>
            <option value="harvard-cite-them-right">Harvard</option>
            <option value="nlm-citation-sequence">Vancouver (NLM)</option>
          </select>
          <button disabled={busy} onClick={lookup}>
            {busy ? 'Looking up…' : 'Look up DOI'}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <small>
          Check author names, punctuation and page numbers before saving. Lookup sends the DOI to
          doi.org.
        </small>
        <textarea
          value={citation}
          onChange={(e) => write(e.target.value)}
          rows={4}
          placeholder="Enter or verify a citation"
        />
        <button
          className="accent"
          disabled={!citation.trim() || busy}
          onClick={() => {
            const label =
              style === 'ieee'
                ? '[' + (refs.length + 1) + ']'
                : style === 'nlm-citation-sequence'
                  ? refs.length + 1 + '.'
                  : doi || citation.slice(0, 35);
            save([
              ...refs,
              { id: crypto.randomUUID(), label, citation, notes: '', addedAt: Date.now(), doi },
            ]);
            type('');
            write('');
            notify('Reference saved');
          }}
        >
          Save reference
        </button>
      </details>
      <small>
        {refs.length} references · Scroll across to compare evidence. These fields stay with this
        paper.
      </small>
      {refs.length > 0 && (
        <div className="matrix">
          <table>
            <thead>
              <tr>
                <th>Study</th>
                <th>Method</th>
                <th>Findings</th>
                <th>Research gap</th>
              </tr>
            </thead>
            <tbody>
              {refs.map((ref, i) => (
                <tr key={ref.id}>
                  <th>
                    {ref.label}
                    <details>
                      <summary>Citation</summary>
                      {ref.citation}
                    </details>
                  </th>
                  {(['method', 'finding', 'gap'] as const).map((key) => (
                    <td key={key}>
                      <textarea
                        aria-label={ref.label + ' ' + key}
                        rows={4}
                        value={ref[key] || ''}
                        onChange={(e) =>
                          save(refs.map((r, j) => (i === j ? { ...r, [key]: e.target.value } : r)))
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function PdfLibrary() {
  const [files, list] = useState<Pdf[]>([]),
    [id, open] = useState(''),
    [error, fail] = useState('');
  const current = files.find((f) => f.id === id);
  useEffect(() => {
    entries<string, Pdf>(store)
      .then((all) => list(all.filter(([k]) => k.startsWith('pdf:')).map(([, v]) => v)))
      .catch(() => fail('Cannot access this device’s PDF library.'));
  }, []);
  async function save(pdf: Pdf) {
    try {
      await set('pdf:' + pdf.id, pdf, store);
      list((all) => [pdf, ...all.filter((f) => f.id !== pdf.id)]);
      open(pdf.id);
      window.dispatchEvent(new Event('folio-change'));
    } catch {
      fail('Could not save PDF. Check available storage.');
    }
  }
  return (
    <section className="tools">
      {error && <p role="alert">{error}</p>}
      {current ? (
        <Reader key={id} pdf={current} save={save} close={() => open('')} />
      ) : (
        <>
          <h2>PDF library</h2>
          <label>
            Import a PDF on this device
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (file.size > 30 * 1024 * 1024) {
                  fail('Choose a PDF smaller than 30 MB.');
                  return;
                }
                fail('');
                await save({
                  id: crypto.randomUUID(),
                  name: file.name,
                  data: encode(new Uint8Array(await file.arrayBuffer())),
                  marks: [],
                });
              }}
            />
          </label>
          {files.map((f) => (
            <div className="row" key={f.id}>
              <button onClick={() => open(f.id)}>
                {f.name} · {f.marks.length} highlights
              </button>
              <button
                onClick={async () => {
                  if (confirm('Remove this PDF and its annotations?')) {
                    await del('pdf:' + f.id, store);
                    list(files.filter((p) => p !== f));
                    window.dispatchEvent(new Event('folio-change'));
                  }
                }}
              >
                Remove
              </button>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
function Reader({ pdf, close, save }: { pdf: Pdf; close: () => void; save: (p: Pdf) => void }) {
  const [page, go] = useState(1),
    [count, total] = useState(0),
    [content, read] = useState(''),
    [error, fail] = useState('');
  const [doc, load] = useState<import('pdfjs-dist').PDFDocumentProxy>();
  const [range, select] = useState<Mark>();
  const area = useRef<HTMLParagraphElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let disposed = false;
    let task: import('pdfjs-dist').PDFDocumentLoadingTask | undefined;
    import('pdfjs-dist')
      .then(async (lib) => {
        if (disposed) return;
        lib.GlobalWorkerOptions.workerSrc = worker;
        task = lib.getDocument({ data: decode(pdf.data), useSystemFonts: true });
        const document = await task.promise;
        if (!disposed) {
          load(document);
          total(document.numPages);
        }
      })
      .catch(() => {
        if (!disposed) fail('Cannot read this PDF. Check for password protection or file damage.');
      });
    return () => {
      disposed = true;
      void task?.destroy();
    };
  }, [pdf.data]);
  useEffect(() => {
    if (!doc) return;
    let disposed = false;
    let render: import('pdfjs-dist').RenderTask | undefined;
    read('');
    select(undefined);
    fail('');
    doc
      .getPage(page)
      .then(async (p) => {
        if (disposed || !canvas.current) return;
        const view = p.getViewport({ scale: 1 });
        const viewport = p.getViewport({
          scale: Math.min(2, 1450 / Math.max(view.width, view.height)),
        });
        const el = canvas.current;
        el.width = viewport.width;
        el.height = viewport.height;
        render = p.render({ canvas: el, viewport });
        const [text] = await Promise.all([p.getTextContent(), render.promise]);
        if (!disposed)
          read(text.items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : ' ') : '')).join(''));
      })
      .catch(() => {
        if (!disposed) fail('This page could not be displayed.');
      });
    return () => {
      disposed = true;
      render?.cancel();
    };
  }, [doc, page]);
  function capture() {
    const sel = window.getSelection();
    if (!sel?.rangeCount || sel.isCollapsed || !area.current) return;
    const r = sel.getRangeAt(0);
    if (!area.current.contains(r.commonAncestorContainer)) return;
    const before = r.cloneRange();
    before.selectNodeContents(area.current);
    before.setEnd(r.startContainer, r.startOffset);
    const start = before.toString().length,
      end = start + r.toString().length;
    select({ page, start, end, quote: content.slice(start, end), note: '' });
  }
  const marks = pdf.marks.filter((m) => m.page === page);
  const cuts = Array.from(
    new Set([0, content.length, ...marks.flatMap((m) => [m.start, m.end])]),
  ).sort((a, b) => a - b);
  return (
    <>
      <button onClick={close}>All PDFs</button>
      <h3>{pdf.name}</h3>
      <div className="row">
        <button disabled={page <= 1} onClick={() => go(page - 1)}>
          Previous
        </button>{' '}
        {page} / {count}
        <button disabled={page >= count} onClick={() => go(page + 1)}>
          Next
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <details open>
        <summary>Page image</summary>
        <canvas ref={canvas} />
      </details>
      <small>
        {content.trim()
          ? 'Select text in the reading view to highlight and annotate.'
          : 'No extractable text yet. Scanned pages need OCR.'}
      </small>
      <p
        className="source"
        dir="auto"
        ref={area}
        onPointerUp={capture}
        onTouchEnd={() => setTimeout(capture, 100)}
        onKeyUp={capture}
      >
        {cuts
          .slice(1)
          .map((end, i) =>
            marks.some((m) => m.start <= cuts[i] && m.end >= end) ? (
              <mark key={i}>{content.slice(cuts[i], end)}</mark>
            ) : (
              <span key={i}>{content.slice(cuts[i], end)}</span>
            ),
          )}
      </p>
      {range && (
        <>
          <input
            value={range.note}
            placeholder="Optional annotation"
            onChange={(e) => select({ ...range, note: e.target.value })}
          />
          <button
            onClick={() => {
              save({ ...pdf, marks: [...pdf.marks, range] });
              select(undefined);
            }}
          >
            Save highlight
          </button>
        </>
      )}
      {pdf.marks.map((m, i) => (
        <div className="annotation" key={i}>
          <button onClick={() => go(m.page)}>Page {m.page}</button> “{m.quote}” <p>{m.note}</p>
          <button onClick={() => save({ ...pdf, marks: pdf.marks.filter((x) => x !== m) })}>
            Remove highlight
          </button>
        </div>
      ))}
    </>
  );
}
