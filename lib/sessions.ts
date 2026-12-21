// "How you read": stats from Readwise reading sessions. All computed in code.

import type { Book, ReadingSession, SessionDevice } from './types';
import { daysBetween } from './dates';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'late-night';

export const TIME_OF_DAY: { key: TimeOfDay; label: string; when: string }[] = [
  { key: 'morning', label: 'Morning', when: 'before noon' },
  { key: 'afternoon', label: 'Afternoon', when: 'between noon and 5pm' },
  { key: 'evening', label: 'Evening', when: 'between 5 and 10pm' },
  { key: 'late-night', label: 'Late night', when: 'after 10pm' },
];

/** Morning 5 to 12, afternoon 12 to 17, evening 17 to 22, late night 22 to 5. */
export function timeOfDay(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'late-night';
}

const DEVICE_LABEL: Record<SessionDevice, string> = {
  phone: 'Phone',
  tablet: 'Tablet or e-reader',
  computer: 'Computer',
  other: 'Other',
};

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Monday first */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** A finished book's reading time, when its sessions cover most of it. */
export interface BookTime {
  title: string;
  author: string;
  seconds: number;
  pages: number | null;
}

export interface SessionStats {
  totalSeconds: number;
  sessionCount: number;
  readingDays: number;
  averageSessionSeconds: number;
  longestSession: { seconds: number; title: string; localDate: string } | null;
  /** Seconds read in each part of the day, in TIME_OF_DAY order. */
  timeOfDay: { key: TimeOfDay; label: string; seconds: number }[];
  topTimeOfDay: { key: TimeOfDay; share: number } | null;
  /** Minutes read on each weekday, Monday first. */
  weekdays: { label: string; minutes: number }[];
  topWeekday: string | null;
  longestStreak: { days: number; start: string; end: string } | null;
  /** Sessions per device, most used first. Devices with none are left out. */
  devices: { label: string; device: SessionDevice; count: number }[];
  /** Finished books whose sessions cover at least COVERAGE_NEEDED of the book. */
  bookTimes: BookTime[];
  averageBookSeconds: number;
  quickestBook: BookTime | null;
  longestBook: BookTime | null;
  /** Median pages per hour across bookTimes with a page count. */
  pagesPerHour: number | null;
}

export const COVERAGE_NEEDED = 0.8;

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function streak(dates: string[]): SessionStats['longestStreak'] {
  const days = [...new Set(dates)].sort();
  if (days.length === 0) return null;
  let best = { days: 1, start: days[0], end: days[0] };
  let run = { days: 1, start: days[0] };
  for (let i = 1; i < days.length; i++) {
    run = daysBetween(days[i - 1], days[i]) === 1 ? { days: run.days + 1, start: run.start } : { days: 1, start: days[i] };
    if (run.days > best.days) best = { days: run.days, start: run.start, end: days[i] };
  }
  return best;
}

export function sessionsInYear(sessions: ReadingSession[], year: number): ReadingSession[] {
  const prefix = `${year}-`;
  return sessions.filter(s => s.localDate.startsWith(prefix));
}

export function calculateSessionStats(sessions: ReadingSession[], books: Book[]): SessionStats {
  const byId = new Map(books.map(b => [b.bookId, b]));
  const totalSeconds = sessions.reduce((sum, s) => sum + s.seconds, 0);

  let longestSession: SessionStats['longestSession'] = null;
  for (const s of sessions) {
    if (!longestSession || s.seconds > longestSession.seconds) {
      longestSession = { seconds: s.seconds, title: byId.get(s.bookId)?.title ?? 'A book', localDate: s.localDate };
    }
  }

  const partSeconds = new Map<TimeOfDay, number>(TIME_OF_DAY.map(t => [t.key, 0]));
  const weekdaySeconds = new Array(7).fill(0);
  const deviceCounts = new Map<SessionDevice, number>();
  const perBook = new Map<string, { seconds: number; covered: number }>();
  for (const s of sessions) {
    const part = timeOfDay(s.hour);
    partSeconds.set(part, partSeconds.get(part)! + s.seconds);
    weekdaySeconds[s.weekday] += s.seconds;
    deviceCounts.set(s.device, (deviceCounts.get(s.device) ?? 0) + 1);
    const entry = perBook.get(s.bookId) ?? { seconds: 0, covered: 0 };
    entry.seconds += s.seconds;
    if (s.pctStart !== null && s.pctEnd !== null && s.pctEnd > s.pctStart) entry.covered += s.pctEnd - s.pctStart;
    perBook.set(s.bookId, entry);
  }

  const timeOfDayList = TIME_OF_DAY.map(t => ({ key: t.key, label: t.label, seconds: partSeconds.get(t.key)! }));
  const top = [...timeOfDayList].sort((a, b) => b.seconds - a.seconds)[0];
  const weekdays = WEEK_ORDER.map(d => ({ label: WEEKDAYS[d].slice(0, 3), minutes: Math.round(weekdaySeconds[d] / 60) }));
  const topDay = WEEK_ORDER.reduce((best, d) => (weekdaySeconds[d] > weekdaySeconds[best] ? d : best), WEEK_ORDER[0]);

  const bookTimes: BookTime[] = [];
  for (const [bookId, entry] of perBook) {
    const book = byId.get(bookId);
    const finished = book?.exclusiveShelf === 'read' && !(book.shelves ?? []).includes('dnf');
    if (!book || !finished || entry.covered < COVERAGE_NEEDED) continue;
    bookTimes.push({ title: book.title, author: book.author, seconds: entry.seconds, pages: book.pages });
  }
  bookTimes.sort((a, b) => a.seconds - b.seconds);
  const pagesPerHour = median(bookTimes.filter(b => b.pages).map(b => b.pages! / (b.seconds / 3600)));

  return {
    totalSeconds,
    sessionCount: sessions.length,
    readingDays: new Set(sessions.map(s => s.localDate)).size,
    averageSessionSeconds: sessions.length ? Math.round(totalSeconds / sessions.length) : 0,
    longestSession,
    timeOfDay: timeOfDayList,
    topTimeOfDay: totalSeconds > 0 ? { key: top.key, share: top.seconds / totalSeconds } : null,
    weekdays,
    topWeekday: totalSeconds > 0 ? WEEKDAYS[topDay] : null,
    longestStreak: streak(sessions.map(s => s.localDate)),
    devices: [...deviceCounts.entries()]
      .map(([device, count]) => ({ device, label: DEVICE_LABEL[device], count }))
      .sort((a, b) => b.count - a.count),
    bookTimes,
    averageBookSeconds: bookTimes.length ? Math.round(bookTimes.reduce((s, b) => s + b.seconds, 0) / bookTimes.length) : 0,
    quickestBook: bookTimes[0] ?? null,
    longestBook: bookTimes.length > 1 ? bookTimes[bookTimes.length - 1] : null,
    pagesPerHour: pagesPerHour === null ? null : Math.round(pagesPerHour),
  };
}

// ---------- Words ----------

/** 2700 -> "45 minutes", 12600 -> "3.5 hours", 223200 -> "62 hours" */
export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  const hours = seconds / 3600;
  const shown = hours < 10 ? Math.round(hours * 10) / 10 : Math.round(hours);
  return `${shown.toLocaleString()} ${shown === 1 ? 'hour' : 'hours'}`;
}

/** Short form for tiles: "45m", "3.5h", "62h" */
export function formatDurationShort(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = seconds / 3600;
  return `${(hours < 10 ? Math.round(hours * 10) / 10 : Math.round(hours)).toLocaleString()}h`;
}

const READER: Record<TimeOfDay, string> = {
  morning: 'A morning reader',
  afternoon: 'An afternoon reader',
  evening: 'An evening reader',
  'late-night': 'A late-night reader',
};

/** "A late-night reader." and "41% of your reading starts after 10pm." */
export function timeOfDayTakeaway(stats: SessionStats): { title: string; line: string } | null {
  const top = stats.topTimeOfDay;
  if (!top) return null;
  const when = TIME_OF_DAY.find(t => t.key === top.key)!.when;
  return { title: `${READER[top.key]}.`, line: `${Math.round(top.share * 100)}% of your reading starts ${when}.` };
}

const DEVICE_TITLE: Record<SessionDevice, string> = {
  phone: 'Mostly on your phone',
  tablet: 'Mostly on a tablet or e-reader',
  computer: 'Mostly at a computer',
  other: 'All over the place',
};

export function deviceTakeaway(stats: SessionStats): string | null {
  const [first, second] = stats.devices;
  if (!first) return null;
  if (second && second.count >= first.count * 0.8) return 'A bit of everything';
  return DEVICE_TITLE[first.device];
}
