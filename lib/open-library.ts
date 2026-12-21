// Looks up covers and genres on Open Library, from the browser.
//
// Open Library allows about 1 request per second from a browser and asks
// apps to use batched search instead of one request per book. So:
// - books with an ISBN go 15 to a request, matched back through the ISBNs
// - books without one (or with no ISBN match) get one title and author
//   search each, at most 40 per run
// - one request at a time, at least 1.1 seconds apart
// - a 403, 429, server error or network error stops the run quietly
//
// A book is marked olChecked only when it was part of a successful response,
// found or not. That stops the endless re-fetching without locking in a
// failure.

import type { Book } from './types';
import { mapSubjectsToGenres } from './genres';

const SEARCH_URL = 'https://openlibrary.org/search.json';
export const ISBN_BATCH_SIZE = 15;
export const MAX_TITLE_LOOKUPS = 40;
export const REQUEST_SPACING_MS = 1100;

interface Doc {
  key?: string;
  title?: string;
  isbn?: string[];
  cover_i?: number;
  subject?: string[];
}

export interface LookupProgress {
  checked: number;
  total: number;
}

export interface LookupOptions {
  /** Called after every request that changed something, with the full updated list. */
  onBatch?: (books: Book[], progress: LookupProgress) => void;
  signal?: AbortSignal;
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export function needsLookup(book: Book): boolean {
  return book.olChecked !== true;
}

export function countUnchecked(books: Book[]): number {
  return books.filter(needsLookup).length;
}

function isbnsOf(book: Book): string[] {
  return [book.isbn13, book.isbn].filter((v): v is string => !!v);
}

/** Of the docs that list one of the book's ISBNs, prefer one with a cover, then the one with more subjects. */
export function pickDoc(book: Book, docs: Doc[]): Doc | null {
  const wanted = new Set(isbnsOf(book));
  const matches = docs.filter(doc => doc.isbn?.some(isbn => wanted.has(isbn)));
  if (matches.length === 0) return null;
  return matches.sort((a, b) =>
    (Number(typeof b.cover_i === 'number') - Number(typeof a.cover_i === 'number'))
    || ((b.subject?.length ?? 0) - (a.subject?.length ?? 0)),
  )[0];
}

function applyDoc(book: Book, doc: Doc | null): Book {
  const next: Book = { ...book, olChecked: true };
  if (!doc) return next;
  if (typeof doc.cover_i === 'number') next.coverId = doc.cover_i;
  if (book.genres.length === 0 && doc.subject?.length) {
    const genres = mapSubjectsToGenres(doc.subject);
    if (genres.length > 0) next.genres = genres;
  }
  return next;
}

type Fetched = { ok: true; docs: Doc[] } | { ok: false };

export async function lookupBooks(books: Book[], options: LookupOptions = {}): Promise<Book[]> {
  const fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init));
  const sleep = options.sleep ?? (ms => new Promise<void>(resolve => setTimeout(resolve, ms)));
  const now = options.now ?? (() => Date.now());
  const { signal, onBatch } = options;

  const current = [...books];
  const indexById = new Map(current.map((book, i) => [book.id, i]));
  const unchecked = current.filter(needsLookup);
  // Read books first, then the rest.
  const work = [
    ...unchecked.filter(b => b.exclusiveShelf === 'read'),
    ...unchecked.filter(b => b.exclusiveShelf !== 'read'),
  ];
  const total = work.length;
  let checked = 0;
  let lastStart = -Infinity;

  async function request(params: Record<string, string>): Promise<Fetched> {
    const wait = lastStart + REQUEST_SPACING_MS - now();
    if (wait > 0) await sleep(wait);
    if (signal?.aborted) return { ok: false };
    lastStart = now();
    try {
      const response = await fetchImpl(`${SEARCH_URL}?${new URLSearchParams(params)}`, { signal });
      if (response.status !== 200) return { ok: false };
      const body = await response.json() as { docs?: Doc[] };
      return { ok: true, docs: Array.isArray(body.docs) ? body.docs : [] };
    } catch {
      return { ok: false };
    }
  }

  function update(book: Book, doc: Doc | null) {
    const i = indexById.get(book.id);
    if (i === undefined) return;
    current[i] = applyDoc(current[i], doc);
    checked++;
  }

  const withIsbn = work.filter(b => isbnsOf(b).length > 0);
  const titleQueue: Book[] = work.filter(b => isbnsOf(b).length === 0);
  const isbnMisses: Book[] = [];

  for (let start = 0; start < withIsbn.length; start += ISBN_BATCH_SIZE) {
    const batch = withIsbn.slice(start, start + ISBN_BATCH_SIZE);
    const terms = batch.flatMap(isbnsOf);
    const result = await request({
      q: `isbn:(${terms.join(' OR ')})`,
      fields: 'key,title,isbn,cover_i,subject',
      limit: '40',
    });
    if (!result.ok) return current;
    for (const book of batch) {
      const doc = pickDoc(book, result.docs);
      if (!doc) isbnMisses.push(book);
      update(book, doc);
    }
    onBatch?.([...current], { checked, total });
  }

  // Books without an ISBN, then books whose ISBN found nothing, by title and author.
  const byTitle = [...titleQueue, ...isbnMisses].slice(0, MAX_TITLE_LOOKUPS);
  for (const book of byTitle) {
    const result = await request({
      title: book.title,
      author: book.author,
      fields: 'key,title,cover_i,subject',
      limit: '1',
    });
    if (!result.ok) return current;
    const doc = result.docs[0] ?? null;
    if (titleQueue.includes(book)) {
      update(book, doc);
    } else if (doc) {
      // Already marked checked by the ISBN pass. Fill in what it found.
      const i = indexById.get(book.id)!;
      current[i] = { ...applyDoc(current[i], doc), olChecked: true };
    }
    onBatch?.([...current], { checked, total });
  }

  return current;
}
