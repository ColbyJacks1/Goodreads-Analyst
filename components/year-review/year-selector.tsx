'use client';

import { cn } from '@/lib/utils';

interface YearSelectorProps {
  years: number[];
  selectedYear: number;
  onYearChange: (year: number) => void;
}

/** One pill per year with read dates, newest first. Scrolls sideways on a phone. */
export function YearSelector({ years, selectedYear, onYearChange }: YearSelectorProps) {
  return (
    <div role="group" aria-label="Pick a year" className="-mx-4 overflow-x-auto px-4 pb-1">
      <div className="flex w-max gap-2">
        {years.map(year => {
          const active = year === selectedYear;
          return (
            <button
              key={year}
              type="button"
              aria-pressed={active}
              onClick={() => onYearChange(year)}
              className={cn(
                'min-h-11 rounded-full border-2 border-ink px-4 text-sm font-semibold transition-colors',
                active ? 'bg-ink text-white' : 'bg-white text-ink hover:bg-sand',
              )}
            >
              {year}
            </button>
          );
        })}
      </div>
    </div>
  );
}
