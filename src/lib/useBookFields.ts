import { useState } from 'react';
import type { Book, BookFormat, EbookUnit } from './types';
import type { NewBookInput } from './storeContext';
import type { BookMatch } from './bookSearch';
import { num } from './num';

/** Form state shared by "Add book" and "Edit details". */
export function useBookFields(initial?: Partial<Book>) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [author, setAuthor] = useState(initial?.author ?? '');
  const [format, setFormat] = useState<BookFormat>(initial?.format ?? 'paper');
  const [pages, setPages] = useState(initial?.totalPages?.toString() ?? '');
  const [chapters, setChapters] = useState(initial?.totalChapters?.toString() ?? '');
  const [ebookUnit, setEbookUnit] = useState<EbookUnit>(initial?.ebookUnit ?? 'percent');
  const [locations, setLocations] = useState(initial?.totalLocations?.toString() ?? '');
  const [coverUrl, setCoverUrl] = useState(initial?.coverUrl ?? '');
  const [meta, setMeta] = useState<{ publishedYear?: number; isbn?: string; sourceRef?: string }>({
    publishedYear: initial?.publishedYear,
    isbn: initial?.isbn,
    sourceRef: initial?.sourceRef,
  });

  const fill = (m: BookMatch) => {
    setTitle(m.title);
    setAuthor(m.author);
    if (m.pages) setPages(String(m.pages));
    setCoverUrl(m.coverUrl ?? '');
    setMeta({ publishedYear: m.year, isbn: m.isbn, sourceRef: m.sourceRef });
  };

  const toInput = (): NewBookInput => ({
    title: title.trim(),
    author: author.trim(),
    format,
    totalPages: num(pages),
    totalChapters: num(chapters),
    ebookUnit: format === 'ebook' ? ebookUnit : undefined,
    totalLocations: format === 'ebook' && ebookUnit === 'location' ? num(locations) : undefined,
    coverUrl: coverUrl.trim() || undefined,
    ...meta,
  });

  const valid = title.trim().length > 0;
  return { title, setTitle, author, setAuthor, format, setFormat, pages, setPages, chapters, setChapters, ebookUnit, setEbookUnit, locations, setLocations, coverUrl, setCoverUrl, fill, toInput, valid };
}

export type BookFieldsState = ReturnType<typeof useBookFields>;
