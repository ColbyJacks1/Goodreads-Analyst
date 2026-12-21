'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { track } from '@vercel/analytics';
import { useCooldown } from '@/lib/use-cooldown';
import { useDismissed, useIsClient, useStoredAnalysis, useStoredBooks } from '@/lib/storage-hooks';
import { excludeForRequest, withoutDismissed } from '@/lib/storage';
import { useAnalysisState, retrySection, startAnalysis } from '@/lib/background-analysis';
import { postJson } from '@/lib/api-client';
import { toPromptBooks } from '@/lib/ai/library';
import type { BookRecommendation, RecommendResponse } from '@/lib/types';
import { PromptInput } from '@/components/recommendations/prompt-input';
import { PickDeck, PickSkeletons } from '@/components/recommendations/pick-deck';
import { Button } from '@/components/ui/button';
import { Tile } from '@/components/ui/tile';
import { Skeleton } from '@/components/ui/skeleton';
import { RewriteControls } from '@/components/analysis/rewrite-controls';

const COOLDOWN_SECONDS = 30;

export default function RecommendationsPage() {
  const router = useRouter();
  const isClient = useIsClient();
  const books = useStoredBooks();
  const analysis = useStoredAnalysis();
  const state = useAnalysisState();
  const dismissed = useDismissed();
  const [generating, setGenerating] = useState(false);
  const [moodPicks, setMoodPicks] = useState<BookRecommendation[] | null>(null);
  const [currentPrompt, setCurrentPrompt] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Every mood pick shown on this visit, so asking again gives new books.
  const [shownMood, setShownMood] = useState<{ title: string; author: string }[]>([]);

  const cooldown = useCooldown(COOLDOWN_SECONDS);

  useEffect(() => {
    if (isClient && books.length === 0) router.push('/');
  }, [isClient, books.length, router]);

  const handlePromptSubmit = async (prompt: string) => {
    if (books.length === 0 || cooldown.remaining > 0) return;

    cooldown.start();
    setGenerating(true);
    setError(null);
    setCurrentPrompt(prompt);
    setMoodPicks(null);

    try {
      const data = await postJson<Extract<RecommendResponse, { success: true }>>('/api/recommend', {
        books: toPromptBooks(books),
        prompt,
        exclude: excludeForRequest([
          ...shownMood,
          ...(analysis?.recommendations?.recommendations ?? []),
        ]),
      });
      setMoodPicks(data.recommendations);
      setShownMood(prev => [...data.recommendations.map(({ title, author }) => ({ title, author })), ...prev]);
      track('recommendation_requested', { promptLength: prompt.length });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate recommendations');
    } finally {
      setGenerating(false);
    }
  };

  if (!isClient || books.length === 0) {
    return (
      <div className="container mx-auto max-w-6xl px-4 py-8">
        <Skeleton className="mb-6 h-12 w-72" />
        <PickSkeletons />
      </div>
    );
  }

  const picked = withoutDismissed(analysis?.recommendations?.recommendations ?? [], dismissed);
  const hasPicks = !!analysis?.recommendations;
  const picksState = state.picks;
  const mood = moodPicks ? withoutDismissed(moodPicks, dismissed) : null;

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      <header className="mb-10">
        <h1 className="text-[32px] leading-tight font-extrabold md:text-5xl">Find your next book</h1>
        <p className="mt-2 max-w-3xl text-lg text-ink-muted">
          Every pick is checked against your {books.length.toLocaleString()} books and looked up on Open Library,
          so it&apos;s real and it&apos;s new to you.
        </p>
      </header>

      <section aria-labelledby="picked-heading">
        <h2 id="picked-heading" className="mb-5 text-[28px] font-extrabold sm:text-[32px]">Picked for you</h2>
        {picksState.status === 'running' ? (
          <div aria-busy="true">
            <p className="mb-4 text-lg font-semibold" role="status">Your picks are on the way.</p>
            <PickSkeletons />
          </div>
        ) : (
          <>
            {picksState.status === 'error' && (
              <Tile role="alert" className="mb-6">
                <p className="font-semibold text-destructive">{picksState.error}</p>
                <Button variant="outline" className="mt-3" onClick={() => retrySection('picks', books)}>
                  <RefreshCw className="size-4" aria-hidden="true" />
                  Try again
                </Button>
              </Tile>
            )}
            {hasPicks ? (
              <PickDeck picks={picked} emptyText="You've seen all of these. Ask for new picks below." />
            ) : picksState.status !== 'error' && (
              <Tile tone="sun">
                <p className="text-lg">Your picks aren&apos;t ready yet.</p>
                <Button className="mt-4" onClick={() => startAnalysis(books)}>Get my picks</Button>
              </Tile>
            )}
          </>
        )}

        {analysis?.recommendations?.genreExpansion && (
          <Tile className="mt-4">
            <p className="eyebrow text-ink-muted">Try a new shelf</p>
            <p className="mt-2 text-[16px] leading-relaxed">{analysis.recommendations.genreExpansion}</p>
          </Tile>
        )}

        {hasPicks && picksState.status !== 'running' && (
          <RewriteControls section="picks" books={books} label="New picks" className="mt-6" />
        )}
      </section>

      <section aria-labelledby="mood-heading" className="mt-14">
        <Tile tone="lilac" className="p-6 sm:p-8">
          <h2 id="mood-heading" className="mb-5 text-[28px] font-extrabold sm:text-[32px]">In the mood for something else?</h2>
          <PromptInput onSubmit={handlePromptSubmit} disabled={generating} cooldownRemaining={cooldown.remaining} />
        </Tile>

        <div className="mt-6">
          {error && (
            <Tile role="alert" className="mb-4">
              <p className="font-semibold text-destructive">{error}</p>
            </Tile>
          )}
          {generating && (
            <div aria-busy="true">
              <p className="mb-4 text-lg font-semibold" role="status">Finding books for &ldquo;{currentPrompt}&rdquo;...</p>
              <PickSkeletons />
            </div>
          )}
          {!generating && mood && (
            <>
              <p className="mb-4 text-lg">
                Picks for <span className="font-semibold">&ldquo;{currentPrompt}&rdquo;</span>
              </p>
              <PickDeck picks={mood} emptyText="You've seen all of these. Try another mood." />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
