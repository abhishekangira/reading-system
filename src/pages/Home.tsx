import { useStore } from '../lib/storeContext';
import type { Book, Slot } from '../lib/types';
import { positionLabel, percentText } from '../lib/progress';
import { daysSince, relativeDay } from '../lib/dates';
import { Cover, Progress } from '../components/ui';
import { useFlows } from '../components/flowsContext';
import { slotName } from '../lib/slots';

export function Home() {
  const store = useStore();
  const anyBooks = store.data.books.length > 0;
  return (
    <div className="page home">
      <header className="page-head">
        <h1>Pick up where you left off</h1>
      </header>
      {!anyBooks && (
        <section className="welcome">
          <p className="lede">Two slots: a main book and a side book. Everything else waits in a queue, so the next one is always ready.</p>
          <a className="btn primary" href="#/add?slot=primary&mode=start">
            Add the book you're reading
          </a>
        </section>
      )}
      <div className="slots">
        <SlotCard slot="primary" />
        <SlotCard slot="secondary" />
      </div>
    </div>
  );
}

function SlotCard({ slot }: { slot: Slot }) {
  const store = useStore();
  const book = store.inSlot(slot);
  const queue = store.queueFor(slot);
  return (
    <section className={`slot slot-${slot}`} aria-label={`${slotName(slot)} slot`}>
      <p className="eyebrow">{slotName(slot)} book</p>
      {book ? <ResumeCard book={book} /> : <FreeSlot slot={slot} queue={queue} />}
      {book && queue.length > 0 && (
        <p className="queue-peek muted small">
          Next up: <a href={`#/book/${queue[0].id}`}>{queue[0].title}</a>
          {queue.length > 1 ? ` and ${queue.length - 1} more` : ''}
        </p>
      )}
    </section>
  );
}

function ResumeCard({ book }: { book: Book }) {
  const store = useStore();
  const flows = useFlows();
  const last = store.lastSessionWithRecap(book.id);
  const gap = book.lastReadAt ? daysSince(book.lastReadAt) : undefined;
  const openQs = store.questionsFor(book.id).filter((q) => q.status === 'open').length;
  return (
    <article className="resume">
      <a href={`#/book/${book.id}`} className="resume-cover" aria-label={`Open ${book.title}`}>
        <Cover book={book} size="lg" />
      </a>
      <div className="resume-body">
        <h2 className="resume-title">
          <a href={`#/book/${book.id}`}>{book.title}</a>
        </h2>
        <p className="muted">{book.author}</p>
        <div className="resume-progress">
          <Progress value={book.progress} label={`${book.title} progress`} />
          <p className="small row between">
            <span>{positionLabel(book)}</span>
            <span className="tabular">{percentText(book.progress)}</span>
          </p>
        </div>
        {last?.recap ? (
          <blockquote className={`recap ${gap != null && gap >= 4 ? 'recap-welcome' : ''}`}>
            {gap != null && gap >= 4 && <span className="recap-label">Where you were</span>}
            <span>{last.recap}</span>
          </blockquote>
        ) : null}
        {(book.lastReadAt || openQs > 0) && (
          <p className="muted small">
            {[book.lastReadAt ? `Last read ${relativeDay(book.lastReadAt)}` : '', openQs > 0 ? `${openQs} open question${openQs > 1 ? 's' : ''}` : '']
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
        <div className="resume-actions">
          <button className="btn primary" onClick={() => flows.logSession(book.id)}>
            Log session
          </button>
        </div>
      </div>
    </article>
  );
}

function FreeSlot({ slot, queue }: { slot: Slot; queue: Book[] }) {
  const store = useStore();
  return (
    <div className="free-slot">
      <p className="free-title">This slot is free.</p>
      {queue.length > 0 ? (
        <>
          <p className="muted small">Waiting in the {slotName(slot).toLowerCase()} queue:</p>
          <ul className="pick-list">
            {queue.slice(0, 3).map((b) => (
              <li key={b.id}>
                <Cover book={b} size="sm" />
                <div className="grow">
                  <p className="pick-title">{b.title}</p>
                  <p className="muted small">{b.author}</p>
                </div>
                <button className="btn small" onClick={() => store.startInSlot(b.id, slot)}>
                  Start
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <a className="btn ghost small" href={`#/add?slot=${slot}&mode=start`}>
        Add a book
      </a>
    </div>
  );
}
