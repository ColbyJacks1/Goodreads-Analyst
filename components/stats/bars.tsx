import { cn } from '@/lib/utils';

export interface BarItem {
  label: string;
  count: number;
}

interface BarsProps {
  items: BarItem[];
  /** One plain sentence describing the chart, read by screen readers. */
  ariaLabel: string;
  /** True on a colored tile: the track becomes ink at 12%. */
  onColor?: boolean;
  className?: string;
}

/** Turns a list of items into a sentence such as "Fantasy 12, Classics 8". */
export function describeItems(items: BarItem[], unit = 'books'): string {
  return items.map(i => `${i.label} ${i.count}`).join(', ') + (items.length ? ` ${unit}` : '');
}

/** Ranked horizontal bars with the count at the end. */
export function RankedBars({ items, ariaLabel, onColor = false, className }: BarsProps) {
  const max = Math.max(1, ...items.map(i => i.count));
  return (
    <div role="img" aria-label={ariaLabel} className={cn('space-y-2.5', className)}>
      {items.map(item => (
        <div key={item.label} aria-hidden="true">
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium">{item.label}</span>
            <span className="shrink-0 font-display font-semibold tabular-nums">{item.count}</span>
          </div>
          <div className={cn('h-3 w-full overflow-hidden rounded-full', onColor ? 'bg-ink/12' : 'bg-sand')}>
            <div
              className="h-full rounded-full bg-ink"
              style={{ width: `${item.count === 0 ? 0 : Math.max(4, (item.count / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

interface ColumnBarsProps extends BarsProps {
  /** Bar fill. Defaults to coral. */
  barClassName?: string;
  height?: number;
}

/** Vertical columns with a 2px ink outline, count above and label below. A 0 shows as a flat sand line. */
export function ColumnBars({ items, ariaLabel, onColor = false, className, barClassName = 'bg-coral', height = 160 }: ColumnBarsProps) {
  const max = Math.max(1, ...items.map(i => i.count));
  return (
    <div role="img" aria-label={ariaLabel} className={cn('w-full', className)}>
      <div className="flex items-end gap-1 sm:gap-2" style={{ height }} aria-hidden="true">
        {items.map(item => (
          <div key={item.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="font-display text-xs font-semibold tabular-nums sm:text-sm">{item.count || ''}</span>
            {item.count > 0 ? (
              <div
                className={cn('w-full max-w-10 rounded-t-lg border-2 border-ink', barClassName)}
                style={{ height: `${Math.max(8, (item.count / max) * (height - 28))}px` }}
              />
            ) : (
              <div className={cn('h-1 w-full max-w-10 rounded-full', onColor ? 'bg-ink/12' : 'bg-sand')} />
            )}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1 sm:gap-2" aria-hidden="true">
        {items.map(item => (
          <span key={item.label} className="min-w-0 flex-1 truncate text-center text-[11px] font-medium sm:text-xs">
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
