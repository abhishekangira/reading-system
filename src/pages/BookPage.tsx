import { useState } from 'react';
import { useStore } from '../lib/storeContext';
import type { Book, Question, Slot } from '../lib/types';
import { percentText, positionLabel } from '../lib/progress';
import { fullDate, relativeDay } from '../lib/dates';
import { go } from '../lib/router';
import { Cover, Empty, Progress, Sheet } from '../components/ui';
import { useFlows } from '../components/flowsContext';
import { slotName } from '../lib/slots';
import { BookFields } from '../components/BookFields';
import { BookSearch } from '../components/BookSearch';
import { useBookFields } from '../lib/useBookFields';

export function BookPage({ id }: { id: string }) {
  const store = useStore();
  const book = store.bookById(id);
  if (!book)
    return (
      <div className="page">
        <Empty title="This book isn't on your shelf.">
          <a href="#/shelf">Go to the shelf</a>
        </Empty>
      </div>
    );
  return <BookView book={book} />;
}

const STATUS_LABEL: Record<Book['status'], string> = {
  reading: 'Reading',
  up_next: 'Up next',
  finished: 'Finished',
  paused: 'Paused',
  dropped: 'Dropped',
};

function BookView({ book }: { book: Book }) {
  const store = useStore();
  const flows = useFlows();
  const [editing, setEditing] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const sessions = store.sessionsFor(book.id);
  const questions = store.questionsFor(book.id);

  const statusLine = () => {
    switch (book.status) {
      case 'reading':
        return `${slotName(book.slot!)} slot`;
      case 'up_next':
        return `${slotName(book.queue!)} queue`;
      case 'finished':
        return book.finishedAt ? `on ${fullDate(book.finishedAt)}` : '';
      case 'paused':
        return book.pausedAt ? relativeDay(book.pausedAt) : '';
      case 'dropped':
        return book.droppedReason ?? '';
    }
  };

  return (
    <div className="page book-page">
      <a href="#/shelf" className="back small">
        ← Shelf
      </a>
      <header className="book-hero">
        <Cover book={book} size="lg" />
        <div className="book-hero-body">
          <p className="eyebrow">
            <span className={`status status-${book.status}`}>{STATUS_LABEL[book.status]}</span> {statusLine()}
          </p>
          <h1>{book.title}</h1>
          <p className="lede">{book.author}</p>
          <dl className="facts small">
            <div>
              <dt>Format</dt>
              <dd>{book.format === 'paper' ? 'Paper' : 'Ebook'}</dd>
            </div>
            {book.totalPages ? (
              <div>
                <dt>Pages</dt>
                <dd className="tabular">{book.totalPages}</dd>
              </div>
            ) : null}
            {book.totalChapters ? (
              <div>
                <dt>Chapters</dt>
                <dd className="tabular">{book.totalChapters}</dd>
              </div>
            ) : null}
            {book.publishedYear ? (
              <div>
                <dt>Published</dt>
                <dd className="tabular">{book.publishedYear}</dd>
              </div>
            ) : null}
            {book.startedAt ? (
              <div>
                <dt>Started</dt>
                <dd>{fullDate(book.startedAt)}</dd>
              </div>
            ) : null}
          </dl>
          {book.status !== 'up_next' && (
            <div className="resume-progress">
              <Progress value={book.progress} />
              <p className="small row between">
                <span>{positionLabel(book)}</span>
                <span className="tabular">{percentText(book.progress)}</span>
              </p>
            </div>
          )}
          <div className="action-row">
            {book.status === 'reading' && (
              <>
                <button className="btn primary" onClick={() => flows.logSession(book.id)}>
                  Log session
                </button>
                <button className="btn" onClick={() => flows.finish(book.id)}>
                  Mark finished
                </button>
                <button className="btn ghost" onClick={() => store.pause(book.id)}>
                  Pause
                </button>
                <button className="btn ghost" onClick={() => setDropping(true)}>
                  Drop
                </button>
              </>
            )}
            {book.status === 'up_next' && (
              <>
                <button className="btn primary" onClick={() => (store.inSlot(book.queue!) ? flows.start(book.id, book.queue) : store.startInSlot(book.id, book.queue!))}>
                  Start reading
                </button>
                <button className="btn ghost" onClick={() => store.moveToQueue(book.id, book.queue === 'primary' ? 'secondary' : 'primary')}>
                  Move to {slotName(book.queue === 'primary' ? 'secondary' : 'primary').toLowerCase()} queue
                </button>
              </>
            )}
            {(book.status === 'paused' || book.status === 'dropped') && (
              <>
                <button className="btn primary" onClick={() => flows.start(book.id)}>
                  {book.status === 'paused' ? 'Resume' : 'Try again'}
                </button>
                <QueueButtons book={book} />
              </>
            )}
            <button className="btn ghost" onClick={() => setEditing(true)}>
              Edit details
            </button>
          </div>
        </div>
      </header>

      <div className="book-columns">
        <section className="questions" aria-labelledby="q-head">
          <h2 id="q-head" className="h-small">
            Curious questions
          </h2>
          <Questions book={book} questions={questions} />
        </section>

        <section className="timeline" aria-labelledby="t-head">
          <h2 id="t-head" className="h-small">
            Sessions
          </h2>
          {sessions.length === 0 ? (
            <p className="muted small">Your recaps and the things that stayed with you will build up here.</p>
          ) : (
            <ol className="timeline-list">
              {sessions.map((s) => (
                <li key={s.id} className="t-item">
                  <div className="t-meta small">
                    <time dateTime={s.date}>{fullDate(s.date)}</time>
                    <span className="muted">
                      {positionLabel(book, s.position)}
                      {!(book.format === 'ebook' && book.ebookUnit !== 'location') && ` · ${percentText(s.progress)}`}
                    </span>
                    <button className="link-btn tiny muted" onClick={() => flows.editSession(s)} aria-label="Edit this session">
                      Edit
                    </button>
                    <button className="link-btn tiny muted" onClick={() => store.deleteSession(s.id)} aria-label="Delete this session">
                      Delete
                    </button>
                  </div>
                  {s.recap && <p className="t-recap">{s.recap}</p>}
                  {s.stayed && (
                    <p className="t-stayed">
                      <span className="t-label">Stayed with me</span>
                      {s.stayed}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <footer className="danger-zone">
        {deleting ? (
          <p className="row wrap gap-s center">
            <span>Delete this book and its {sessions.length} sessions for good?</span>
            <button
              className="btn danger small"
              onClick={() => {
                store.deleteBook(book.id);
                go('#/shelf');
              }}
            >
              Delete
            </button>
            <button className="btn ghost small" onClick={() => setDeleting(false)}>
              Keep it
            </button>
          </p>
        ) : (
          <button className="link-btn small muted" onClick={() => setDeleting(true)}>
            Delete book
          </button>
        )}
      </footer>

      {editing && <EditSheet book={book} onClose={() => setEditing(false)} />}
      {dropping && <DropSheet book={book} onClose={() => setDropping(false)} />}
    </div>
  );
}

function QueueButtons({ book }: { book: Book }) {
  const store = useStore();
  return (
    <>
      {(['primary', 'secondary'] as Slot[]).map((s) => (
        <button key={s} className="btn ghost" onClick={() => store.moveToQueue(book.id, s)}>
          To {slotName(s).toLowerCase()} queue
        </button>
      ))}
    </>
  );
}

function Questions({ book, questions }: { book: Book; questions: Question[] }) {
  const store = useStore();
  const [text, setText] = useState('');
  const open = questions.filter((q) => q.status === 'open');
  const resolved = questions.filter((q) => q.status !== 'open');
  return (
    <>
      {open.length === 0 && <p className="muted small">No open questions. Anything you wonder about while reading can wait here.</p>}
      <ul className="q-list">
        {open.map((q) => (
          <QuestionItem key={q.id} q={q} book={book} />
        ))}
      </ul>
      <form
        className="row gap-s"
        onSubmit={(e) => {
          e.preventDefault();
          store.addQuestion(book.id, text);
          setText('');
        }}
      >
        <input id="new-question" className="grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a question" aria-label="New question" />
        <button className="btn small" disabled={!text.trim()}>
          Add
        </button>
      </form>
      {resolved.length > 0 && (
        <details className="resolved">
          <summary className="small">Answered ({resolved.length})</summary>
          <ul className="q-list">
            {resolved.map((q) => (
              <QuestionItem key={q.id} q={q} book={book} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function QuestionItem({ q, book }: { q: Question; book: Book }) {
  const store = useStore();
  const [answering, setAnswering] = useState(false);
  const [answer, setAnswer] = useState(q.answer ?? '');
  return (
    <li className={`q-item q-${q.status}`}>
      <p className="q-text">{q.text}</p>
      <p className="muted tiny">
        Asked at {q.askedAt ? positionLabel(book, q.askedAt) : percentText(q.askedProgress ?? 0)}
        {q.status === 'answered' && ' · answered'}
        {q.status === 'answered_itself' && ' · the book answered it'}
      </p>
      {q.answer && !answering && <p className="q-answer small">{q.answer}</p>}
      {answering ? (
        <form
          className="q-answer-form"
          onSubmit={(e) => {
            e.preventDefault();
            store.updateQuestion(q.id, { status: 'answered', answer: answer.trim() || undefined });
            setAnswering(false);
          }}
        >
          <textarea id={`answer-${q.id}`} rows={2} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="What you found (optional)" autoFocus />
          <div className="row gap-s">
            <button className="btn small primary">Save</button>
            <button type="button" className="btn ghost small" onClick={() => setAnswering(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="q-actions">
          {q.status === 'open' ? (
            <>
              <button className="link-btn tiny" onClick={() => setAnswering(true)}>
                Mark answered
              </button>
              <button className="link-btn tiny" onClick={() => store.updateQuestion(q.id, { status: 'answered_itself' })}>
                Answered itself
              </button>
            </>
          ) : (
            <button className="link-btn tiny" onClick={() => store.updateQuestion(q.id, { status: 'open' })}>
              Reopen
            </button>
          )}
          <button className="link-btn tiny muted" onClick={() => store.deleteQuestion(q.id)}>
            Delete
          </button>
        </div>
      )}
    </li>
  );
}

function DropSheet({ book, onClose }: { book: Book; onClose: () => void }) {
  const store = useStore();
  const [reason, setReason] = useState('');
  return (
    <Sheet
      open
      onClose={onClose}
      title={`Drop ${book.title}?`}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Keep reading
          </button>
          <button
            className="btn primary"
            onClick={() => {
              store.drop(book.id, reason);
              onClose();
            }}
          >
            Drop it
          </button>
        </>
      }
    >
      <p className="muted">Not every book is for right now. It stays on your shelf under Dropped, and you can come back to it.</p>
      <label className="field">
        <span>
          Why? <em className="opt">optional</em>
        </span>
        <input id="drop-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Too slow for now, not in the mood…" />
      </label>
    </Sheet>
  );
}

function EditSheet({ book, onClose }: { book: Book; onClose: () => void }) {
  const store = useStore();
  const f = useBookFields(book);
  const [lookup, setLookup] = useState(false);
  return (
    <Sheet
      open
      onClose={onClose}
      title="Edit details"
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!f.valid}
            onClick={() => {
              store.updateBook(book.id, { ...f.toInput() } as Partial<Book>);
              onClose();
            }}
          >
            Save
          </button>
        </>
      }
    >
      <details className="more edit-search" onToggle={(e) => setLookup(e.currentTarget.open)}>
        <summary className="small">Look it up again (another edition, a better cover)</summary>
        <p className="muted small">Picking a result replaces the title, author, page count and cover. Your sessions, notes and questions stay.</p>
        {lookup && <BookSearch onPick={f.fill} label="Search by title, author or ISBN" initialQuery={book.title} />}
      </details>
      <BookFields f={f} />
    </Sheet>
  );
}
