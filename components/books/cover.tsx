'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { bookInitials, placeholderTone, TONE_CLASS } from '@/lib/book-placeholder';

/** A book cover, or a flat accent placeholder with initials when there is none or it fails to load. */
export function Cover({ title, url, className }: { title: string; url?: string | null; className?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const show = url && url !== failedUrl ? url : null;
  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-xl border-2 border-ink', !show && TONE_CLASS[placeholderTone(title)], className)}>
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- covers come from Open Library, and next/image would add optimizer cost for no gain
        <img
          src={show}
          alt={`Cover of ${title}`}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
          onError={() => setFailedUrl(show)}
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center font-display text-2xl font-extrabold text-ink" aria-hidden="true">
          {bookInitials(title)}
        </span>
      )}
    </div>
  );
}
