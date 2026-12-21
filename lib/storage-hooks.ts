'use client';

// React hooks that read storage and re-render when it changes.
// Snapshots must be primitives (booleans or strings), or React would loop.

import { useMemo, useSyncExternalStore } from 'react';
import type { Book, DismissedBook, ReadingSession } from './types';
import type { FullAnalysis } from './ai/schemas';
import {
  subscribe, hasBooks, isDemoMode, isRoastSeen, readRawBooks, readRawAnalysis, parseBooks, parseAnalysis,
  readRawDismissed, parseDismissed, readRawSessions, parseSessions,
} from './storage';

const serverFalse = () => false;
const serverNull = () => null;
const noopSubscribe = () => () => {};

export function useHasBooks(): boolean {
  return useSyncExternalStore(subscribe, hasBooks, serverFalse);
}

export function useIsDemoMode(): boolean {
  return useSyncExternalStore(subscribe, isDemoMode, serverFalse);
}

export function useRoastSeen(): boolean {
  return useSyncExternalStore(subscribe, isRoastSeen, serverFalse);
}

/** False during server rendering and hydration, true after. */
export function useIsClient(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, serverFalse);
}

export function useStoredBooks(): Book[] {
  const raw = useSyncExternalStore(subscribe, readRawBooks, serverNull);
  return useMemo(() => parseBooks(raw), [raw]);
}

export function useStoredAnalysis(): FullAnalysis | null {
  const raw = useSyncExternalStore(subscribe, readRawAnalysis, serverNull);
  return useMemo(() => parseAnalysis(raw), [raw]);
}

export function useDismissed(): DismissedBook[] {
  const raw = useSyncExternalStore(subscribe, readRawDismissed, serverNull);
  return useMemo(() => parseDismissed(raw), [raw]);
}

/** Reading sessions from a Readwise import or the demo. Empty for Goodreads uploads. */
export function useStoredSessions(): ReadingSession[] {
  const raw = useSyncExternalStore(subscribe, readRawSessions, serverNull);
  return useMemo(() => parseSessions(raw), [raw]);
}
