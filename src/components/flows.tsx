import { useMemo, useState, type ReactNode } from 'react';
import { useStore, type Displace } from '../lib/storeContext';
import { FlowsContext, type Flows } from './flowsContext';
import { slotName } from '../lib/slots';
import { num } from '../lib/num';
import type { Book, Position, Session, Slot } from '../lib/types';
import { progressOf, percentText, positionLabel } from '../lib/progress';
import { Cover, Progress, Sheet } from './ui';
import { haptic } from '../lib/gestures';
import { fullDate } from '../lib/dates';

/** On phones, skip autofocus so the keyboard doesn't cover the quick buttons. */
const coarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;


type Open =
  | { kind: 'log'; bookId: string }
  | { kind: 'editSession'; bookId: string; sessionId: string }
  | { kind: 'reachedEnd'; bookId: string }
  | { kind: 'next'; slot: Slot; finishedTitle: string }
  | { kind: 'start'; bookId: string; slot?: Slot }
  | null;

export function FlowsProvider({ children }: { children: ReactNode }) {
  const store = useStore();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  const doFinish = (bookId: string) => {
    const b = store.bookById(bookId);
    if (!b) return;
    const slot = b.slot;
    store.finish(bookId);
    if (slot) setOpen({ kind: 'next', slot, finishedTitle: b.title });
    else close();
  };

  const flows = useMemo<Flows>(
    () => ({
      logSession: (bookId) => setOpen({ kind: 'log', bookId }),
      editSession: (s) => setOpen({ kind: 'editSession', bookId: s.bookId, sessionId: s.id }),
      finish: (bookId) => doFinish(bookId),
      start: (bookId, slot) => setOpen({ kind: 'start', bookId, slot }),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store],
  );

  const book = open && 'bookId' in open ? store.bookById(open.bookId) : undefined;

  return (
    <FlowsContext.Provider value={flows}>
      {children}
      {open?.kind === 'log' && book && (
        <LogSessionSheet
          book={book}
          onClose={close}
          onSaved={(progress) => (progress >= 1 && book.status === 'reading' ? setOpen({ kind: 'reachedEnd', bookId: book.id }) : close())}
        />
      )}
      {open?.kind === 'editSession' && book && (
        <LogSessionSheet book={book} session={store.data.sessions.find((x) => x.id === open.sessionId)} onClose={close} onSaved={close} />
      )}
      {open?.kind === 'reachedEnd' && book && (
        <Sheet
          open
          onClose={close}
          title="You reached the end"
          footer={
            <>
              <button className="btn ghost" onClick={close}>
                Not yet
              </button>
              <button className="btn primary" onClick={() => doFinish(book.id)}>
                Mark finished
              </button>
            </>
          }
        >
          <p className="lede">Is {book.title} finished?</p>
        </Sheet>
      )}
      {open?.kind === 'next' && <NextUpSheet slot={open.slot} finishedTitle={open.finishedTitle} onClose={close} />}
      {open?.kind === 'start' && book && <StartSheet book={book} initialSlot={open.slot} onClose={close} />}
    </FlowsContext.Provider>
  );
}

function LogSessionSheet({ book, session, onClose, onSaved }: { book: Book; session?: Session; onClose: () => void; onSaved: (progress: number) => void }) {
  const store = useStore();
  const editing = session != null;
  const p = session?.position ?? book.position;
  const lastChapter = () => {
    if (p.chapter != null) return String(p.chapter);
    // Fall back to the chapter of the most recent session that recorded one.
    const last = store.data.sessions
      .filter((s) => s.bookId === book.id && s.position.chapter != null)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    return last?.position.chapter?.toString() ?? '';
  };
  const [page, setPage] = useState(p.page?.toString() ?? '');
  const [chapter, setChapter] = useState(lastChapter);
  const [chapterFrom, setChapterFrom] = useState(p.chapterFrom?.toString() ?? '');
  const [percent, setPercent] = useState(p.percent?.toString() ?? '');
  const [location, setLocation] = useState(p.location?.toString() ?? '');
  const [recap, setRecap] = useState(session?.recap ?? '');
  const [stayed, setStayed] = useState(session?.stayed ?? '');
  const [questions, setQuestions] = useState('');
  const [showChapter, setShowChapter] = useState(book.totalChapters != null || p.chapter != null || !book.totalPages);
  const [showRange, setShowRange] = useState(p.chapterFrom != null);

  const ch = num(chapter);
  const from = showRange && num(chapterFrom) != null && ch != null && num(chapterFrom)! < ch ? num(chapterFrom) : undefined;
  const chapters = { chapter: ch, chapterFrom: from, ...(book.format === 'ebook' ? { page: num(page) } : {}) };
  const position: Position =
    book.format === 'paper'
      ? { page: num(page), ...chapters }
      : book.ebookUnit === 'location'
        ? { location: num(location), ...chapters }
        : { percent: num(percent) != null ? Math.min(100, num(percent)!) : undefined, ...chapters };
  const progress = progressOf(book, position);
  // A chapter alone can't give progress on an ebook, so only the main unit counts here.
  const hasPosition = book.format === 'paper' ? position.page != null || position.chapter != null : (book.ebookUnit === 'location' ? position.location : position.percent) != null;
  const typed = editing ? recap !== (session.recap ?? '') || stayed !== (session.stayed ?? '') : [recap, stayed, questions].some((v) => v.trim());
  const posKey = JSON.stringify(position);
  const [initialPos] = useState(posKey);
  const moved = posKey !== initialPos;

  const chapterInput = (id: string, label: string, value: string, set: (v: string) => void) => (
    <label className="field grow">
      <span>{label}</span>
      <input id={id} inputMode="numeric" type="number" min={0} max={book.totalChapters} value={value} onChange={(e) => set(e.target.value)} />
    </label>
  );
  const chapterField = !showChapter ? (
    <button type="button" className="link-btn align-end" onClick={() => setShowChapter(true)}>
      + chapter
    </button>
  ) : showRange ? (
    <>
      {chapterInput('log-chapter-from', 'From ch.', chapterFrom, setChapterFrom)}
      {chapterInput('log-chapter', `To ch.${book.totalChapters ? ` (of ${book.totalChapters})` : ''}`, chapter, setChapter)}
    </>
  ) : (
    <>
      {chapterInput('log-chapter', `Chapter${book.totalChapters ? ` (of ${book.totalChapters})` : ''}`, chapter, setChapter)}
      <button
        type="button"
        className="link-btn align-end"
        onClick={() => {
          setShowRange(true);
          // Starting a range: the chapter you were on becomes "from", ready for you to type where you got to.
          if (!editing && chapter) setChapterFrom(chapter);
        }}
      >
        + several
      </button>
    </>
  );

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const pos = hasPosition ? position : { ...p, ...chapters };
    if (editing) store.updateSession(session.id, { position: pos, recap, stayed });
    else store.logSession(book.id, { position: pos, recap, stayed, questions: questions.split('\n') });
    haptic(12);
    onSaved(progressOf(book, pos));
  };

  return (
    <Sheet open onClose={onClose} title={editing ? 'Edit session' : 'Log session'} keepOpenOnOutsideTap unsaved={typed || moved}>
      <form className="log-form" onSubmit={save} id="log-form">
        <div className="log-book">
          <Cover book={book} size="sm" />
          <div>
            <p className="log-title">{book.title}</p>
            <p className="muted small">{editing ? `Logged ${fullDate(session.date)}` : `Last saved at ${positionLabel(book)}`}</p>
          </div>
        </div>

        <fieldset className="pos-fields">
          <legend>{editing ? 'Where you got to' : 'Where are you now?'}</legend>
          {book.format === 'paper' ? (
            <div className="row">
              <label className="field grow">
                <span>Page{book.totalPages ? ` (of ${book.totalPages})` : ''}</span>
                <input id="log-page" inputMode="numeric" type="number" min={0} max={book.totalPages} value={page} onChange={(e) => setPage(e.target.value)} autoFocus={!coarsePointer} />
              </label>
              {chapterField}
            </div>
          ) : book.ebookUnit === 'location' ? (
            <label className="field">
              <span>Location{book.totalLocations ? ` (of ${book.totalLocations})` : ''}</span>
              <input id="log-location" inputMode="numeric" type="number" min={0} value={location} onChange={(e) => setLocation(e.target.value)} autoFocus={!coarsePointer} />
            </label>
          ) : (
            <label className="field">
              <span>Percent read</span>
              <div className="row center">
                <input id="log-percent-range" type="range" min={0} max={100} value={num(percent) ?? 0} onChange={(e) => setPercent(e.target.value)} className="grow" />
                <input id="log-percent" inputMode="decimal" type="number" min={0} max={100} value={percent} onChange={(e) => setPercent(e.target.value)} className="pct-input" />
              </div>
            </label>
          )}
          {book.format === 'ebook' && (
            <div className="row chapter-row">
              {chapterField}
              <label className="field grow">
                <span>
                  Page <em className="opt">bookmark</em>
                </span>
                <input id="log-page" inputMode="numeric" type="number" min={0} value={page} onChange={(e) => setPage(e.target.value)} />
              </label>
            </div>
          )}
          <QuickSteps
            steps={book.format === 'paper' ? [5, 10, 20, 50] : book.ebookUnit === 'location' ? [50, 100, 250] : [1, 5, 10]}
            unit={book.format === 'paper' ? 'pages' : book.ebookUnit === 'location' ? '' : '%'}
            onStep={(n) => {
              haptic(5);
              const bump = (v: string, from: number | undefined, max?: number) => {
                const next = (num(v) ?? from ?? 0) + n;
                return String(max ? Math.min(max, next) : next);
              };
              if (book.format === 'paper') setPage((v) => bump(v, p.page, book.totalPages));
              else if (book.ebookUnit === 'location') setLocation((v) => bump(v, p.location, book.totalLocations));
              else setPercent((v) => bump(v, p.percent, 100));
            }}
          />
          <div className="row center gap-s">
            <Progress value={hasPosition ? progress : book.progress} />
            <span className="pct tabular">{percentText(hasPosition ? progress : book.progress)}</span>
          </div>
        </fieldset>

        <label className="field">
          <span>One-line recap <em className="opt">optional</em></span>
          <input id="log-recap" value={recap} onChange={(e) => setRecap(e.target.value)} placeholder="In your own words, where things stand" maxLength={280} />
        </label>

        <label className="field">
          <span>What stayed with me today? <em className="opt">optional</em></span>
          <textarea id="log-stayed" rows={2} value={stayed} onChange={(e) => setStayed(e.target.value)} placeholder="A line, an idea, a feeling" />
        </label>

        {!editing && (
        <details className="questions-details" open={questions !== '' ? true : undefined}>
          <summary>Curious questions</summary>
          <label className="field">
            <span className="muted small">One per line. They wait on the book page until you answer them, or the book does.</span>
            <textarea id="log-questions" rows={2} value={questions} onChange={(e) => setQuestions(e.target.value)} placeholder="Why did she keep the letter?" />
          </label>
        </details>
        )}

        <div className="sheet-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary">
            {editing ? 'Save changes' : 'Save session'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** Big tap targets for the common case: "I read about 10 more pages". */
function QuickSteps({ steps, unit, onStep }: { steps: number[]; unit: string; onStep: (n: number) => void }) {
  return (
    <div className="quick-steps" role="group" aria-label="Quick add">
      {steps.map((n) => (
        <button key={n} type="button" className="chip tabular" onClick={() => onStep(n)} aria-label={`Add ${n}${unit === '%' ? ' percent' : unit ? ` ${unit}` : ''}`}>
          +{n}
          {unit === '%' ? '%' : ''}
        </button>
      ))}
      {unit && unit !== '%' && <span className="muted small">{unit}</span>}
    </div>
  );
}

function NextUpSheet({ slot, finishedTitle, onClose }: { slot: Slot; finishedTitle: string; onClose: () => void }) {
  const store = useStore();
  const other: Slot = slot === 'primary' ? 'secondary' : 'primary';
  const candidates = [...store.queueFor(slot), ...store.queueFor(other), ...store.data.books.filter((b) => b.status === 'paused')];
  return (
    <Sheet
      open
      onClose={onClose}
      title="Finished"
      footer={
        <button className="btn ghost" onClick={onClose}>
          Leave the slot free for now
        </button>
      }
    >
      <p className="lede">
        You finished <strong>{finishedTitle}</strong>. Your {slotName(slot).toLowerCase()} slot is free.
      </p>
      {candidates.length ? (
        <>
          <p className="muted small">Pick what comes next:</p>
          <ul className="pick-list">
            {candidates.slice(0, 6).map((b) => (
              <li key={b.id}>
                <Cover book={b} size="sm" />
                <div className="grow">
                  <p className="pick-title">{b.title}</p>
                  <p className="muted small">
                    {b.author}
                    {b.status === 'paused' ? ' · paused' : b.queue !== slot ? ` · in ${slotName(b.queue!).toLowerCase()} queue` : ''}
                  </p>
                </div>
                <button
                  className="btn primary small"
                  onClick={() => {
                    store.startInSlot(b.id, slot);
                    onClose();
                  }}
                >
                  Start
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="muted">
          Nothing is waiting in your queues. <a href={`#/add?slot=${slot}&mode=start`} onClick={onClose}>Add a book</a> whenever you like.
        </p>
      )}
    </Sheet>
  );
}

function StartSheet({ book, initialSlot, onClose }: { book: Book; initialSlot?: Slot; onClose: () => void }) {
  const store = useStore();
  const [slot, setSlot] = useState<Slot>(initialSlot ?? book.queue ?? (store.inSlot('primary') ? (store.inSlot('secondary') ? 'primary' : 'secondary') : 'primary'));
  const occupant = store.inSlot(slot);
  const [displace, setDisplace] = useState<Displace>('up_next');
  return (
    <Sheet
      open
      onClose={onClose}
      title={`Start ${book.title}`}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            onClick={() => {
              store.startInSlot(book.id, slot, displace);
              onClose();
            }}
          >
            Start reading
          </button>
        </>
      }
    >
      <SlotChooser value={slot} onChange={setSlot} />
      {occupant && occupant.id !== book.id && (
        <fieldset className="choice">
          <legend>
            {occupant.title} is in this slot. Where should it go?
          </legend>
          <label className="radio">
            <input type="radio" name="displace" checked={displace === 'up_next'} onChange={() => setDisplace('up_next')} />
            <span>Back to the top of the {slotName(slot).toLowerCase()} queue</span>
          </label>
          <label className="radio">
            <input type="radio" name="displace" checked={displace === 'paused'} onChange={() => setDisplace('paused')} />
            <span>Paused, to pick up later</span>
          </label>
        </fieldset>
      )}
    </Sheet>
  );
}

export function SlotChooser({ value, onChange, legend = 'Slot' }: { value: Slot; onChange: (s: Slot) => void; legend?: string }) {
  const store = useStore();
  return (
    <fieldset className="segmented" aria-label={legend}>
      {(['primary', 'secondary'] as Slot[]).map((s) => {
        const b = store.inSlot(s);
        return (
          <label key={s} className={value === s ? 'on' : ''}>
            <input type="radio" name={`slot-${legend}`} checked={value === s} onChange={() => onChange(s)} />
            <span className="seg-title">{slotName(s)} slot</span>
            <span className="seg-sub">{b ? b.title : 'Free'}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
