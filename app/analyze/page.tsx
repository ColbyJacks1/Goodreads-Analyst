'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, Flame, User, Lightbulb, BookOpen, Loader2, RefreshCw } from 'lucide-react';
import { useIsClient, useStoredAnalysis, useStoredBooks } from '@/lib/storage-hooks';
import { useAnalysisState, startAnalysis, retrySection, type SectionState } from '@/lib/background-analysis';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { RoastCard } from '@/components/analysis/roast-card';
import { RecommendationList } from '@/components/analysis/recommendation-card';
import { ProfileCard } from '@/components/analysis/profile-card';
import { InsightCard } from '@/components/analysis/insight-card';
import { ShareButton } from '@/components/analysis/share-card';

const COOLDOWN_SECONDS = 30;

interface SectionTabProps {
  state: SectionState;
  hasContent: boolean;
  emptyText: string;
  onGenerate: () => void;
  onRetry: () => void;
  children: ReactNode;
}

function SectionTab({ state, hasContent, emptyText, onGenerate, onRetry, children }: SectionTabProps) {
  if (state.status === 'running') {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <Loader2 className="w-10 h-10 animate-spin text-primary mb-4" />
        <p className="text-lg font-medium">Analyzing your reading history...</p>
        <p className="text-sm text-muted-foreground mt-1">
          This may take a moment
        </p>
      </div>
    );
  }

  return (
    <>
      {state.status === 'error' && (
        <div className="mb-6 p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
          <p className="text-destructive text-sm">{state.error}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
            <RefreshCw className="w-4 h-4 mr-2" />
            Try Again
          </Button>
        </div>
      )}
      {hasContent ? children : state.status !== 'error' && (
        <div className="text-center py-12">
          <p className="text-muted-foreground">{emptyText}</p>
          <Button className="mt-4" onClick={onGenerate}>
            Generate Analysis
          </Button>
        </div>
      )}
    </>
  );
}

export default function AnalyzePage() {
  const router = useRouter();
  const isClient = useIsClient();
  const books = useStoredBooks();
  const analysis = useStoredAnalysis();
  const state = useAnalysisState();
  const [activeTab, setActiveTab] = useState('roast');

  // Rate limiting state
  const [lastRegenerateTime, setLastRegenerateTime] = useState<number>(0);
  const [cooldownRemaining, setCooldownRemaining] = useState<number>(0);

  // Send people without a library back home
  useEffect(() => {
    if (isClient && books.length === 0) router.push('/');
  }, [isClient, books.length, router]);

  // Cooldown timer
  useEffect(() => {
    if (lastRegenerateTime === 0) return;
    const updateCooldown = () => {
      const remaining = Math.max(0, COOLDOWN_SECONDS - (Date.now() - lastRegenerateTime) / 1000);
      setCooldownRemaining(Math.ceil(remaining));
    };
    const interval = setInterval(updateCooldown, 1000);
    const first = setTimeout(updateCooldown, 0);
    return () => {
      clearInterval(interval);
      clearTimeout(first);
    };
  }, [lastRegenerateTime]);

  if (!isClient || books.length === 0) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <Skeleton className="h-10 w-64 mb-6" />
        <Skeleton className="h-12 w-full mb-6" />
        <Skeleton className="h-[400px]" />
      </div>
    );
  }

  const hasQuick = !!(analysis?.roast && analysis?.recommendations);
  const hasDeep = !!(analysis?.profile && analysis?.insights);
  const anyRunning = state.quick.status === 'running' || state.deep.status === 'running';

  const generate = () => startAnalysis(books);
  const regenerate = () => {
    if (cooldownRemaining > 0) return;
    setLastRegenerateTime(Date.now());
    setCooldownRemaining(COOLDOWN_SECONDS);
    startAnalysis(books, { force: true });
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
              <Sparkles className="w-8 h-8 text-primary" />
              AI Analysis
            </h1>
            <p className="text-muted-foreground">
              Deep insights into your reading personality based on {books.length} books
            </p>
            {state.meta && (
              <p className="text-sm text-muted-foreground mt-1">
                Analyzed your {state.meta.readUsed.toLocaleString()} most recent books out of {state.meta.readTotal.toLocaleString()}.
              </p>
            )}
          </div>
          {analysis && (
            <ShareButton analysis={analysis} books={books} />
          )}
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4 mb-6">
          <TabsTrigger value="roast" className="flex items-center gap-2">
            <Flame className="w-4 h-4" />
            <span className="hidden sm:inline">Roast</span>
          </TabsTrigger>
          <TabsTrigger value="profile" className="flex items-center gap-2">
            <User className="w-4 h-4" />
            <span className="hidden sm:inline">Profile</span>
          </TabsTrigger>
          <TabsTrigger value="insights" className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4" />
            <span className="hidden sm:inline">Insights</span>
          </TabsTrigger>
          <TabsTrigger value="recommendations" className="flex items-center gap-2">
            <BookOpen className="w-4 h-4" />
            <span className="hidden sm:inline">Recs</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="roast">
          <SectionTab
            state={state.quick}
            hasContent={hasQuick}
            emptyText="Click the button below to generate your literary roast"
            onGenerate={generate}
            onRetry={() => retrySection('quick', books)}
          >
            {analysis?.roast && <RoastCard roast={analysis.roast} />}
          </SectionTab>
        </TabsContent>

        <TabsContent value="profile">
          <SectionTab
            state={state.deep}
            hasContent={hasDeep}
            emptyText="Click the button below to generate your reader profile"
            onGenerate={generate}
            onRetry={() => retrySection('deep', books)}
          >
            {analysis?.profile && <ProfileCard profile={analysis.profile} />}
          </SectionTab>
        </TabsContent>

        <TabsContent value="insights">
          <SectionTab
            state={state.deep}
            hasContent={hasDeep}
            emptyText="Click the button below to discover literary insights"
            onGenerate={generate}
            onRetry={() => retrySection('deep', books)}
          >
            {analysis?.insights && <InsightCard insights={analysis.insights} />}
          </SectionTab>
        </TabsContent>

        <TabsContent value="recommendations">
          <SectionTab
            state={state.quick}
            hasContent={hasQuick}
            emptyText="Recommendations will appear after analysis"
            onGenerate={generate}
            onRetry={() => retrySection('quick', books)}
          >
            {analysis?.recommendations && (
              <RecommendationList
                recommendations={analysis.recommendations.recommendations}
                genreExpansion={analysis.recommendations.genreExpansion}
              />
            )}
          </SectionTab>
        </TabsContent>
      </Tabs>

      {/* Regenerate Button */}
      {hasQuick && hasDeep && !anyRunning && (
        <div className="mt-8 text-center">
          <Button
            variant="outline"
            onClick={regenerate}
            disabled={cooldownRemaining > 0}
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            {cooldownRemaining > 0
              ? `Wait ${cooldownRemaining}s`
              : 'Regenerate Analysis'}
          </Button>
        </div>
      )}
    </div>
  );
}
