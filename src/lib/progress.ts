import type { Book, Position } from './types';

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** Converts a position to a 0..1 progress value for a given book. */
export function progressOf(book: Pick<Book, 'format' | 'ebookUnit' | 'totalPages' | 'totalChapters' | 'totalLocations'>, pos: Position): number {
  if (book.format === 'paper') {
    if (pos.page != null && book.totalPages) return clamp01(pos.page / book.totalPages);
    if (pos.chapter != null && book.totalChapters) return clamp01(pos.chapter / book.totalChapters);
    return 0;
  }
  if (book.ebookUnit === 'location') {
    if (pos.location != null && book.totalLocations) return clamp01(pos.location / book.totalLocations);
    return 0;
  }
  return clamp01((pos.percent ?? 0) / 100);
}

function chapterText(book: Pick<Book, 'totalChapters'>, pos: Position): string {
  const range = pos.chapterFrom != null && pos.chapter != null && pos.chapterFrom < pos.chapter;
  const ch = range ? `ch. ${pos.chapterFrom}–${pos.chapter}` : `ch. ${pos.chapter}`;
  return book.totalChapters ? `${ch} of ${book.totalChapters}` : ch;
}

/** Short human label for a position, e.g. "p. 142 of 320 · ch. 7". */
export function positionLabel(book: Book, pos: Position = book.position): string {
  const parts: string[] = [];
  if (book.format === 'paper') {
    if (pos.page != null) parts.push(book.totalPages ? `p. ${pos.page} of ${book.totalPages}` : `p. ${pos.page}`);
    if (pos.chapter != null) parts.push(chapterText(book, pos));
  } else if (book.ebookUnit === 'location') {
    if (pos.location != null) parts.push(book.totalLocations ? `loc. ${pos.location} of ${book.totalLocations}` : `loc. ${pos.location}`);
  } else if (pos.percent != null) {
    parts.push(`${Math.round(pos.percent)}%`);
  }
  // Ebooks can carry a chapter too (e.g. from a note), so show it rather than "Not started".
  if (book.format === 'ebook' && pos.chapter != null) {
    parts.push(chapterText(book, pos));
  }
  // Optional page bookmark on an ebook, for stopping mid-chapter.
  if (book.format === 'ebook' && pos.page != null) parts.push(`p. ${pos.page}`);
  return parts.join(' · ') || 'Not started';
}

export const percentText = (progress: number) => `${Math.round(progress * 100)}%`;
