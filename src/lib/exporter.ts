import type { LibraryData } from './types';
import { SCHEMA_VERSION } from './types';

function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stamp = () => new Date().toISOString().slice(0, 10);

export function exportJson(data: LibraryData) {
  const payload = { app: 'reading-room', version: SCHEMA_VERSION, exportedAt: new Date().toISOString(), ...data };
  download(`reading-room-${stamp()}.json`, JSON.stringify(payload, null, 2), 'application/json');
}

function csvCell(v: unknown): string {
  if (v == null) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  return [columns.join(','), ...rows.map((r) => columns.map((c) => csvCell(r[c])).join(','))].join('\r\n');
}

/** One CSV per record kind, books including their sessions' text joined by title. */
export function exportCsv(data: LibraryData) {
  const titleOf = new Map(data.books.map((b) => [b.id, b.title]));
  const books = data.books.map((b) => ({ ...b, progressPercent: Math.round(b.progress * 100) }));
  download(
    `reading-room-books-${stamp()}.csv`,
    toCsv(books, ['title', 'author', 'format', 'status', 'slot', 'queue', 'totalPages', 'totalChapters', 'progressPercent', 'startedAt', 'lastReadAt', 'finishedAt', 'droppedReason', 'publishedYear', 'isbn', 'id']),
    'text/csv',
  );
  const sessions = data.sessions.map((s) => ({ ...s, book: titleOf.get(s.bookId), progressPercent: Math.round(s.progress * 100), page: s.position.page, chapter: s.position.chapter, percent: s.position.percent, location: s.position.location }));
  download(
    `reading-room-sessions-${stamp()}.csv`,
    toCsv(sessions, ['date', 'book', 'page', 'chapter', 'percent', 'location', 'progressPercent', 'recap', 'stayed', 'bookId', 'id']),
    'text/csv',
  );
  const questions = data.questions.map((q) => ({ ...q, book: titleOf.get(q.bookId) }));
  download(
    `reading-room-questions-${stamp()}.csv`,
    toCsv(questions, ['createdAt', 'book', 'text', 'status', 'answer', 'resolvedAt', 'bookId', 'id']),
    'text/csv',
  );
}

export async function readImportFile(file: File): Promise<LibraryData> {
  const json = JSON.parse(await file.text());
  if (!json || !Array.isArray(json.books)) throw new Error('This file does not look like a Reading Room export.');
  return { books: json.books, sessions: json.sessions ?? [], questions: json.questions ?? [] };
}
