/**
 * Data model for Reading Room.
 *
 * Every record is a plain JSON object with an `id`, `createdAt` and `updatedAt`.
 * Storage adapters persist each record kind as its own collection/table, so
 * later phases can add fields (ratings, tags, reflections) or whole new kinds
 * (passages, connections) without migrations: unknown fields are carried along.
 */

export type Slot = 'primary' | 'secondary';

export type BookStatus = 'reading' | 'up_next' | 'finished' | 'paused' | 'dropped';

export type BookFormat = 'paper' | 'ebook';

/** How an ebook's position is entered. Paper books always use pages (and optionally chapters). */
export type EbookUnit = 'percent' | 'location';

/** A reading position. Which fields are used depends on the book's format. */
export interface Position {
  /** Paper: the page you're on. Ebook: an optional page bookmark (progress still comes from % or location). */
  page?: number;
  chapter?: number;
  /** First chapter covered when a session spans several (e.g. 8 when `chapter` is 9). Sessions only. */
  chapterFrom?: number;
  percent?: number;
  location?: number;
}

export interface BaseRecord {
  id: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export interface Book extends BaseRecord {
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
  /** Source of auto-filled metadata, e.g. "openlibrary:/works/OL123W". */
  sourceRef?: string;

  status: BookStatus;
  /** Set while status is 'reading': which slot the book occupies. */
  slot?: Slot;
  /** Set while status is 'up_next': which slot's queue it waits in. */
  queue?: Slot;
  /** Sort key within its queue (lower comes first). */
  queueOrder?: number;

  position: Position;
  /** 0..1, derived from position at the time it was saved. */
  progress: number;

  startedAt?: string;
  finishedAt?: string;
  lastReadAt?: string;
  pausedAt?: string;
  droppedAt?: string;
  droppedReason?: string;

  // Phase 2 will add: rating?, tags?, reflection?, etc.
  [extra: string]: unknown;
}

export interface Session extends BaseRecord {
  bookId: string;
  /** When the reading happened (ISO). Usually equal to createdAt. */
  date: string;
  position: Position;
  progress: number;
  /** Progress at the start of this session, so later phases can compute pages/percent read. */
  progressBefore: number;
  /** One-line recap in the reader's own words. */
  recap?: string;
  /** "What stayed with me today?" */
  stayed?: string;
  [extra: string]: unknown;
}

export type QuestionStatus = 'open' | 'answered' | 'answered_itself';

export interface Question extends BaseRecord {
  bookId: string;
  sessionId?: string;
  text: string;
  status: QuestionStatus;
  answer?: string;
  /** Position in the book when the question was asked (for spoiler-safe answers later). */
  askedAt?: Position;
  askedProgress?: number;
  resolvedAt?: string;
  [extra: string]: unknown;
}

export interface LibraryData {
  books: Book[];
  sessions: Session[];
  questions: Question[];
}

export type RecordKind = keyof LibraryData;

export const SCHEMA_VERSION = 1;
