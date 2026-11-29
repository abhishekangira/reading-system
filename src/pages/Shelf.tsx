import { useEffect, useRef } from 'react';
import { useStore } from '../lib/storeContext';
import { useSwipe, haptic } from '../lib/gestures';
import { go } from '../lib/router';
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
  const active = TABS.find((t) => tabSlug(t.id) === tab)?.id ?? 'reading';
  const count = (s: BookStatus) => store.data.books.filter((b) => b.status === s).length;
  const tabsRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Swipe left/right on the list to move between tabs.
  const step = (dir: 1 | -1) => {
    const i = TABS.findIndex((t) => t.id === active) + dir;
    if (i < 0 || i >= TABS.length) return;
    haptic(5);
    go(`#/shelf/${tabSlug(TABS[i].id)}`);
  };
  useSwipe(listRef, { onLeft: () => step(1), onRight: () => step(-1) });

  // Keep the selected tab fully visible when the strip is wider than the screen.
  useEffect(() => {
    const strip = tabsRef.current;
    const on = strip?.querySelector<HTMLElement>('a.on');
    if (!strip || !on) return;
    const left = on.offsetLeft - strip.offsetLeft;
    if (left < strip.scrollLeft || left + on.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollTo({ left: Math.max(0, left - 16), behavior: 'smooth' });
    }
  }, [active]);

  return (
    <div className="page shelf">
      <header className="page-head row between wrap">
        <h1>Shelf</h1>
        <a className="btn small" href="#/add">
          Add a book
        </a>
      </header>
      <nav className="tabs" aria-label="Shelf sections" ref={tabsRef}>
        {TABS.map((t) => (
          <a key={t.id} href={`#/shelf/${tabSlug(t.id)}`} className={t.id === active ? 'on' : ''} aria-current={t.id === active ? 'page' : undefined}>
            {t.label}
            <span className="count tabular">{count(t.id)}</span>
          </a>
        ))}
      </nav>
      <div ref={listRef} className="swipe-area">
        <div key={active} className="tab-enter">
          {active === 'up_next' ? <UpNext /> : <StatusList status={active} />}
        </div>
      </div>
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
