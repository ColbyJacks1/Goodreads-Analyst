'use client';

import { useState } from 'react';
import { X, Upload } from 'lucide-react';
import Link from 'next/link';
import { clearDemoData } from '@/lib/storage';
import { useIsDemoMode } from '@/lib/storage-hooks';

export function DemoBanner() {
  const isDemo = useIsDemoMode();
  const [dismissed, setDismissed] = useState(false);

  if (!isDemo || dismissed) return null;

  // The Link goes home. Clearing storage updates every page that reads it.
  const handleExit = () => {
    clearDemoData();
  };

  return (
    <div className="border-b-2 border-ink bg-sun text-ink">
      <div className="container mx-auto flex items-center justify-between gap-3 px-4 py-1.5">
        <p className="text-sm">
          <span className="font-semibold">Demo mode.</span>{' '}
          <span className="hidden sm:inline">You&apos;re looking at a sample library.</span>
        </p>

        <div className="flex items-center gap-1">
          <Link
            href="/"
            onClick={handleExit}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold underline decoration-2 underline-offset-4 hover:bg-white/60"
          >
            <Upload className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Upload your library</span>
            <span className="sm:hidden">Upload</span>
          </Link>

          <button
            onClick={() => setDismissed(true)}
            className="flex size-11 items-center justify-center rounded-full hover:bg-white/60"
            aria-label="Dismiss banner"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
