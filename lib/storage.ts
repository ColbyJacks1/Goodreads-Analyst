// localStorage helpers for persisting book data and analysis

import { Book, STORAGE_KEYS, type DismissedBook, type DismissReason, type ReadingSession, type SessionDevice } from './types';
import { fullAnalysis, yearSummary, type FullAnalysis, type YearSummaryData } from './ai/schemas';
import { DEMO_BOOKS, DEMO_ANALYSIS, DEMO_YEAR, DEMO_YEAR_SUMMARY } from './demo-data';
import { MAX_EXCLUDED_BOOKS } from './ai/limits';
import { DEMO_SESSIONS } from './demo-sessions';

const DEMO_MODE_KEY = 'goodreads_demo_mode';
// Analysis was stored as raw text under this key before the v2 shape.
const OLD_ANALYSIS_KEY = 'goodreads-analyzer-analysis';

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

export type SaveResult = { ok: true } | { ok: false; reason: 'quota' | 'unknown' };

/** Longest review kept in storage. The AI only reads the first 300 characters. */
export const MAX_STORED_REVIEW_CHARS = 2000;

/** Drop fields nothing reads and cut long reviews, so big libraries fit in localStorage. */
export function slimBook(book: Book): Book {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { description, coverUrl, publisher, bookshelves, ...rest } = book;
  const review = rest.myReview;
  return review && review.length > MAX_STORED_REVIEW_CHARS
    ? { ...rest, myReview: review.slice(0, MAX_STORED_REVIEW_CHARS) }
    : rest;
}

function isQuotaError(error: unknown): boolean {
  if (!(error instanceof DOMException)) return false;
  return error.name === 'QuotaExceededError'
    || error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
    || error.code === 22
    || error.code === 1014;
}

/**
 * Save books to localStorage. Saving real user data exits demo mode.
 * A new upload also clears old results. Updating books (for example after
 * looking up genres) passes clearExistingAnalysis = false and keeps them.
 * Nothing else changes when the save fails.
 */
export function saveBooks(books: Book[], isDemo: boolean = false, clearExistingAnalysis: boolean = true): SaveResult {
  if (!canUseStorage()) return { ok: false, reason: 'unknown' };

  try {
    localStorage.setItem(STORAGE_KEYS.BOOKS, JSON.stringify(books.map(slimBook)));
    localStorage.setItem(STORAGE_KEYS.LAST_UPDATED, new Date().toISOString());
    if (!isDemo) {
      localStorage.removeItem(DEMO_MODE_KEY);
      if (clearExistingAnalysis) {
        // A new library never keeps the last one's reading sessions
        localStorage.removeItem(STORAGE_KEYS.SESSIONS);
        localStorage.removeItem(STORAGE_KEYS.ANALYSIS);
        localStorage.removeItem(STORAGE_KEYS.YEAR_SUMMARIES);
        localStorage.removeItem(STORAGE_KEYS.ROAST_SEEN);
        localStorage.removeItem(STORAGE_KEYS.DISMISSED);
      }
    }
    return { ok: true };
  } catch (error) {
    console.error('Failed to save books to localStorage:', error);
    return { ok: false, reason: isQuotaError(error) ? 'quota' : 'unknown' };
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
    localStorage.removeItem(STORAGE_KEYS.SESSIONS);
    localStorage.removeItem(STORAGE_KEYS.LAST_UPDATED);
    localStorage.removeItem(STORAGE_KEYS.ANALYSIS);
    localStorage.removeItem(OLD_ANALYSIS_KEY);
    localStorage.removeItem(STORAGE_KEYS.YEAR_SUMMARIES);
    localStorage.removeItem(STORAGE_KEYS.ROAST_SEEN);
    localStorage.removeItem(STORAGE_KEYS.DISMISSED);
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
 * Get analysis results from localStorage.
 * Returns null if the stored value does not match the current shape, so a bad
 * cache can never crash a card.
 */
export function getAnalysis(): FullAnalysis | null {
  if (!canUseStorage()) return null;
  
  try {
    // Free the space used by the old format
    localStorage.removeItem(OLD_ANALYSIS_KEY);
    return parseAnalysis(localStorage.getItem(STORAGE_KEYS.ANALYSIS));
  } catch (error) {
    console.error('Failed to get analysis from localStorage:', error);
    return null;
  }
}

/** Parse a stored analysis string. Null if missing or not the current shape. */
export function parseAnalysis(stored: string | null): FullAnalysis | null {
  if (!stored) return null;
  try {
    const parsed = fullAnalysis.safeParse(JSON.parse(stored));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Parse a stored books string. Empty list if missing or broken. */
export function parseBooks(stored: string | null): Book[] {
  if (!stored) return [];
  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? (parsed as Book[]) : [];
  } catch {
    return [];
  }
}

/** Raw stored strings, for useSyncExternalStore snapshots (strings compare by value). */
export function readRawBooks(): string | null {
  return canUseStorage() ? localStorage.getItem(STORAGE_KEYS.BOOKS) : null;
}

let oldKeyRemoved = false;

export function readRawAnalysis(): string | null {
  if (!canUseStorage()) return null;
  if (!oldKeyRemoved) {
    // Free the space used by the old format, once per page load
    oldKeyRemoved = true;
    try {
      localStorage.removeItem(OLD_ANALYSIS_KEY);
    } catch {
      // ignore
    }
  }
  return localStorage.getItem(STORAGE_KEYS.ANALYSIS);
}

/**
 * Merge part of an analysis into what is stored, keeping the other parts.
 */
export function mergeAnalysis(part: Partial<FullAnalysis>): FullAnalysis {
  const merged: FullAnalysis = { ...(getAnalysis() ?? {}), ...part, generatedAt: new Date().toISOString() };
  saveAnalysis(merged);
  return merged;
}

/**
 * Clear analysis from localStorage
 */
export function clearAnalysis(): void {
  if (!canUseStorage()) return;

  try {
    localStorage.removeItem(STORAGE_KEYS.ANALYSIS);
    localStorage.removeItem(STORAGE_KEYS.ROAST_SEEN);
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
    localStorage.setItem(STORAGE_KEYS.SESSIONS, encodeSessions(DEMO_SESSIONS));
    localStorage.setItem(STORAGE_KEYS.LAST_UPDATED, new Date().toISOString());

    // Load pre-generated analysis
    localStorage.setItem(STORAGE_KEYS.ANALYSIS, JSON.stringify(DEMO_ANALYSIS));
    localStorage.removeItem(STORAGE_KEYS.ROAST_SEEN);
    localStorage.removeItem(STORAGE_KEYS.DISMISSED);

    // Load the pre-generated 2024 year summary, replacing any old ones
    localStorage.setItem(STORAGE_KEYS.YEAR_SUMMARIES, JSON.stringify({ [DEMO_YEAR]: DEMO_YEAR_SUMMARY }));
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
    localStorage.removeItem(STORAGE_KEYS.SESSIONS);
    localStorage.removeItem(STORAGE_KEYS.LAST_UPDATED);
    localStorage.removeItem(STORAGE_KEYS.ANALYSIS);
    localStorage.removeItem(OLD_ANALYSIS_KEY);
    localStorage.removeItem(STORAGE_KEYS.YEAR_SUMMARIES);
    localStorage.removeItem(STORAGE_KEYS.ROAST_SEEN);
    localStorage.removeItem(STORAGE_KEYS.DISMISSED);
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
export function saveYearSummary(year: number, summary: YearSummaryData): void {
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
 * Get all year summaries from localStorage. Entries that do not match the
 * current shape are skipped.
 */
export function getYearSummaries(): Record<number, YearSummaryData> {
  if (!canUseStorage()) return {};
  
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.YEAR_SUMMARIES);
    if (!stored) return {};
    const raw = JSON.parse(stored) as Record<string, unknown>;
    const out: Record<number, YearSummaryData> = {};
    for (const [year, value] of Object.entries(raw ?? {})) {
      const parsed = yearSummary.safeParse(value);
      if (parsed.success) out[Number(year)] = parsed.data;
    }
    return out;
  } catch (error) {
    console.error('Failed to get year summaries:', error);
    return {};
  }
}

/**
 * Get a specific year's summary from localStorage
 */
export function getYearSummary(year: number): YearSummaryData | null {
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

// ============================================
// "Roast ready" badge
// ============================================

/** True once the user opened About you after the current roast arrived. Cheap: used as a snapshot. */
export function isRoastSeen(): boolean {
  if (!canUseStorage()) return false;
  try {
    return localStorage.getItem(STORAGE_KEYS.ROAST_SEEN) === 'true';
  } catch {
    return false;
  }
}

export function setRoastSeen(seen: boolean): void {
  if (!canUseStorage() || isRoastSeen() === seen) return;
  try {
    if (seen) localStorage.setItem(STORAGE_KEYS.ROAST_SEEN, 'true');
    else localStorage.removeItem(STORAGE_KEYS.ROAST_SEEN);
  } catch {
    // ignore
  } finally {
    notify();
  }
}

// ============================================
// Dismissed picks ("Already read it", "Not for me")
// ============================================

export const MAX_DISMISSED = 200;

/** Title and author in a form that matches across small spelling differences. */
export function pickKey(book: { title: string; author: string }): string {
  const plain = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return `${plain(book.title)}|${plain(book.author)}`;
}

export function readRawDismissed(): string | null {
  if (!canUseStorage()) return null;
  try {
    return localStorage.getItem(STORAGE_KEYS.DISMISSED);
  } catch {
    return null;
  }
}

/** Parse the stored list. Bad entries are skipped. */
export function parseDismissed(stored: string | null): DismissedBook[] {
  if (!stored) return [];
  try {
    const raw = JSON.parse(stored);
    if (!Array.isArray(raw)) return [];
    return raw.filter((d): d is DismissedBook =>
      !!d && typeof d.title === 'string' && d.title.length > 0 && typeof d.author === 'string'
      && (d.reason === 'read' || d.reason === 'not_for_me'),
    ).slice(-MAX_DISMISSED);
  } catch {
    return [];
  }
}

export function getDismissed(): DismissedBook[] {
  return parseDismissed(readRawDismissed());
}

/** Remember a dismissed pick. Keeps the newest MAX_DISMISSED. */
export function addDismissed(book: { title: string; author: string }, reason: DismissReason): void {
  if (!canUseStorage()) return;
  try {
    const key = pickKey(book);
    const list = getDismissed().filter(d => pickKey(d) !== key);
    list.push({ title: book.title, author: book.author, reason });
    localStorage.setItem(STORAGE_KEYS.DISMISSED, JSON.stringify(list.slice(-MAX_DISMISSED)));
  } catch (error) {
    console.error('Failed to save a dismissed pick:', error);
  } finally {
    notify();
  }
}

/** Picks without the ones the user dismissed. */
export function withoutDismissed<T extends { title: string; author: string }>(picks: T[], dismissed: DismissedBook[]): T[] {
  if (dismissed.length === 0) return picks;
  const keys = new Set(dismissed.map(pickKey));
  return picks.filter(p => !keys.has(pickKey(p)));
}

/** What the AI routes accept as "exclude". */
export function dismissedForRequest(): { title: string; author: string }[] {
  return getDismissed().map(({ title, author }) => ({ title, author }));
}

/**
 * The exclude list for a request that should also skip books already shown,
 * such as the last picks or earlier mood picks. Shown books come first, then
 * dismissed books, newest first, without repeats, capped at what the routes accept.
 */
export function excludeForRequest(shown: { title: string; author: string }[] = []): { title: string; author: string }[] {
  const out: { title: string; author: string }[] = [];
  const seen = new Set<string>();
  for (const book of [...shown, ...dismissedForRequest().reverse()]) {
    if (out.length >= MAX_EXCLUDED_BOOKS) break;
    const key = pickKey(book);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title: book.title, author: book.author });
  }
  return out;
}

// ============================================
// Reading sessions (Readwise)
// ============================================

// Stored as arrays, not objects, so thousands of sessions stay small:
// [bookId, startedAt, seconds, localDate, hour, weekday, pctStart, pctEnd, device]
type StoredSession = [string, string, number, string, number, number, number | null, number | null, string];

const DEVICES: SessionDevice[] = ['phone', 'tablet', 'computer', 'other'];

function round3(n: number | null): number | null {
  return n === null ? null : Math.round(n * 1000) / 1000;
}

export function encodeSessions(sessions: ReadingSession[]): string {
  const rows: StoredSession[] = sessions.map(s => [
    s.bookId, s.startedAt, s.seconds, s.localDate, s.hour, s.weekday, round3(s.pctStart), round3(s.pctEnd), s.device,
  ]);
  return JSON.stringify(rows);
}

/** Parse stored sessions. Rows that do not look right are skipped. */
export function parseSessions(stored: string | null): ReadingSession[] {
  if (!stored) return [];
  try {
    const rows: unknown = JSON.parse(stored);
    if (!Array.isArray(rows)) return [];
    const out: ReadingSession[] = [];
    for (const r of rows) {
      if (!Array.isArray(r) || typeof r[0] !== 'string' || typeof r[2] !== 'number' || typeof r[3] !== 'string') continue;
      out.push({
        bookId: r[0],
        startedAt: String(r[1]),
        seconds: r[2],
        localDate: r[3],
        hour: Number(r[4]) || 0,
        weekday: Number(r[5]) || 0,
        pctStart: typeof r[6] === 'number' ? r[6] : null,
        pctEnd: typeof r[7] === 'number' ? r[7] : null,
        device: DEVICES.includes(r[8]) ? r[8] : 'other',
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function readRawSessions(): string | null {
  return canUseStorage() ? localStorage.getItem(STORAGE_KEYS.SESSIONS) : null;
}

export function getSessions(): ReadingSession[] {
  return parseSessions(readRawSessions());
}

export type SaveSessionsResult = { ok: true; kept: number } | { ok: false };

/**
 * Save reading sessions, oldest first. If they do not fit in storage, drop the
 * oldest until they do, so an import never fails because of sessions.
 */
export function saveSessions(sessions: ReadingSession[]): SaveSessionsResult {
  if (!canUseStorage()) return { ok: false };
  let keep = [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  try {
    for (;;) {
      try {
        localStorage.setItem(STORAGE_KEYS.SESSIONS, encodeSessions(keep));
        return { ok: true, kept: keep.length };
      } catch (error) {
        if (!isQuotaError(error) || keep.length === 0) throw error;
        // Keep the newest three quarters and try again
        keep = keep.length < 10 ? [] : keep.slice(Math.ceil(keep.length / 4));
      }
    }
  } catch (error) {
    console.error('Failed to save reading sessions:', error);
    return { ok: false };
  } finally {
    notify();
  }
}
