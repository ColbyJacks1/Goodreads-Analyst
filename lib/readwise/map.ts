// Turns Readwise Books data into the app's Book and ReadingSession shapes.
// Runs in the browser, because dates need the user's own time zone.

import type { Book, ReadingSession, SessionDevice } from '../types';
import { cleanIsbn, cleanText } from '../csv-parser';
import { toYmd } from '../dates';
import type { ReadwiseBook, ReadwiseSession } from './types';

type Shelf = Book['exclusiveShelf'];

/** Readwise shelf -> the app's shelf plus an extra label. Unlisted shelves are skipped. */
const STATUS_MAP: Record<string, { shelf: Shelf; extra?: string }> = {
  finished: { shelf: 'read' },
  // Many Goodreads users shelve DNFs as read plus a "dnf" shelf, and the AI prompt already reads it that way.
  did_not_finish: { shelf: 'read', extra: 'dnf' },
  currently_reading: { shelf: 'currently-reading' },
  paused: { shelf: 'currently-reading', extra: 'paused' },
  want_to_read: { shelf: 'to-read' },
  interested: { shelf: 'to-read', extra: 'interested' },
};

const MIDNIGHT_UTC = /^(\d{4}-\d{2}-\d{2})T00:00:00(\.0+)?(Z|\+00:00)$/;

/**
 * A Readwise timestamp as YYYY-MM-DD in the browser's time zone.
 * Exactly midnight UTC is a date-only value (books imported from Goodreads
 * look like this), so it keeps its UTC date instead of moving back a day.
 */
export function readwiseDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const midnight = MIDNIGHT_UTC.exec(value);
  if (midnight) return midnight[1];
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : toYmd(date);
}

/** Readwise ratings go from 0.25 to 5 in 0.25 steps. 0 or anything odd becomes null. */
export function readwiseRating(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const rounded = Math.round(value * 4) / 4;
  return rounded >= 0.25 && rounded <= 5 ? rounded : null;
}

function positiveInt(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : null;
}

function yearOf(value: string | null | undefined): number | null {
  const match = /^(\d{4})/.exec(value ?? '');
  if (!match) return null;
  const year = Number(match[1]);
  return year >= 1500 && year <= new Date().getFullYear() + 1 ? year : null;
}

/** Map one Readwise book, or null when it should be left out. */
export function mapReadwiseBook(raw: ReadwiseBook): Book | null {
  const status = STATUS_MAP[raw.status];
  if (!status) return null; // unsorted, deleted, or a shelf we do not know
  const title = cleanText(raw.title ?? undefined);
  const author = cleanText(raw.author ?? undefined);
  if (!title || !author) return null;

  const isbn = cleanIsbn(raw.product?.isbn ?? undefined);
  const year = yearOf(raw.product?.publishing_date);
  const finishedShelf = raw.status === 'finished' || raw.status === 'did_not_finish';

  return {
    id: `rw_${raw.id}`,
    bookId: String(raw.id),
    title,
    author,
    isbn: isbn && isbn.length === 10 ? isbn : null,
    isbn13: isbn && isbn.length === 13 ? isbn : null,
    myRating: readwiseRating(raw.rating),
    averageRating: null,
    pages: positiveInt(raw.manual_total_pages) ?? positiveInt(raw.product?.page_count),
    // Readwise only has the edition's date, so reprints look newer than they are.
    yearPublished: year,
    originalPublicationYear: year,
    dateRead: finishedShelf ? readwiseDate(raw.finished_reading_at) : null,
    // Books Readwise copied from Goodreads all share the import day as "created", which says
    // nothing about when the user added them. Leave it out so it cannot skew sorting or pace.
    dateAdded: raw.creation_origin === 'goodreads' ? null : readwiseDate(raw.created),
    dateStarted: readwiseDate(raw.started_reading_at),
    exclusiveShelf: status.shelf,
    shelves: status.extra ? [status.extra] : [],
    readCount: null,
    myReview: cleanText(raw.review ?? undefined),
    genres: [],
    source: 'readwise',
  };
}

export function mapReadwiseBooks(raw: ReadwiseBook[]): Book[] {
  const books: Book[] = [];
  for (const item of raw) {
    const book = mapReadwiseBook(item);
    if (book) books.push(book);
  }
  return books;
}

export function deviceFromType(type: string | null | undefined): SessionDevice {
  switch ((type ?? '').toLowerCase()) {
    case 'handset':
    case 'phone':
      return 'phone';
    case 'tablet':
      return 'tablet';
    case 'desktop':
    case 'computer':
      return 'computer';
    default:
      return 'other';
  }
}

const formatters = new Map<string, Intl.DateTimeFormat | null>();

/** Hour and date parts in a time zone, or null when the zone is not valid. */
function zoneFormatter(timeZone: string): Intl.DateTimeFormat | null {
  if (!formatters.has(timeZone)) {
    try {
      formatters.set(timeZone, new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        hourCycle: 'h23',
      }));
    } catch {
      formatters.set(timeZone, null);
    }
  }
  return formatters.get(timeZone) ?? null;
}

/** Start hour and local date of a moment, in the session's zone or else the browser's. */
function localParts(date: Date, timeZone: string | null): { hour: number; ymd: string } {
  const formatter = timeZone ? zoneFormatter(timeZone) : null;
  if (formatter) {
    const parts = Object.fromEntries(formatter.formatToParts(date).map(p => [p.type, p.value]));
    return { hour: Number(parts.hour) % 24, ymd: `${parts.year}-${parts.month}-${parts.day}` };
  }
  return { hour: date.getHours(), ymd: toYmd(date) };
}

function weekdayOf(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function fraction(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : null;
}

/** Map one session, or null when it should be left out. */
export function mapReadwiseSession(raw: ReadwiseSession, bookIds: Set<string>): ReadingSession | null {
  if (raw.is_deleted) return null;
  const bookId = String(raw.book_id);
  if (!bookIds.has(bookId)) return null;
  const seconds = positiveInt(raw.total_time_seconds);
  if (!seconds) return null;
  const started = new Date(raw.started_at);
  if (Number.isNaN(started.getTime())) return null;

  const { hour, ymd } = localParts(started, raw.timezone);
  const localDate = raw.local_date && /^\d{4}-\d{2}-\d{2}$/.test(raw.local_date) ? raw.local_date : ymd;

  return {
    bookId,
    startedAt: started.toISOString(),
    seconds,
    localDate,
    hour,
    weekday: weekdayOf(localDate),
    pctStart: fraction(raw.percent_at_start),
    pctEnd: fraction(raw.percent_at_end),
    device: deviceFromType(raw.device_type),
  };
}

/** Sessions for books in the library, oldest first. */
export function mapReadwiseSessions(raw: ReadwiseSession[], books: Book[]): ReadingSession[] {
  const bookIds = new Set(books.map(b => b.bookId));
  const sessions: ReadingSession[] = [];
  for (const item of raw) {
    const session = mapReadwiseSession(item, bookIds);
    if (session) sessions.push(session);
  }
  return sessions.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}
