import { readBank, writeBank } from '../lib/wordChoices';
import { useEffect, useState, useRef } from 'react';
import { get, set } from 'idb-keyval';
import type { SupabaseClient } from '@supabase/supabase-js';
import { pack, download, seal, unseal, replaceLibrary, store, type Archive } from '../lib/storage';
import { device, native, pulse } from '../lib/device';

export function preferences() {
  const root = document.documentElement;
  const theme = localStorage.getItem('folio_theme') || 'system';
  root.dataset.theme =
    theme === 'system'
      ? matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : theme;
  root.dataset.font = localStorage.getItem('folio_font') || 'book';
  root.style.setProperty('--leading', localStorage.getItem('folio_spacing') || '1.72');
}
function Choice({ name, label, items }: { name: string; label: string; items: string[][] }) {
  const key = 'folio_' + name;
  return (
    <label>
      {label}
      <select
        defaultValue={localStorage.getItem(key) || items[0][0]}
        onChange={(e) => {
          localStorage.setItem(key, e.target.value);
          preferences();
          pulse();
        }}
      >
        {items.map(([value, title]) => (
          <option key={value} value={value}>
            {title}
          </option>
        ))}
      </select>
    </label>
  );
}
function DeviceLock() {
  const [enabled, change] = useState(false),
    [status, msg] = useState('');
  useEffect(() => {
    device
      .status()
      .then((s) => change(s.enabled))
      .catch(() => msg('Device lock unavailable.'));
  }, []);
  return (
    <>
      <button
        onClick={async () => {
          try {
            await device.lock({ enabled: !enabled });
            change(!enabled);
            msg('Device lock updated.');
          } catch {
            msg('No compatible biometrics enrolled or authentication cancelled.');
          }
        }}
      >
        {enabled ? 'Disable' : 'Enable'} biometric lock
      </button>
      {status}
    </>
  );
}
const cloudUrl = import.meta.env.VITE_SUPABASE_URL || '',
  cloudKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
export function Profile({
  state,
  configure,
  exit,
}: {
  state: Archive;
  configure: () => void;
  exit: () => void;
}) {
  const [pass, password] = useState(''),
    [message, say] = useState(''),
    [busy, wait] = useState(false);
  const [automatic, enable] = useState(false),
    [cloud, remote] = useState(false);
  const [email, address] = useState(''),
    [secret, credential] = useState('');
  const [client, connect] = useState<SupabaseClient>();
  const [rows, refresh] = useState<{ id: string; created_at: string }[]>([]);
  const [tick, bump] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const running = useRef(false);
  const [saved, timestamp] = useState('');
  useEffect(() => {
    const change = () => bump((n) => n + 1);
    window.addEventListener('folio-change', change);
    window.addEventListener('online', change);
    get<{ time: number }>('auto', store)
      .then((v) => {
        if (v) timestamp(new Date(v.time).toLocaleString());
      })
      .catch(() => say('Local backups unavailable.'));
    return () => {
      window.removeEventListener('folio-change', change);
      window.removeEventListener('online', change);
    };
  }, []);
  useEffect(
    () => () => {
      if (client) void client.auth.stopAutoRefresh();
    },
    [client],
  );
  async function run(fn: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    wait(true);
    say('');
    try {
      await fn();
    } catch (e) {
      say(
        e instanceof Error
          ? e.message
          : 'Could not finish. Check the connection and storage space.',
      );
    } finally {
      running.current = false;
      wait(false);
    }
  }
  async function list(c: SupabaseClient) {
    const { data, error } = await c
      .from('folio_snapshots')
      .select('id,created_at')
      .order('created_at', { ascending: false })
      .limit(12);
    if (error) throw Error(error.message);
    refresh(data || []);
  }
  async function backup(destination: 'file' | 'local' | 'remote') {
    const encrypted = await seal(
      await pack({
        ...stateRef.current,
        wordBank: readBank(),
        voice: JSON.parse(localStorage.getItem('folio_voice') || '[]'),
        terms: localStorage.getItem('folio_terms') || '',
      }),
      pass,
    );
    if (destination === 'file') {
      await download(
        new Blob([encrypted], { type: 'application/octet-stream' }),
        'Folio-' + new Date().toISOString().slice(0, 10) + '.folio',
      );
      say('Encrypted export prepared.');
      return;
    }
    const time = Date.now();
    await set('auto', { time, encrypted }, store);
    timestamp(new Date(time).toLocaleString());
    if (destination === 'remote' && client) {
      const { error } = await client.from('folio_snapshots').insert({ payload: encrypted });
      if (error) throw Error('Local copy saved. Cloud upload failed. ' + error.message);
      await list(client);
      say('Encrypted copy synced.');
      return;
    }
    say('Encrypted copy saved on this device.');
  }
  useEffect(() => {
    if (!automatic) return;
    const timer = setTimeout(() => {
      if (running.current) {
        bump((n) => n + 1);
        return;
      }
      void run(() => backup(cloud && client ? 'remote' : 'local'));
    }, 5000);
    return () => clearTimeout(timer);
  }, [state.docs, state.trash, state.projects, tick, automatic, cloud, client]);
  const restore = async (raw: string) => replaceLibrary(stateRef.current, await unseal(raw, pass));
  return (
    <section className="tools profile">
      <h2>Reading & writing</h2>
      <div className="pair">
        <Choice
          label="Appearance"
          name="theme"
          items={[
            ['system', 'System'],
            ['light', 'Light'],
            ['dark', 'Dark'],
          ]}
        />
        <Choice
          label="Typeface"
          name="font"
          items={[
            ['book', 'Newsreader'],
            ['sans', 'DM Sans'],
            ['classic', 'Georgia'],
          ]}
        />
        <Choice
          label="Line spacing"
          name="spacing"
          items={[
            ['1.72', 'Comfortable'],
            ['1.4', 'Compact'],
            ['2', 'Double'],
          ]}
        />
        <Choice
          label="Touch feedback"
          name="haptics"
          items={[
            ['on', 'On'],
            ['off', 'Off'],
          ]}
        />
      </div>
      <div className="row">
        <button onClick={configure}>AI settings</button>
        {native && <DeviceLock />}
        <button
          onClick={() => {
            if (confirm('Forget all saved style examples?')) {
              localStorage.removeItem('folio_voice');
              bump((n) => n + 1);
              say('Style examples cleared.');
            }
          }}
        >
          Clear style examples
        </button>
        <button onClick={exit}>Sign out</button>
      </div>
      <hr />
      <details className="word-bank">
        <summary>Saved word choices · {readBank().length}</summary>
        {!readBank().length && (
          <p>Tap a word in Polish on your phone and save a replacement to see it here.</p>
        )}
        {readBank().map(([word, choices]) => (
          <div key={word}>
            <strong dir="auto">{word}</strong>
            <div className="row">
              {choices.map((c) => (
                <button
                  key={c}
                  aria-label={'Remove ' + c + ' for ' + word}
                  onClick={() =>
                    writeBank(
                      word,
                      choices.filter((item) => item !== c),
                    )
                  }
                >
                  {c} ×
                </button>
              ))}
            </div>
          </div>
        ))}
      </details>
      <h2>Backups & sync</h2>
      <p>
        Back up papers, projects, notes, tasks, references, versions, trash, saved words, style
        examples and PDFs. Provider keys stay out of exports. Keep your passphrase safe. It cannot
        be recovered.
      </p>
      <label>
        Backup passphrase
        <input
          type="password"
          autoComplete="new-password"
          placeholder="At least 12 characters"
          value={pass}
          disabled={automatic || busy}
          onChange={(e) => password(e.target.value)}
        />
      </label>
      <div className="row">
        <button
          className="accent"
          disabled={busy || pass.length < 12}
          onClick={() => run(() => backup('file'))}
        >
          Export encrypted file
        </button>
        <label>
          Restore file
          <input
            disabled={busy || pass.length < 12}
            type="file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void run(async () => restore(await f.text()));
            }}
          />
        </label>
      </div>
      <label className="tick">
        <input
          type="checkbox"
          checked={automatic}
          disabled={pass.length < 12 || busy}
          onChange={(e) => enable(e.target.checked)}
        />
        Auto-backup changes while Folio is open this session
      </label>
      {saved && (
        <button
          disabled={busy || pass.length < 12}
          onClick={() => run(async () => restore((await get('auto', store)).encrypted))}
        >
          Restore local backup · {saved}
        </button>
      )}
      <button
        disabled={busy}
        onClick={() =>
          run(async () => {
            const old = await get('recovery', store);
            if (!old) {
              say('No previous restore to undo.');
              return;
            }
            await replaceLibrary(stateRef.current, old);
          })
        }
      >
        Undo last restore
      </button>
      <details>
        <summary>Encrypted cloud sync</summary>
        {!cloudUrl || !cloudKey ? (
          <p>
            Cloud sync is off. Connect a dedicated Supabase project in the build configuration to
            use it. You can transfer encrypted files between devices now.
          </p>
        ) : !client ? (
          <>
            <p>
              Use your separate sync account. Signing in lists backup dates without uploading a
              paper.
            </p>
            <input
              type="email"
              placeholder="Sync account email"
              value={email}
              onChange={(e) => address(e.target.value)}
            />
            <input
              type="password"
              placeholder="Sync account password"
              value={secret}
              onChange={(e) => credential(e.target.value)}
            />
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const { createClient } = await import('@supabase/supabase-js');
                  const c = createClient(cloudUrl, cloudKey, {
                    auth: { persistSession: false, detectSessionInUrl: false },
                  });
                  const { error } = await c.auth.signInWithPassword({ email, password: secret });
                  if (error) throw error;
                  credential('');
                  connect(c);
                  await list(c);
                })
              }
            >
              Connect
            </button>
          </>
        ) : (
          <>
            <p>
              Backups are separate encrypted copies. Refresh and restore a copy on the other device.
              Downloads never overwrite your work automatically.
            </p>
            <button disabled={busy || pass.length < 12} onClick={() => run(() => backup('remote'))}>
              Upload encrypted copy
            </button>
            <label className="tick">
              <input
                type="checkbox"
                checked={cloud}
                disabled={!automatic}
                onChange={(e) => remote(e.target.checked)}
              />
              Also upload automatic backups
            </label>
            <button onClick={() => run(() => list(client))}>Refresh devices</button>
            {rows.map((r) => (
              <button
                key={r.id}
                disabled={busy || pass.length < 12}
                onClick={() =>
                  run(async () => {
                    const { data, error } = await client
                      .from('folio_snapshots')
                      .select('payload')
                      .eq('id', r.id)
                      .single();
                    if (error) throw error;
                    await restore(data.payload);
                  })
                }
              >
                Restore · {new Date(r.created_at).toLocaleString()}
              </button>
            ))}
            <button
              onClick={() => {
                remote(false);
                void client.auth.signOut({ scope: 'local' });
                connect(undefined);
                refresh([]);
              }}
            >
              Disconnect
            </button>
          </>
        )}
      </details>
      <p role="status">{busy ? 'Working…' : message}</p>
    </section>
  );
}
