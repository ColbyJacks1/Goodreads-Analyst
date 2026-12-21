'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, PlayCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tile, Eyebrow } from '@/components/ui/tile';
import { FileDropzone } from '@/components/upload/file-dropzone';
import { ImportProgressDisplay } from '@/components/upload/import-progress';
import { ExportGuideButton } from '@/components/home/export-guide';
import { EXAMPLE_PREVIEWS, DEMO_BOOKS, DEMO_ANALYSIS } from '@/lib/demo-data';
import { parseGoodreadsCsv } from '@/lib/csv-parser';
import { calculateStats } from '@/lib/stats';
import { saveBooks, clearBooks, clearAnalysis, loadDemoData, clearDemoData } from '@/lib/storage';
import { useStoredBooks, useIsDemoMode, useIsClient } from '@/lib/storage-hooks';
import { startAnalysis, resetAnalysisState } from '@/lib/background-analysis';
import { track } from '@vercel/analytics';
import { ImportProgress } from '@/lib/types';

const IDLE: ImportProgress = { stage: 'idle', current: 0, total: 0, message: '' };

/** "INFJ - The Philosophical Adventurer" -> ["INFJ", "The Philosophical Adventurer"] */
function splitType(value: string): [string, string] {
  const i = value.indexOf(' - ');
  return i < 0 ? [value, ''] : [value.slice(0, i), value.slice(i + 3)];
}

export default function HomePage() {
  const router = useRouter();
  const isClient = useIsClient();
  const storedBooks = useStoredBooks();
  const existingBookCount = storedBooks.length;
  const readBookCount = storedBooks.filter(b => b.exclusiveShelf === 'read').length;
  const isDemo = useIsDemoMode();
  const [progress, setProgress] = useState<ImportProgress>(IDLE);
  const demoStats = useMemo(() => calculateStats(DEMO_BOOKS), []);
  const [demoType, demoArchetype] = splitType(EXAMPLE_PREVIEWS.profile.type);
  const demoPicks = DEMO_ANALYSIS.recommendations?.recommendations ?? [];

  const handleFileSelect = async (file: File) => {
    setProgress({ stage: 'parsing', current: 0, total: 0, message: 'Reading CSV file...' });

    try {
      const result = await parseGoodreadsCsv(file);

      if (!result.success) {
        setProgress({ stage: 'error', current: 0, total: 0, message: result.errors[0] || 'Failed to parse CSV file' });
        return;
      }

      setProgress({
        stage: 'parsing',
        current: result.books.length,
        total: result.books.length,
        message: `Found ${result.books.length} books`,
      });

      const saved = saveBooks(result.books);
      if (!saved.ok) {
        setProgress({
          stage: 'error',
          current: 0,
          total: 0,
          message: saved.reason === 'quota'
            ? 'Your library is too large to store in this browser.'
            : 'Could not save your library in this browser.',
        });
        return;
      }
      const books = result.books;

      const readCount = books.filter(b => b.exclusiveShelf === 'read').length;
      track('csv_uploaded', { totalBooks: books.length, booksRead: readCount });

      // Start the AI analysis in the background right away. The cover lookup
      // starts on its own from the layout.
      resetAnalysisState();
      startAnalysis(books);

      setProgress({
        stage: 'complete',
        current: books.length,
        total: books.length,
        message: 'Import complete. Your roast is on its way.',
      });
      router.push('/analyze');
    } catch (error) {
      console.error('Import error:', error);
      setProgress({
        stage: 'error',
        current: 0,
        total: 0,
        message: error instanceof Error ? error.message : 'An error occurred during import',
      });
    }
  };

  const handleClearData = () => {
    if (!isDemo && !window.confirm('This removes your library and analysis from this browser. Continue?')) {
      return;
    }
    clearBooks();
    clearAnalysis();
    clearDemoData();
    resetAnalysisState();
    setProgress(IDLE);
  };

  const openDemo = (href: string) => {
    loadDemoData();
    track('demo_started');
    router.push(href);
  };

  const isWorking = progress.stage !== 'idle';

  // Library already loaded: a short welcome.
  if (isClient && existingBookCount > 0 && !isWorking) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-12 sm:py-20">
        <Tile tone="sun" className="p-8 sm:p-12">
          {isDemo && <Eyebrow className="mb-3">Demo mode</Eyebrow>}
          <h1 className="text-[32px] font-extrabold leading-[1.05] sm:text-5xl">Welcome back.</h1>
          <p className="mt-3 text-lg">
            {readBookCount.toLocaleString()} books read, {existingBookCount.toLocaleString()} on your shelves.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" onClick={() => router.push('/analyze')}>
              See your roast
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
            <Button size="lg" variant="outline" onClick={handleClearData}>
              Clear and upload new file
            </Button>
          </div>
        </Tile>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 sm:py-14">
      <div className="text-center">
        <h1 className="mx-auto max-w-3xl text-[32px] font-extrabold leading-[1.05] sm:text-5xl">
          What does your bookshelf say about you?
        </h1>
        <figure className="mx-auto mt-5 inline-block max-w-xl -rotate-[1.5deg] rounded-[22px] border-2 border-ink bg-coral px-5 py-4 text-left motion-reduce:rotate-0">
          <blockquote className="font-display text-lg font-semibold leading-snug tracking-[-0.02em] sm:text-xl">
            &ldquo;{EXAMPLE_PREVIEWS.roast.fullQuote}&rdquo;
          </blockquote>
          <figcaption className="eyebrow mt-2">From a sample roast</figcaption>
        </figure>
      </div>

      <div className="mt-6 sm:mt-10">
        {isWorking ? (
          <Tile className="py-10">
            <ImportProgressDisplay progress={progress} />
            {progress.stage === 'error' && (
              <div className="mt-6 text-center">
                <Button variant="outline" onClick={() => setProgress(IDLE)}>Try another file</Button>
              </div>
            )}
          </Tile>
        ) : (
          <div className="grid gap-5 md:grid-cols-[3fr_2fr]">
            <FileDropzone onFileSelect={handleFileSelect} />
            <button
              type="button"
              onClick={() => openDemo('/analyze')}
              className="lift flex flex-row items-center gap-4 rounded-[26px] border-2 border-ink bg-ink p-5 text-left text-white md:min-h-40 md:flex-col md:items-start md:justify-between md:gap-6 md:p-7"
            >
              <PlayCircle className="size-9 shrink-0 text-sun" aria-hidden="true" />
              <span>
                <span className="block font-display text-2xl font-extrabold tracking-[-0.03em] sm:text-[28px]">
                  No file? Try the demo
                </span>
                <span className="mt-2 block text-[15px] text-on-dark-muted">
                  A sample library of {DEMO_BOOKS.length} books. Nothing to upload.
                </span>
              </span>
            </button>
          </div>
        )}
        {!isWorking && (
          <div className="mt-4 text-center">
            <ExportGuideButton />
          </div>
        )}
      </div>

      {!isWorking && (
        <section className="mt-14" aria-labelledby="also-heading">
          <h2 id="also-heading" className="mb-5 text-2xl font-extrabold sm:text-[28px]">What else you get</h2>
          <div className="grid gap-4 md:grid-cols-3">
            <DemoTile tone="lilac" eyebrow="Your reader type" onClick={() => openDemo('/analyze?tab=profile')}>
              <span className="block font-display text-5xl font-extrabold tracking-[-0.03em]">{demoType}</span>
              <span className="mt-1 block text-lg font-semibold">{demoArchetype}</span>
            </DemoTile>
            <DemoTile tone="sun" eyebrow="Your stats" onClick={() => openDemo('/stats')}>
              <span className="block font-display text-5xl font-extrabold tracking-[-0.03em]">
                {demoStats.averageRating.toFixed(2)}
              </span>
              <span className="mt-1 block text-lg font-semibold">stars on average, plus every chart</span>
            </DemoTile>
            <DemoTile tone="mint" eyebrow="Book picks" onClick={() => openDemo('/recommendations')}>
              <span className="block font-display text-2xl font-extrabold leading-tight tracking-[-0.03em]">
                {demoPicks[0]?.title ?? 'Books picked for you'}
              </span>
              <span className="mt-1 block text-lg font-semibold">
                and {Math.max(0, demoPicks.length - 1)} more, all new to you
              </span>
            </DemoTile>
          </div>
        </section>
      )}
    </div>
  );
}

function DemoTile({ tone, eyebrow, onClick, children }: {
  tone: 'lilac' | 'sun' | 'mint';
  eyebrow: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const bg = { lilac: 'bg-lilac', sun: 'bg-sun', mint: 'bg-mint' }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`lift flex flex-col rounded-[26px] border-2 border-ink p-6 text-left text-ink ${bg}`}
    >
      <span className="eyebrow mb-3">{eyebrow}</span>
      {children}
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold underline decoration-2 underline-offset-4">
        See it in the demo
        <ArrowRight className="size-4" aria-hidden="true" />
      </span>
    </button>
  );
}
