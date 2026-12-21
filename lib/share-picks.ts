// Picks what goes on the share images. Plain functions so they can be tested.

import type { Book } from './types';
import { parseYmd, readYear } from './dates';

/** Sort key for a read date, or -1 when there is none. */
function readKey(book: Book): number {
  const p = parseYmd(book.dateRead);
  return p ? p.year * 10_000 + p.month * 100 + p.day : -1;
}

/** The most recently read books, newest first. Books without a read date go last. */
export function recentReads(books: Book[], count = 5): Book[] {
  return books
    .filter(b => b.exclusiveShelf === 'read')
    .sort((a, b) => readKey(b) - readKey(a))
    .slice(0, count);
}

/** Books read in a year: highest rated first, then the most recent. */
export function yearCoverBooks(books: Book[], year: number, count = 5): Book[] {
  return books
    .filter(b => readYear(b.dateRead) === year)
    .sort((a, b) => (b.myRating ?? 0) - (a.myRating ?? 0) || readKey(b) - readKey(a))
    .slice(0, count);
}

/** Longest roast line that still fits the sticker. */
export const MAX_STICKER_CHARS = 150;

/** One roast line for the sticker: the first bullet that fits, or null so the card leaves the sticker out. */
export function pickRoastLine(bullets: string[]): string | null {
  return bullets.map(b => b.trim()).find(b => b.length > 0 && b.length <= MAX_STICKER_CHARS) ?? null;
}
