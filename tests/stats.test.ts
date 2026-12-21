import { describe, it, expect } from 'vitest';
import { calculateStats, calculateYearStats, getYearsWithData, ratingBuckets } from '@/lib/stats';
import { loadFixtureBooks } from './helpers';

describe('stats', () => {
  const books = loadFixtureBooks();

  it('counts the January 1 book in January of the right year', () => {
    const stats = calculateStats(books);
    expect(stats.yearlyReading).toEqual([
      { year: 2022, count: 3 },
      { year: 2023, count: 10 },
      { year: 2024, count: 17 },
    ]);
    // The 12 most recent months with books; 2024-01 has Gatsby (Jan 1) and Name of the Wind
    const jan = stats.monthlyReading.find(m => m.month === '2024-01');
    expect(jan?.count).toBe(2);
    // Every month of 2024 has a book, so the 12 most recent months are all 2024
    expect(stats.monthlyReading).toHaveLength(12);
    expect(stats.monthlyReading[0].month).toBe('2024-01');
    expect(stats.monthlyReading[11]).toEqual({ month: '2024-12', count: 2 });
  });

  it('computes one year of stats', () => {
    const year = calculateYearStats(books, 2024);
    expect(year.booksRead).toBe(17);
    expect(year.monthlyBreakdown.find(m => m.month === 'Jan')?.count).toBe(2);
    expect(year.monthlyBreakdown.find(m => m.month === 'Dec')?.count).toBe(2);
    expect(calculateYearStats(books, 2023).booksRead).toBe(10);
    expect(getYearsWithData(books)).toEqual([2024, 2023, 2022]);
  });

  it('counts pages from read books only', () => {
    const stats = calculateStats(books);
    const expected = books
      .filter(b => b.exclusiveShelf === 'read')
      .reduce((sum, b) => sum + (b.pages || 0), 0);
    const all = books.reduce((sum, b) => sum + (b.pages || 0), 0);
    expect(stats.totalPages).toBe(expected);
    expect(stats.totalPages).toBeLessThan(all);
    expect(stats.booksRead).toBe(30);
    expect(stats.booksWithRatings).toBe(29);
  });
});

describe('ratingBuckets', () => {
  it('keeps five whole-star buckets when every rating is whole', () => {
    expect(ratingBuckets([5, 4, 4, 1])).toEqual([
      { rating: 1, count: 1 },
      { rating: 2, count: 0 },
      { rating: 3, count: 0 },
      { rating: 4, count: 2 },
      { rating: 5, count: 1 },
    ]);
    expect(ratingBuckets([])).toHaveLength(5);
  });

  it('uses half stars when any rating is fractional', () => {
    const buckets = ratingBuckets([3.75, 4.25, 4, 3.5, 5]);
    expect(buckets.map(b => b.rating)).toEqual([1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]);
    // 3.75 rounds up to 4, 4.25 rounds up to 4.5
    expect(buckets.find(b => b.rating === 4)!.count).toBe(2);
    expect(buckets.find(b => b.rating === 4.5)!.count).toBe(1);
    expect(buckets.find(b => b.rating === 3.5)!.count).toBe(1);
  });

  it('adds a half-star bucket only when something lands there', () => {
    expect(ratingBuckets([0.25, 4])[0]).toEqual({ rating: 0.5, count: 1 });
  });
});

describe('reading pace with start dates', () => {
  it('measures from the start date when a book has one', () => {
    const base = loadFixtureBooks().filter(b => b.exclusiveShelf === 'read').slice(0, 3);
    const books = base.map((b, i) => ({ ...b, dateAdded: '2020-01-01', dateStarted: `2024-0${i + 1}-01`, dateRead: `2024-0${i + 1}-11` }));
    const stats = calculateStats(books);
    expect(stats.readingPace.averageDaysToRead).toBe(10);
    expect(stats.readingPace.fromStartDates).toBe(true);
    expect(calculateStats(loadFixtureBooks()).readingPace.fromStartDates).toBe(false);
  });
});

describe('reading pace with bad dates', () => {
  it('skips books whose start date is after the finish date', () => {
    const base = loadFixtureBooks().filter(b => b.exclusiveShelf === 'read').slice(0, 3);
    const books = [
      { ...base[0], dateAdded: '2024-01-01', dateStarted: null, dateRead: '2024-01-11' },
      // Added long after it was read: not a 0-day read
      { ...base[1], dateAdded: '2026-10-29', dateStarted: null, dateRead: '2024-03-14' },
    ];
    const stats = calculateStats(books);
    expect(stats.readingPace.booksWithPaceData).toBe(1);
    expect(stats.readingPace.averageDaysToRead).toBe(10);
    expect(stats.readingPace.fastestRead?.days).toBe(10);
  });
});
