// The slim book shape sent to the AI routes, and the server-side code that
// caps it and turns it into prompt text.
//
// toPromptBooks runs in the browser. Everything else runs on the server.
// libraryBlock must give exactly the same text for the same library on every
// call, whatever the feature, so Gemini's prompt cache can match it.

import { z } from 'zod';
import type { Book } from '../types';
import { formatGenreName } from '../genre-normalizer';
import {
  MAX_AUTHOR_CHARS, MAX_CURRENTLY_READING_BOOKS, MAX_GENRE_CHARS, MAX_GENRES_PER_BOOK, MAX_LIBRARY_CHARS,
  MAX_LONG_REVIEW_CHARS, MAX_LONG_REVIEWS, MAX_READ_BOOKS, MAX_REVIEW_CHARS, MAX_SHELF_CHARS,
  MAX_SHELVES_PER_BOOK, MAX_TITLE_CHARS, MAX_TO_READ_BOOKS, MAX_YEAR_BOOKS,
} from './limits';
import type { LibraryMeta } from './schemas';

export type PromptShelf = 'read' | 'currently-reading' | 'to-read';

export interface PromptBook {
  title: string;
  author: string;
  shelf: PromptShelf;
  rating: number | null;
  /** Goodreads community average. Only sent for books the user rated. */
  avgRating: number | null;
  dateRead: string | null;
  dateAdded: string | null;
  genres: string[];
  /** The user's own shelves, such as "favs" or "dnf". */
  shelves: string[];
  /** Times read, only when 2 or more. */
  readCount: number | null;
  review: string | null;
}

function cut(value: string, max: number): string {
  return value.length > max ? value.slice(0, max).trimEnd() : value;
}

function recencyKey(book: PromptBook): string {
  return book.shelf === 'read' ? (book.dateRead || book.dateAdded || '') : (book.dateAdded || '');
}

/** Newest first; ties broken by title and author so the order is stable. */
function byNewest(a: PromptBook, b: PromptBook): number {
  const ka = recencyKey(a);
  const kb = recencyKey(b);
  if (ka !== kb) return ka < kb ? 1 : -1;
  if (a.title !== b.title) return a.title < b.title ? -1 : 1;
  return a.author < b.author ? -1 : a.author > b.author ? 1 : 0;
}

/**
 * Reviews come in cut to MAX_LONG_REVIEW_CHARS. The newest MAX_LONG_REVIEWS
 * reviews that are longer than MAX_REVIEW_CHARS keep that length; every other
 * review is cut to MAX_REVIEW_CHARS. Order of the books is unchanged.
 */
export function fitReviews(books: PromptBook[]): PromptBook[] {
  const long = books.filter(b => b.review && b.review.length > MAX_REVIEW_CHARS).sort(byNewest);
  const keep = new Set(long.slice(0, MAX_LONG_REVIEWS));
  return books.map(b => {
    if (!b.review || keep.has(b) || b.review.length <= MAX_REVIEW_CHARS) return b;
    return { ...b, review: cut(b.review, MAX_REVIEW_CHARS) };
  });
}

// ---------- Browser ----------

/** Keep read, currently-reading and to-read books, with just the fields the prompts use. */
export function toPromptBooks(books: Book[]): PromptBook[] {
  const out: PromptBook[] = [];
  for (const book of books) {
    const shelf = book.exclusiveShelf;
    if (shelf !== 'read' && shelf !== 'to-read' && shelf !== 'currently-reading') continue;
    const rating = book.myRating ?? null;
    out.push({
      title: cut(book.title ?? '', MAX_TITLE_CHARS),
      author: cut(book.author ?? '', MAX_AUTHOR_CHARS),
      shelf,
      rating,
      avgRating: rating && book.averageRating ? Math.round(book.averageRating * 100) / 100 : null,
      dateRead: book.dateRead ?? null,
      dateAdded: book.dateAdded ?? null,
      genres: (book.genres ?? []).slice(0, MAX_GENRES_PER_BOOK),
      shelves: (book.shelves ?? []).slice(0, MAX_SHELVES_PER_BOOK).map(s => cut(s, MAX_SHELF_CHARS)),
      // Goodreads can keep a read count on a book moved back to to-read. Only count finished or current reads.
      readCount: shelf !== 'to-read' && book.readCount && book.readCount >= 2 ? book.readCount : null,
      review: book.myReview ? cut(reviewText(book.myReview), MAX_LONG_REVIEW_CHARS) || null : null,
    });
  }
  return fitReviews(out);
}

// ---------- Server: validation ----------

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const dateField = z.string().regex(YMD).nullable().optional().catch(null).transform(v => v ?? null);

/** A list of short labels. Entries that are not strings are dropped. */
const shortText = (max: number) => z.array(z.unknown()).optional().catch([]).transform(list =>
  (list ?? [])
    .filter((g): g is string => typeof g === 'string')
    .map(g => cut(clean(g), max))
    .filter(Boolean));

/** Lenient: bad optional fields become null; a book without title or author is dropped. */
const promptBookSchema = z.object({
  title: z.string().transform(v => cut(clean(v), MAX_TITLE_CHARS)).pipe(z.string().min(1)),
  author: z.string().transform(v => cut(clean(v), MAX_AUTHOR_CHARS)).pipe(z.string().min(1)),
  shelf: z.enum(['read', 'currently-reading', 'to-read']),
  // Goodreads ratings are whole stars. Readwise and StoryGraph allow quarter stars (0.25 to 5).
  rating: z.number().min(0.25).max(5).refine(v => Number.isInteger(v * 4)).nullable().optional().catch(null).transform(v => v ?? null),
  avgRating: z.number().min(1).max(5).nullable().optional().catch(null)
    .transform(v => (v == null ? null : Math.round(v * 100) / 100)),
  dateRead: dateField,
  dateAdded: dateField,
  genres: shortText(MAX_GENRE_CHARS).transform(list => list.slice(0, MAX_GENRES_PER_BOOK)),
  shelves: shortText(MAX_SHELF_CHARS).transform(list => list.slice(0, MAX_SHELVES_PER_BOOK)),
  readCount: z.number().int().min(2).max(1000).nullable().optional().catch(null).transform(v => v ?? null),
  review: z.string().nullable().optional().catch(null).transform(v => {
    if (!v) return null;
    const c = cut(reviewText(v), MAX_LONG_REVIEW_CHARS);
    return c || null;
  }),
}).transform(b => ({
  ...b,
  avgRating: b.rating ? b.avgRating : null,
  readCount: b.shelf === 'to-read' ? null : b.readCount,
}));

/** Strip newlines, pipes and control characters, collapse spaces. */
export function clean(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' };

/**
 * Review text as plain words. Goodreads exports reviews with HTML line
 * breaks (<br/>), which would waste the review budget.
 */
export function reviewText(value: string): string {
  return clean(
    value
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/?[a-z][^>]*>/gi, '')
      .replace(/&(?:amp|quot|#39|apos|lt|gt|nbsp);/g, m => ENTITIES[m]),
  );
}

/** Validate untrusted input. Entries that are not usable books are dropped. */
export function validateBooks(input: unknown[]): PromptBook[] {
  const out: PromptBook[] = [];
  for (const item of input) {
    const parsed = promptBookSchema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return fitReviews(out);
}

// ---------- Server: ordering and caps ----------

export interface CappedLibrary {
  books: PromptBook[];
  meta: LibraryMeta;
}

/**
 * Validate, keep the most recent books, then fit the text budget by dropping
 * reviews from the oldest books, then to-read books, then currently-reading
 * books, then the oldest read books.
 * Returned books are in prompt order: read, then currently reading, then
 * to-read, each newest first.
 */
export function capLibrary(input: unknown[], maxChars: number = MAX_LIBRARY_CHARS): CappedLibrary {
  const valid = validateBooks(input);
  const read = valid.filter(b => b.shelf === 'read').sort(byNewest);
  const reading = valid.filter(b => b.shelf === 'currently-reading').sort(byNewest);
  const toRead = valid.filter(b => b.shelf === 'to-read').sort(byNewest);
  const readTotal = read.length;
  const toReadTotal = toRead.length;

  let keptRead = read.slice(0, MAX_READ_BOOKS);
  let keptReading = reading.slice(0, MAX_CURRENTLY_READING_BOOKS);
  let keptToRead = toRead.slice(0, MAX_TO_READ_BOOKS);
  let reviewsDropped = 0;

  // Line lengths, so we can trim without reformatting everything each step.
  const lineLength = (b: PromptBook) => formatBookLine(b).length + 1;
  let total = header([...keptRead, ...keptReading, ...keptToRead]).length + 1
    + [...keptRead, ...keptReading, ...keptToRead].reduce((sum, b) => sum + lineLength(b), 0);

  if (total > maxChars) {
    // 1. Drop reviews, oldest books first (read, then currently reading, then to-read).
    const oldestFirst = [...keptRead, ...keptReading, ...keptToRead].reverse();
    const withoutReview = new Map<PromptBook, PromptBook>();
    for (const book of oldestFirst) {
      if (total <= maxChars) break;
      if (!book.review) continue;
      const stripped = { ...book, review: null };
      total -= lineLength(book) - lineLength(stripped);
      withoutReview.set(book, stripped);
      reviewsDropped++;
    }
    const swap = (list: PromptBook[]) => list.map(b => withoutReview.get(b) ?? b);
    keptRead = swap(keptRead);
    keptReading = swap(keptReading);
    keptToRead = swap(keptToRead);

    // 2. Drop to-read books, then currently-reading books, then read books, oldest first.
    const dropOldest = (list: PromptBook[]) => {
      while (total > maxChars && list.length > 0) {
        total -= lineLength(list[list.length - 1]);
        list = list.slice(0, -1);
      }
      return list;
    };
    keptToRead = dropOldest(keptToRead);
    keptReading = dropOldest(keptReading);
    keptRead = dropOldest(keptRead);
  }

  return {
    books: [...keptRead, ...keptReading, ...keptToRead],
    meta: {
      readUsed: keptRead.length,
      readTotal,
      toReadUsed: keptToRead.length,
      toReadTotal,
      reviewsDropped,
    },
  };
}

// ---------- Server: prompt text ----------

/** Only Goodreads exports have average ratings, so other libraries never hear about them. */
const avgColumn = (books: PromptBook[]) => (books.some(b => avgText(b)) ? 'Goodreads average rating | ' : '');

const header = (books: PromptBook[]) => [
  `Each line: SHELF | month read | your rating | ${avgColumn(books)}title | author | genres | your shelves | times read | your review. Empty parts are left out.`,
  'SHELF is READ, READING NOW (started, not finished) or TO-READ.',
  '"your shelves" are labels the user made. A shelf like favs or favorites marks favorites, and one like dnf or partially-read marks books they gave up on.',
  '"read N times" marks a reread, a strong sign the user loves the book.',
  ...(avgColumn(books)
    ? ['A big gap between "your rating" and the Goodreads average shows where the user disagrees with most readers.']
    : []),
].join('\n');

const SHELF_LABEL: Record<PromptShelf, string> = {
  'read': 'READ',
  'currently-reading': 'READING NOW',
  'to-read': 'TO-READ',
};

function ratingText(rating: number | null): string {
  return rating ? `${rating}/5` : '';
}

function avgText(book: PromptBook): string {
  return book.rating && book.avgRating ? `avg ${book.avgRating.toFixed(2)}` : '';
}

function genreText(genres: string[]): string {
  return genres.map(g => formatGenreName(g)).join(', ');
}

function shelvesText(shelves: string[]): string {
  return shelves.length ? `shelves: ${shelves.map(clean).join(', ')}` : '';
}

function readCountText(count: number | null): string {
  return count && count >= 2 ? `read ${count} times` : '';
}

function formatBookLine(book: PromptBook): string {
  const parts = [
    SHELF_LABEL[book.shelf],
    book.shelf === 'read' && book.dateRead ? book.dateRead.slice(0, 7) : '',
    ratingText(book.rating),
    avgText(book),
    clean(book.title),
    clean(book.author),
    genreText(book.genres),
    shelvesText(book.shelves),
    readCountText(book.readCount),
    book.review ? `"${clean(book.review)}"` : '',
  ];
  return parts.filter(Boolean).join(' | ');
}

/** One line per book: read books newest first, then currently reading, then to-read. */
export function formatLibrary(books: PromptBook[]): string {
  const shelf = (s: PromptShelf) => books.filter(b => b.shelf === s).sort(byNewest).map(formatBookLine);
  return [header(books), ...shelf('read'), ...shelf('currently-reading'), ...shelf('to-read')].join('\n');
}

const SERIES_SUFFIX = /\(([^()]+?),?\s*#\s*\d+(?:\.\d+)?(?:-\d+)?\)\s*$/;

/** Series name from a Goodreads title suffix such as "(The Kingkiller Chronicle, #1)". */
export function seriesName(title: string): string | null {
  const match = SERIES_SUFFIX.exec(title);
  return match ? match[1].trim() : null;
}

function countBy<T>(items: T[], key: (item: T) => string | null): [string, number][] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/** Series the reader has started, from the titles of books they have read or are reading. */
export function startedSeries(books: PromptBook[]): string[] {
  const names = new Set<string>();
  for (const book of books) {
    if (book.shelf === 'to-read') continue;
    const name = seriesName(book.title);
    if (name) names.add(name);
  }
  return [...names].sort();
}

/** Numbers computed in code, so the model does not have to count. */
export function libraryFacts(books: PromptBook[]): string {
  const read = books.filter(b => b.shelf === 'read');
  const reading = books.filter(b => b.shelf === 'currently-reading');
  const toRead = books.filter(b => b.shelf === 'to-read');
  const rated = read.filter(b => b.rating);
  const avg = rated.length ? rated.reduce((s, b) => s + (b.rating ?? 0), 0) / rated.length : 0;

  const lines: string[] = ['LIBRARY FACTS (computed exactly; use these numbers instead of counting)'];
  lines.push(`Books read: ${read.length}. Currently reading: ${reading.length}. Books on the to-read shelf: ${toRead.length}.`);
  if (reading.length) {
    lines.push(`Reading now: ${[...reading].sort(byNewest).slice(0, 10).map(b => `${b.title} by ${b.author}`).join('; ')}.`);
  }
  if (rated.length) {
    // Quarter-star ratings count toward the nearest whole star
    const stars = [5, 4, 3, 2, 1].map(n => `${n} stars: ${rated.filter(b => Math.max(1, Math.round(b.rating ?? 0)) === n).length}`).join(', ');
    lines.push(`Average rating: ${avg.toFixed(2)} from ${rated.length} rated books (${stars}).`);
  } else {
    lines.push('No rated books.');
  }

  const years = read.map(b => (b.dateRead ? Number(b.dateRead.slice(0, 4)) : null)).filter((y): y is number => y !== null);
  if (years.length) {
    const maxYear = Math.max(...years);
    const minYear = Math.max(Math.min(...years), maxYear - 9);
    const perYear: string[] = [];
    for (let y = maxYear; y >= minYear; y--) {
      perYear.push(`${y}: ${years.filter(v => v === y).length}`);
    }
    lines.push(`Books read per year: ${perYear.join(', ')}.`);
  }

  const authors = countBy(read, b => b.author).slice(0, 10);
  if (authors.length) {
    lines.push(`Most read authors: ${authors.map(([a, n]) => `${a} (${n})`).join(', ')}.`);
  }

  const genres = countBy(read.flatMap(b => b.genres.map(g => ({ g }))), x => formatGenreName(x.g)).slice(0, 8);
  if (genres.length) {
    lines.push(`Most common genres among read books: ${genres.map(([g, n]) => `${g} (${n})`).join(', ')}.`);
  }

  lines.push(`Books with your review: ${books.filter(b => b.review).length}.`);

  const shelves = countBy(books.flatMap(b => b.shelves.map(s => ({ s }))), x => x.s).slice(0, 12);
  if (shelves.length) {
    lines.push(`Your own shelves, with book counts: ${shelves.map(([s, n]) => `${s} (${n})`).join(', ')}.`);
  }

  const rereads = books.filter(b => b.readCount && b.readCount >= 2)
    .sort((a, b) => (b.readCount! - a.readCount!) || byNewest(a, b))
    .slice(0, 10);
  if (rereads.length) {
    lines.push(`Books you have read more than once: ${rereads.map(b => `${b.title} (${b.readCount} times)`).join('; ')}.`);
  }

  const gaps = rated.filter(b => b.avgRating).map(b => ({ b, gap: b.rating! - b.avgRating! }));
  const gapText = (list: typeof gaps) => list
    .map(({ b }) => `${b.title} (you ${b.rating}, average ${b.avgRating!.toFixed(2)})`).join('; ');
  const above = gaps.filter(g => g.gap >= 1).sort((x, y) => (y.gap - x.gap) || byNewest(x.b, y.b)).slice(0, 5);
  const below = gaps.filter(g => g.gap <= -1).sort((x, y) => (x.gap - y.gap) || byNewest(x.b, y.b)).slice(0, 5);
  if (above.length) lines.push(`Rated well above the Goodreads average: ${gapText(above)}.`);
  if (below.length) lines.push(`Rated well below the Goodreads average: ${gapText(below)}.`);

  const series = startedSeries(books);
  lines.push(series.length ? `Series already started: ${series.join('; ')}.` : 'Series already started: none found.');
  return lines.join('\n');
}

/** Facts block followed by the book list. Identical text for the same library. */
export function libraryBlock(books: PromptBook[]): string {
  return `${libraryFacts(books)}\n\nYOUR BOOKS\n${formatLibrary(books)}`;
}

// ---------- Server: year summary ----------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Books read in one year, capped, in date order. */
export function yearBooks(input: unknown[], year: number): PromptBook[] {
  const prefix = `${year}-`;
  const inYear = validateBooks(input)
    .filter(b => b.shelf === 'read' && b.dateRead?.startsWith(prefix));
  const byDate = (a: PromptBook, b: PromptBook) =>
    (a.dateRead! < b.dateRead! ? -1 : a.dateRead! > b.dateRead! ? 1 : a.title < b.title ? -1 : 1);
  if (inYear.length <= MAX_YEAR_BOOKS) return inYear.sort(byDate);
  // Keep the books with a rating or review first, then restore date order.
  const scored = [...inYear].sort((a, b) => {
    const sa = (a.rating ? 1 : 0) + (a.review ? 1 : 0);
    const sb = (b.rating ? 1 : 0) + (b.review ? 1 : 0);
    return (sb - sa) || byDate(a, b);
  });
  return scored.slice(0, MAX_YEAR_BOOKS).sort(byDate);
}

/** One line per book, starting with the month: `Mar | Title | Author | 4/5 | avg 4.10 | genres | shelves | times read | "review"`. */
export function yearBlock(books: PromptBook[], year: number): string {
  const lines = books.map(b => {
    const month = MONTHS[Number(b.dateRead!.slice(5, 7)) - 1] ?? '';
    return [
      month, clean(b.title), clean(b.author), ratingText(b.rating), avgText(b), genreText(b.genres),
      shelvesText(b.shelves), readCountText(b.readCount),
      b.review ? `"${clean(b.review)}"` : '',
    ].filter(Boolean).join(' | ');
  });
  return [
    `BOOKS YOU READ IN ${year} (${books.length} books, in the order you finished them)`,
    `Each line: month | title | author | your rating | ${avgColumn(books)}genres | your shelves | times read | your review. Empty parts are left out.`,
    ...lines,
  ].join('\n');
}
