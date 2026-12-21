'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tile, type TileTone } from '@/components/ui/tile';
import { splitFirstSentence } from '@/lib/text';
import type { InsightsAnalysis } from '@/lib/types';

interface InsightCardProps {
  insights: InsightsAnalysis;
}

const GRID: { key: keyof InsightsAnalysis; label: string; tone: TileTone }[] = [
  { key: 'dominantThemes', label: 'Dominant themes', tone: 'sun' },
  { key: 'readingJourney', label: 'Reading journey', tone: 'mint' },
  { key: 'hiddenPatterns', label: 'Hidden patterns', tone: 'lilac' },
  { key: 'intellectualProfile', label: 'Intellectual profile', tone: 'white' },
];

export function InsightCard({ insights }: InsightCardProps) {
  const [portraitLead, portraitRest] = splitFirstSentence(insights.literaryPortrait);
  const [growthLead, growthRest] = splitFirstSentence(insights.growthAreas);

  return (
    <div className="space-y-4">
      <Tile tone="ink" as="section" className="p-7 sm:p-10" aria-labelledby="portrait-heading">
        <p className="eyebrow text-on-dark-muted">Your literary portrait</p>
        <h2 id="portrait-heading" className="mt-3 text-[30px] leading-[1.08] font-extrabold sm:text-[48px]">{portraitLead}</h2>
        {portraitRest && <p className="mt-5 max-w-3xl text-[17px] leading-relaxed text-on-dark-muted">{portraitRest}</p>}
      </Tile>

      <div className="grid gap-4 md:grid-cols-2">
        {GRID.map(({ key, label, tone }) => {
          const [lead, rest] = splitFirstSentence(insights[key]);
          return (
            <Tile key={key} tone={tone} as="section" aria-label={label}>
              <p className="eyebrow">{label}</p>
              <h3 className="mt-2 text-[22px] leading-tight font-extrabold sm:text-[26px]">{lead}</h3>
              {rest && <p className="mt-3 text-[16px] leading-relaxed">{rest}</p>}
            </Tile>
          );
        })}
      </div>

      <Tile tone="coral" as="section" aria-labelledby="growth-heading" className="sm:flex sm:items-end sm:justify-between sm:gap-8">
        <div>
          <p className="eyebrow">Growth areas</p>
          <h3 id="growth-heading" className="mt-2 text-[22px] leading-tight font-extrabold sm:text-[26px]">{growthLead}</h3>
          {growthRest && <p className="mt-3 text-[16px] leading-relaxed">{growthRest}</p>}
        </div>
        <Button asChild className="mt-5 shrink-0 sm:mt-0">
          <Link href="/recommendations">
            Find a book like that
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </Tile>
    </div>
  );
}
