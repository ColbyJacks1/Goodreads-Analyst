'use client';

import { Badge } from '@/components/ui/badge';
import { Tile, type TileTone } from '@/components/ui/tile';
import { cn } from '@/lib/utils';
import { splitOnDash } from '@/lib/text';
import type { ProfileAnalysis } from '@/lib/types';

type Guesses = ProfileAnalysis['demographics'] & ProfileAnalysis['mindset'];

// All ten guesses, nothing softened or left out.
const GUESSES: [keyof Guesses, string][] = [
  ['ageLifeStage', 'Age and life stage'],
  ['politicsValues', 'Politics'],
  ['familyStatus', 'Family'],
  ['geographicLocation', 'Where you live'],
  ['professionalField', 'Work'],
  ['educationLevel', 'Education'],
  ['riskTolerance', 'Risk'],
  ['learningStyle', 'How you learn'],
  ['informationDiet', 'Information diet'],
  ['lifeArc', 'Life arc'],
];

const GUESS_TONES: TileTone[] = ['coral', 'sun', 'lilac', 'mint'];

const BIG_FIVE: [keyof ProfileAnalysis['personality']['bigFive'], string][] = [
  ['openness', 'Openness'],
  ['conscientiousness', 'Conscientiousness'],
  ['extraversion', 'Extraversion'],
  ['agreeableness', 'Agreeableness'],
  ['neuroticism', 'Neuroticism'],
];

const LEVEL_SEGMENTS: Record<string, number> = { Low: 1, Medium: 2, High: 3 };

const CONFIDENCE_VARIANT = { high: 'mint', medium: 'sun', low: 'secondary' } as const;

function Meter({ level }: { level: string }) {
  const filled = LEVEL_SEGMENTS[level] ?? 2;
  return (
    <div className="mt-3 flex gap-1.5" role="img" aria-label={`${level}: ${filled} of 3`}>
      {[1, 2, 3].map(i => (
        <span key={i} className={cn('h-3 flex-1 rounded-full border-2 border-ink', i <= filled ? 'bg-ink' : 'bg-white')} />
      ))}
    </div>
  );
}

interface ProfileCardProps {
  profile: ProfileAnalysis;
  /** insights.readerArchetype, "Name - description". */
  archetype?: string;
}

export function ProfileCard({ profile, archetype }: ProfileCardProps) {
  const mbti = profile.personality.myersBriggs;
  const [archetypeName, archetypeText] = splitOnDash(archetype ?? '');
  const guesses = { ...profile.demographics, ...profile.mindset } as Guesses;

  return (
    <div className="space-y-12">
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Tile tone="lilac" as="section" className="p-7 sm:p-10" aria-labelledby="type-heading">
          <Badge variant="secondary">Your reader type · {mbti.type}</Badge>
          <h2 id="type-heading" className="mt-4 text-[36px] leading-[1.02] font-extrabold sm:text-[56px]">
            {archetypeName || mbti.type}
          </h2>
          {archetypeText && <p className="mt-4 text-[17px] leading-relaxed">{archetypeText}</p>}
        </Tile>
        <Tile as="section" className="p-7 sm:p-8" aria-labelledby="why-heading">
          <h2 id="why-heading" className="text-[26px] font-extrabold">Why {mbti.type}</h2>
          <p className="mt-3 text-[16px] leading-relaxed">{mbti.reasoning}</p>
          <p className="mt-4 text-[13px] text-ink-muted">A guess from your shelves, not a personality test.</p>
        </Tile>
      </div>

      <section aria-labelledby="bigfive-heading">
        <h2 id="bigfive-heading" className="mb-5 text-[28px] font-extrabold sm:text-[32px]">Your Big Five, by the books</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {BIG_FIVE.map(([key, label]) => {
            const trait = profile.personality.bigFive[key];
            return (
              <Tile key={key} className="p-5 sm:p-5">
                <p className="font-display text-lg font-extrabold tracking-[-0.03em]">{label}</p>
                <p className="text-sm font-semibold">{trait.level}</p>
                <Meter level={trait.level} />
                <p className="mt-3 text-[15px] leading-relaxed">{trait.explanation}</p>
              </Tile>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="guesses-heading">
        <h2 id="guesses-heading" className="mb-5 text-[28px] font-extrabold sm:text-[32px]">Our best guesses about you</h2>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(200px,1fr))]">
          {GUESSES.map(([key, label], i) => (
            <Tile key={key} tone={GUESS_TONES[i] ?? 'white'} className="p-5 sm:p-5">
              <p className="eyebrow">{label}</p>
              <p className="mt-2 text-[15px] leading-relaxed">{guesses[key]}</p>
            </Tile>
          ))}
        </div>
      </section>

      {profile.detailedAnalysis.length > 0 && (
        <section aria-labelledby="evidence-heading">
          <h2 id="evidence-heading" className="mb-5 text-[28px] font-extrabold sm:text-[32px]">The evidence</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {profile.detailedAnalysis.map((section, i) => (
              <Tile key={i} as="article">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="text-[22px] font-extrabold">{section.title}</h3>
                  <Badge variant={CONFIDENCE_VARIANT[section.confidence]}>{section.confidence} confidence</Badge>
                </div>
                <p className="mt-3 text-[16px] leading-relaxed">{section.conclusion}</p>
                {section.evidence.length > 0 && (
                  <ul className="mt-4 space-y-2">
                    {section.evidence.map((item, j) => (
                      <li key={j} className="flex gap-2 text-[15px] leading-relaxed text-ink-muted">
                        <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-ink" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Tile>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
