'use client';

import { Tile, TONE_CYCLE } from '@/components/ui/tile';
import type { RoastAnalysis } from '@/lib/types';
import { numberWord } from '@/lib/text';

interface RoastCardProps {
  roast: RoastAnalysis;
  readCount: number;
}

export function RoastCard({ roast, readCount }: RoastCardProps) {
  const habits = [
    { label: 'Most-read genre', value: roast.habitsExposed.mostReadGenre, comment: roast.habitsExposed.mostReadGenreComment },
    { label: 'Reading speed', value: roast.habitsExposed.readingSpeed, comment: roast.habitsExposed.readingSpeedComment },
    { label: 'Rating pattern', value: roast.habitsExposed.ratingPattern, comment: roast.habitsExposed.ratingPatternComment },
    { label: 'How you pick books', value: roast.habitsExposed.bookSelectionMethod, comment: roast.habitsExposed.bookSelectionComment },
  ].filter(h => h.value);

  return (
    <div className="space-y-12">
      <Tile tone="ink" as="section" className="p-7 sm:p-10" aria-labelledby="verdict-heading">
        <p className="eyebrow text-on-dark-muted">The verdict</p>
        <h2 id="verdict-heading" className="mt-3 text-[28px] leading-[1.1] font-extrabold sm:text-[44px]">
          {roast.readerSummary}
        </h2>
        <p className="mt-5 text-on-dark-muted">Based on {readCount.toLocaleString()} books you&apos;ve read</p>
      </Tile>

      {roast.roastBullets.length > 0 && (
        <section aria-labelledby="noticed-heading">
          <h2 id="noticed-heading" className="mb-5 text-[28px] font-extrabold sm:text-[32px]">
            {numberWord(roast.roastBullets.length)} things we noticed
          </h2>
          <ol className="grid gap-4 md:grid-cols-2">
            {roast.roastBullets.map((bullet, i) => (
              <Tile key={i} as="li" tone={TONE_CYCLE[i % TONE_CYCLE.length]} className="flex gap-4">
                <span className="font-display text-[40px] leading-none font-extrabold tracking-[-0.03em]" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <p className="text-[17px] leading-relaxed">{bullet}</p>
              </Tile>
            ))}
          </ol>
        </section>
      )}

      {habits.length > 0 && (
        <section aria-labelledby="habits-heading">
          <h2 id="habits-heading" className="mb-5 text-[28px] font-extrabold sm:text-[32px]">Habits, exposed</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {habits.map(h => (
              <Tile key={h.label}>
                <p className="eyebrow text-ink-muted">{h.label}</p>
                <p className="mt-2 font-display text-[22px] leading-tight font-extrabold tracking-[-0.03em]">{h.value}</p>
                <p className="mt-2 text-[15px] leading-relaxed">{h.comment}</p>
              </Tile>
            ))}
          </div>
        </section>
      )}

      {roast.predictions.length > 0 && (
        <section aria-labelledby="predictions-heading">
          <h2 id="predictions-heading" className="mb-5 text-[28px] font-extrabold sm:text-[32px]">Our predictions</h2>
          <ul className="grid gap-3">
            {roast.predictions.map((prediction, i) => (
              <Tile key={i} as="li" className="py-5 text-[17px] leading-relaxed sm:py-5">
                {prediction}
              </Tile>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
