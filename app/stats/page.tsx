'use client';

import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, RefreshCw, Square } from 'lucide-react';
import { useIsClient, useStoredBooks, useStoredSessions, useIsDemoMode } from '@/lib/storage-hooks';
import { calculateStats } from '@/lib/stats';
import { takeawaysFor } from '@/lib/takeaways';
import { lastTwelveMonths, monthName } from '@/lib/chart-data';
import { countUnchecked } from '@/lib/open-library';
import { startLookup, stopLookup, useLookupState } from '@/lib/lookup-store';
import { ColumnBars, RankedBars, describeItems } from '@/components/stats/bars';
import { StorySection, MiniStat, BookFact } from '@/components/stats/story-section';
import { BookList } from '@/components/books/book-list';
import { HowYouRead } from '@/components/stats/how-you-read';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tile } from '@/components/ui/tile';
import { Skeleton } from '@/components/ui/skeleton';

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

export default function StatsPage() {
  const router = useRouter();
  const isClient = useIsClient();
  const books = useStoredBooks();
  const sessions = useStoredSessions();
  const isDemo = useIsDemoMode();
  const stats = useMemo(() => (books.length > 0 ? calculateStats(books) : null), [books]);
  const lookup = useLookupState();

  // No library: go to the home page.
  useEffect(() => {
    if (isClient && books.length === 0) router.push('/');
  }, [isClient, books.length, router]);

  if (!isClient) {
    return (
      <div className="container mx-auto max-w-7xl px-4 py-8">
        <Skeleton className="mb-6 h-12 w-72" />
        <div className="grid gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-56" />)}
        </div>
      </div>
    );
  }

  if (!stats) return null;

  const t = takeawaysFor(stats);
  const months = lastTwelveMonths(stats.monthlyReading);
  const genreItems = stats.topGenres.map(g => ({ label: g.genre, count: g.count }));
  const ratingItems = [...stats.ratingDistribution].reverse().map(r => ({ label: r.rating === 1 ? '1 star' : `${r.rating} stars`, count: r.count }));
  const decadeItems = stats.publicationEra.byDecade.map(d => ({ label: d.decade, count: d.count }));
  const { fastestRead, slowestRead } = stats.readingPace;
  const showSlowest = slowestRead && slowestRead.days !== fastestRead?.days;
  const topAuthor = stats.topAuthors[0];
  const toRead = books.filter(b => b.exclusiveShelf === 'to-read');
  const reading = books.filter(b => b.exclusiveShelf === 'currently-reading').length;
  const readBooks = books.filter(b => b.exclusiveShelf === 'read');
  const unread = stats.totalBooks - stats.booksRead;
  const uncheckedCount = isDemo ? 0 : countUnchecked(books);
  const { oldestBook, newestBook, averageYear } = stats.publicationEra;

  return (
    <div className="pb-4">
      <header className="container mx-auto flex max-w-7xl flex-col gap-4 px-4 pt-8 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[32px] font-extrabold leading-tight md:text-5xl">Your reading stats</h1>
          <p className="mt-1 text-lg text-ink-muted">
            {stats.booksRead.toLocaleString()} read, {stats.totalBooks.toLocaleString()} on your shelves
          </p>
        </div>
        {(lookup.running || uncheckedCount > 0) && (
          <button
            type="button"
            onClick={() => (lookup.running ? stopLookup() : startLookup(books))}
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-full border-2 border-ink bg-white px-4 text-sm font-semibold hover:bg-sand sm:self-auto"
            aria-live="polite"
          >
            {lookup.running ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                {lookup.progress
                  ? `Looking up covers and genres, ${lookup.progress.checked.toLocaleString()} of ${lookup.progress.total.toLocaleString()}`
                  : 'Looking up covers and genres'}
                <Square className="ml-1 size-3 fill-ink" aria-hidden="true" />
                <span className="sr-only">Stop</span>
              </>
            ) : (
              <>
                <RefreshCw className="size-4" aria-hidden="true" />
                Look up genres and covers
              </>
            )}
          </button>
        )}
      </header>

      <div className="lg:container lg:mx-auto lg:grid lg:max-w-7xl lg:grid-cols-4 lg:gap-4 lg:px-4">
        {/* 1. Books read */}
        <StorySection
          id="books"
          tone="sun"
          eyebrow="Books read"
          title={<>
            <span className="lg:hidden">You read {plural(stats.booksRead, 'book')}.</span>
            <span className="hidden leading-none lg:block">{stats.booksRead.toLocaleString()}</span>
          </>}
          sub={<span className="lg:hidden">That&apos;s {plural(stats.uniqueAuthors, 'author')} across {plural(stats.uniqueGenres, 'genre')}.</span>}
          gridClassName="lg:col-span-2 lg:col-start-1 lg:row-start-1"
          tileTitleClassName="lg:text-[96px]"
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {/* StoryGraph exports have no page counts */}
            {stats.totalPages > 0 && <MiniStat label="Pages" value={stats.totalPages.toLocaleString()} />}
            {stats.totalPages > 0 && <MiniStat label="Per book" value={stats.averagePages.toLocaleString()} />}
            <MiniStat label="Authors" value={stats.uniqueAuthors.toLocaleString()} className={stats.totalPages > 0 ? 'hidden lg:block' : undefined} />
            <MiniStat label="Genres" value={stats.uniqueGenres.toLocaleString()} />
          </div>
        </StorySection>

        {/* 2. Last 12 months */}
        <StorySection
          id="months"
          tone="white"
          eyebrow="Year by year"
          title={t.year ?? 'No read dates yet'}
          sub={months.length > 0 ? `Books finished each month, ${monthName(months[0].key)} to ${monthName(months[11].key)}.` : 'Add read dates where you track your books, then import again.'}
          gridClassName="lg:col-span-2 lg:col-start-1 lg:row-start-2"
        >
          {months.length > 0 && (
            <ColumnBars
              items={months}
              ariaLabel={`Books read in the last 12 months: ${describeItems(months)}.`}
            />
          )}
        </StorySection>

        {/* 3. Ratings */}
        <StorySection
          id="ratings"
          tone="lilac"
          eyebrow="Your ratings"
          title={t.rating ? `${stats.averageRating.toFixed(2)} stars. ${t.rating.word}.` : 'No ratings yet'}
          sub={t.rating?.line}
          gridClassName="lg:col-start-3 lg:row-start-1"
        >
          {t.rating && (
            <RankedBars
              items={ratingItems}
              onColor
              ariaLabel={`Your ratings: ${describeItems(ratingItems)}.`}
            />
          )}
        </StorySection>

        {/* 4. Genres */}
        <StorySection
          id="genres"
          tone="coral"
          eyebrow="Genres"
          title={t.genre ?? (lookup.running ? 'Genres are on the way' : 'No genres found yet')}
          sub={t.genre ? `Your top ${plural(genreItems.length, 'genre')} among books you've read.` : 'Genres come from Open Library.'}
          gridClassName="lg:col-start-3 lg:row-start-2 lg:row-span-2"
        >
          {genreItems.length > 0 && (
            <div className="rounded-[20px] border-2 border-ink bg-paper p-4 sm:p-5">
              <RankedBars items={genreItems} ariaLabel={`Top genres: ${describeItems(genreItems)}.`} />
            </div>
          )}
        </StorySection>

        {/* 5. Pace */}
        <StorySection
          id="pace"
          tone="mint"
          eyebrow="Pace"
          title={t.pace ? `${t.pace}.` : 'No pace data yet'}
          sub={t.pace ? `From ${stats.readingPace.fromStartDates ? 'starting' : 'adding'} a book to finishing it, across ${plural(stats.readingPace.booksWithPaceData, 'book')}.` : 'Needs books with a read date and a start or added date.'}
          gridClassName="lg:col-start-4 lg:row-start-1"
        >
          {(fastestRead || showSlowest) && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              {fastestRead && <BookFact label="Fastest" title={fastestRead.title} detail={`${fastestRead.author}, ${plural(fastestRead.days, 'day')}`} />}
              {showSlowest && slowestRead && <BookFact label="Slowest" title={slowestRead.title} detail={`${slowestRead.author}, ${plural(slowestRead.days, 'day')}`} />}
            </div>
          )}
        </StorySection>

        {/* 6. Decades */}
        <StorySection
          id="decades"
          tone="white"
          eyebrow="When they were written"
          title={t.decade ?? 'No publication years'}
          sub={averageYear > 0 ? <span className="lg:hidden">Your average book came out in {averageYear}.</span> : 'Your import did not include publication years.'}
          gridClassName="lg:col-start-4 lg:row-start-2"
        >
          {decadeItems.length > 0 && (
            <RankedBars items={decadeItems} ariaLabel={`Books by decade written: ${describeItems(decadeItems)}.`} />
          )}
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:hidden">
            {averageYear > 0 && <MiniStat tone="sun" label="Average year" value={averageYear} />}
            {topAuthor && <MiniStat tone="lilac" label="Most-read author" value={`${topAuthor.author} (${topAuthor.count})`} />}
            {oldestBook && <BookFact label="Oldest" title={oldestBook.title} detail={`${oldestBook.author}, ${oldestBook.year}`} />}
            {newestBook && <BookFact label="Newest" title={newestBook.title} detail={`${newestBook.author}, ${newestBook.year}`} />}
          </div>
        </StorySection>

        {/* Tiles only shown in the wide grid. The bands above already hold these numbers. */}
        <Tile className="hidden lg:col-start-1 lg:row-start-3 lg:block">
          <p className="eyebrow">Average publication year</p>
          <p className="mt-2 font-display text-[56px] leading-none font-extrabold tracking-[-0.03em]">{averageYear > 0 ? averageYear : 'None yet'}</p>
          {oldestBook && <p className="mt-3 text-sm text-ink-muted">Oldest: {oldestBook.title} ({oldestBook.year})</p>}
          {newestBook && <p className="mt-1 text-sm text-ink-muted">Newest: {newestBook.title} ({newestBook.year})</p>}
        </Tile>
        <Tile className="hidden lg:col-start-2 lg:row-start-3 lg:block">
          <p className="eyebrow">Most-read author</p>
          <p className="mt-2 font-display text-[26px] leading-tight font-extrabold tracking-[-0.03em]">{topAuthor?.author ?? 'None yet'}</p>
          {topAuthor && <p className="mt-1 text-sm text-ink-muted">{plural(topAuthor.count, 'book')} read</p>}
          {stats.topAuthors.length > 1 && (
            <p className="mt-3 text-sm text-ink-muted">
              Then {stats.topAuthors.slice(1, 4).map(a => `${a.author} (${a.count})`).join(', ')}
            </p>
          )}
        </Tile>
        <Tile tone="ink" className="hidden lg:col-start-4 lg:row-start-3 lg:block">
          <p className="eyebrow text-on-dark-muted">On your shelves</p>
          <p className="mt-2 font-display text-[56px] leading-none font-extrabold tracking-[-0.03em]">{stats.totalBooks.toLocaleString()}</p>
          <p className="mt-3 text-sm text-on-dark-muted">
            {unread.toLocaleString()} not read yet: {toRead.length.toLocaleString()} to read, {reading.toLocaleString()} reading now.
          </p>
        </Tile>
      </div>

      <HowYouRead sessions={sessions} books={books} />

      {/* Library */}
      <section aria-labelledby="library-heading" className="container mx-auto mt-10 max-w-7xl px-4">
        <Tile className="p-5 sm:p-7">
          <h2 id="library-heading" className="mb-4 text-[28px] font-extrabold">Your library</h2>
          <Tabs defaultValue="read">
            <TabsList className="mb-4">
              <TabsTrigger value="read">Read ({readBooks.length.toLocaleString()})</TabsTrigger>
              <TabsTrigger value="to-read">To read ({toRead.length.toLocaleString()})</TabsTrigger>
              <TabsTrigger value="all">All ({books.length.toLocaleString()})</TabsTrigger>
            </TabsList>
            <TabsContent value="read"><BookList books={readBooks} /></TabsContent>
            <TabsContent value="to-read"><BookList books={toRead} /></TabsContent>
            <TabsContent value="all"><BookList books={books} /></TabsContent>
          </Tabs>
        </Tile>
      </section>
    </div>
  );
}
