'use client';

// React hooks that read storage and re-render when it changes.
// Snapshots must be primitives (booleans here), or React would loop.

import { useSyncExternalStore } from 'react';
import { subscribe, hasBooks, isDemoMode } from './storage';

const serverFalse = () => false;

export function useHasBooks(): boolean {
  return useSyncExternalStore(subscribe, hasBooks, serverFalse);
}

export function useIsDemoMode(): boolean {
  return useSyncExternalStore(subscribe, isDemoMode, serverFalse);
}
