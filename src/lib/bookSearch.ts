/** Book lookup against free public APIs (Open Library first, Google Books as fallback). No keys needed. */

export interface BookMatch {
  title: string;
  author: string;
  pages?: number;
  year?: number;
  coverUrl?: string;
  isbn?: string;
  sourceRef: string;
}

interface OpenLibraryDoc {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  number_of_pages_median?: number;
  cover_i?: number;
  isbn?: string[];
}

async function searchOpenLibrary(q: string, signal?: AbortSignal): Promise<BookMatch[]> {
  const url = new URL('https://openlibrary.org/search.json');
  url.searchParams.set('q', q);
  url.searchParams.set('limit', '8');
  url.searchParams.set('fields', 'key,title,author_name,first_publish_year,number_of_pages_median,cover_i,isbn');
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Open Library ${res.status}`);
  const json = (await res.json()) as { docs: OpenLibraryDoc[] };
  return json.docs.map((d) => ({
    title: d.title,
    author: d.author_name?.slice(0, 2).join(', ') ?? '',
    pages: d.number_of_pages_median,
    year: d.first_publish_year,
    coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : undefined,
    isbn: d.isbn?.[0],
    sourceRef: `openlibrary:${d.key}`,
  }));
}

interface GoogleVolume {
  id: string;
  volumeInfo: {
    title: string;
    authors?: string[];
    pageCount?: number;
    publishedDate?: string;
    imageLinks?: { thumbnail?: string };
    industryIdentifiers?: { type: string; identifier: string }[];
  };
}

async function searchGoogleBooks(q: string, signal?: AbortSignal): Promise<BookMatch[]> {
  const url = new URL('https://www.googleapis.com/books/v1/volumes');
  url.searchParams.set('q', q);
  url.searchParams.set('maxResults', '8');
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Google Books ${res.status}`);
  const json = (await res.json()) as { items?: GoogleVolume[] };
  return (json.items ?? []).map((v) => ({
    title: v.volumeInfo.title,
    author: v.volumeInfo.authors?.slice(0, 2).join(', ') ?? '',
    pages: v.volumeInfo.pageCount || undefined,
    year: v.volumeInfo.publishedDate ? parseInt(v.volumeInfo.publishedDate.slice(0, 4), 10) || undefined : undefined,
    coverUrl: v.volumeInfo.imageLinks?.thumbnail?.replace('http://', 'https://'),
    isbn: v.volumeInfo.industryIdentifiers?.find((i) => i.type.startsWith('ISBN'))?.identifier,
    sourceRef: `googlebooks:${v.id}`,
  }));
}

export async function searchBooks(q: string, signal?: AbortSignal): Promise<BookMatch[]> {
  const query = q.trim();
  if (!query) return [];
  try {
    const ol = await searchOpenLibrary(query, signal);
    if (ol.length) return ol;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
  }
  return searchGoogleBooks(query, signal);
}
