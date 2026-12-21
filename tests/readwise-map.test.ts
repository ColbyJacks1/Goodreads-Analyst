import { describe, it, expect } from 'vitest';
import {
  mapReadwiseBook,
  mapReadwiseBooks,
  mapReadwiseSession,
  mapReadwiseSessions,
  readwiseDate,
  readwiseRating,
  deviceFromType,
} from '@/lib/readwise/map';
import { mockReadwiseBooks, mockReadwiseSessions } from '@/lib/readwise/mock-data';
import type { ReadwiseBook, ReadwiseSession } from '@/lib/readwise/types';

const raw = mockReadwiseBooks();
const books = mapReadwiseBooks(raw);
const byTitle = (title: string) => books.find(b => b.title === title)!;

function rawBook(over: Partial<ReadwiseBook>): ReadwiseBook {
  return {
    id: 1, title: 'T', author: 'A', status: 'finished', rating: null, review: null,
    started_reading_at: null, finished_reading_at: null, created: null, creation_origin: null,
    manual_total_pages: null, product: null, ...over,
  };
}

function rawSession(over: Partial<ReadwiseSession>): ReadwiseSession {
  return {
    id: 1, book_id: 101, started_at: '2026-03-10T04:30:00Z', total_time_seconds: 1200,
    timezone: 'America/Chicago', local_date: null, percent_at_start: 0.1, percent_at_end: 0.2,
    device_type: 'Handset', is_deleted: false, ...over,
  };
}

describe('readwiseDate', () => {
  it('keeps the UTC date of a date-only midnight value', () => {
    expect(readwiseDate('2025-11-16T00:00:00Z')).toBe('2025-11-16');
    expect(readwiseDate('2025-11-16T00:00:00.000+00:00')).toBe('2025-11-16');
  });

  it('converts real times to the local date (Los Angeles in tests)', () => {
    // 05:40 UTC on Jan 19 is the evening of Jan 18 in Los Angeles
    expect(readwiseDate('2026-01-19T05:40:00Z')).toBe('2026-01-18');
    expect(readwiseDate('2026-01-19T20:00:00Z')).toBe('2026-01-19');
  });

  it('returns null for empty or broken values', () => {
    expect(readwiseDate(null)).toBeNull();
    expect(readwiseDate('')).toBeNull();
    expect(readwiseDate('not a date')).toBeNull();
  });
});

describe('readwiseRating', () => {
  it('keeps quarter stars', () => {
    expect(readwiseRating(3.75)).toBe(3.75);
    expect(readwiseRating(5)).toBe(5);
    expect(readwiseRating(0.25)).toBe(0.25);
  });

  it('drops zero, out of range and missing values', () => {
    expect(readwiseRating(0)).toBeNull();
    expect(readwiseRating(6)).toBeNull();
    expect(readwiseRating(null)).toBeNull();
    expect(readwiseRating(Number.NaN)).toBeNull();
  });
});

describe('mapReadwiseBooks', () => {
  it('skips unsorted and deleted books', () => {
    expect(raw).toHaveLength(30);
    expect(books).toHaveLength(28);
    expect(books.some(b => b.title === 'A Book I Deleted')).toBe(false);
    expect(books.some(b => b.title === 'Some Uploaded Article Collection')).toBe(false);
  });

  it('maps every shelf', () => {
    expect(books.filter(b => b.exclusiveShelf === 'read')).toHaveLength(21);
    expect(books.filter(b => b.exclusiveShelf === 'currently-reading')).toHaveLength(3);
    expect(books.filter(b => b.exclusiveShelf === 'to-read')).toHaveLength(4);
    expect(byTitle('Babel').shelves).toEqual(['dnf']);
    expect(byTitle('Infinite Jest').shelves).toEqual(['paused']);
    expect(byTitle('Lonesome Dove').shelves).toEqual(['interested']);
    expect(byTitle('Dune').shelves).toEqual([]);
  });

  it('fills the core fields', () => {
    const phm = byTitle('Project Hail Mary');
    expect(phm.id).toBe('rw_101');
    expect(phm.bookId).toBe('101');
    expect(phm.source).toBe('readwise');
    expect(phm.myRating).toBe(4.75);
    expect(phm.isbn13).toBe('9780593135204');
    expect(phm.isbn).toBeNull();
    expect(phm.pages).toBe(476);
    expect(phm.yearPublished).toBe(2021);
    expect(phm.originalPublicationYear).toBe(2021);
    expect(phm.averageRating).toBeNull();
    expect(phm.myReview).toBe('Pure fun. The friendship carries it.');
    expect(phm.dateStarted).toBe('2026-01-02');
    expect(phm.dateRead).toBe('2026-01-18');
    expect(phm.genres).toEqual([]);
  });

  it('keeps Goodreads-imported dates on their own day', () => {
    const tog = byTitle('Throne of Glass');
    expect(tog.dateStarted).toBe('2025-10-24');
    expect(tog.dateRead).toBe('2025-11-16');
  });

  it('drops the import day as the added date for books copied from Goodreads', () => {
    expect(byTitle('Throne of Glass').dateAdded).toBeNull();
    expect(byTitle('Dune').dateAdded).not.toBeNull();
  });

  it('only sets dateRead on finished and DNF books', () => {
    expect(byTitle('Babel').dateRead).not.toBeNull();
    expect(byTitle('Fourth Wing').dateRead).toBeNull();
    expect(byTitle('Middlemarch').dateRead).toBeNull();
  });

  it('handles a book with no catalog match', () => {
    const zine = byTitle('A Local Zine With No Catalog Match');
    expect(zine.isbn).toBeNull();
    expect(zine.isbn13).toBeNull();
    expect(zine.pages).toBeNull();
    expect(zine.yearPublished).toBeNull();
  });

  it('prefers manual pages, sorts ISBN-10s, and skips books without a title or author', () => {
    const book = mapReadwiseBook(rawBook({ manual_total_pages: 200, product: { isbn: '0-7432-7356-5', page_count: 180, publishing_date: null } }))!;
    expect(book.pages).toBe(200);
    expect(book.isbn).toBe('0743273565');
    expect(mapReadwiseBook(rawBook({ title: '  ' }))).toBeNull();
    expect(mapReadwiseBook(rawBook({ author: null }))).toBeNull();
    expect(mapReadwiseBook(rawBook({ status: 'something_new' }))).toBeNull();
  });
});

describe('deviceFromType', () => {
  it('groups device types', () => {
    expect(deviceFromType('Handset')).toBe('phone');
    expect(deviceFromType('Tablet')).toBe('tablet');
    expect(deviceFromType('Desktop')).toBe('computer');
    expect(deviceFromType(null)).toBe('other');
  });
});

describe('mapReadwiseSessions', () => {
  const sessions = mapReadwiseSessions(mockReadwiseSessions(), books);

  it('skips deleted, empty, and unknown-book sessions', () => {
    const rawCount = mockReadwiseSessions().length;
    expect(sessions.length).toBe(rawCount - 4);
    expect(sessions.every(s => s.seconds > 0)).toBe(true);
    expect(sessions.some(s => s.bookId === '999' || s.bookId === '130')).toBe(false);
  });

  it('sorts oldest first', () => {
    const times = sessions.map(s => s.startedAt);
    expect([...times].sort()).toEqual(times);
  });

  it('has no sessions for Goodreads imports', () => {
    expect(sessions.some(s => s.bookId === '117')).toBe(false);
  });

  it('works out the hour and weekday in the session time zone', () => {
    const ids = new Set(['101']);
    // 04:30 UTC on Mar 10 is 23:30 on Mar 9 in Chicago (daylight time started Mar 8)
    const s = mapReadwiseSession(rawSession({}), ids)!;
    expect(s.hour).toBe(23);
    expect(s.localDate).toBe('2026-03-09');
    expect(s.weekday).toBe(1); // Monday
    expect(s.device).toBe('phone');
    expect(s.seconds).toBe(1200);
  });

  it('uses local_date when Readwise sends it', () => {
    const s = mapReadwiseSession(rawSession({ local_date: '2026-03-09' }), new Set(['101']))!;
    expect(s.localDate).toBe('2026-03-09');
  });

  it('falls back to the browser zone for a bad time zone', () => {
    const s = mapReadwiseSession(rawSession({ timezone: 'Not/AZone' }), new Set(['101']))!;
    // Los Angeles in tests: 04:30 UTC is 21:30 PDT on Mar 9
    expect(s.hour).toBe(21);
    expect(s.localDate).toBe('2026-03-09');
  });

  it('clamps positions to 0 to 1', () => {
    const s = mapReadwiseSession(rawSession({ percent_at_start: -0.2, percent_at_end: 1.4 }), new Set(['101']))!;
    expect(s.pctStart).toBe(0);
    expect(s.pctEnd).toBe(1);
  });
});
