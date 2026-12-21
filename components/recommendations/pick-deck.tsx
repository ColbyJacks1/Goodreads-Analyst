'use client';

import { addDismissed } from '@/lib/storage';
import type { BookRecommendation } from '@/lib/types';
import { Tile } from '@/components/ui/tile';
import { Skeleton } from '@/components/ui/skeleton';
import { PickCard } from './pick-card';

export const PICKS_SHOWN = 3;

interface PickDeckProps {
  /** Picks with dismissed ones already removed. The first three show; the rest are spares. */
  picks: BookRecommendation[];
  /** Shown when every pick has been dismissed. */
  emptyText: string;
}

/**
 * Three picks at a time. "Already read it" and "Not for me" remember the book
 * in this browser, and the next unused pick takes its place. No AI request.
 */
export function PickDeck({ picks, emptyText }: PickDeckProps) {
  const shown = picks.slice(0, PICKS_SHOWN);
  if (shown.length === 0) {
    return (
      <Tile tone="sun">
        <p className="font-display text-[22px] font-extrabold tracking-[-0.03em]">{emptyText}</p>
      </Tile>
    );
  }
  return (
    <div>
      <div className="grid gap-4 lg:grid-cols-3">
        {shown.map(pick => (
          <PickCard
            key={`${pick.title}|${pick.author}`}
            pick={pick}
            onDismiss={(p, reason) => addDismissed(p, reason)}
          />
        ))}
      </div>
      <p className="mt-3 text-[13px] text-ink-muted" aria-live="polite">
        {picks.length > PICKS_SHOWN
          ? `${picks.length - PICKS_SHOWN} more ${picks.length - PICKS_SHOWN === 1 ? 'pick' : 'picks'} waiting if you pass on one.`
          : shown.length === 1
            ? 'No more spares after this one.'
            : 'No more spares after these.'}
      </p>
    </div>
  );
}

export function PickSkeletons() {
  return (
    <div className="grid gap-4 lg:grid-cols-3" aria-hidden="true">
      {[0, 1, 2].map(i => <Skeleton key={i} className="h-[380px]" />)}
    </div>
  );
}
