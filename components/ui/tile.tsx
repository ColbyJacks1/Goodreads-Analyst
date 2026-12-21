import * as React from 'react';
import { cn } from '@/lib/utils';

export type TileTone = 'white' | 'paper' | 'coral' | 'sun' | 'mint' | 'lilac' | 'ink';

const TONES: Record<TileTone, string> = {
  white: 'bg-white text-ink',
  paper: 'bg-paper text-ink',
  coral: 'bg-coral text-ink',
  sun: 'bg-sun text-ink',
  mint: 'bg-mint text-ink',
  lilac: 'bg-lilac text-ink',
  ink: 'bg-ink text-white',
};

/** Accent colors in the order tiles cycle through them. */
export const TONE_CYCLE: TileTone[] = ['sun', 'lilac', 'coral', 'mint', 'white'];

/** Secondary text class for a tile tone. */
export function mutedFor(tone: TileTone): string {
  return tone === 'ink' ? 'text-on-dark-muted' : tone === 'white' || tone === 'paper' ? 'text-ink-muted' : 'text-ink/80';
}

interface TileProps extends React.HTMLAttributes<HTMLElement> {
  tone?: TileTone;
  as?: 'div' | 'section' | 'article' | 'li';
}

/** The basic block of the app: 2px ink border, big radius, flat color. */
export function Tile({ tone = 'white', as: Comp = 'div', className, ...props }: TileProps) {
  return (
    <Comp
      data-slot="tile"
      data-tone={tone}
      className={cn('rounded-[26px] border-2 border-ink p-[22px] sm:p-7', TONES[tone], className)}
      {...props}
    />
  );
}

/** Small uppercase label above a heading. */
export function Eyebrow({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('eyebrow', className)} {...props} />;
}
