// A short summary of how the user reads, from Readwise reading sessions, for
// the roast and the profile prompts. Raw sessions never leave the browser:
// only these few numbers do.
//
// readingHabits runs in the browser. readHabits and habitsBlock run on the
// server. A library without sessions sends nothing, so its prompts stay the
// same as before.

import { z } from 'zod';
import type { Book, ReadingSession, SessionDevice } from '../types';
import { calculateSessionStats, TIME_OF_DAY, WEEKDAYS, type TimeOfDay } from '../sessions';

export interface PromptHabits {
  sessions: number;
  /** Total reading time, in hours, rounded. */
  hours: number;
  topTimeOfDay: TimeOfDay | null;
  /** Percent of reading time in topTimeOfDay, 0 to 100. */
  topTimeShare: number | null;
  /** Weekday with the most reading time, such as "Sunday". */
  topWeekday: string | null;
  /** Longest run of days in a row with reading, only when 2 or more. */
  longestStreakDays: number | null;
  mainDevice: SessionDevice | null;
  /** Percent of sessions on mainDevice, 0 to 100. */
  mainDeviceShare: number | null;
  /** Median pages an hour across finished books the sessions cover. */
  pagesPerHour: number | null;
}

function roundHours(seconds: number): number {
  const hours = seconds / 3600;
  return hours < 10 ? Math.round(hours * 10) / 10 : Math.round(hours);
}

// ---------- Browser ----------

/** The summary sent with an analysis request. Null when there are no sessions. */
export function readingHabits(sessions: ReadingSession[], books: Book[]): PromptHabits | null {
  if (sessions.length === 0) return null;
  const stats = calculateSessionStats(sessions, books);
  if (stats.totalSeconds <= 0) return null;
  const device = stats.devices[0] ?? null;
  const streak = stats.longestStreak?.days ?? 0;
  return {
    sessions: stats.sessionCount,
    hours: roundHours(stats.totalSeconds),
    topTimeOfDay: stats.topTimeOfDay?.key ?? null,
    topTimeShare: stats.topTimeOfDay ? Math.round(stats.topTimeOfDay.share * 100) : null,
    topWeekday: stats.topWeekday,
    longestStreakDays: streak >= 2 ? streak : null,
    mainDevice: device?.device ?? null,
    mainDeviceShare: device ? Math.round((device.count / stats.sessionCount) * 100) : null,
    pagesPerHour: stats.pagesPerHour,
  };
}

// ---------- Server: validation ----------

const percent = z.number().int().min(0).max(100).nullable().optional().catch(null).transform(v => v ?? null);

const habitsSchema = z.object({
  sessions: z.number().int().min(1).max(1_000_000),
  hours: z.number().min(0).max(1_000_000).transform(v => Math.round(v * 10) / 10),
  topTimeOfDay: z.enum(TIME_OF_DAY.map(t => t.key) as [TimeOfDay, ...TimeOfDay[]])
    .nullable().optional().catch(null).transform(v => v ?? null),
  topTimeShare: percent,
  topWeekday: z.enum(WEEKDAYS as [string, ...string[]]).nullable().optional().catch(null).transform(v => v ?? null),
  longestStreakDays: z.number().int().min(2).max(100_000).nullable().optional().catch(null).transform(v => v ?? null),
  mainDevice: z.enum(['phone', 'tablet', 'computer', 'other']).nullable().optional().catch(null).transform(v => v ?? null),
  mainDeviceShare: percent,
  pagesPerHour: z.number().int().min(1).max(2000).nullable().optional().catch(null).transform(v => v ?? null),
});

/** Validate untrusted input. Anything missing or unusable gives null, and no habits block. */
export function readHabits(input: unknown): PromptHabits | null {
  if (input == null) return null;
  const parsed = habitsSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

// ---------- Server: prompt text ----------

const DEVICE_TEXT: Record<SessionDevice, string> = {
  phone: 'a phone',
  tablet: 'a tablet or e-reader',
  computer: 'a computer',
  other: 'some other device',
};

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

/**
 * A few lines on how the user reads. Same text for the same summary.
 * With a year, the summary covers only that year's sessions.
 */
export function habitsBlock(habits: PromptHabits, year?: number): string {
  const lines = [
    year
      ? `READING HABITS IN ${year} (from your tracked reading sessions that year, computed exactly; a side note on how you read, not the main subject)`
      : 'READING HABITS (from your tracked reading sessions, computed exactly; a side note on how you read, not the main subject)',
    'Each percentage belongs only to its own line. Never combine them, for example into a share of phone reading after 10pm.',
    `${plural(habits.sessions, 'reading session', 'reading sessions')}, about ${plural(habits.hours, 'hour', 'hours')} in all.`,
  ];
  if (habits.topTimeOfDay) {
    const part = TIME_OF_DAY.find(t => t.key === habits.topTimeOfDay)!;
    const share = habits.topTimeShare;
    if (share == null) {
      lines.push(`Your top time to read: ${part.label.toLowerCase()}, ${part.when}.`);
    } else if (share > 50) {
      lines.push(`Your top time to read: ${part.label.toLowerCase()}, ${part.when} (${share}% of reading time).`);
    } else {
      // Under half is the biggest share, not most of it. Spell that out, or the model writes "mostly".
      lines.push(`Your top time to read: ${part.label.toLowerCase()}, ${part.when}, with ${share}% of reading time. The other ${100 - share}% is spread over the rest of the day, so never say most of your reading happens then.`);
    }
  }
  if (habits.topWeekday) lines.push(`Your biggest reading day is ${habits.topWeekday}.`);
  if (habits.longestStreakDays) lines.push(`Longest reading streak: ${habits.longestStreakDays} days in a row.`);
  if (habits.mainDevice) {
    const share = habits.mainDeviceShare != null ? ` (${habits.mainDeviceShare}% of sessions)` : '';
    lines.push(`You read mostly on ${DEVICE_TEXT[habits.mainDevice]}${share}.`);
  }
  if (habits.pagesPerHour) lines.push(`Median pace on finished books: about ${habits.pagesPerHour} pages an hour.`);
  return lines.join('\n');
}
