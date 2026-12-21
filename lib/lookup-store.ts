// Open Library cover and genre lookup, run from the layout so it starts right
// after upload and keeps going while the user moves between pages. Progress
// is shared through a tiny store so the Stats page can show it.

'use client';

import { useSyncExternalStore } from 'react';
import type { Book } from './types';
import { getBooks, saveBooks } from './storage';
import { lookupBooks, type LookupProgress } from './open-library';

export interface LookupState {
  running: boolean;
  progress: LookupProgress | null;
}

const IDLE: LookupState = { running: false, progress: null };

let state: LookupState = IDLE;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();

function setState(next: LookupState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Identifies a library, so a lookup never writes over a different upload. */
export function libraryKey(books: Book[]): string {
  return books.length === 0 ? '' : `${books.length}:${books[0].id}:${books[books.length - 1].id}`;
}

export function startLookup(start: Book[]): void {
  controller?.abort();
  const mine = new AbortController();
  controller = mine;
  const key = libraryKey(start);
  setState({ running: true, progress: null });

  lookupBooks(start, {
    signal: mine.signal,
    onBatch: (updated, progress) => {
      if (mine.signal.aborted) return;
      // The user cleared or replaced the library: stop, and save nothing.
      if (libraryKey(getBooks()) !== key || !saveBooks(updated, false, false).ok) {
        mine.abort();
        return;
      }
      setState({ running: true, progress });
    },
  }).finally(() => {
    if (controller !== mine) return;
    controller = null;
    setState(IDLE);
  });
}

/** Stop the lookup. What was found so far is already saved. */
export function stopLookup(): void {
  controller?.abort();
  controller = null;
  setState(IDLE);
}

export function useLookupState(): LookupState {
  return useSyncExternalStore(subscribe, () => state, () => IDLE);
}
