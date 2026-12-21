'use client';

import { useMemo } from 'react';
import type { Book, ReadingSession } from '@/lib/types';
import {
  calculateSessionStats, deviceTakeaway, formatDuration, formatDurationShort, timeOfDayTakeaway,
} from '@/lib/sessions';
import { ColumnBars, RankedBars, describeItems } from '@/components/stats/bars';
import { StorySection, MiniStat, BookFact } from '@/components/stats/story-section';

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

/**
 * "How you read", from Readwise reading sessions. Shown only when there are
 * sessions, so Goodreads libraries see no change.
 */
export function HowYouRead({ sessions, books }: { sessions: ReadingSession[]; books: Book[] }) {
  const stats = useMemo(() => calculateSessionStats(sessions, books), [sessions, books]);
  if (stats.sessionCount === 0) return null;

  const time = timeOfDayTakeaway(stats);
  const timeItems = stats.timeOfDay.map(t => ({ label: t.label, count: Math.round(t.seconds / 3600) }));
  const dayItems = stats.weekdays.map(d => ({ label: d.label, count: Math.round(d.minutes / 60) }));
  const deviceItems = stats.devices.map(d => ({ label: d.label, count: d.count }));
  const streak = stats.longestStreak;

  return (
    <section aria-labelledby="how-you-read-heading" className="mt-10 lg:mt-14">
      <div className="container mx-auto max-w-7xl px-4 pb-5">
        <h2 id="how-you-read-heading" className="text-[28px] font-extrabold md:text-4xl">How you read</h2>
        <p className="mt-1 text-lg text-ink-muted">
          From {plural(stats.sessionCount, 'reading session')} in Readwise.
        </p>
      </div>

      <div className="lg:container lg:mx-auto lg:grid lg:max-w-7xl lg:grid-cols-4 lg:gap-4 lg:px-4">
        {/* Time of day */}
        <StorySection
          id="time-of-day"
          tone="coral"
          eyebrow="Time of day"
          title={time?.title ?? 'All hours'}
          sub={`${time ? `${time.line} ` : ''}${formatDuration(stats.totalSeconds)} in all.`}
          gridClassName="lg:col-span-2"
        >
          <RankedBars
            items={timeItems}
            onColor
            ariaLabel={`Hours read by time of day: ${describeItems(timeItems, 'hours')}.`}
          />
        </StorySection>

        {/* Day of week */}
        <StorySection
          id="weekday"
          tone="white"
          eyebrow="Day of the week"
          title={stats.topWeekday ? `${stats.topWeekday}s are for reading.` : 'Every day'}
          sub="Hours read on each day of the week."
          gridClassName="lg:col-span-2"
        >
          <ColumnBars
            items={dayItems}
            barClassName="bg-lilac"
            ariaLabel={`Hours read by day of the week: ${describeItems(dayItems, 'hours')}.`}
          />
        </StorySection>

        {/* Habits */}
        <StorySection
          id="habits"
          tone="sun"
          eyebrow="Habits"
          title={streak && streak.days > 1 ? `${streak.days} days in a row.` : `${plural(stats.readingDays, 'reading day')}.`}
          sub={streak && streak.days > 1 ? 'Your longest reading streak.' : undefined}
        >
          <dl className="divide-y-2 divide-ink/15 rounded-[20px] border-2 border-ink bg-white px-4">
            {[
              ['Time read', formatDurationShort(stats.totalSeconds)],
              ['Sessions', stats.sessionCount.toLocaleString()],
              ['Per session', formatDurationShort(stats.averageSessionSeconds)],
              ['Reading days', stats.readingDays.toLocaleString()],
            ].map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="text-sm font-medium">{label}</dt>
                <dd className="font-display text-xl font-extrabold tabular-nums tracking-[-0.02em]">{value}</dd>
              </div>
            ))}
          </dl>
        </StorySection>

        {/* Devices */}
        <StorySection
          id="devices"
          tone="mint"
          eyebrow="Where you read"
          title={`${deviceTakeaway(stats) ?? 'Everywhere'}.`}
          sub={stats.longestSession ? `Longest sitting: ${formatDuration(stats.longestSession.seconds)} with ${stats.longestSession.title}.` : undefined}
        >
          <RankedBars
            items={deviceItems}
            onColor
            ariaLabel={`Reading sessions by device: ${describeItems(deviceItems, 'sessions')}.`}
          />
        </StorySection>

        {/* Time per book */}
        <StorySection
          id="book-time"
          tone="lilac"
          eyebrow="Time per book"
          title={stats.bookTimes.length > 0 ? `${formatDuration(stats.averageBookSeconds)} a book.` : 'Not enough data yet'}
          sub={stats.bookTimes.length > 0
            ? `Across ${plural(stats.bookTimes.length, 'finished book')} with sessions from start to end.`
            : 'Finish a book with Readwise tracking your sessions to see this.'}
          gridClassName="lg:col-span-2"
        >
          {stats.bookTimes.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {stats.quickestBook && (
                <BookFact label="Quickest" title={stats.quickestBook.title} detail={`${stats.quickestBook.author}, ${formatDuration(stats.quickestBook.seconds)}`} />
              )}
              {stats.longestBook && (
                <BookFact label="Longest" title={stats.longestBook.title} detail={`${stats.longestBook.author}, ${formatDuration(stats.longestBook.seconds)}`} />
              )}
              {stats.pagesPerHour !== null && (
                <MiniStat label="Pages an hour" value={stats.pagesPerHour.toLocaleString()} />
              )}
            </div>
          )}
        </StorySection>
      </div>
    </section>
  );
}
