'use client';

import { useEffect, useRef } from 'react';
import { getBooks } from '@/lib/storage';
import { useIsDemoMode, useStoredBooks } from '@/lib/storage-hooks';
import { countUnchecked } from '@/lib/open-library';
import { libraryKey, startLookup, stopLookup } from '@/lib/lookup-store';

/**
 * Starts the Open Library lookup once per library per page load, wherever the
 * user is. The sample data already has genres, so demo mode skips it.
 */
export function LookupRunner() {
  const books = useStoredBooks();
  const isDemo = useIsDemoMode();
  const key = libraryKey(books);
  const startedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!key || isDemo) {
      if (startedFor.current) stopLookup();
      startedFor.current = null;
      return;
    }
    if (startedFor.current === key) return;
    if (startedFor.current) stopLookup();
    const timer = setTimeout(() => {
      const current = getBooks();
      if (libraryKey(current) !== key) return;
      startedFor.current = key;
      if (countUnchecked(current) > 0) startLookup(current);
    }, 500);
    return () => clearTimeout(timer);
  }, [key, isDemo]);

  return null;
}
