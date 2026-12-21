import { describe, it, expect } from 'vitest';
import {
  calculateSessionStats, timeOfDay, formatDuration, formatDurationShort, timeOfDayTakeaway, deviceTakeaway,
  sessionsInYear,
} from '@/lib/sessions';
import { mapReadwiseBooks, mapReadwiseSessions } from '@/lib/readwise/map';
import { mockReadwiseBooks, mockReadwiseSessions } from '@/lib/readwise/mock-data';
import type { Book, ReadingSession } from '@/lib/types';

function book(id: string, over: Partial<Book> = {}): Book {
  return {
    id, bookId: id, title: `Book ${id}`, author: 'A', isbn: null, isbn13: null, myRating: null, averageRating: null,
    pages: 300, yearPublished: null, originalPublicationYear: null, dateRead: '2026-01-10', dateAdded: null,
    exclusiveShelf: 'read', myReview: null, genres: [], ...over,
  };
}

function session(bookId: string, localDate: string, hour: number, minutes: number, over: Partial<ReadingSession> = {}): ReadingSession {
  const [y, m, d] = localDate.split('-').map(Number);
  return {
    bookId, startedAt: `${localDate}T${String(hour).padStart(2, '0')}:00:00Z`, seconds: minutes * 60, localDate, hour,
    weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay(), pctStart: null, pctEnd: null, device: 'phone', ...over,
  };
}

describe('timeOfDay', () => {
  it('buckets hours', () => {
    expect(timeOfDay(5)).toBe('morning');
    expect(timeOfDay(11)).toBe('morning');
    expect(timeOfDay(12)).toBe('afternoon');
    expect(timeOfDay(17)).toBe('evening');
    expect(timeOfDay(21)).toBe('evening');
    expect(timeOfDay(22)).toBe('late-night');
    expect(timeOfDay(0)).toBe('late-night');
    expect(timeOfDay(4)).toBe('late-night');
  });
});

describe('formatDuration', () => {
  it('uses minutes under an hour and rounds hours', () => {
    expect(formatDuration(60)).toBe('1 minute');
    expect(formatDuration(2700)).toBe('45 minutes');
    expect(formatDuration(3600)).toBe('1 hour');
    expect(formatDuration(12600)).toBe('3.5 hours');
    expect(formatDuration(223200)).toBe('62 hours');
    expect(formatDurationShort(2700)).toBe('45m');
    expect(formatDurationShort(12600)).toBe('3.5h');
  });
});

describe('calculateSessionStats', () => {
  const books = [book('1', { title: 'Short', pages: 200 }), book('2', { title: 'Long', pages: 600 }), book('3', { shelves: ['dnf'] })];
  const sessions = [
    // Book 1: 2 hours, fully covered
    session('1', '2026-01-05', 22, 60, { pctStart: 0, pctEnd: 0.5 }),
    session('1', '2026-01-06', 23, 60, { pctStart: 0.5, pctEnd: 1, device: 'tablet' }),
    // Book 2: 4.5 hours, fully covered
    session('2', '2026-01-07', 21, 150, { pctStart: 0, pctEnd: 0.5 }),
    session('2', '2026-01-09', 8, 120, { pctStart: 0.5, pctEnd: 0.95 }),
    // DNF book: never counted as a finished book
    session('3', '2026-01-11', 13, 30, { pctStart: 0, pctEnd: 0.9 }),
  ];
  const stats = calculateSessionStats(sessions, books);

  it('adds up time, sessions and days', () => {
    expect(stats.totalSeconds).toBe((60 + 60 + 150 + 120 + 30) * 60);
    expect(stats.sessionCount).toBe(5);
    expect(stats.readingDays).toBe(5);
    expect(stats.averageSessionSeconds).toBe(84 * 60);
    expect(stats.longestSession).toMatchObject({ seconds: 150 * 60, title: 'Long', localDate: '2026-01-07' });
  });

  it('finds the main time of day', () => {
    expect(stats.timeOfDay.find(t => t.key === 'late-night')!.seconds).toBe(120 * 60);
    expect(stats.timeOfDay.find(t => t.key === 'evening')!.seconds).toBe(150 * 60);
    expect(stats.topTimeOfDay?.key).toBe('evening');
    expect(timeOfDayTakeaway(stats)).toEqual({ title: 'An evening reader.', line: '36% of your reading starts between 5 and 10pm.' });
  });

  it('lists weekdays Monday first', () => {
    expect(stats.weekdays.map(d => d.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    // Jan 7 2026 is a Wednesday
    expect(stats.weekdays[2].minutes).toBe(150);
    expect(stats.topWeekday).toBe('Wednesday');
  });

  it('finds the longest run of days in a row', () => {
    expect(stats.longestStreak).toEqual({ days: 3, start: '2026-01-05', end: '2026-01-07' });
  });

  it('counts devices', () => {
    expect(stats.devices).toEqual([
      { device: 'phone', label: 'Phone', count: 4 },
      { device: 'tablet', label: 'Tablet or e-reader', count: 1 },
    ]);
    expect(deviceTakeaway(stats)).toBe('Mostly on your phone');
  });

  it('times finished books with enough coverage, and skips DNFs', () => {
    expect(stats.bookTimes.map(b => b.title)).toEqual(['Short', 'Long']);
    expect(stats.quickestBook?.title).toBe('Short');
    expect(stats.longestBook?.title).toBe('Long');
    expect(stats.averageBookSeconds).toBe(195 * 60);
    // Short: 200 pages / 2h = 100. Long: 600 / 4.5h = 133. Median 117.
    expect(stats.pagesPerHour).toBe(117);
  });

  it('leaves out books whose sessions cover too little', () => {
    const partial = calculateSessionStats([session('1', '2026-01-05', 22, 60, { pctStart: 0, pctEnd: 0.5 })], books);
    expect(partial.bookTimes).toEqual([]);
    expect(partial.quickestBook).toBeNull();
    expect(partial.pagesPerHour).toBeNull();
  });

  it('handles no sessions', () => {
    const empty = calculateSessionStats([], books);
    expect(empty.totalSeconds).toBe(0);
    expect(empty.topTimeOfDay).toBeNull();
    expect(empty.topWeekday).toBeNull();
    expect(empty.longestStreak).toBeNull();
    expect(timeOfDayTakeaway(empty)).toBeNull();
    expect(deviceTakeaway(empty)).toBeNull();
  });

  it('filters by year', () => {
    expect(sessionsInYear(sessions, 2026)).toHaveLength(5);
    expect(sessionsInYear(sessions, 2025)).toHaveLength(0);
  });

  it('works on the mock Readwise library', () => {
    const rwBooks = mapReadwiseBooks(mockReadwiseBooks());
    const rw = calculateSessionStats(mapReadwiseSessions(mockReadwiseSessions(), rwBooks), rwBooks);
    expect(rw.sessionCount).toBeGreaterThan(100);
    expect(rw.bookTimes.length).toBeGreaterThan(5);
    expect(rw.bookTimes.some(b => b.title === 'Babel')).toBe(false);
  });
});
