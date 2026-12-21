'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, BookOpen } from 'lucide-react';
import { getYearSummary, saveYearSummary } from '@/lib/storage';
import { useIsClient, useStoredBooks } from '@/lib/storage-hooks';
import { useCooldown } from '@/lib/use-cooldown';
import { getYearsWithData, calculateYearStats } from '@/lib/stats';
import { readYear } from '@/lib/dates';
import { track } from '@vercel/analytics';
import { postJson } from '@/lib/api-client';
import { toPromptBooks } from '@/lib/ai/library';
import type { YearStats } from '@/lib/types';
import { YearSelector } from '@/components/year-review/year-selector';
import { YearStatsDisplay } from '@/components/year-review/year-stats';
import { YearShareButton } from '@/components/year-review/year-share';
import { Skeleton } from '@/components/ui/skeleton';
import type { YearSummaryData, YearSummaryResponse } from '@/lib/types';

const COOLDOWN_SECONDS = 30;

export default function YearReviewPage() {
  const router = useRouter();
  const isClient = useIsClient();
  const books = useStoredBooks();
  const years = useMemo(() => getYearsWithData(books), [books]);
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  // Default to the most recent year
  const selectedYear = pickedYear ?? years[0] ?? null;
  const yearStats = useMemo<YearStats | null>(
    () => (selectedYear && books.length > 0 ? calculateYearStats(books, selectedYear) : null),
    [selectedYear, books],
  );
  // Summaries generated on this visit, by year. Older ones come from storage.
  const [generated, setGenerated] = useState<Record<number, YearSummaryData>>({});
  const yearSummary = useMemo(
    () => (isClient && selectedYear ? generated[selectedYear] ?? getYearSummary(selectedYear) : null),
    [isClient, selectedYear, generated],
  );
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [error, setError] = useState<{ year: number; message: string } | null>(null);
  const summaryError = error && error.year === selectedYear ? error.message : null;
  const loading = !isClient;
  const cooldown = useCooldown(COOLDOWN_SECONDS);

  useEffect(() => {
    if (isClient && books.length === 0) router.push('/');
  }, [isClient, books.length, router]);

  const fetchYearSummary = useCallback(async () => {
    if (!selectedYear || books.length === 0) return;
    // The cooldown only applies to generating a summary again.
    if (yearSummary && cooldown.remaining > 0) return;

    const yearBooks = books.filter(book => readYear(book.dateRead) === selectedYear);
    if (yearBooks.length === 0) return;

    setSummaryLoading(true);
    setError(null);

    try {
      const data = await postJson<Extract<YearSummaryResponse, { success: true }>>('/api/year-summary', {
        books: toPromptBooks(yearBooks),
        year: selectedYear,
      });
      setGenerated(prev => ({ ...prev, [selectedYear]: data.summary }));
      saveYearSummary(selectedYear, data.summary);
      cooldown.start();
      track('year_summary_generated', { year: selectedYear, bookCount: yearBooks.length });
    } catch (err) {
      setError({ year: selectedYear, message: err instanceof Error ? err.message : 'Failed to connect to AI service' });
    } finally {
      setSummaryLoading(false);
    }
  }, [selectedYear, books, yearSummary, cooldown]);

  const cooldownRemaining = cooldown.remaining;

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <Skeleton className="h-10 w-64 mb-6" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-[400px]" />
      </div>
    );
  }
  
  if (years.length === 0) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <div className="text-center py-16">
          <Calendar className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-2">No Reading Data Found</h2>
          <p className="text-muted-foreground">
            We couldn&apos;t find any books with read dates in your library.
          </p>
        </div>
      </div>
    );
  }
  
  return (
    <div className="container mx-auto px-4 py-8 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
            <Calendar className="w-8 h-8 text-primary" />
            Year in Review
          </h1>
          <p className="text-muted-foreground">
            A look back at your reading journey
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          {yearStats && yearStats.booksRead > 0 && (
            <YearShareButton stats={yearStats} summary={yearSummary} />
          )}
          {selectedYear && (
            <YearSelector
              years={years}
              selectedYear={selectedYear}
              onYearChange={setPickedYear}
            />
          )}
        </div>
      </div>
      
      {/* Year Stats */}
      {yearStats && yearStats.booksRead > 0 ? (
        <YearStatsDisplay 
          stats={yearStats} 
          summary={yearSummary}
          summaryLoading={summaryLoading}
          summaryError={summaryError}
          onGenerateSummary={fetchYearSummary}
          cooldownRemaining={cooldownRemaining}
        />
      ) : yearStats ? (
        <div className="text-center py-16">
          <BookOpen className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-2">No Books Read in {selectedYear}</h2>
          <p className="text-muted-foreground">
            Try selecting a different year.
          </p>
        </div>
      ) : null}
    </div>
  );
}

