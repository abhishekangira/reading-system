import { useEffect, useRef, useState } from 'react';
import { searchBooks, type BookMatch } from '../lib/bookSearch';
import { Cover } from './ui';

/** Search Open Library / Google Books and pick a match. Used by "Add a book" and "Edit details". */
export function BookSearch({
  onPick,
  label = 'Find it by title, author or ISBN',
  initialQuery = '',
  autoFocus = false,
}: {
  onPick(match: BookMatch): void;
  label?: string;
  initialQuery?: string;
  autoFocus?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<BookMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string>();
  const [picked, setPicked] = useState<string>();
  const abort = useRef<AbortController>();

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      setSearchError(undefined);
      return;
    }
    const t = setTimeout(() => {
      abort.current?.abort();
      const ctrl = new AbortController();
      abort.current = ctrl;
      setSearching(true);
      searchBooks(q, ctrl.signal)
        .then((r) => {
          setResults(r);
          setSearchError(r.length ? undefined : 'No matches. You can fill in the details yourself below.');
        })
        .catch((e: Error) => e.name !== 'AbortError' && setSearchError('Book search is unreachable right now. You can fill in the details yourself below.'))
        .finally(() => !ctrl.signal.aborted && setSearching(false));
    }, 400);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => () => abort.current?.abort(), []);

  return (
    <section className="search">
      <label className="field">
        <span>{label}</span>
        <input id="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. The Remains of the Day" autoFocus={autoFocus} />
      </label>
      {searching && <p className="muted small">Searching…</p>}
      {searchError && !searching && <p className="muted small">{searchError}</p>}
      {results.length > 0 && (
        <ul className="results">
          {results.map((r) => (
            <li key={r.sourceRef}>
              <button
                type="button"
                className={`result ${picked === r.sourceRef ? 'on' : ''}`}
                onClick={() => {
                  setPicked(r.sourceRef);
                  onPick(r);
                }}
              >
                <Cover book={{ title: r.title, author: r.author, coverUrl: r.coverUrl }} size="sm" />
                <span className="row-text">
                  <span className="row-title">{r.title}</span>
                  <span className="muted small">{[r.author, r.year, r.pages ? `${r.pages} pages` : ''].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
