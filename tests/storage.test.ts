import { describe, it, expect, beforeEach, vi } from 'vitest';
import { installMemoryStorage, loadFixtureBooks } from './helpers';
import {
  saveBooks, slimBook, getBooks, MAX_STORED_REVIEW_CHARS, saveYearSummary, getYearSummaries, getYearSummary, loadDemoData,
  clearBooks, clearDemoData, isDemoMode, hasBooks, subscribe, getAnalysis, clearAnalysis, mergeAnalysis,
  saveSessions, getSessions, encodeSessions, parseSessions,
} from '@/lib/storage';
import { DEMO_SESSIONS } from '@/lib/demo-sessions';
import type { ReadingSession } from '@/lib/types';
import { DEMO_YEAR, DEMO_YEAR_SUMMARY, DEMO_ANALYSIS } from '@/lib/demo-data';
import { STORAGE_KEYS } from '@/lib/types';

const summary = (headline: string) => ({ ...DEMO_YEAR_SUMMARY, headline });

describe('storage', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  const books = loadFixtureBooks();

  it('clears year summaries on a new upload', () => {
    saveBooks(books);
    saveYearSummary(2024, summary('old'));
    saveBooks(books);
    expect(getYearSummaries()).toEqual({});
  });

  it('keeps year summaries when only updating books (genre save)', () => {
    saveBooks(books);
    saveYearSummary(2024, summary('keep me'));
    saveBooks(books, false, false);
    expect(getYearSummary(2024)?.headline).toBe('keep me');
  });

  it('seeds the demo year summary when loading demo data', () => {
    saveYearSummary(2019, summary('stale'));
    loadDemoData();
    expect(isDemoMode()).toBe(true);
    expect(getYearSummaries()).toEqual({ [DEMO_YEAR]: DEMO_YEAR_SUMMARY });
  });

  it('clears year summaries in clearBooks and clearDemoData', () => {
    loadDemoData();
    clearDemoData();
    expect(getYearSummaries()).toEqual({});
    expect(hasBooks()).toBe(false);
    saveBooks(books);
    saveYearSummary(2023, summary('x'));
    clearBooks();
    expect(getYearSummaries()).toEqual({});
  });

  it('ignores an old-shape analysis under the v2 key and removes the old key', () => {
    const storage = installMemoryStorage();
    storage.setItem('goodreads-analyzer-analysis', JSON.stringify({ roast: { raw: '{}' } }));
    storage.setItem(STORAGE_KEYS.ANALYSIS, JSON.stringify({ roast: { raw: '{"readerSummary":"x"}' } }));
    expect(getAnalysis()).toBeNull();
    expect(storage.getItem('goodreads-analyzer-analysis')).toBeNull();
  });

  it('reads back the demo analysis and merges sections', () => {
    loadDemoData();
    expect(getAnalysis()?.roast?.readerSummary).toBeTruthy();
    clearAnalysis();
    mergeAnalysis({ profile: DEMO_ANALYSIS.profile, insights: DEMO_ANALYSIS.insights });
    mergeAnalysis({ roast: DEMO_ANALYSIS.roast });
    const merged = getAnalysis();
    expect(merged?.profile).toEqual(DEMO_ANALYSIS.profile);
    expect(merged?.roast).toEqual(DEMO_ANALYSIS.roast);
    expect(merged?.recommendations).toBeUndefined();
  });

  it('skips year summaries that are not the current shape', () => {
    const storage = installMemoryStorage();
    storage.setItem(STORAGE_KEYS.YEAR_SUMMARIES, JSON.stringify({ 2020: { headline: 'only' }, 2024: DEMO_YEAR_SUMMARY }));
    expect(Object.keys(getYearSummaries())).toEqual(['2024']);
  });

  it('notifies subscribers on writes', () => {
    let calls = 0;
    const unsubscribe = subscribe(() => { calls++; });
    loadDemoData();
    clearDemoData();
    unsubscribe();
    saveBooks(books);
    expect(calls).toBe(2);
  });

  it('reports success, cuts long reviews and drops unused fields', () => {
    const long = { ...books[0], myReview: 'x'.repeat(5000), description: 'd', coverUrl: 'c', publisher: 'p', bookshelves: 'b' };
    expect(saveBooks([long])).toEqual({ ok: true });
    const [stored] = getBooks();
    expect(stored.myReview).toHaveLength(MAX_STORED_REVIEW_CHARS);
    for (const field of ['description', 'coverUrl', 'publisher', 'bookshelves']) {
      expect(stored).not.toHaveProperty(field);
    }
    expect(slimBook(books[1]).title).toBe(books[1].title);
  });

  it('reports a full storage and leaves the old data alone', () => {
    const storage = installMemoryStorage();
    loadDemoData();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(saveBooks(books)).toEqual({ ok: false, reason: 'quota' });
    expect(isDemoMode()).toBe(true);
    expect(getAnalysis()).not.toBeNull();
    vi.restoreAllMocks();
  });
});

describe('dismissed picks', () => {
  it('remembers, de-duplicates, filters and caps dismissed picks', async () => {
    const storage = await import('@/lib/storage');
    installMemoryStorage();
    storage.addDismissed({ title: 'Circe', author: 'Madeline Miller' }, 'read');
    storage.addDismissed({ title: 'circe', author: 'Madeline  Miller' }, 'not_for_me');
    expect(storage.getDismissed()).toEqual([{ title: 'circe', author: 'Madeline  Miller', reason: 'not_for_me' }]);
    const picks = [{ title: 'Circe', author: 'Madeline Miller' }, { title: 'Dune', author: 'Frank Herbert' }];
    expect(storage.withoutDismissed(picks, storage.getDismissed()).map(p => p.title)).toEqual(['Dune']);
    for (let i = 0; i < 250; i++) storage.addDismissed({ title: `Book ${i}`, author: 'A' }, 'not_for_me');
    expect(storage.getDismissed()).toHaveLength(storage.MAX_DISMISSED);
    expect(storage.dismissedForRequest()[0]).toEqual({ title: 'Book 50', author: 'A' });
  });

  it('builds an exclude list: shown books first, then dismissed newest first, no repeats', async () => {
    const storage = await import('@/lib/storage');
    installMemoryStorage();
    storage.addDismissed({ title: 'Circe', author: 'Madeline Miller' }, 'read');
    storage.addDismissed({ title: 'Dune', author: 'Frank Herbert' }, 'not_for_me');
    const shown = [{ title: 'Piranesi', author: 'Susanna Clarke', coverUrl: 'x' }, { title: 'dune', author: 'Frank Herbert' }];
    expect(storage.excludeForRequest(shown)).toEqual([
      { title: 'Piranesi', author: 'Susanna Clarke' },
      { title: 'dune', author: 'Frank Herbert' },
      { title: 'Circe', author: 'Madeline Miller' },
    ]);
    const many = Array.from({ length: 250 }, (_, i) => ({ title: `Shown ${i}`, author: 'A' }));
    expect(storage.excludeForRequest(many)).toHaveLength(200);
  });

  it('is cleared with the library, the demo and a new upload', async () => {
    const storage = await import('@/lib/storage');
    installMemoryStorage();
    storage.addDismissed({ title: 'Circe', author: 'Madeline Miller' }, 'read');
    storage.clearBooks();
    expect(storage.getDismissed()).toEqual([]);
    storage.addDismissed({ title: 'Circe', author: 'Madeline Miller' }, 'read');
    storage.saveBooks([]);
    expect(storage.getDismissed()).toEqual([]);
    storage.addDismissed({ title: 'Circe', author: 'Madeline Miller' }, 'read');
    storage.clearDemoData();
    expect(storage.getDismissed()).toEqual([]);
  });
});

describe('reading sessions', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  const session = (i: number): ReadingSession => ({
    bookId: String(i % 3), startedAt: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(), seconds: 600 + i,
    localDate: `2026-01-${String(1 + (i % 28)).padStart(2, '0')}`, hour: i % 24, weekday: i % 7,
    pctStart: 0.1234567, pctEnd: null, device: 'phone',
  });

  it('round-trips through the compact format', () => {
    const list = [session(2), session(1)];
    saveSessions(list);
    const back = getSessions();
    expect(back).toHaveLength(2);
    // Oldest first, positions rounded to 3 places
    expect(back[0]).toEqual({ ...session(1), pctStart: 0.123 });
  });

  it('skips broken rows', () => {
    expect(parseSessions('not json')).toEqual([]);
    expect(parseSessions('{"a":1}')).toEqual([]);
    const good = JSON.parse(encodeSessions([session(1)]));
    expect(parseSessions(JSON.stringify([...good, [1, 2], 'x', null]))).toHaveLength(1);
  });

  it('drops the oldest sessions when storage is full', () => {
    const storage = installMemoryStorage();
    const real = storage.setItem.bind(storage);
    storage.setItem = (key: string, value: string) => {
      if (key === STORAGE_KEYS.SESSIONS && value.length > 3000) {
        throw new DOMException('full', 'QuotaExceededError');
      }
      real(key, value);
    };
    const list = Array.from({ length: 100 }, (_, i) => session(i));
    const result = saveSessions(list);
    expect(result.ok).toBe(true);
    const kept = getSessions();
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.length).toBeLessThan(100);
    // The newest one is always kept
    expect(kept[kept.length - 1].startedAt).toBe(session(99).startedAt);
  });

  it('clears sessions on a new upload, clearBooks and clearDemoData, but not on a genre save', () => {
    const books = loadFixtureBooks();
    saveBooks(books);
    saveSessions([session(1)]);
    saveBooks(books, false, false);
    expect(getSessions()).toHaveLength(1);
    saveBooks(books);
    expect(getSessions()).toHaveLength(0);
    saveSessions([session(1)]);
    clearBooks();
    expect(getSessions()).toHaveLength(0);
    loadDemoData();
    expect(getSessions()).toHaveLength(DEMO_SESSIONS.length);
    clearDemoData();
    expect(getSessions()).toHaveLength(0);
  });

  it('has believable demo sessions', () => {
    expect(DEMO_SESSIONS.length).toBeGreaterThan(100);
    expect(DEMO_SESSIONS.length).toBeLessThan(250);
    expect(DEMO_SESSIONS.every(s => s.seconds > 0 && s.localDate.startsWith('202'))).toBe(true);
  });
});
