// Background analysis store. Starts as soon as books are uploaded and keeps
// running while the user moves between pages.
//
// The analysis has four sections, one per page, requested in parallel:
//   roast:    the Roast tab
//   picks:    "Picked for you" on Find books
//   profile:  the Reader profile tab
//   insights: the Insights tab
// Each section is saved the moment it arrives, and can fail, be retried or be
// rewritten on its own. A rewrite sends the last version (and the user's note,
// if any) so the model can write something different.

'use client';

import { useSyncExternalStore } from 'react';
import { track } from '@vercel/analytics';
import type { Book } from './types';
import { excludeForRequest, getAnalysis, getSessions, mergeAnalysis, setRoastSeen } from './storage';
import { postJson } from './api-client';
import { toPromptBooks } from './ai/library';
import { readingHabits } from './ai/habits';
import {
  ANALYSIS_SECTIONS, type AnalysisSection, type AnalyzeResponse, type FullAnalysis, type LibraryMeta,
} from './ai/schemas';

export type SectionStatus = 'idle' | 'running' | 'done' | 'error';

export interface SectionState {
  status: SectionStatus;
  error?: string;
}

export type AnalysisState = Record<AnalysisSection, SectionState> & {
  /** Set when the library was trimmed to fit the caps. */
  meta?: LibraryMeta;
};

const IDLE: AnalysisState = {
  roast: { status: 'idle' },
  picks: { status: 'idle' },
  profile: { status: 'idle' },
  insights: { status: 'idle' },
};

let state: AnalysisState = IDLE;
// Bumped on reset, so an answer for a library the user cleared is thrown away.
let generation = 0;
const listeners = new Set<() => void>();

interface RunOptions {
  rewrite?: boolean;
  note?: string;
}

// What each section was last asked for, so "Try again" after an error repeats
// a rewrite (with its note) rather than starting from scratch.
let lastOptions: Partial<Record<AnalysisSection, RunOptions>> = {};

function setState(next: AnalysisState) {
  state = next;
  for (const listener of listeners) listener();
}

function setSection(section: AnalysisSection, value: SectionState, meta?: LibraryMeta) {
  setState({ ...state, [section]: value, ...(meta ? { meta } : {}) });
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot(): AnalysisState {
  return state;
}

function getServerSnapshot(): AnalysisState {
  return IDLE;
}

export function useAnalysisState(): AnalysisState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** The stored data for a section, or undefined. */
export function storedSection(section: AnalysisSection, analysis: FullAnalysis | null = getAnalysis()) {
  if (!analysis) return undefined;
  return section === 'picks' ? analysis.recommendations : analysis[section];
}

/** True when the stored analysis for a section is present. */
export function hasCachedSection(section: AnalysisSection, analysis: FullAnalysis | null = getAnalysis()): boolean {
  return !!storedSection(section, analysis);
}

function save(response: Extract<AnalyzeResponse, { success: true }>) {
  switch (response.section) {
    case 'roast':
      // A new roast: show the "Roast ready" badge again.
      setRoastSeen(false);
      mergeAnalysis({ roast: response.data });
      break;
    case 'picks':
      mergeAnalysis({ recommendations: response.data });
      break;
    case 'profile':
      mergeAnalysis({ profile: response.data });
      break;
    case 'insights':
      mergeAnalysis({ insights: response.data });
      break;
  }
}

async function runSection(section: AnalysisSection, books: Book[], options: RunOptions = {}): Promise<void> {
  const myGeneration = generation;
  lastOptions[section] = options;
  setSection(section, { status: 'running' });
  try {
    const previous = options.rewrite ? storedSection(section) : undefined;
    const lastPicks = section === 'picks' && previous && 'recommendations' in previous ? previous.recommendations : [];
    // A short summary of Readwise reading sessions, left out when there are none. Picks do not use it.
    const habits = section === 'picks' ? null : readingHabits(getSessions(), books);
    const response = await postJson<Extract<AnalyzeResponse, { success: true }>>('/api/analyze', {
      section,
      books: toPromptBooks(books),
      ...(section === 'picks' ? { exclude: excludeForRequest(lastPicks) } : {}),
      ...(options.rewrite ? { rewrite: { previous: previous ?? null, note: options.note || null } } : {}),
      ...(habits ? { habits } : {}),
    });
    if (myGeneration !== generation) return;
    save(response);
    const trimmed = response.meta.readUsed < response.meta.readTotal ? response.meta : undefined;
    setSection(section, { status: 'done' }, trimmed);
    track('analysis_generated', {
      section,
      bookCount: books.length,
      rewrite: !!options.rewrite,
      withNote: !!options.note,
    });
  } catch (error) {
    if (myGeneration !== generation) return;
    setSection(section, {
      status: 'error',
      error: error instanceof Error ? error.message : 'Analysis failed. Try again.',
    });
  }
}

/**
 * Start every section that is not cached yet. A section that is already
 * running is never started twice.
 */
export function startAnalysis(books: Book[]): void {
  if (books.length === 0) return;
  const analysis = getAnalysis();
  for (const section of ANALYSIS_SECTIONS) {
    if (state[section].status === 'running') continue;
    if (hasCachedSection(section, analysis)) {
      if (state[section].status !== 'done') setSection(section, { status: 'done' });
      continue;
    }
    void runSection(section, books);
  }
}

/** Write one section again, sending the last version and an optional note. */
export function rewriteSection(section: AnalysisSection, books: Book[], note?: string): void {
  if (state[section].status === 'running' || books.length === 0) return;
  void runSection(section, books, { rewrite: true, note: note?.trim() || undefined });
}

/** Repeat the last request for a section after it failed. */
export function retrySection(section: AnalysisSection, books: Book[]): void {
  if (state[section].status === 'running' || books.length === 0) return;
  void runSection(section, books, lastOptions[section] ?? {});
}

/** Reset the in-memory state (for when the user clears or replaces their data). */
export function resetAnalysisState(): void {
  generation++;
  lastOptions = {};
  setState(IDLE);
}
