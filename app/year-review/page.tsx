'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { track } from '@vercel/analytics';
import { getYearSummary, saveYearSummary } from '@/lib/storage';
import { useIsClient, useIsDemoMode, useStoredBooks, useStoredSessions } from '@/lib/storage-hooks';
import { useCooldown } from '@/lib/use-cooldown';
import { getYearsWithData, calculateYearStats } from '@/lib/stats';
import { calculateSessionStats, sessionsInYear } from '@/lib/sessions';
import { readingHabits } from '@/lib/ai/habits';
import { readYear } from '@/lib/dates';
import { postJson } from '@/lib/api-client';
import { toPromptBooks } from '@/lib/ai/library';
import type { YearStats, YearSummaryData, YearSummaryResponse } from '@/lib/types';
import { YearSelector } from '@/components/year-review/year-selector';
import { YearStatsDisplay } from '@/components/year-review/year-stats';
import { YearShareButton } from '@/components/year-review/year-share';
import { Tile } from '@/components/ui/tile';
import { Skeleton } from '@/components/ui/skeleton';

const COOLDOWN_SECONDS = 30;

export default function YearReviewPage() {
  const router = useRouter();
  const isClient = useIsClient();
  const isDemo = useIsDemoMode();
  const books = useStoredBooks();
  const sessions = useStoredSessions();
  const years = useMemo(() => getYearsWithData(books), [books]);
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  // Newest year unless the user picked one.
  const selectedYear = pickedYear !== null && years.includes(pickedYear) ? pickedYear : years[0] ?? null;
  const yearStats = useMemo<YearStats | null>(
    () => (selectedYear && books.length > 0 ? calculateYearStats(books, selectedYear) : null),
    [selectedYear, books],
  );
  const yearSessionStats = useMemo(() => {
    const yearSessions = selectedYear ? sessionsInYear(sessions, selectedYear) : [];
    return yearSessions.length > 0 ? calculateSessionStats(yearSessions, books) : null;
  }, [selectedYear, sessions, books]);
  const previousBooks = useMemo(
    () => (selectedYear && books.length > 0 ? calculateYearStats(books, selectedYear - 1).booksRead : 0),
    [selectedYear, books],
  );
  // Summaries generated on this visit, by year. Older ones come from storage.
  const [generated, setGenerated] = useState<Record<number, YearSummaryData>>({});
  const yearSummary = useMemo(
    () => (isClient && selectedYear ? generated[selectedYear] ?? getYearSummary(selectedYear) : null),
    [isClient, selectedYear, generated],
  );
  const [loadingYear, setLoadingYear] = useState<number | null>(null);
  const summaryLoading = loadingYear !== null && loadingYear === selectedYear;
  const [error, setError] = useState<{ year: number; message: string } | null>(null);
  const summaryError = error && error.year === selectedYear ? error.message : null;
  const cooldown = useCooldown(COOLDOWN_SECONDS);

  useEffect(() => {
    if (isClient && books.length === 0) router.push('/');
  }, [isClient, books.length, router]);

  // Years already started automatically on this visit, so a failed request is
  // not repeated on its own. After a failure the user retries with the button.
  const autoStarted = useRef(new Set<number>());
  // Demo visitors would each start a real AI request, so the demo keeps the button.
  const autoStart = !isDemo;

  const fetchYearSummary = async () => {
    if (!selectedYear || books.length === 0) return;
    // One AI request every 30 seconds, for any year.
    if (cooldown.remaining > 0 || loadingYear !== null) return;

    const year = selectedYear;
    const yearBooks = books.filter(book => readYear(book.dateRead) === year);
    if (yearBooks.length === 0) return;

    setLoadingYear(year);
    setError(null);
    // A short summary of this year's Readwise reading sessions. Left out when there are none.
    const habits = readingHabits(sessionsInYear(sessions, year), books);

    try {
      const data = await postJson<Extract<YearSummaryResponse, { success: true }>>('/api/year-summary', {
        books: toPromptBooks(yearBooks),
        year,
        ...(habits ? { habits } : {}),
      });
      setGenerated(prev => ({ ...prev, [year]: data.summary }));
      saveYearSummary(year, data.summary);
      track('year_summary_generated', { year, bookCount: yearBooks.length });
    } catch (err) {
      setError({ year, message: err instanceof Error ? err.message : 'Could not reach the AI. Try again in a moment.' });
    } finally {
      cooldown.start();
      setLoadingYear(null);
    }
  };

  // Write the story as soon as a year with no saved story is on screen. If the
  // 30-second cooldown is running, this waits for it to end.
  useEffect(() => {
    if (!autoStart || !isClient || !selectedYear || yearSummary) return;
    if (loadingYear !== null || cooldown.remaining > 0) return;
    if (autoStarted.current.has(selectedYear)) return;
    if (!books.some(book => readYear(book.dateRead) === selectedYear)) return;
    const year = selectedYear;
    // Start after this render rather than inside the effect body.
    const timer = setTimeout(() => {
      autoStarted.current.add(year);
      void fetchYearSummary();
    }, 0);
    return () => clearTimeout(timer);
  });

  if (!isClient) {
    return (
      <div className="container mx-auto max-w-5xl px-4 py-8">
        <Skeleton className="mb-4 h-12 w-72" />
        <Skeleton className="mb-8 h-11 w-64" />
        <Skeleton className="h-[320px]" />
      </div>
    );
  }

  if (books.length === 0) return null;

  if (years.length === 0 || !selectedYear) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-12">
        <Tile tone="sun">
          <h1 className="text-[32px] font-extrabold leading-tight">No read dates yet</h1>
          <p className="mt-2 text-base">
            Your library has no dates read, so there is no year to look back on. Add the dates where you track your books, then import again.
          </p>
        </Tile>
      </div>
    );
  }

  const title = yearSummary?.headline || `Your ${selectedYear} in books`;

  return (
    <div className="pb-4">
      <header className="container mx-auto max-w-5xl px-4 pt-8 pb-8 lg:max-w-7xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <YearSelector years={years} selectedYear={selectedYear} onYearChange={setPickedYear} />
          </div>
          {yearStats && yearStats.booksRead > 0 && (
            <div className="shrink-0">
              <YearShareButton stats={yearStats} summary={yearSummary} books={books} />
            </div>
          )}
        </div>
        <p className="eyebrow mt-8">Your {selectedYear} in books</p>
        <h1 className="mt-2 text-[36px] font-extrabold leading-[1.05] md:text-[56px]">{title}</h1>
        {yearSummary?.overview && (
          <p className="mt-3 max-w-3xl text-lg text-ink-muted">{yearSummary.overview}</p>
        )}
      </header>

      {yearStats && yearStats.booksRead > 0 ? (
        <YearStatsDisplay
          stats={yearStats}
          previousBooks={previousBooks}
          summary={yearSummary}
          summaryLoading={summaryLoading}
          summaryError={summaryError}
          onGenerateSummary={fetchYearSummary}
          cooldownRemaining={cooldown.remaining}
          autoStart={autoStart}
          sessionStats={yearSessionStats}
        />
      ) : (
        <div className="container mx-auto max-w-5xl px-4 lg:max-w-7xl">
          <Tile tone="sun">
            <p className="text-lg">No books read in {selectedYear}. Pick another year.</p>
          </Tile>
        </div>
      )}
    </div>
  );
}
