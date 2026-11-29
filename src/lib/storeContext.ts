import { createContext, useContext } from 'react';
import type { Book, BookFormat, EbookUnit, LibraryData, Position, Question, Session, Slot } from './types';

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

export interface Store {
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
  /** Edit a logged session. If it is the book's latest session, the book's position follows it. */
  updateSession(id: string, patch: Pick<Session, 'position'> & Partial<Pick<Session, 'recap' | 'stayed'>>): void;
  deleteSession(id: string): void;
  addQuestion(bookId: string, text: string): void;
  updateQuestion(id: string, patch: Partial<Question>): void;
  deleteQuestion(id: string): void;
  importAll(data: LibraryData): Promise<void>;
  /** Reload everything from storage (pull to refresh; picks up changes from other devices). */
  refresh(): Promise<void>;
  dismissSaveError(): void;
}

export const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

