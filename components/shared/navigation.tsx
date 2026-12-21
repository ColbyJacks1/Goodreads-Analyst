'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, BarChart3, Sparkles, BookMarked, Calendar, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useHasBooks, useRoastSeen, useStoredAnalysis } from '@/lib/storage-hooks';
import { useAnalysisState } from '@/lib/background-analysis';
import { DemoBanner } from './demo-banner';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/stats', label: 'Stats', icon: BarChart3 },
  { href: '/analyze', label: 'About you', icon: Sparkles },
  { href: '/recommendations', label: 'Find books', icon: BookMarked },
  { href: '/year-review', label: 'Year review', icon: Calendar },
];

/** "Writing..." while the roast is on its way, "Roast ready" until the user opens About you. */
function useRoastBadge(): string | null {
  const state = useAnalysisState();
  const analysis = useStoredAnalysis();
  const seen = useRoastSeen();
  if (state.roast.status === 'running') return 'Writing...';
  if (analysis?.roast && !seen) return 'Roast ready';
  return null;
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('flex size-10 items-center justify-center rounded-xl border-2 border-ink bg-coral text-ink', className)}
    >
      <BookOpen className="size-5" strokeWidth={2.25} />
    </span>
  );
}

export function Navigation() {
  const pathname = usePathname();
  const booksLoaded = useHasBooks();
  const badge = useRoastBadge();

  return (
    <>
      <DemoBanner />
      <nav aria-label="Main" className="sticky top-0 z-50 w-full border-b-2 border-ink bg-paper">
        <div className="container mx-auto flex h-[72px] items-center justify-between gap-4 px-4">
          <Link href="/" className="flex items-center gap-3 rounded-xl font-display text-lg font-extrabold tracking-[-0.03em] text-ink">
            <LogoMark />
            <span>Goodreads Analyzer</span>
          </Link>

          {booksLoaded && (
            <ul className="hidden items-center gap-1 rounded-full border-2 border-ink bg-white p-1 md:flex">
              {NAV_ITEMS.map(item => {
                const isActive = pathname === item.href;
                const showBadge = item.href === '/analyze' && badge && !isActive;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold transition-colors',
                        isActive ? 'bg-ink text-white' : 'text-ink hover:bg-sand',
                      )}
                    >
                      {item.label}
                      {showBadge && (
                        <span className="rounded-full border-2 border-ink bg-coral px-2 py-0.5 text-[11px] font-semibold leading-none text-ink">
                          {badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </nav>

      {booksLoaded && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-50 border-t-2 border-ink bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <ul className="grid grid-cols-4">
            {NAV_ITEMS.map(item => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              const showBadge = item.href === '/analyze' && badge && !isActive;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={showBadge ? `${item.label}, ${badge}` : undefined}
                    className="relative flex min-h-[64px] flex-col items-center justify-center gap-1 text-[11px] font-semibold text-ink"
                  >
                    <span className={cn('flex h-7 w-12 items-center justify-center rounded-full', isActive && 'bg-sun')}>
                      <Icon className="size-5" />
                    </span>
                    {item.label}
                    {showBadge && (
                      <span className="absolute top-1.5 left-1/2 ml-3 rounded-full border-2 border-ink bg-coral px-1.5 text-[10px] font-semibold leading-tight text-ink">
                        {badge === 'Roast ready' ? 'Ready' : '...'}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}
