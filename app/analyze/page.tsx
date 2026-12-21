'use client';

import { Suspense, useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { useIsClient, useStoredAnalysis, useStoredBooks } from '@/lib/storage-hooks';
import { setRoastSeen } from '@/lib/storage';
import { useAnalysisState, startAnalysis, retrySection, type SectionState } from '@/lib/background-analysis';
import type { Book } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tile } from '@/components/ui/tile';
import { Skeleton } from '@/components/ui/skeleton';
import { RoastCard } from '@/components/analysis/roast-card';
import { ProfileCard } from '@/components/analysis/profile-card';
import { InsightCard } from '@/components/analysis/insight-card';
import { ShareButton } from '@/components/analysis/share-card';
import { RewriteControls } from '@/components/analysis/rewrite-controls';

// Each tab is its own analysis section, so it can be written again on its own.
const TABS = [
  { id: 'roast', label: 'Roast', writing: 'Writing your roast...' },
  { id: 'profile', label: 'Reader profile', writing: 'Writing your reader profile...' },
  { id: 'insights', label: 'Insights', writing: 'Writing your insights...' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function isTab(value: string | null): value is TabId {
  return TABS.some(t => t.id === value);
}

interface SectionTabProps {
  section: TabId;
  books: Book[];
  state: SectionState;
  hasContent: boolean;
  writing: string;
  onGenerate: () => void;
  onRetry: () => void;
  children: ReactNode;
}

function SectionTab({ section, books, state, hasContent, writing, onGenerate, onRetry, children }: SectionTabProps) {
  if (state.status === 'running') {
    return (
      <div aria-busy="true">
        <p className="mb-5 text-lg font-semibold" role="status">{writing} It takes about half a minute.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-56 md:col-span-2" />
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      </div>
    );
  }

  return (
    <>
      {state.status === 'error' && (
        <Tile className="mb-6 border-destructive" role="alert">
          <p className="font-semibold text-destructive">{state.error}</p>
          <Button variant="outline" className="mt-3" onClick={onRetry}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
        </Tile>
      )}
      {hasContent ? (
        <>
          {children}
          <RewriteControls section={section} books={books} />
        </>
      ) : state.status !== 'error' && (
        <Tile tone="sun" className="text-center">
          <p className="text-lg">Nothing here yet.</p>
          <Button size="lg" className="mt-4" onClick={onGenerate}>Write it now</Button>
        </Tile>
      )}
    </>
  );
}

function AboutYou() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isClient = useIsClient();
  const books = useStoredBooks();
  const analysis = useStoredAnalysis();
  const state = useAnalysisState();
  const tabParam = searchParams.get('tab');
  const activeTab: TabId = isTab(tabParam) ? tabParam : 'roast';

  // Opening About you clears the "Roast ready" badge.
  const roastReady = !!analysis?.roast && state.roast.status !== 'running';
  useEffect(() => {
    if (roastReady) setRoastSeen(true);
  }, [roastReady]);

  // Send people without a library back home
  useEffect(() => {
    if (isClient && books.length === 0) router.push('/');
  }, [isClient, books.length, router]);

  if (!isClient || books.length === 0) return <AboutYouSkeleton />;

  const readCount = books.filter(b => b.exclusiveShelf === 'read').length;
  const tab = TABS.find(t => t.id === activeTab)!;
  const generate = () => startAnalysis(books);

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-extrabold md:text-5xl">About you</h1>
          <p className="mt-1 text-lg text-ink-muted">What {readCount.toLocaleString()} books you&apos;ve read say about you</p>
          {state.meta && (
            <p className="mt-1 text-sm text-ink-muted">
              We used your {state.meta.readUsed.toLocaleString()} most recent books out of {state.meta.readTotal.toLocaleString()}.
            </p>
          )}
        </div>
        {analysis && <ShareButton analysis={analysis} books={books} />}
      </header>

      <nav aria-label="About you sections" className="mb-8">
        <ul className="flex flex-wrap gap-2">
          {TABS.map(t => {
            const active = t.id === activeTab;
            return (
              <li key={t.id}>
                <Link
                  href={t.id === 'roast' ? '/analyze' : `/analyze?tab=${t.id}`}
                  scroll={false}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-full border-2 border-ink px-5 text-[15px] font-semibold transition-colors',
                    active ? 'bg-coral' : 'bg-white hover:bg-sand',
                  )}
                >
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {activeTab === 'roast' && (
        <SectionTab
          section="roast"
          books={books}
          state={state.roast}
          hasContent={!!analysis?.roast}
          writing={tab.writing}
          onGenerate={generate}
          onRetry={() => retrySection('roast', books)}
        >
          {analysis?.roast && <RoastCard roast={analysis.roast} readCount={readCount} />}
        </SectionTab>
      )}

      {activeTab === 'profile' && (
        <SectionTab
          section="profile"
          books={books}
          state={state.profile}
          hasContent={!!analysis?.profile}
          writing={tab.writing}
          onGenerate={generate}
          onRetry={() => retrySection('profile', books)}
        >
          {analysis?.profile && <ProfileCard profile={analysis.profile} archetype={analysis.insights?.readerArchetype} />}
        </SectionTab>
      )}

      {activeTab === 'insights' && (
        <SectionTab
          section="insights"
          books={books}
          state={state.insights}
          hasContent={!!analysis?.insights}
          writing={tab.writing}
          onGenerate={generate}
          onRetry={() => retrySection('insights', books)}
        >
          {analysis?.insights && <InsightCard insights={analysis.insights} />}
        </SectionTab>
      )}
    </div>
  );
}

function AboutYouSkeleton() {
  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      <Skeleton className="mb-6 h-12 w-64" />
      <Skeleton className="mb-8 h-11 w-96 max-w-full" />
      <Skeleton className="h-[400px]" />
    </div>
  );
}

export default function AnalyzePage() {
  return (
    <Suspense fallback={<AboutYouSkeleton />}>
      <AboutYou />
    </Suspense>
  );
}
