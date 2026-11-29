import { useEffect, useRef, useState } from 'react';
import { useStore, type NewBookInput, type Displace } from '../lib/store';
import type { Book, BookFormat, EbookUnit, Slot } from '../lib/types';
import { searchBooks, type BookMatch } from '../lib/bookSearch';
import { go } from '../lib/router';
import { Cover, num } from '../components/ui';
import { SlotChooser, slotName } from '../components/flows';

/** Form state shared by "Add book" and "Edit details". */
export function useBookFields(initial?: Partial<Book>) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [author, setAuthor] = useState(initial?.author ?? '');
  const [format, setFormat] = useState<BookFormat>(initial?.format ?? 'paper');
  const [pages, setPages] = useState(initial?.totalPages?.toString() ?? '');
  const [chapters, setChapters] = useState(initial?.totalChapters?.toString() ?? '');
  const [ebookUnit, setEbookUnit] = useState<EbookUnit>(initial?.ebookUnit ?? 'percent');
  const [locations, setLocations] = useState(initial?.totalLocations?.toString() ?? '');
  const [coverUrl, setCoverUrl] = useState(initial?.coverUrl ?? '');
  const [meta, setMeta] = useState<{ publishedYear?: number; isbn?: string; sourceRef?: string }>({
    publishedYear: initial?.publishedYear,
    isbn: initial?.isbn,
    sourceRef: initial?.sourceRef,
  });

  const fill = (m: BookMatch) => {
    setTitle(m.title);
    setAuthor(m.author);
    if (m.pages) setPages(String(m.pages));
    setCoverUrl(m.coverUrl ?? '');
    setMeta({ publishedYear: m.year, isbn: m.isbn, sourceRef: m.sourceRef });
  };

  const toInput = (): NewBookInput => ({
    title: title.trim(),
    author: author.trim(),
    format,
    totalPages: num(pages),
    totalChapters: num(chapters),
    ebookUnit: format === 'ebook' ? ebookUnit : undefined,
    totalLocations: format === 'ebook' && ebookUnit === 'location' ? num(locations) : undefined,
    coverUrl: coverUrl.trim() || undefined,
    ...meta,
  });

  const valid = title.trim().length > 0;
  return { title, setTitle, author, setAuthor, format, setFormat, pages, setPages, chapters, setChapters, ebookUnit, setEbookUnit, locations, setLocations, coverUrl, setCoverUrl, fill, toInput, valid };
}

export type BookFieldsState = ReturnType<typeof useBookFields>;

export function BookFields({ f }: { f: BookFieldsState }) {
  return (
    <div className="book-fields">
      <label className="field">
        <span>Title</span>
        <input id="bf-title" value={f.title} onChange={(e) => f.setTitle(e.target.value)} required />
      </label>
      <label className="field">
        <span>Author</span>
        <input id="bf-author" value={f.author} onChange={(e) => f.setAuthor(e.target.value)} />
      </label>
      <fieldset className="segmented two" aria-label="Format">
        {(['paper', 'ebook'] as BookFormat[]).map((v) => (
          <label key={v} className={f.format === v ? 'on' : ''}>
            <input type="radio" name="bf-format" checked={f.format === v} onChange={() => f.setFormat(v)} />
            <span className="seg-title">{v === 'paper' ? 'Paper' : 'Ebook'}</span>
            <span className="seg-sub">{v === 'paper' ? 'Track by page or chapter' : 'Track by % or location'}</span>
          </label>
        ))}
      </fieldset>
      {f.format === 'paper' ? (
        <div className="row gap-s">
          <label className="field grow">
            <span>Pages</span>
            <input id="bf-pages" type="number" inputMode="numeric" min={1} value={f.pages} onChange={(e) => f.setPages(e.target.value)} />
          </label>
          <label className="field grow">
            <span>
              Chapters <em className="opt">optional</em>
            </span>
            <input id="bf-chapters" type="number" inputMode="numeric" min={1} value={f.chapters} onChange={(e) => f.setChapters(e.target.value)} />
          </label>
        </div>
      ) : (
        <div className="row gap-s wrap">
          <label className="field grow">
            <span>Your reader shows</span>
            <select id="bf-unit" value={f.ebookUnit} onChange={(e) => f.setEbookUnit(e.target.value as EbookUnit)}>
              <option value="percent">Percent</option>
              <option value="location">Location numbers</option>
            </select>
          </label>
          {f.ebookUnit === 'location' && (
            <label className="field grow">
              <span>Total locations</span>
              <input id="bf-locations" type="number" inputMode="numeric" min={1} value={f.locations} onChange={(e) => f.setLocations(e.target.value)} />
            </label>
          )}
        </div>
      )}
      <details className="more">
        <summary className="small">Cover image link</summary>
        <label className="field">
          <span className="muted small">Filled in automatically when you pick a search result.</span>
          <input id="bf-cover" type="url" value={f.coverUrl} onChange={(e) => f.setCoverUrl(e.target.value)} placeholder="https://…" />
        </label>
      </details>
    </div>
  );
}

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
