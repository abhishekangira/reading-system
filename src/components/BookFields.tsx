import type { BookFormat, EbookUnit } from '../lib/types';
import type { BookFieldsState } from '../lib/useBookFields';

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
