import { describe, it, expect, beforeEach } from 'vitest';
import { installMemoryStorage, loadFixtureBooks } from './helpers';
import {
  saveBooks, saveYearSummary, getYearSummaries, getYearSummary, loadDemoData,
  clearBooks, clearDemoData, isDemoMode, hasBooks, subscribe,
} from '@/lib/storage';
import { DEMO_YEAR_SUMMARY } from '@/lib/demo-data';

describe('storage', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  const books = loadFixtureBooks();

  it('clears year summaries on a new upload', () => {
    saveBooks(books);
    saveYearSummary(2024, { headline: 'old' });
    saveBooks(books);
    expect(getYearSummaries()).toEqual({});
  });

  it('keeps year summaries when only updating books (genre save)', () => {
    saveBooks(books);
    saveYearSummary(2024, { headline: 'keep me' });
    saveBooks(books, false, false);
    expect(getYearSummary(2024)).toEqual({ headline: 'keep me' });
  });

  it('seeds the 2024 summary when loading demo data', () => {
    saveYearSummary(2019, { headline: 'stale' });
    loadDemoData();
    expect(isDemoMode()).toBe(true);
    expect(getYearSummaries()).toEqual({ 2024: DEMO_YEAR_SUMMARY });
  });

  it('clears year summaries in clearBooks and clearDemoData', () => {
    loadDemoData();
    clearDemoData();
    expect(getYearSummaries()).toEqual({});
    expect(hasBooks()).toBe(false);
    saveBooks(books);
    saveYearSummary(2023, { headline: 'x' });
    clearBooks();
    expect(getYearSummaries()).toEqual({});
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
});
