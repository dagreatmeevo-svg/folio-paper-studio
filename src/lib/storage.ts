import { readBank } from './wordChoices';
import { native, device } from './device';
import { createStore, get, set, update, entries, setMany, del } from 'idb-keyval';
import { z } from 'zod';
import type { PaperDoc } from '../types';
export const store = createStore('folio-research', 'files');
const str = z.string(),
  num = z.number(),
  id = str.min(1);
const ref = z.object({
  id,
  label: str,
  citation: str,
  notes: str,
  addedAt: num,
  doi: str.optional(),
  method: str.optional(),
  finding: str.optional(),
  gap: str.optional(),
});
const paper = z.object({
  id,
  title: str,
  content: str,
  updatedAt: num,
  projectId: str.optional(),
  starred: z.boolean().optional(),
  notes: str.optional(),
  goal: num.optional(),
  tasks: z.array(z.object({ id, title: str, due: str, done: z.boolean() })).optional(),
  memory: z
    .object({
      projectName: str,
      objective: str,
      citationStyle: str,
      writingRules: str,
      references: z.array(ref),
    })
    .optional(),
});
const schema = z.object({
  active: str.optional(),
  version: z.literal(2),
  docs: z.array(paper).min(1),
  projects: z.array(z.object({ id, name: str, order: z.array(str).optional() })),
  trash: z.array(paper),
  terms: str,
  voice: z.array(str),
  wordBank: z.array(z.tuple([str, z.array(str)])).optional(),
});
export type Archive = z.infer<typeof schema>;
export type Snapshot = { time: number; label: string; content: string; title: string };
export const versions = (id: string) =>
  get<Snapshot[]>('versions:' + id, store).then((v) => v || []);
export function snapshot(d: PaperDoc, label: string) {
  return update<Snapshot[]>(
    'versions:' + d.id,
    (old = []) => {
      if (old[0]?.content === d.content && old[0]?.title === d.title) return old;
      return [{ content: d.content, title: d.title, label, time: Date.now() }, ...old].slice(0, 24);
    },
    store,
  ).then(() => {
    window.dispatchEvent(new Event('folio-change'));
  });
}
export type Mark = { page: number; quote: string; note: string; start: number; end: number };
export type Pdf = { id: string; name: string; data: string; marks: Mark[] };
export function encode(bytes: Uint8Array) {
  let value = '';
  for (let i = 0; i < bytes.length; i += 16384)
    value += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(value);
}
export const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
async function derive(pass: string, salt: string) {
  const seed = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pass),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: decode(salt), iterations: 600000 },
    seed,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function seal(data: unknown, pass: string) {
  if (pass.length < 12) throw Error('Use at least 12 characters for the backup passphrase.');
  const iv = random(12),
    salt = encode(random(16));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await derive(pass, salt),
    new TextEncoder().encode(JSON.stringify(data)),
  );
  return JSON.stringify({
    format: 'folio-2',
    salt,
    iv: encode(iv),
    body: encode(new Uint8Array(cipher)),
  });
}
export async function unseal(data: string, pass: string) {
  try {
    const { format, salt, iv, body } = JSON.parse(data);
    if (format !== 'folio-2') throw Error();
    const bytes = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: decode(iv) },
      await derive(pass, salt),
      decode(body),
    );
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw Error('Cannot open file. Check the passphrase and file version.');
  }
}
export async function pack(state: Archive) {
  const extras = (await entries<string, unknown>(store)).filter(
    ([k]) => k.startsWith('pdf:') || k.startsWith('versions:'),
  );
  return { ...schema.parse(state), extras };
}
export async function restore(data: unknown) {
  const extra = z.union([
    z.tuple([
      str.startsWith('versions:'),
      z.array(z.object({ time: num, title: str, label: str, content: str })),
    ]),
    z.tuple([
      str.startsWith('pdf:'),
      z.object({
        id,
        name: str,
        data: str,
        marks: z.array(z.object({ page: num, quote: str, note: str, start: num, end: num })),
      }),
    ]),
  ]);
  const { extras, ...parsed } = schema.extend({ extras: z.array(extra) }).parse(data);
  const ids = [...parsed.docs, ...parsed.trash].map((d) => d.id);
  if (new Set(ids).size !== ids.length) throw Error('Duplicate paper IDs in this backup.');
  if (
    !confirm(
      'Restore ' +
        parsed.docs.length +
        ' papers and ' +
        parsed.projects.length +
        ' projects? This replaces the current library. A pre-restore copy will stay on this device.',
    )
  )
    return;
  return { extras, parsed };
}
export async function replaceLibrary(state: Archive, data: unknown) {
  const incoming = await restore(data);
  if (!incoming) return;
  const old = await pack(state);
  await set('recovery', old, store);
  const write = (v: Archive) => {
    for (const [k, value] of Object.entries({
      folio_docs_v4: v.docs,
      folio_projects: v.projects,
      folio_trash: v.trash,
      folio_voice: v.voice,
      folio_word_bank: v.wordBank ?? [],
    }))
      localStorage.setItem(k, JSON.stringify(value));
    localStorage.setItem('folio_terms', v.terms);
    localStorage.setItem('folio_last', v.active || v.docs[0].id);
  };
  try {
    write(incoming.parsed);
    await setMany(incoming.extras, store);
    for (const [k] of old.extras)
      if (!incoming.extras.some(([key]) => key === k)) await del(k, store);
  } catch (e) {
    write(old);
    await setMany(old.extras, store);
    throw e;
  }
  location.reload();
}
export async function download(blob: Blob, name: string) {
  if (native) {
    await device.saveFile({
      name,
      mime: blob.type,
      data: encode(new Uint8Array(await blob.arrayBuffer())),
    });
    return;
  }
  const url = URL.createObjectURL(blob),
    link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const archive = (
  docs: PaperDoc[],
  projects: Archive['projects'],
  trash: PaperDoc[],
): Archive => ({
  active: localStorage.getItem('folio_last') || docs[0].id,
  version: 2,
  docs,
  projects,
  trash,
  terms: localStorage.getItem('folio_terms') || '',
  wordBank: readBank(),
  voice: JSON.parse(localStorage.getItem('folio_voice') || '[]'),
});
