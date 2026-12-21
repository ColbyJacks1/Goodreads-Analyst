'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import type { YearStats, YearSummaryData } from '@/lib/types';
import { formatDuration, formatDurationShort, timeOfDayTakeaway, type SessionStats } from '@/lib/sessions';
import { busiestMonth, yearChangeLine } from '@/lib/takeaways';
import { numberWord } from '@/lib/text';
import { ColumnBars, describeItems } from '@/components/stats/bars';
import { StorySection, MiniStat, BookFact } from '@/components/stats/story-section';
import { CooldownNote, cooldownLabel } from '@/components/recommendations/cooldown-note';
import { BookCard } from '@/components/books/book-card';
import { Tile } from '@/components/ui/tile';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface YearStatsDisplayProps {
  stats: YearStats;
  /** Books read the year before, for the "Up from" line. 0 skips it. */
  previousBooks: number;
  summary?: YearSummaryData | null;
  summaryLoading?: boolean;
  summaryError?: string | null;
  onGenerateSummary?: () => void;
  cooldownRemaining?: number;
  /** The page starts the story on its own, so show progress instead of a button until a request fails. */
  autoStart?: boolean;
  /** Stats from this year's Readwise reading sessions, or null when there are none. */
  sessionStats?: SessionStats | null;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

/** The device most sessions were on, "A mix" when two are close, or null. */
function mainDevice(stats: SessionStats): string | null {
  const [first, second] = stats.devices;
  if (!first) return null;
  if (second && second.count >= first.count * 0.8) return 'A mix';
  return first.device === 'other' ? null : first.label;
}

/**
 * The width each full weekday name needs in a tile, as [short class, full class].
 * Measured at the tile's text size, plus a few pixels. Tailwind needs each
 * class written out in full, so they cannot be built from numbers.
 */
const WEEKDAY_FIT: Record<string, [string, string]> = {
  Monday: ['@min-[108px]:hidden', 'hidden @min-[108px]:inline'],
  Tuesday: ['@min-[112px]:hidden', 'hidden @min-[112px]:inline'],
  Wednesday: ['@min-[152px]:hidden', 'hidden @min-[152px]:inline'],
  Thursday: ['@min-[124px]:hidden', 'hidden @min-[124px]:inline'],
  Friday: ['@min-[84px]:hidden', 'hidden @min-[84px]:inline'],
  Saturday: ['@min-[120px]:hidden', 'hidden @min-[120px]:inline'],
  Sunday: ['@min-[100px]:hidden', 'hidden @min-[100px]:inline'],
};

/**
 * "Wednesday" when it fits, "Wed" when the tile is too narrow. Goes by the
 * tile's own width, because the tile is narrow both on phones and in the
 * half-width grid on wide screens.
 */
function WeekdayName({ name }: { name: string }) {
  const fit = WEEKDAY_FIT[name];
  if (!fit) return <>{name}</>;
  return (
    <span className="@container block">
      <span className={fit[0]}>{name.slice(0, 3)}</span>
      <span className={fit[1]}>{name}</span>
    </span>
  );
}

/** Tiles for the "Time spent reading" band. Facts that are not known are left out. */
function timeTiles(stats: SessionStats): { label: string; value: ReactNode }[] {
  const device = mainDevice(stats);
  return [
    { label: 'Sessions', value: stats.sessionCount.toLocaleString() },
    { label: 'Reading days', value: stats.readingDays.toLocaleString() },
    { label: 'Per session', value: formatDurationShort(stats.averageSessionSeconds) },
    ...(stats.longestStreak && stats.longestStreak.days > 1 ? [{ label: 'Longest streak', value: plural(stats.longestStreak.days, 'day') }] : []),
    ...(stats.topWeekday ? [{ label: 'Biggest day', value: <WeekdayName name={stats.topWeekday} /> }] : []),
    ...(device ? [{ label: 'Mostly on', value: device }] : []),
  ];
}

function BookChips({ titles }: { titles: string[] }) {
  if (titles.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Books">
      {titles.map(title => (
        <li key={title}><Badge variant="secondary">{title}</Badge></li>
      ))}
    </ul>
  );
}

export function YearStatsDisplay({
  stats,
  previousBooks,
  summary,
  summaryLoading = false,
  summaryError,
  onGenerateSummary,
  cooldownRemaining = 0,
  autoStart = false,
  sessionStats = null,
}: YearStatsDisplayProps) {
  const { year } = stats;
  const change = yearChangeLine(stats.booksRead, previousBooks, year - 1);
  const months = stats.monthlyBreakdown.map(m => ({ label: m.month, count: m.count }));
  const busiest = busiestMonth(stats.monthlyBreakdown);
  const { longestBook, shortestBook } = stats;
  const sameBook = longestBook && shortestBook && longestBook.id === shortestBook.id;
  const hasGenre = stats.topGenre && stats.topGenre !== 'Unknown';
  const themes = summary?.keyThemes ?? [];
  const connection = summary?.surprisingConnection;
  // Writing on its own: no button unless the request failed.
  const autoWriting = autoStart && !summaryError;

  // Column spans in the 4-column grid at 1024px and up. Sections come and go
  // with the data, so the spans change to keep each row full.
  const hasTime = !!sessionStats && sessionStats.sessionCount > 0;
  const hasFavorites = stats.topRatedBooks.length > 0;
  const timeSpan = longestBook ? 'lg:col-span-2' : 'lg:col-span-4';
  const lengthsNarrow = !hasTime && hasFavorites;
  const lengthsSpan = hasTime ? 'lg:col-span-2' : hasFavorites ? 'lg:col-span-1' : 'lg:col-span-4';
  const favoritesSpan = longestBook && !hasTime ? 'lg:col-span-3' : 'lg:col-span-4';
  // The surprising link and the portrait are short, so they share a row when both exist.
  const pairSpan = connection?.connection && summary?.readerPortrait ? 'lg:col-span-2' : 'lg:col-span-4';
  const themeCols = themes.length === 3 ? 'lg:grid-cols-3' : themes.length >= 4 ? 'lg:grid-cols-4' : '';

  return (
    <div className="lg:container lg:mx-auto lg:grid lg:max-w-7xl lg:grid-cols-4 lg:gap-4 lg:px-4">
      {/* 1. The year in numbers */}
      <StorySection
        id="year-books"
        tone="sun"
        eyebrow={`${year} in numbers`}
        title={stats.pagesRead > 0
          ? `${plural(stats.booksRead, 'book')}. ${plural(stats.pagesRead, 'page')}.`
          : `${plural(stats.booksRead, 'book')}.`}
        sub={change ?? undefined}
        gridClassName="lg:col-span-2"
        tileTitleClassName="lg:text-[40px]"
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {stats.averageRating > 0 && (
            <MiniStat label="Average rating" value={`${stats.averageRating.toFixed(1)} stars`} />
          )}
          <MiniStat label="Authors" value={stats.uniqueAuthors.toLocaleString()} />
          {hasGenre && <MiniStat label="Top genre" value={stats.topGenre} className="col-span-2 sm:col-span-1" />}
        </div>
      </StorySection>

      {/* 2. Month by month */}
      <StorySection
        id="year-months"
        tone="white"
        eyebrow="Month by month"
        title={!busiest
          ? 'No months to show.'
          : busiest.ties === 1
            ? `${busiest.month} was your biggest month.`
            : `Books in ${plural(busiest.active, 'month')} out of 12.`}
        sub={!busiest
          ? undefined
          : busiest.ties === 1
            ? `${plural(busiest.count, 'book')} that month.`
            : `Your busiest months had ${plural(busiest.count, 'book')} each.`}
        gridClassName="lg:col-span-2"
        tileTitleClassName="lg:text-[40px]"
        stacked
      >
        <ColumnBars
          items={months}
          ariaLabel={`Books read each month in ${year}: ${describeItems(months)}.`}
        />
      </StorySection>

      {/* Reading time, from Readwise sessions */}
      {sessionStats && sessionStats.sessionCount > 0 && (
        <StorySection
          id="year-time"
          tone="coral"
          eyebrow="Time spent reading"
          title={`${formatDuration(sessionStats.totalSeconds)} of reading.`}
          sub={timeOfDayTakeaway(sessionStats)?.line}
          gridClassName={timeSpan}
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {timeTiles(sessionStats).map((tile, i, all) => (
              <MiniStat
                key={tile.label}
                label={tile.label}
                value={tile.value}
                // An odd last tile fills the row on phones.
                className={all.length % 2 === 1 && i === all.length - 1 ? 'col-span-2 sm:col-span-1' : undefined}
              />
            ))}
          </div>
        </StorySection>
      )}

      {/* 3. Longest and shortest */}
      {longestBook && (
        <StorySection
          id="year-lengths"
          tone="mint"
          eyebrow="Long and short"
          title={sameBook || !shortestBook
            ? `${plural(longestBook.pages ?? 0, 'page')} was your longest read.`
            : `From ${plural(shortestBook.pages ?? 0, 'page')} to ${plural(longestBook.pages ?? 0, 'page')}.`}
          gridClassName={lengthsSpan}
        >
          <div className={lengthsNarrow ? 'grid gap-3 sm:grid-cols-2 md:grid-cols-1' : 'grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2'}>
            <BookFact
              label="Longest"
              title={longestBook.title}
              detail={`${longestBook.author}, ${plural(longestBook.pages ?? 0, 'page')}`}
            />
            {shortestBook && !sameBook && (
              <BookFact
                label="Shortest"
                title={shortestBook.title}
                detail={`${shortestBook.author}, ${plural(shortestBook.pages ?? 0, 'page')}`}
              />
            )}
          </div>
        </StorySection>
      )}

      {/* 4. Highest rated */}
      {stats.topRatedBooks.length > 0 && (
        <StorySection
          id="year-favorites"
          tone="white"
          eyebrow="Your favorites"
          title={`Your top ${stats.topRatedBooks.length === 1 ? 'book' : plural(stats.topRatedBooks.length, 'book')} of ${year}.`}
          gridClassName={favoritesSpan}
          stacked
        >
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {stats.topRatedBooks.map(book => (
              <BookCard key={book.id} book={book} showGenres={false} />
            ))}
          </div>
        </StorySection>
      )}

      {/* 5. The AI story, or the band that writes or asks for it */}
      {!summary && autoWriting ? (
        <StorySection
          id="year-story"
          tone="lilac"
          eyebrow="The story"
          title="Writing the story of your year"
          sub={`We're reading your ${plural(stats.booksRead, 'book')} from ${year} for the themes, the moods and the links between them.`}
          gridClassName="lg:col-span-4"
        >
          <p className="inline-flex items-center gap-2 text-base font-semibold" aria-live="polite">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            {summaryLoading
              ? 'It takes about half a minute.'
              : cooldownRemaining > 0
                ? `Starting in ${cooldownRemaining}s.`
                : 'Starting soon.'}
          </p>
        </StorySection>
      ) : !summary ? (
        <StorySection
          id="year-story"
          tone="lilac"
          eyebrow="The story"
          title="Get the story of your year"
          sub={`We read your ${plural(stats.booksRead, 'book')} from ${year} and write up the themes, the moods and the links between them.`}
          gridClassName="lg:col-span-4"
        >
          <div>
            {summaryError && (
              <p className="mb-4 rounded-[20px] border-2 border-ink bg-white p-4 text-sm" role="alert">
                {summaryError}
              </p>
            )}
            <Button
              size="lg"
              onClick={onGenerateSummary}
              disabled={summaryLoading || cooldownRemaining > 0}
              className="gap-2"
            >
              {summaryLoading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {summaryLoading
                ? 'Writing your year...'
                : cooldownLabel(cooldownRemaining, summaryError ? 'Try again' : 'Write my year')}
            </Button>
            {summaryLoading && (
              <p className="mt-2 text-[13px] text-ink/80" aria-live="polite">It takes about half a minute.</p>
            )}
            <CooldownNote remaining={cooldownRemaining} className="mt-2 text-[13px] text-ink/80" />
          </div>
        </StorySection>
      ) : (
        <>
          {themes.length > 0 && (
            <StorySection
              id="year-themes"
              tone="lilac"
              eyebrow="Themes"
              title={`${numberWord(themes.length)} ${themes.length === 1 ? 'theme' : 'themes'} ran through it`}
              gridClassName="lg:col-span-4"
              stacked
            >
              <ul className={`grid gap-4 md:grid-cols-2 ${themeCols}`}>
                {themes.map(theme => (
                  <Tile as="li" key={theme.theme} tone="white">
                    <h3 className="text-[22px] font-extrabold leading-tight">{theme.theme}</h3>
                    <p className="mt-2 text-base">{theme.insight}</p>
                    <BookChips titles={theme.books} />
                  </Tile>
                ))}
              </ul>
            </StorySection>
          )}

          {connection?.connection && (
            <StorySection
              id="year-connection"
              tone="coral"
              eyebrow="A surprising link"
              title={connection.connection}
              bandTitleClassName="text-[28px] md:text-[40px]"
              gridClassName={pairSpan}
            >
              {(connection.insight || connection.books.length > 0) && (
                <div className="rounded-[20px] border-2 border-ink bg-paper p-5">
                  {connection.insight && <p className="text-base">{connection.insight}</p>}
                  <BookChips titles={connection.books} />
                </div>
              )}
            </StorySection>
          )}

          {summary.readerPortrait && (
            <StorySection
              id="year-portrait"
              tone="sun"
              eyebrow="Portrait"
              title="Who you were this year"
              sub={<span className="lg:text-base">{summary.readerPortrait}</span>}
              gridClassName={pairSpan}
            />
          )}

          {(summary.emotionalJourney || summary.intellectualPursuits) && (
            <StorySection
              id="year-feel"
              tone="white"
              eyebrow="Mood"
              title="How the year felt"
              gridClassName="lg:col-span-4"
              stacked
            >
              <div className="grid gap-4 md:grid-cols-2">
                {summary.emotionalJourney && (
                  <Tile tone="sun">
                    <p className="eyebrow">The feelings</p>
                    <p className="mt-2 text-base">{summary.emotionalJourney}</p>
                  </Tile>
                )}
                {summary.intellectualPursuits && (
                  <Tile tone="mint">
                    <p className="eyebrow">The ideas</p>
                    <p className="mt-2 text-base">{summary.intellectualPursuits}</p>
                  </Tile>
                )}
              </div>
            </StorySection>
          )}

          <StorySection
            id="year-next"
            tone="lilac"
            eyebrow="Next"
            title="For next year"
            sub={summary.lookingAhead ? <span className="lg:text-base">{summary.lookingAhead}</span> : undefined}
            gridClassName="lg:col-span-4"
          >
            <div className="flex flex-col items-start gap-3">
              <Button asChild>
                <Link href="/recommendations">Find books for it</Link>
              </Button>
              <Button
                variant="outline"
                onClick={onGenerateSummary}
                disabled={summaryLoading || cooldownRemaining > 0}
                className="gap-2"
              >
                {summaryLoading
                  ? <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  : <RefreshCw className="size-4" aria-hidden="true" />}
                {summaryLoading ? 'Writing your year...' : cooldownLabel(cooldownRemaining, 'Write it again')}
              </Button>
              {summaryError && <p className="text-sm text-destructive" role="alert">{summaryError}</p>}
              <CooldownNote remaining={cooldownRemaining} />
            </div>
          </StorySection>
        </>
      )}
    </div>
  );
}
