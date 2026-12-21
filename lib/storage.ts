// localStorage helpers for persisting book data and analysis

import { Book, FullAnalysis, STORAGE_KEYS } from './types';
import { DEMO_BOOKS, DEMO_ANALYSIS, DEMO_YEAR_SUMMARY } from './demo-data';

const DEMO_MODE_KEY = 'goodreads_demo_mode';

// True when localStorage is available (browser, or a test stub)
function canUseStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

// ============================================
// Change notifier
// ============================================

type Listener = () => void;
const listeners = new Set<Listener>();

/**
 * Subscribe to storage changes made through this module (and, in the browser,
 * changes made in other tabs). Returns an unsubscribe function.
 */
export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  const onStorage = () => listener();
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

function notify(): void {
  for (const listener of listeners) listener();
}

// ============================================
// Books
// ============================================

/**
 * Save books to localStorage
 * Automatically exits demo mode when saving real user data
 */
export function saveBooks(books: Book[], isDemo: boolean = false, clearExistingAnalysis: boolean = true): void {
  if (!canUseStorage()) return;

  try {
    // Exit demo mode when saving real user data
    if (!isDemo) {
      localStorage.removeItem(DEMO_MODE_KEY);
      // A new upload clears old results. Updating books (for example after
      // fetching genres) passes clearExistingAnalysis = false and keeps them.
      if (clearExistingAnalysis) {
        localStorage.removeItem(STORAGE_KEYS.ANALYSIS);
        localStorage.removeItem(STORAGE_KEYS.YEAR_SUMMARIES);
      }
    }

    localStorage.setItem(STORAGE_KEYS.BOOKS, JSON.stringify(books));
    localStorage.setItem(STORAGE_KEYS.LAST_UPDATED, new Date().toISOString());
  } catch (error) {
    console.error('Failed to save books to localStorage:', error);
  } finally {
    notify();
  }
}

/**
 * Get books from localStorage
 */
export function getBooks(): Book[] {
  if (!canUseStorage()) return [];

  try {
    const stored = localStorage.getItem(STORAGE_KEYS.BOOKS);
    if (!stored) return [];
    return JSON.parse(stored) as Book[];
  } catch (error) {
    console.error('Failed to get books from localStorage:', error);
    return [];
  }
}

/**
 * Check if books exist in localStorage.
 * Cheap on purpose: it is used as a useSyncExternalStore snapshot.
 */
export function hasBooks(): boolean {
  if (!canUseStorage()) return false;

  try {
    const stored = localStorage.getItem(STORAGE_KEYS.BOOKS);
    return !!stored && stored !== '[]';
  } catch {
    return false;
  }
}

/**
 * Get the count of stored books
 */
export function getBookCount(): number {
  if (!canUseStorage()) return 0;

  try {
    const stored = localStorage.getItem(STORAGE_KEYS.BOOKS);
    if (!stored) return 0;
    const books = JSON.parse(stored) as Book[];
    return books.length;
  } catch {
    return 0;
  }
}

/**
 * Clear books from localStorage
 */
export function clearBooks(): void {
  if (!canUseStorage()) return;

  try {
    localStorage.removeItem(STORAGE_KEYS.BOOKS);
    localStorage.removeItem(STORAGE_KEYS.LAST_UPDATED);
    localStorage.removeItem(STORAGE_KEYS.ANALYSIS);
    localStorage.removeItem(STORAGE_KEYS.YEAR_SUMMARIES);
  } catch (error) {
    console.error('Failed to clear books from localStorage:', error);
  } finally {
    notify();
  }
}

// ============================================
// Analysis
// ============================================

/**
 * Save analysis results to localStorage
 */
export function saveAnalysis(analysis: FullAnalysis): void {
  if (!canUseStorage()) return;

  try {
    localStorage.setItem(STORAGE_KEYS.ANALYSIS, JSON.stringify(analysis));
  } catch (error) {
    console.error('Failed to save analysis to localStorage:', error);
  } finally {
    notify();
  }
}

/**
 * Get analysis results from localStorage
 */
export function getAnalysis(): FullAnalysis | null {
  if (!canUseStorage()) return null;

  try {
    const stored = localStorage.getItem(STORAGE_KEYS.ANALYSIS);
    if (!stored) return null;
    return JSON.parse(stored) as FullAnalysis;
  } catch (error) {
    console.error('Failed to get analysis from localStorage:', error);
    return null;
  }
}

/**
 * Clear analysis from localStorage
 */
export function clearAnalysis(): void {
  if (!canUseStorage()) return;

  try {
    localStorage.removeItem(STORAGE_KEYS.ANALYSIS);
  } catch (error) {
    console.error('Failed to clear analysis from localStorage:', error);
  } finally {
    notify();
  }
}

// ============================================
// Demo Mode Helpers
// ============================================

/**
 * Check if currently in demo mode
 */
export function isDemoMode(): boolean {
  if (!canUseStorage()) return false;

  try {
    return localStorage.getItem(DEMO_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Load demo data into storage
 */
export function loadDemoData(): void {
  if (!canUseStorage()) return;

  try {
    // Set demo mode flag
    localStorage.setItem(DEMO_MODE_KEY, 'true');

    // Load demo books
    localStorage.setItem(STORAGE_KEYS.BOOKS, JSON.stringify(DEMO_BOOKS));
    localStorage.setItem(STORAGE_KEYS.LAST_UPDATED, new Date().toISOString());

    // Load pre-generated analysis
    localStorage.setItem(STORAGE_KEYS.ANALYSIS, JSON.stringify(DEMO_ANALYSIS));

    // Load the pre-generated 2024 year summary, replacing any old ones
    localStorage.setItem(STORAGE_KEYS.YEAR_SUMMARIES, JSON.stringify({ 2024: DEMO_YEAR_SUMMARY }));
  } catch (error) {
    console.error('Failed to load demo data:', error);
  } finally {
    notify();
  }
}

/**
 * Clear demo mode and data
 */
export function clearDemoData(): void {
  if (!canUseStorage()) return;

  try {
    localStorage.removeItem(DEMO_MODE_KEY);
    localStorage.removeItem(STORAGE_KEYS.BOOKS);
    localStorage.removeItem(STORAGE_KEYS.LAST_UPDATED);
    localStorage.removeItem(STORAGE_KEYS.ANALYSIS);
    localStorage.removeItem(STORAGE_KEYS.YEAR_SUMMARIES);
  } catch (error) {
    console.error('Failed to clear demo data:', error);
  } finally {
    notify();
  }
}

// ============================================
// Year Summary Storage
// ============================================

/**
 * Save a year summary to localStorage
 */
export function saveYearSummary(year: number, summary: unknown): void {
  if (!canUseStorage()) return;

  try {
    const existing = getYearSummaries();
    existing[year] = summary;
    localStorage.setItem(STORAGE_KEYS.YEAR_SUMMARIES, JSON.stringify(existing));
  } catch (error) {
    console.error('Failed to save year summary:', error);
  } finally {
    notify();
  }
}

/**
 * Get all year summaries from localStorage
 */
export function getYearSummaries(): Record<number, unknown> {
  if (!canUseStorage()) return {};

  try {
    const stored = localStorage.getItem(STORAGE_KEYS.YEAR_SUMMARIES);
    if (!stored) return {};
    return JSON.parse(stored);
  } catch (error) {
    console.error('Failed to get year summaries:', error);
    return {};
  }
}

/**
 * Get a specific year's summary from localStorage
 */
export function getYearSummary(year: number): unknown | null {
  const summaries = getYearSummaries();
  return summaries[year] || null;
}

/**
 * Clear all year summaries
 */
export function clearYearSummaries(): void {
  if (!canUseStorage()) return;

  try {
    localStorage.removeItem(STORAGE_KEYS.YEAR_SUMMARIES);
  } catch (error) {
    console.error('Failed to clear year summaries:', error);
  } finally {
    notify();
  }
}
