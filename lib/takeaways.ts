// Plain-words takeaways for the Stats tiles. Computed in code, never by the AI.

import type { BookStats } from './types';

export type RatingWord = 'Generous' | 'Balanced' | 'Tough';

/** Generous at 4.0 or more, Balanced from 3.3, Tough below. */
export function ratingWord(average: number): RatingWord {
  if (average >= 4) return 'Generous';
  if (average >= 3.3) return 'Balanced';
  return 'Tough';
}

/** "{n} of {rated} books got 4 or 5 stars." */
export function ratingLine(distribution: { rating: number; count: number }[]): string {
  const rated = distribution.reduce((sum, r) => sum + r.count, 0);
  const high = distribution.filter(r => r.rating >= 4).reduce((sum, r) => sum + r.count, 0);
  return `${high.toLocaleString()} of ${rated.toLocaleString()} ${rated === 1 ? 'book' : 'books'} got 4 or 5 stars.`;
}

/**
 * "{Genre}, by a mile" when the top genre has at least twice the second,
 * "{A} and {B}, neck and neck" when they are within 10%, otherwise "Mostly {Genre}".
 */
export function genreTakeaway(topGenres: { genre: string; count: number }[]): string | null {
  const [first, second] = topGenres;
  if (!first) return null;
  if (!second || first.count >= second.count * 2) return `${first.genre}, by a mile`;
  if (first.count - second.count <= first.count * 0.1) return `${first.genre} and ${second.genre}, neck and neck`;
  return `Mostly ${first.genre}`;
}

/** "{n} in {year}, up from {m}", "down from {m}" or "same as {previous year}", from the two most recent years. */
export function yearTakeaway(yearly: { year: number; count: number }[]): string | null {
  const sorted = [...yearly].sort((a, b) => a.year - b.year);
  const last = sorted.at(-1);
  if (!last) return null;
  const prev = sorted.at(-2);
  const head = `${last.count.toLocaleString()} in ${last.year}`;
  if (!prev) return head;
  if (last.count > prev.count) return `${head}, up from ${prev.count.toLocaleString()}`;
  if (last.count < prev.count) return `${head}, down from ${prev.count.toLocaleString()}`;
  return `${head}, same as ${prev.year}`;
}

/** "Mostly the 2010s", from the decade with the most books. */
export function decadeTakeaway(byDecade: { decade: string; count: number }[]): string | null {
  if (byDecade.length === 0) return null;
  const top = [...byDecade].sort((a, b) => b.count - a.count || b.decade.localeCompare(a.decade))[0];
  if (top.decade.startsWith('≤')) return 'Mostly before 1980';
  return `Mostly the ${top.decade}`;
}

/** "{days} days a book". */
export function paceTakeaway(averageDaysToRead: number): string {
  return `${averageDaysToRead.toLocaleString()} ${averageDaysToRead === 1 ? 'day' : 'days'} a book`;
}

export interface Takeaways {
  rating: { word: RatingWord; line: string } | null;
  genre: string | null;
  year: string | null;
  decade: string | null;
  pace: string | null;
}

export function takeawaysFor(stats: BookStats): Takeaways {
  return {
    rating: stats.booksWithRatings > 0
      ? { word: ratingWord(stats.averageRating), line: ratingLine(stats.ratingDistribution) }
      : null,
    genre: genreTakeaway(stats.topGenres),
    year: yearTakeaway(stats.yearlyReading),
    decade: decadeTakeaway(stats.publicationEra.byDecade),
    pace: stats.readingPace.booksWithPaceData > 0 ? paceTakeaway(stats.readingPace.averageDaysToRead) : null,
  };
}

function books(n: number): string {
  return `${n.toLocaleString()} ${n === 1 ? 'book' : 'books'}`;
}

/** "Up from 12 books in 2023", "Down from ...", "Same as 2023". Null when the year before has no books. */
export function yearChangeLine(current: number, previous: number, previousYear: number): string | null {
  if (previous <= 0) return null;
  if (current > previous) return `Up from ${books(previous)} in ${previousYear}`;
  if (current < previous) return `Down from ${books(previous)} in ${previousYear}`;
  return `Same as ${previousYear}`;
}

const FULL_MONTHS: Record<string, string> = {
  Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June',
  Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December',
};

/**
 * The month with the most books, the first one on a tie. `ties` counts the months
 * that share that top count, and `active` the months with any book. Null when no month has a book.
 */
export function busiestMonth(monthly: { month: string; count: number }[]):
  { month: string; count: number; ties: number; active: number } | null {
  let best: { month: string; count: number } | null = null;
  for (const m of monthly) {
    if (m.count > 0 && (!best || m.count > best.count)) best = m;
  }
  if (!best) return null;
  const top = best.count;
  return {
    month: FULL_MONTHS[best.month] ?? best.month,
    count: top,
    ties: monthly.filter(m => m.count === top).length,
    active: monthly.filter(m => m.count > 0).length,
  };
}
