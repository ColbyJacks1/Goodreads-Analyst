'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, PlayCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tile, Eyebrow } from '@/components/ui/tile';
import { FileDropzone } from '@/components/upload/file-dropzone';
import { ImportProgressDisplay } from '@/components/upload/import-progress';
import { ExportGuideButton } from '@/components/home/export-guide';
import { ReadwiseConnect } from '@/components/home/readwise-connect';
import { EXAMPLE_PREVIEWS, DEMO_BOOKS, DEMO_ANALYSIS } from '@/lib/demo-data';
import { parseLibraryCsv } from '@/lib/library-csv';
import { calculateStats } from '@/lib/stats';
import { saveBooks, saveSessions, clearBooks, clearAnalysis, loadDemoData, clearDemoData } from '@/lib/storage';
import {
  READWISE_CONNECT_AVAILABLE, READWISE_CONNECT_URL, callbackErrorMessage, importReadwiseLibrary,
} from '@/lib/readwise/client';
import { useStoredBooks, useIsDemoMode, useIsClient } from '@/lib/storage-hooks';
import { startAnalysis, resetAnalysisState } from '@/lib/background-analysis';
import { track } from '@vercel/analytics';
import type { Book, ImportProgress, ReadingSession } from '@/lib/types';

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
  const [importSource, setImportSource] = useState<'csv' | 'readwise'>('csv');
  // After a Readwise sign-in error, open the token form so there is another way in
  const [offerToken, setOfferToken] = useState(false);
  const readwiseStarted = useRef(false);
  const fromReadwise = storedBooks[0]?.source === 'readwise';
  const demoStats = useMemo(() => calculateStats(DEMO_BOOKS), []);
  const [demoType, demoArchetype] = splitType(EXAMPLE_PREVIEWS.profile.type);
  const demoPicks = DEMO_ANALYSIS.recommendations?.recommendations ?? [];

  /**
   * Save an imported library, start the AI analysis and open About you.
   * Shared by the CSV upload and the Readwise import. False if saving failed.
   */
  const finishImport = (books: Book[], sessions: ReadingSession[] | null): boolean => {
    const saved = saveBooks(books);
    if (!saved.ok) {
      setProgress({
        stage: 'error',
        current: 0,
        total: 0,
        message: saved.reason === 'quota'
          ? 'Your library is too large to store in this browser.'
          : 'Could not save your library in this browser.',
      });
      return false;
    }
    if (sessions && sessions.length > 0) saveSessions(sessions);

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
    return true;
  };

  const runReadwiseImport = async () => {
    setImportSource('readwise');
    setOfferToken(false);
    setProgress({ stage: 'parsing', current: 0, total: 0, message: 'Getting your books from Readwise...' });
    try {
      const library = await importReadwiseLibrary((step, bookCount) => {
        if (step === 'sessions') {
          setProgress({ stage: 'parsing', current: bookCount, total: bookCount, message: 'Getting your reading sessions...' });
        }
      });
      const { books, sessions } = library;
      if (finishImport(books, sessions)) {
        track('readwise_imported', {
          totalBooks: books.length,
          booksRead: books.filter(b => b.exclusiveShelf === 'read').length,
          sessions: sessions.length,
        });
      }
    } catch (error) {
      setProgress({
        stage: 'error',
        current: 0,
        total: 0,
        message: error instanceof Error ? error.message : 'The Readwise import did not work. Try again.',
      });
    }
  };

  const showReadwiseError = (message: string) => {
    setImportSource('readwise');
    setOfferToken(true);
    setProgress({ stage: 'error', current: 0, total: 0, message });
  };

  // Coming back from Readwise: /?readwise=ready or /?readwise=error&reason=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('readwise');
    if (!status || readwiseStarted.current) return;
    readwiseStarted.current = true;
    window.history.replaceState(null, '', '/');
    // A one-time reaction to the address Readwise sent the user back to, which only exists in the browser
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void (status === 'ready' ? runReadwiseImport() : showReadwiseError(callbackErrorMessage(params.get('reason'))));
    // Runs once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileSelect = async (file: File) => {
    setImportSource('csv');
    setProgress({ stage: 'parsing', current: 0, total: 0, message: 'Reading CSV file...' });

    try {
      const result = await parseLibraryCsv(file);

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

      if (finishImport(result.books, null)) {
        const readCount = result.books.filter(b => b.exclusiveShelf === 'read').length;
        track('csv_uploaded', { source: result.source, totalBooks: result.books.length, booksRead: readCount });
      }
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
            {fromReadwise && READWISE_CONNECT_AVAILABLE && (
              <Button asChild size="lg" variant="outline">
                <a href={READWISE_CONNECT_URL}>
                  <RefreshCw className="size-4" aria-hidden="true" />
                  Re-import from Readwise
                </a>
              </Button>
            )}
            <Button size="lg" variant="outline" onClick={handleClearData}>
              {fromReadwise ? 'Clear my library' : 'Clear and upload new file'}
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
              <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                {importSource === 'readwise' && READWISE_CONNECT_AVAILABLE && (
                  <Button asChild>
                    <a href={READWISE_CONNECT_URL}>Try Readwise again</a>
                  </Button>
                )}
                <Button variant="outline" onClick={() => setProgress(IDLE)}>
                  {importSource === 'readwise' ? 'Back' : 'Try another file'}
                </Button>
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
        {!isWorking && (
          <div className="mt-6">
            <ReadwiseConnect onConnected={() => void runReadwiseImport()} startWithToken={offerToken} />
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
