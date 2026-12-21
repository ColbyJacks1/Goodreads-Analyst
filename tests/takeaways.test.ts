import { describe, it, expect } from 'vitest';
import {
  ratingWord, ratingLine, genreTakeaway, yearTakeaway, decadeTakeaway, paceTakeaway, takeawaysFor,
  yearChangeLine, busiestMonth,
} from '@/lib/takeaways';
import { calculateStats } from '@/lib/stats';
import { loadFixtureBooks } from './helpers';

describe('ratingWord', () => {
  it('uses the plan thresholds', () => {
    expect(ratingWord(4.0)).toBe('Generous');
    expect(ratingWord(4.6)).toBe('Generous');
    expect(ratingWord(3.99)).toBe('Balanced');
    expect(ratingWord(3.3)).toBe('Balanced');
    expect(ratingWord(3.29)).toBe('Tough');
  });
});

describe('ratingLine', () => {
  it('counts 4 and 5 star books out of all rated', () => {
    const dist = [1, 2, 3, 4, 5].map(rating => ({ rating, count: rating }));
    expect(ratingLine(dist)).toBe('9 of 15 books got 4 or 5 stars.');
  });
  it('says book for one', () => {
    expect(ratingLine([{ rating: 5, count: 1 }])).toBe('1 of 1 book got 4 or 5 stars.');
  });
});

describe('genreTakeaway', () => {
  it('says by a mile at 2x or more', () => {
    expect(genreTakeaway([{ genre: 'Fantasy', count: 10 }, { genre: 'Classics', count: 5 }])).toBe('Fantasy, by a mile');
    expect(genreTakeaway([{ genre: 'Fantasy', count: 3 }])).toBe('Fantasy, by a mile');
  });
  it('says neck and neck within 10%', () => {
    expect(genreTakeaway([{ genre: 'Fantasy', count: 10 }, { genre: 'Classics', count: 9 }])).toBe('Fantasy and Classics, neck and neck');
    expect(genreTakeaway([{ genre: 'Fantasy', count: 4 }, { genre: 'Classics', count: 4 }])).toBe('Fantasy and Classics, neck and neck');
  });
  it('says mostly otherwise', () => {
    expect(genreTakeaway([{ genre: 'Fantasy', count: 10 }, { genre: 'Classics', count: 7 }])).toBe('Mostly Fantasy');
  });
  it('is null with no genres', () => {
    expect(genreTakeaway([])).toBeNull();
  });
});

describe('yearTakeaway', () => {
  it('compares the two most recent years', () => {
    expect(yearTakeaway([{ year: 2023, count: 12 }, { year: 2024, count: 20 }, { year: 2022, count: 50 }])).toBe('20 in 2024, up from 12');
    expect(yearTakeaway([{ year: 2023, count: 12 }, { year: 2024, count: 8 }])).toBe('8 in 2024, down from 12');
    expect(yearTakeaway([{ year: 2023, count: 8 }, { year: 2024, count: 8 }])).toBe('8 in 2024, same as 2023');
  });
  it('handles one year and none', () => {
    expect(yearTakeaway([{ year: 2024, count: 8 }])).toBe('8 in 2024');
    expect(yearTakeaway([])).toBeNull();
  });
});

describe('decadeTakeaway', () => {
  it('picks the decade with the most books', () => {
    expect(decadeTakeaway([{ decade: '2000s', count: 3 }, { decade: '2010s', count: 9 }])).toBe('Mostly the 2010s');
    expect(decadeTakeaway([{ decade: '≤1970s', count: 9 }, { decade: '2010s', count: 2 }])).toBe('Mostly before 1980');
    expect(decadeTakeaway([])).toBeNull();
  });
});

describe('paceTakeaway', () => {
  it('reads as days a book', () => {
    expect(paceTakeaway(32)).toBe('32 days a book');
    expect(paceTakeaway(1)).toBe('1 day a book');
  });
});

describe('takeawaysFor', () => {
  it('works on the sample library', () => {
    const t = takeawaysFor(calculateStats(loadFixtureBooks()));
    expect(t.rating?.word).toBeDefined();
    expect(t.rating?.line).toMatch(/^\d+ of \d+ books got 4 or 5 stars\.$/);
    expect(t.year).toMatch(/^\d+ in \d{4}/);
    expect(t.decade).toMatch(/^Mostly /);
  });
});

describe('yearChangeLine', () => {
  it('says up, down or same against the year before', () => {
    expect(yearChangeLine(20, 12, 2023)).toBe('Up from 12 books in 2023');
    expect(yearChangeLine(5, 1, 2023)).toBe('Up from 1 book in 2023');
    expect(yearChangeLine(8, 12, 2023)).toBe('Down from 12 books in 2023');
    expect(yearChangeLine(12, 12, 2023)).toBe('Same as 2023');
  });
  it('skips the line when the year before has no books', () => {
    expect(yearChangeLine(12, 0, 2023)).toBeNull();
  });
});

describe('busiestMonth', () => {
  it('names the month with the most books, first on a tie', () => {
    expect(busiestMonth([
      { month: 'Jan', count: 1 }, { month: 'Feb', count: 3 }, { month: 'Mar', count: 3 },
    ])).toEqual({ month: 'February', count: 3, ties: 2, active: 3 });
  });
  it('is null when every month is empty', () => {
    expect(busiestMonth([{ month: 'Jan', count: 0 }])).toBeNull();
  });
});
