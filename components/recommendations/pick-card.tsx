'use client';

import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/books/cover';
import { cn } from '@/lib/utils';
import type { BookRecommendation, DismissReason } from '@/lib/types';

/** Goodreads search link for a book. */
export function goodreadsSearchUrl(title: string, author: string): string {
  return `https://www.goodreads.com/search?q=${encodeURIComponent(`${title} ${author}`)}`;
}

const FADE_MS = 180;

interface PickCardProps {
  pick: BookRecommendation;
  onDismiss: (pick: BookRecommendation, reason: DismissReason) => void;
}

export function PickCard({ pick, onDismiss }: PickCardProps) {
  const [leaving, setLeaving] = useState(false);

  const dismiss = (reason: DismissReason) => {
    if (leaving) return;
    setLeaving(true);
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => onDismiss(pick, reason), reduce ? 0 : FADE_MS);
  };

  return (
    <article
      className={cn(
        'flex flex-col rounded-[26px] border-2 border-ink bg-white p-5 text-ink transition-[opacity,transform] duration-200 ease-out sm:p-6',
        leaving && 'scale-[0.98] opacity-0',
      )}
      aria-label={`${pick.title} by ${pick.author}`}
    >
      <div className="flex gap-4">
        <Cover title={pick.title} url={pick.coverUrl} className="h-[132px] w-[88px]" />
        <div className="min-w-0">
          <h3 className="text-[22px] leading-tight font-extrabold break-words">{pick.title}</h3>
          <p className="mt-1 text-[15px] text-ink-muted">{pick.author}</p>
        </div>
      </div>

      <p className="mt-4 text-[16px] leading-relaxed">{pick.whyThisBook}</p>

      {pick.themes.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Themes">
          {pick.themes.map(theme => (
            <li key={theme}><Badge variant="secondary" className="whitespace-normal">{theme}</Badge></li>
          ))}
        </ul>
      )}

      <div className="mt-auto grid grid-cols-2 gap-2 pt-5">
        <Button asChild className="col-span-2">
          <a href={goodreadsSearchUrl(pick.title, pick.author)} target="_blank" rel="noopener noreferrer">
            Find on Goodreads
            <ExternalLink className="size-4" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </Button>
        <Button variant="outline" onClick={() => dismiss('read')} disabled={leaving}>Already read it</Button>
        <Button variant="outline" onClick={() => dismiss('not_for_me')} disabled={leaving}>Not for me</Button>
      </div>
    </article>
  );
}
