import { useRef, useState } from 'react';
import { useStore } from '../lib/storeContext';
import { exportCsv, exportJson, readImportFile } from '../lib/exporter';
import { supabase } from '../lib/storage';
import type { LibraryData } from '../lib/types';

export function Settings({ storage, email }: { storage: 'local' | 'supabase'; email?: string }) {
  const store = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<LibraryData>();
  const [msg, setMsg] = useState<string>();
  const { books, sessions, questions } = store.data;

  return (
    <div className="page settings">
      <header className="page-head">
        <h1>Your data</h1>
      </header>

      <section className="panel">
        <h2 className="h-small">Where it lives</h2>
        {storage === 'supabase' ? (
          <p>
            Synced to your private account{email ? ` (${email})` : ''}. Only you can read it.
          </p>
        ) : (
          <p>
            Saved in this browser only. Export a backup now and then, or connect Supabase to sync between phone and desktop (see the README).
          </p>
        )}
        <p className="muted small tabular">
          {books.length} books · {sessions.length} sessions · {questions.length} questions
        </p>
        {supabase && (
          <button className="btn ghost small" onClick={() => supabase!.auth.signOut()}>
            Sign out
          </button>
        )}
      </section>

      <section className="panel">
        <h2 className="h-small">Export</h2>
        <p className="muted small">JSON is a full backup you can import again. CSV gives one spreadsheet each for books, sessions and questions.</p>
        <div className="row gap-s wrap">
          <button className="btn" onClick={() => exportJson(store.data)}>
            Download JSON
          </button>
          <button className="btn" onClick={() => exportCsv(store.data)}>
            Download CSV
          </button>
        </div>
      </section>

      <section className="panel">
        <h2 className="h-small">Import a backup</h2>
        <p className="muted small">Replaces everything here with the contents of a Reading Room JSON export.</p>
        <input
          ref={fileRef}
          id="import-file"
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              setPending(await readImportFile(file));
              setMsg(undefined);
            } catch (err) {
              setMsg((err as Error).message);
            }
          }}
        />
        {pending ? (
          <div className="row gap-s wrap center">
            <span>
              Replace your library with {pending.books.length} books and {pending.sessions.length} sessions?
            </span>
            <button
              className="btn danger small"
              onClick={async () => {
                try {
                  await store.importAll(pending);
                  setMsg('Imported.');
                } catch (err) {
                  setMsg(`Import failed: ${(err as Error).message}`);
                }
                setPending(undefined);
              }}
            >
              Replace
            </button>
            <button className="btn ghost small" onClick={() => setPending(undefined)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>
            Choose file
          </button>
        )}
        {msg && <p className="small">{msg}</p>}
      </section>
    </div>
  );
}
