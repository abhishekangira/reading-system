import { useEffect, useRef, useState } from 'react';
import { useStore, type Displace } from '../lib/storeContext';
import { useBookFields } from '../lib/useBookFields';
import { BookFields } from '../components/BookFields';
import { slotName } from '../lib/slots';
import type { Slot } from '../lib/types';
import { searchBooks, type BookMatch } from '../lib/bookSearch';
import { go } from '../lib/router';
import { Cover } from '../components/ui';
import { SlotChooser } from '../components/flows';

export function AddBook({ slot: slotParam, mode: modeParam }: { slot?: string; mode?: string }) {
  const store = useStore();
  const f = useBookFields();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BookMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string>();
  const [picked, setPicked] = useState<BookMatch>();

  const freeSlot: Slot | undefined = !store.inSlot('primary') ? 'primary' : !store.inSlot('secondary') ? 'secondary' : undefined;
  const [slot, setSlot] = useState<Slot>(slotParam === 'secondary' || slotParam === 'primary' ? slotParam : freeSlot ?? 'primary');
  const [mode, setMode] = useState<'start' | 'queue'>(modeParam === 'start' || modeParam === 'queue' ? modeParam : store.inSlot(slot) ? 'queue' : 'start');
  const [displace, setDisplace] = useState<Displace>('up_next');
  const occupant = store.inSlot(slot);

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

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.valid) return;
    const book = store.addBook(f.toInput(), { mode, slot }, displace);
    go(mode === 'start' ? '#/' : `#/book/${book.id}`);
  };

  return (
    <div className="page add-book">
      <header className="page-head">
        <h1>Add a book</h1>
      </header>

      <section className="search">
        <label className="field">
          <span>Find it by title, author or ISBN</span>
          <input id="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. The Remains of the Day" autoFocus />
        </label>
        {searching && <p className="muted small">Searching…</p>}
        {searchError && !searching && <p className="muted small">{searchError}</p>}
        {results.length > 0 && (
          <ul className="results">
            {results.map((r) => (
              <li key={r.sourceRef}>
                <button
                  type="button"
                  className={`result ${picked?.sourceRef === r.sourceRef ? 'on' : ''}`}
                  onClick={() => {
                    f.fill(r);
                    setPicked(r);
                  }}
                >
                  <Cover book={{ title: r.title, author: r.author, coverUrl: r.coverUrl }} size="sm" />
                  <span className="row-text">
                    <span className="row-title">{r.title}</span>
                    <span className="muted small">
                      {[r.author, r.year, r.pages ? `${r.pages} pages` : ''].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form className="add-form" onSubmit={submit}>
        <h2 className="h-small">Details</h2>
        <BookFields f={f} />

        <h2 className="h-small">Where does it go?</h2>
        <SlotChooser value={slot} onChange={setSlot} legend="add-slot" />
        <fieldset className="choice">
          <label className="radio">
            <input type="radio" name="mode" checked={mode === 'start'} onChange={() => setMode('start')} />
            <span>Start reading it now</span>
          </label>
          <label className="radio">
            <input type="radio" name="mode" checked={mode === 'queue'} onChange={() => setMode('queue')} />
            <span>Add to the {slotName(slot).toLowerCase()} queue for later</span>
          </label>
        </fieldset>
        {mode === 'start' && occupant && (
          <fieldset className="choice">
            <legend>{occupant.title} is in this slot. Where should it go?</legend>
            <label className="radio">
              <input type="radio" name="add-displace" checked={displace === 'up_next'} onChange={() => setDisplace('up_next')} />
              <span>Back to the top of the queue</span>
            </label>
            <label className="radio">
              <input type="radio" name="add-displace" checked={displace === 'paused'} onChange={() => setDisplace('paused')} />
              <span>Paused, to pick up later</span>
            </label>
          </fieldset>
        )}
        <div className="form-actions">
          <a className="btn ghost" href="#/">
            Cancel
          </a>
          <button className="btn primary" disabled={!f.valid}>
            {mode === 'start' ? 'Add and start' : 'Add to queue'}
          </button>
        </div>
      </form>
    </div>
  );
}
