import { useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/storeContext';
import { Pager } from '../components/Pager';
import type { Book, BookStatus, Slot } from '../lib/types';
import { percentText } from '../lib/progress';
import { fullDate, relativeDay } from '../lib/dates';
import { Cover, Empty, Progress } from '../components/ui';
import { useFlows } from '../components/flowsContext';
import { slotName } from '../lib/slots';

const TABS: { id: BookStatus; label: string }[] = [
  { id: 'reading', label: 'Reading' },
  { id: 'up_next', label: 'Up next' },
  { id: 'finished', label: 'Finished' },
  { id: 'paused', label: 'Paused' },
  { id: 'dropped', label: 'Dropped' },
];

const tabSlug = (s: BookStatus) => s.replace('_', '-');

export function Shelf({ tab }: { tab?: string }) {
  const store = useStore();
  const fromRoute = Math.max(0, TABS.findIndex((t) => tabSlug(t.id) === tab));
  const [index, setIndex] = useState(fromRoute);
  const count = (s: BookStatus) => store.data.books.filter((b) => b.status === s).length;
  const tabsRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);

  // The route changed (e.g. the Shelf button was tapped): follow it.
  useEffect(() => setIndex(fromRoute), [fromRoute]);

  const select = (i: number) => {
    setIndex(i);
    // Keep the address in step without adding history entries for every swipe.
    history.replaceState(null, '', `#/shelf/${tabSlug(TABS[i].id)}`);
  };

  // Slide the underline between tabs as the pages move, and keep it in view.
  const moveBar = (pos: number) => {
    const strip = tabsRef.current;
    const bar = barRef.current;
    if (!strip || !bar) return;
    const links = strip.querySelectorAll<HTMLElement>('a');
    const i = Math.max(0, Math.min(links.length - 1, Math.floor(pos)));
    const j = Math.min(links.length - 1, i + 1);
    const t = Math.max(0, Math.min(1, pos - i));
    const a = links[i];
    const b = links[j];
    const left = a.offsetLeft + (b.offsetLeft - a.offsetLeft) * t;
    const width = a.offsetWidth + (b.offsetWidth - a.offsetWidth) * t;
    bar.style.transform = `translateX(${left}px)`;
    bar.style.width = `${width}px`;
    const target = left + width / 2 - strip.clientWidth / 2;
    strip.scrollLeft = Math.max(0, target);
    links.forEach((l, k) => l.classList.toggle('near', Math.round(pos) === k));
  };

  return (
    <div className="page shelf">
      <header className="page-head row between wrap">
        <h1>Shelf</h1>
        <a className="btn small" href="#/add">
          Add a book
        </a>
      </header>
      <nav className="tabs" aria-label="Shelf sections" ref={tabsRef}>
        {TABS.map((t, i) => (
          <a
            key={t.id}
            href={`#/shelf/${tabSlug(t.id)}`}
            className={i === index ? 'on' : ''}
            aria-current={i === index ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              select(i);
            }}
          >
            {t.label}
            <span className="count tabular">{count(t.id)}</span>
          </a>
        ))}
        <span className="tab-bar" ref={barRef} aria-hidden="true" />
      </nav>
      <Pager index={index} onIndexChange={select} onProgress={moveBar}>
        {TABS.map((t) => (t.id === 'up_next' ? <UpNext key={t.id} /> : <StatusList key={t.id} status={t.id} />))}
      </Pager>
    </div>
  );
}

function UpNext() {
  const store = useStore();
  const total = store.queueFor('primary').length + store.queueFor('secondary').length;
  if (!total)
    return (
      <Empty title="Nothing in the queues yet.">
        <p className="muted">Add a few books you're curious about, so the next one is ready when you finish.</p>
        <a className="btn small" href="#/add?mode=queue">
          Add a candidate
        </a>
      </Empty>
    );
  return (
    <div className="queues">
      {(['primary', 'secondary'] as Slot[]).map((slot) => (
        <QueueList key={slot} slot={slot} />
      ))}
    </div>
  );
}

function QueueList({ slot }: { slot: Slot }) {
  const store = useStore();
  const flows = useFlows();
  const queue = store.queueFor(slot);
  const other: Slot = slot === 'primary' ? 'secondary' : 'primary';
  return (
    <section className="queue">
      <h2 className="h-small">{slotName(slot)} queue</h2>
      {queue.length === 0 ? (
        <p className="muted small">Empty.</p>
      ) : (
        <ol className="book-list">
          {queue.map((b, i) => (
            <li key={b.id} className="book-row">
              <span className="q-num tabular">{i + 1}</span>
              <a href={`#/book/${b.id}`} className="row-link">
                <Cover book={b} size="sm" />
                <span className="row-text">
                  <span className="row-title">{b.title}</span>
                  <span className="muted small">{b.author}</span>
                </span>
              </a>
              <div className="row-actions">
                <button className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => store.reorderInQueue(b.id, -1)}>
                  ↑
                </button>
                <button className="icon-btn" aria-label="Move down" disabled={i === queue.length - 1} onClick={() => store.reorderInQueue(b.id, 1)}>
                  ↓
                </button>
                <button className="link-btn small" onClick={() => store.moveToQueue(b.id, other)} title={`Move to ${slotName(other).toLowerCase()} queue`}>
                  To {slotName(other).toLowerCase()}
                </button>
                <button
                  className="btn primary small"
                  onClick={() => (store.inSlot(slot) ? flows.start(b.id, slot) : store.startInSlot(b.id, slot))}
                >
                  Start
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function StatusList({ status }: { status: BookStatus }) {
  const store = useStore();
  const flows = useFlows();
  const books = store.data.books
    .filter((b) => b.status === status)
    .sort((a, b) => sortKey(b).localeCompare(sortKey(a)));

  if (!books.length) return <Empty title={EMPTY[status]} />;

  return (
    <ul className="book-list">
      {books.map((b) => (
        <li key={b.id} className="book-row">
          <a href={`#/book/${b.id}`} className="row-link">
            <Cover book={b} size="sm" />
            <span className="row-text">
              <span className="row-title">{b.title}</span>
              <span className="muted small">{b.author}</span>
              <span className="small">{meta(b)}</span>
              {status === 'reading' && <Progress value={b.progress} />}
            </span>
          </a>
          <div className="row-actions">
            {status === 'reading' && (
              <button className="btn primary small" onClick={() => flows.logSession(b.id)}>
                Log session
              </button>
            )}
            {(status === 'paused' || status === 'dropped') && (
              <button className="btn small" onClick={() => flows.start(b.id)}>
                {status === 'paused' ? 'Resume' : 'Try again'}
              </button>
            )}
            {status === 'finished' && (
              <span className="muted small">{b.finishedAt ? fullDate(b.finishedAt) : ''}</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

const EMPTY: Record<BookStatus, string> = {
  reading: 'No book in a slot right now.',
  up_next: '',
  finished: 'Finished books will collect here.',
  paused: 'Nothing paused. Pausing a book is always fine; it waits here.',
  dropped: 'Nothing dropped. Letting go of a book that is not working is fine too.',
};

function sortKey(b: Book) {
  return b.finishedAt ?? b.droppedAt ?? b.pausedAt ?? b.lastReadAt ?? b.updatedAt;
}

function meta(b: Book): string {
  switch (b.status) {
    case 'reading':
      return `${slotName(b.slot!)} slot · ${percentText(b.progress)}${b.lastReadAt ? ` · last read ${relativeDay(b.lastReadAt)}` : ''}`;
    case 'paused':
      return `Paused at ${percentText(b.progress)}${b.pausedAt ? ` ${relativeDay(b.pausedAt)}` : ''}`;
    case 'dropped':
      return `Stopped at ${percentText(b.progress)}${b.droppedReason ? `: ${b.droppedReason}` : ''}`;
    case 'finished':
      return 'Finished';
    default:
      return '';
  }
}
