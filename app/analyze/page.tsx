'use client';

import { Suspense, useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { useCooldown } from '@/lib/use-cooldown';
import { useIsClient, useStoredAnalysis, useStoredBooks } from '@/lib/storage-hooks';
import { setRoastSeen } from '@/lib/storage';
import { useAnalysisState, startAnalysis, retrySection, type SectionState } from '@/lib/background-analysis';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tile } from '@/components/ui/tile';
import { Skeleton } from '@/components/ui/skeleton';
import { RoastCard } from '@/components/analysis/roast-card';
import { ProfileCard } from '@/components/analysis/profile-card';
import { InsightCard } from '@/components/analysis/insight-card';
import { ShareButton } from '@/components/analysis/share-card';
import { CooldownNote, cooldownLabel } from '@/components/recommendations/cooldown-note';

const COOLDOWN_SECONDS = 30;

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
  state: SectionState;
  hasContent: boolean;
  writing: string;
  onGenerate: () => void;
  onRetry: () => void;
  children: ReactNode;
}

function SectionTab({ state, hasContent, writing, onGenerate, onRetry, children }: SectionTabProps) {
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
      {hasContent ? children : state.status !== 'error' && (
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

  const cooldown = useCooldown(COOLDOWN_SECONDS);
  const cooldownRemaining = cooldown.remaining;

  // Opening About you clears the "Roast ready" badge.
  const roastReady = !!analysis?.roast && state.quick.status !== 'running';
  useEffect(() => {
    if (roastReady) setRoastSeen(true);
  }, [roastReady]);

  // Send people without a library back home
  useEffect(() => {
    if (isClient && books.length === 0) router.push('/');
  }, [isClient, books.length, router]);

  if (!isClient || books.length === 0) return <AboutYouSkeleton />;

  const readCount = books.filter(b => b.exclusiveShelf === 'read').length;
  const hasQuick = !!analysis?.roast;
  const hasDeep = !!(analysis?.profile && analysis?.insights);
  const anyRunning = state.quick.status === 'running' || state.deep.status === 'running';
  const tab = TABS.find(t => t.id === activeTab)!;

  const generate = () => startAnalysis(books);
  const regenerate = () => {
    if (cooldownRemaining > 0) return;
    cooldown.start();
    startAnalysis(books, { force: true });
  };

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
          state={state.quick}
          hasContent={hasQuick}
          writing={tab.writing}
          onGenerate={generate}
          onRetry={() => retrySection('quick', books)}
        >
          {analysis?.roast && <RoastCard roast={analysis.roast} readCount={readCount} />}
        </SectionTab>
      )}

      {activeTab === 'profile' && (
        <SectionTab
          state={state.deep}
          hasContent={hasDeep}
          writing={tab.writing}
          onGenerate={generate}
          onRetry={() => retrySection('deep', books)}
        >
          {analysis?.profile && <ProfileCard profile={analysis.profile} archetype={analysis.insights?.readerArchetype} />}
        </SectionTab>
      )}

      {activeTab === 'insights' && (
        <SectionTab
          state={state.deep}
          hasContent={hasDeep}
          writing={tab.writing}
          onGenerate={generate}
          onRetry={() => retrySection('deep', books)}
        >
          {analysis?.insights && <InsightCard insights={analysis.insights} />}
        </SectionTab>
      )}

      {hasQuick && hasDeep && !anyRunning && (
        <div className="mt-12 flex flex-col items-center">
          <Button variant="outline" onClick={regenerate} disabled={cooldownRemaining > 0}>
            <RefreshCw className="size-4" aria-hidden="true" />
            {cooldownLabel(cooldownRemaining, 'Write it all again')}
          </Button>
          <CooldownNote remaining={cooldownRemaining} />
        </div>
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
