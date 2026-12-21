// Background analysis store. Starts as soon as books are uploaded and keeps
// running while the user moves between pages.
//
// The analysis has two sections, requested in parallel:
//   quick: roast and recommendations
//   deep:  profile and insights
// Each section is saved the moment it arrives, and can fail or be retried on its own.

'use client';

import { useSyncExternalStore } from 'react';
import { track } from '@vercel/analytics';
import type { Book } from './types';
import { dismissedForRequest, getAnalysis, mergeAnalysis, setRoastSeen } from './storage';
import { postJson } from './api-client';
import { toPromptBooks } from './ai/library';
import type { AnalysisSection, AnalyzeResponse, FullAnalysis, LibraryMeta } from './ai/schemas';

export type SectionStatus = 'idle' | 'running' | 'done' | 'error';

export interface SectionState {
  status: SectionStatus;
  error?: string;
}

export interface AnalysisState {
  quick: SectionState;
  deep: SectionState;
  /** Set when the library was trimmed to fit the caps. */
  meta?: LibraryMeta;
}

const IDLE: AnalysisState = { quick: { status: 'idle' }, deep: { status: 'idle' } };

let state: AnalysisState = IDLE;
// Bumped on reset, so an answer for a library the user cleared is thrown away.
let generation = 0;
const listeners = new Set<() => void>();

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

/** True when the stored analysis for a section is present and valid. */
export function hasCachedSection(section: AnalysisSection, analysis: FullAnalysis | null = getAnalysis()): boolean {
  if (!analysis) return false;
  return section === 'quick'
    ? !!(analysis.roast && analysis.recommendations)
    : !!(analysis.profile && analysis.insights);
}

/** All four parts are present and valid. */
export function hasValidCachedAnalysis(): boolean {
  const analysis = getAnalysis();
  return hasCachedSection('quick', analysis) && hasCachedSection('deep', analysis);
}

async function runSection(section: AnalysisSection, books: Book[]): Promise<void> {
  const myGeneration = generation;
  setSection(section, { status: 'running' });
  try {
    const response = await postJson<Extract<AnalyzeResponse, { success: true }>>('/api/analyze', {
      section,
      books: toPromptBooks(books),
      ...(section === 'quick' ? { exclude: dismissedForRequest() } : {}),
    });
    if (myGeneration !== generation) return;
    if (response.section === 'quick') {
      // A new roast: show the "Roast ready" badge again.
      setRoastSeen(false);
      mergeAnalysis({
        roast: response.data.roast,
        recommendations: {
          recommendations: response.data.recommendations,
          genreExpansion: response.data.genreExpansion,
        },
      });
    } else {
      mergeAnalysis({ profile: response.data.profile, insights: response.data.insights });
    }
    const trimmed = response.meta.readUsed < response.meta.readTotal ? response.meta : undefined;
    setSection(section, { status: 'done' }, trimmed);
    track('analysis_generated', { section, bookCount: books.length });
  } catch (error) {
    if (myGeneration !== generation) return;
    setSection(section, {
      status: 'error',
      error: error instanceof Error ? error.message : 'Analysis failed. Try again.',
    });
  }
}

/**
 * Start both sections. Sections already cached are skipped unless force is set.
 * A section that is already running is never started twice.
 */
export function startAnalysis(books: Book[], options: { force?: boolean } = {}): void {
  if (books.length === 0) return;
  const analysis = getAnalysis();
  for (const section of ['quick', 'deep'] as const) {
    if (state[section].status === 'running') continue;
    if (!options.force && hasCachedSection(section, analysis)) {
      if (state[section].status !== 'done') setSection(section, { status: 'done' });
      continue;
    }
    void runSection(section, books);
  }
}

export function retrySection(section: AnalysisSection, books: Book[]): void {
  if (state[section].status === 'running' || books.length === 0) return;
  void runSection(section, books);
}

/** Reset the in-memory state (for when the user clears or replaces their data). */
export function resetAnalysisState(): void {
  generation++;
  setState(IDLE);
}
