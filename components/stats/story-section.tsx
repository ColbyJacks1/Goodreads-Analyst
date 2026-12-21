import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { TileTone } from '@/components/ui/tile';

const BG: Record<TileTone, string> = {
  white: 'bg-white text-ink',
  paper: 'bg-paper text-ink',
  coral: 'bg-coral text-ink',
  sun: 'bg-sun text-ink',
  mint: 'bg-mint text-ink',
  lilac: 'bg-lilac text-ink',
  ink: 'bg-ink text-white',
};

interface StorySectionProps {
  tone: TileTone;
  eyebrow: string;
  /** The takeaway. Big in a band, smaller in a tile. */
  title: ReactNode;
  /** One supporting line under the takeaway. */
  sub?: ReactNode;
  /** Charts, mini tiles and other detail. */
  children?: ReactNode;
  /**
   * 'responsive': a full-width band below 1024px and a grid tile at 1024px and up.
   * 'band': a band at every width.
   */
  layout?: 'responsive' | 'band';
  /** Grid placement at 1024px and up, for example "lg:col-span-2". */
  gridClassName?: string;
  /** Title size in tile mode. */
  tileTitleClassName?: string;
  /** Title size in band mode, for long titles such as AI sentences. */
  bandTitleClassName?: string;
  /** Stack the detail under the text in a band, instead of beside it. */
  stacked?: boolean;
  className?: string;
  id?: string;
}

/**
 * One section of a story. Same markup at every width; only CSS changes:
 * below lg it is a band with a 2px ink top border, at lg it is a tile.
 */
export function StorySection({
  tone, eyebrow, title, sub, children, layout = 'responsive', gridClassName,
  tileTitleClassName = 'lg:text-[26px]', bandTitleClassName, stacked = false, className, id,
}: StorySectionProps) {
  const responsive = layout === 'responsive';
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        BG[tone],
        'border-t-2 border-ink px-5 py-9 sm:px-10 md:py-16',
        responsive && 'lg:rounded-[26px] lg:border-2 lg:p-7',
        responsive && gridClassName,
        className,
      )}
    >
      <div
        className={cn(
          'mx-auto max-w-5xl gap-10',
          !stacked && 'md:grid md:grid-cols-[1fr_1fr] md:items-center',
          responsive && 'lg:block lg:max-w-none',
        )}
      >
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2
            id={headingId}
            className={cn(
              'mt-3 font-extrabold text-[40px] md:text-[64px]',
              bandTitleClassName,
              responsive && tileTitleClassName,
              'leading-[1.02]',
              responsive && 'lg:mt-2 lg:leading-[1.08]',
            )}
          >
            {title}
          </h2>
          {sub && (
            <p className={cn('mt-3 text-base md:text-lg', responsive && 'lg:mt-2 lg:text-sm', tone === 'ink' ? 'text-on-dark-muted' : 'text-ink/80')}>
              {sub}
            </p>
          )}
        </div>
        {children && (
          <div className={cn('mt-7', !stacked && 'md:mt-0', responsive && 'lg:mt-5')}>{children}</div>
        )}
      </div>
    </section>
  );
}

/** A small number tile used inside bands and tiles. */
export function MiniStat({ label, value, tone = 'white', className }: {
  label: string;
  value: ReactNode;
  tone?: TileTone;
  className?: string;
}) {
  return (
    <div className={cn('rounded-[20px] border-2 border-ink p-4', BG[tone], className)}>
      <p className="eyebrow">{label}</p>
      <p className="mt-1 font-display text-[26px] font-extrabold leading-tight tracking-[-0.03em] break-words">{value}</p>
    </div>
  );
}

/** A small tile naming one book, such as the fastest read. */
export function BookFact({ label, title, detail, tone = 'white' }: {
  label: string;
  title: string;
  detail: string;
  tone?: TileTone;
}) {
  return (
    <div className={cn('rounded-[20px] border-2 border-ink p-4 lg:p-3.5', BG[tone])}>
      <p className="eyebrow">{label}</p>
      <p className="mt-1 line-clamp-2 lg:line-clamp-1 font-display text-lg font-semibold leading-snug tracking-[-0.02em]">{title}</p>
      <p className="mt-0.5 text-sm text-ink-muted">{detail}</p>
    </div>
  );
}
