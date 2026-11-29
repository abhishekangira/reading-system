import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Book, BookFormat, EbookUnit, LibraryData, Position, Question, RecordKind, Session, Slot, BaseRecord } from './types';
import type { StorageAdapter } from './storage/adapter';
import { emptyLibrary } from './storage/adapter';
import { progressOf } from './progress';
import { nowIso } from './dates';

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

export interface NewBookInput {
  title: string;
  author: string;
  format: BookFormat;
  totalPages?: number;
  totalChapters?: number;
  ebookUnit?: EbookUnit;
  totalLocations?: number;
  coverUrl?: string;
  publishedYear?: number;
  isbn?: string;
  sourceRef?: string;
}

export type Placement = { mode: 'start'; slot: Slot } | { mode: 'queue'; slot: Slot };

/** What to do with the book currently in a slot when another one takes it. */
export type Displace = 'paused' | 'up_next';

export interface LogInput {
  position: Position;
  recap?: string;
  stayed?: string;
  questions?: string[];
  date?: string;
}

interface Store {
  ready: boolean;
  loadError?: string;
  saveError?: string;
  data: LibraryData;
  bookById(id: string): Book | undefined;
  inSlot(slot: Slot): Book | undefined;
  queueFor(slot: Slot): Book[];
  sessionsFor(bookId: string): Session[];
  questionsFor(bookId: string): Question[];
  lastSessionWithRecap(bookId: string): Session | undefined;

  addBook(input: NewBookInput, placement: Placement, displace?: Displace): Book;
  updateBook(id: string, patch: Partial<Book>): void;
  deleteBook(id: string): void;
  startInSlot(id: string, slot: Slot, displace?: Displace): void;
  moveToQueue(id: string, slot: Slot): void;
  reorderInQueue(id: string, dir: -1 | 1): void;
  pause(id: string): void;
  drop(id: string, reason?: string): void;
  finish(id: string): void;
  logSession(bookId: string, input: LogInput): Session;
  deleteSession(id: string): void;
  addQuestion(bookId: string, text: string): void;
  updateQuestion(id: string, patch: Partial<Question>): void;
  deleteQuestion(id: string): void;
  importAll(data: LibraryData): Promise<void>;
  /** Reload everything from storage (pull to refresh; picks up changes from other devices). */
  refresh(): Promise<void>;
  dismissSaveError(): void;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

const cleanText = (s?: string) => {
  const t = s?.trim();
  return t ? t : undefined;
};

export function StoreProvider({ adapter, children }: { adapter: StorageAdapter; children: ReactNode }) {
  const [data, setData] = useState<LibraryData>(emptyLibrary);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [saveError, setSaveError] = useState<string>();
  const ref = useRef<LibraryData>(data);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let alive = true;
    adapter
      .load()
      .then((d) => {
        if (!alive) return;
        ref.current = d;
        setData(d);
        setReady(true);
      })
      .catch((e: Error) => alive && setLoadError(e.message || 'Could not load your library.'));
    return () => {
      alive = false;
    };
  }, [adapter]);

  /** Apply a change in memory, then persist the touched records in order. */
  const commit = useCallback(
    (next: LibraryData, puts: [RecordKind, BaseRecord][], removes: [RecordKind, string][] = []) => {
      ref.current = next;
      setData(next);
      queue.current = queue.current.then(async () => {
        try {
          for (const [k, r] of puts) await adapter.put(k, r);
          for (const [k, id] of removes) await adapter.remove(k, id);
        } catch (e) {
          setSaveError((e as Error).message || 'A change could not be saved.');
        }
      });
    },
    [adapter],
  );

  const store = useMemo<Store>(() => {
    const cur = () => ref.current;
    const find = (id: string) => cur().books.find((b) => b.id === id);
    const replaceBooks = (changed: Book[]) => {
      const byId = new Map(changed.map((b) => [b.id, b]));
      const exists = new Set(cur().books.map((b) => b.id));
      return [...cur().books.map((b) => byId.get(b.id) ?? b), ...changed.filter((b) => !exists.has(b.id))];
    };
    const touch = <T extends BaseRecord>(r: T, patch: Partial<T>): T => ({ ...r, ...patch, updatedAt: nowIso() });
    const queueOf = (slot: Slot, books = cur().books) =>
      books.filter((b) => b.status === 'up_next' && b.queue === slot).sort((a, b) => (a.queueOrder ?? 0) - (b.queueOrder ?? 0));
    const nextOrder = (slot: Slot) => Math.max(0, ...queueOf(slot).map((b) => b.queueOrder ?? 0)) + 1;
    const firstOrder = (slot: Slot) => Math.min(1, ...queueOf(slot).map((b) => b.queueOrder ?? 0)) - 1;

    /** Builds the changes needed to put `book` into `slot`, moving the occupant aside. */
    const placeInSlot = (book: Book, slot: Slot, displace: Displace = 'paused'): Book[] => {
      const changed: Book[] = [];
      const occupant = cur().books.find((b) => b.status === 'reading' && b.slot === slot && b.id !== book.id);
      if (occupant) {
        changed.push(
          displace === 'paused'
            ? touch(occupant, { status: 'paused', slot: undefined, pausedAt: nowIso() })
            : touch(occupant, { status: 'up_next', slot: undefined, queue: slot, queueOrder: firstOrder(slot) }),
        );
      }
      changed.push(
        touch(book, {
          status: 'reading',
          slot,
          queue: undefined,
          queueOrder: undefined,
          startedAt: book.startedAt ?? nowIso(),
          pausedAt: undefined,
          droppedAt: undefined,
          droppedReason: undefined,
          finishedAt: undefined,
        }),
      );
      return changed;
    };

    const saveBooks = (changed: Book[]) =>
      commit({ ...cur(), books: replaceBooks(changed) }, changed.map((b) => ['books', b] as [RecordKind, BaseRecord]));

    return {
      ready,
      loadError,
      saveError,
      data,
      bookById: (id) => data.books.find((b) => b.id === id),
      inSlot: (slot) => data.books.find((b) => b.status === 'reading' && b.slot === slot),
      queueFor: (slot) => queueOf(slot, data.books),
      sessionsFor: (bookId) => data.sessions.filter((s) => s.bookId === bookId).sort((a, b) => b.date.localeCompare(a.date)),
      questionsFor: (bookId) => data.questions.filter((q) => q.bookId === bookId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      lastSessionWithRecap: (bookId) =>
        data.sessions.filter((s) => s.bookId === bookId && s.recap).sort((a, b) => b.date.localeCompare(a.date))[0],

      addBook(input, placement, displace) {
        const t = nowIso();
        const base: Book = {
          id: uid(),
          createdAt: t,
          updatedAt: t,
          title: input.title.trim(),
          author: input.author.trim(),
          format: input.format,
          totalPages: input.totalPages,
          totalChapters: input.totalChapters,
          ebookUnit: input.format === 'ebook' ? input.ebookUnit ?? 'percent' : undefined,
          totalLocations: input.totalLocations,
          coverUrl: input.coverUrl,
          publishedYear: input.publishedYear,
          isbn: input.isbn,
          sourceRef: input.sourceRef,
          status: 'up_next',
          queue: placement.slot,
          queueOrder: nextOrder(placement.slot),
          position: {},
          progress: 0,
        };
        if (placement.mode === 'start') {
          const changed = placeInSlot(base, placement.slot, displace);
          saveBooks(changed);
          return changed[changed.length - 1];
        }
        saveBooks([base]);
        return base;
      },

      updateBook(id, patch) {
        const b = find(id);
        if (!b) return;
        const next = touch(b, patch);
        next.progress = next.status === 'finished' ? 1 : progressOf(next, next.position);
        saveBooks([next]);
      },

      deleteBook(id) {
        const d = cur();
        const sessions = d.sessions.filter((s) => s.bookId === id);
        const questions = d.questions.filter((q) => q.bookId === id);
        commit(
          {
            books: d.books.filter((b) => b.id !== id),
            sessions: d.sessions.filter((s) => s.bookId !== id),
            questions: d.questions.filter((q) => q.bookId !== id),
          },
          [],
          [
            ...questions.map((q) => ['questions', q.id] as [RecordKind, string]),
            ...sessions.map((s) => ['sessions', s.id] as [RecordKind, string]),
            ['books', id],
          ],
        );
      },

      startInSlot(id, slot, displace) {
        const b = find(id);
        if (b) saveBooks(placeInSlot(b, slot, displace));
      },

      moveToQueue(id, slot) {
        const b = find(id);
        if (b) saveBooks([touch(b, { status: 'up_next', slot: undefined, queue: slot, queueOrder: nextOrder(slot), pausedAt: undefined, droppedAt: undefined, droppedReason: undefined })]);
      },

      reorderInQueue(id, dir) {
        const b = find(id);
        if (!b || b.status !== 'up_next' || !b.queue) return;
        const q = queueOf(b.queue);
        const i = q.findIndex((x) => x.id === id);
        const j = i + dir;
        if (j < 0 || j >= q.length) return;
        const reordered = [...q];
        [reordered[i], reordered[j]] = [reordered[j], reordered[i]];
        const changed = reordered.map((x, k) => (x.queueOrder === k + 1 ? null : touch(x, { queueOrder: k + 1 }))).filter(Boolean) as Book[];
        saveBooks(changed);
      },

      pause(id) {
        const b = find(id);
        if (b) saveBooks([touch(b, { status: 'paused', slot: undefined, queue: undefined, pausedAt: nowIso() })]);
      },

      drop(id, reason) {
        const b = find(id);
        if (b) saveBooks([touch(b, { status: 'dropped', slot: undefined, queue: undefined, droppedAt: nowIso(), droppedReason: cleanText(reason) })]);
      },

      finish(id) {
        const b = find(id);
        if (b) saveBooks([touch(b, { status: 'finished', slot: undefined, queue: undefined, finishedAt: nowIso(), progress: 1 })]);
      },

      logSession(bookId, input) {
        const b = find(bookId)!;
        const t = nowIso();
        const date = input.date ?? t;
        const progress = progressOf(b, input.position);
        const session: Session = {
          id: uid(),
          createdAt: t,
          updatedAt: t,
          bookId,
          date,
          position: input.position,
          progress,
          progressBefore: b.progress,
          recap: cleanText(input.recap),
          stayed: cleanText(input.stayed),
        };
        const questions: Question[] = (input.questions ?? [])
          .map((q) => q.trim())
          .filter(Boolean)
          .map((text) => ({ id: uid(), createdAt: t, updatedAt: t, bookId, sessionId: session.id, text, status: 'open', askedAt: input.position, askedProgress: progress }));
        const book = touch(b, {
          position: input.position,
          progress,
          lastReadAt: !b.lastReadAt || date > b.lastReadAt ? date : b.lastReadAt,
          startedAt: b.startedAt ?? date,
        });
        const d = cur();
        commit(
          { books: replaceBooks([book]), sessions: [...d.sessions, session], questions: [...d.questions, ...questions] },
          [['books', book], ['sessions', session], ...questions.map((q) => ['questions', q] as [RecordKind, BaseRecord])],
        );
        return session;
      },

      deleteSession(id) {
        const d = cur();
        commit({ ...d, sessions: d.sessions.filter((s) => s.id !== id) }, [], [['sessions', id]]);
      },

      addQuestion(bookId, text) {
        const b = find(bookId);
        const t = nowIso();
        const q: Question = { id: uid(), createdAt: t, updatedAt: t, bookId, text: text.trim(), status: 'open', askedAt: b?.position, askedProgress: b?.progress };
        if (!q.text) return;
        const d = cur();
        commit({ ...d, questions: [...d.questions, q] }, [['questions', q]]);
      },

      updateQuestion(id, patch) {
        const d = cur();
        const q = d.questions.find((x) => x.id === id);
        if (!q) return;
        const next = touch(q, patch);
        if (patch.status && patch.status !== 'open' && !q.resolvedAt) next.resolvedAt = nowIso();
        if (patch.status === 'open') next.resolvedAt = undefined;
        commit({ ...d, questions: d.questions.map((x) => (x.id === id ? next : x)) }, [['questions', next]]);
      },

      deleteQuestion(id) {
        const d = cur();
        commit({ ...d, questions: d.questions.filter((q) => q.id !== id) }, [], [['questions', id]]);
      },

      async importAll(lib) {
        await queue.current;
        await adapter.replaceAll(lib);
        ref.current = lib;
        setData(lib);
      },

      async refresh() {
        await queue.current;
        const d = await adapter.load();
        ref.current = d;
        setData(d);
      },

      dismissSaveError: () => setSaveError(undefined),
    };
  }, [data, ready, loadError, saveError, commit, adapter]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
