// Turns rows of a StoryGraph library export into the app's Book shape.

import type { Book } from './types';
import { cleanIsbn, cleanText, generateId, parseDate, parseRating, parseReadCount, parseShelves } from './csv-parser';

/** The StoryGraph columns the app uses. The export has no page count, publication year or average rating. */
export interface StoryGraphRow {
  'Title': string;
  'Authors': string;
  'ISBN/UID': string;
  'Read Status': string;
  'Date Added': string;
  'Last Date Read': string;
  'Dates Read': string;
  'Read Count': string;
  'Star Rating': string;
  'Review': string;
  'Tags': string;
}

/** StoryGraph status -> the app's shelf plus an extra label, the same way Readwise shelves are mapped. */
const STATUS_MAP: Record<string, { shelf: Book['exclusiveShelf']; extra?: string }> = {
  'read': { shelf: 'read' },
  'did-not-finish': { shelf: 'read', extra: 'dnf' },
  'currently-reading': { shelf: 'currently-reading' },
  'paused': { shelf: 'currently-reading', extra: 'paused' },
  'to-read': { shelf: 'to-read' },
};

const DATE = String.raw`\d{4}/\d{1,2}/\d{1,2}`;
const RANGE = new RegExp(`^(${DATE})?\\s*-\\s*(${DATE})?$`);
const SINGLE = new RegExp(`^${DATE}$`);

interface ReadDates {
  start: string | null;
  end: string | null;
}

/**
 * The "Dates Read" column: one entry per read, separated by commas. An entry
 * is "start-end" with either side possibly missing, or just the finish date.
 */
export function parseDatesRead(value: string | undefined): ReadDates[] {
  const reads: ReadDates[] = [];
  for (const part of (value ?? '').split(',')) {
    const entry = part.trim();
    const range = RANGE.exec(entry);
    if (range && (range[1] || range[2])) {
      reads.push({ start: parseDate(range[1]), end: parseDate(range[2]) });
    } else if (SINGLE.test(entry)) {
      reads.push({ start: null, end: parseDate(entry) });
    }
  }
  return reads;
}

/** Start and finish of the read that counts: the open one for a book in progress, else the latest finished one. */
function pickDates(row: StoryGraphRow, finished: boolean): { dateStarted: string | null; dateRead: string | null } {
  const reads = parseDatesRead(row['Dates Read']);
  if (!finished) {
    const starts = reads.filter(r => r.start && !r.end).map(r => r.start!).sort();
    return { dateStarted: starts.at(-1) ?? null, dateRead: null };
  }
  const latestEnd = reads.map(r => r.end).filter((d): d is string => !!d).sort().at(-1) ?? null;
  const dateRead = parseDate(row['Last Date Read']) ?? latestEnd;
  const start = reads.find(r => r.end === dateRead && r.start)?.start ?? null;
  return { dateStarted: start && dateRead && start <= dateRead ? start : null, dateRead };
}

/** Ratings go from 0.25 to 5 in 0.25 steps. Anything else is rounded to a step or dropped. */
function storyGraphRating(value: string | undefined): number | null {
  const rating = parseRating(value);
  if (rating === null) return null;
  const rounded = Math.round(rating * 4) / 4;
  return rounded >= 0.25 && rounded <= 5 ? rounded : null;
}

/** Map one row, or null when it has no title, author or known reading status. */
export function mapStoryGraphRow(row: StoryGraphRow): Book | null {
  const status = STATUS_MAP[(row['Read Status'] ?? '').trim().toLowerCase()];
  const title = cleanText(row['Title']);
  // Co-authors share one comma-separated column. Keep the first, like the Goodreads "Author" column.
  const author = cleanText((row['Authors'] ?? '').split(',').find(name => name.trim()));
  if (!status || !title || !author) return null;

  // This column holds an Amazon ID for some Kindle books. cleanIsbn drops those.
  const isbn = cleanIsbn(row['ISBN/UID']);
  const shelves = parseShelves(row['Tags']);
  if (status.extra && !shelves.includes(status.extra)) shelves.push(status.extra);

  return {
    id: generateId(),
    bookId: '',
    title,
    author,
    isbn: isbn?.length === 10 ? isbn : null,
    isbn13: isbn?.length === 13 ? isbn : null,
    myRating: storyGraphRating(row['Star Rating']),
    averageRating: null,
    pages: null,
    yearPublished: null,
    originalPublicationYear: null,
    ...pickDates(row, status.shelf === 'read'),
    dateAdded: parseDate(row['Date Added']),
    exclusiveShelf: status.shelf,
    shelves,
    readCount: parseReadCount(row['Read Count']),
    myReview: cleanText(row['Review']),
    genres: [],
    source: 'storygraph',
  };
}
