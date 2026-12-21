import { describe, it, expect } from 'vitest';
import { parseYmd, readYear, readMonthKey, formatReadDate, daysBetween, toYmd } from '@/lib/dates';

describe('dates', () => {
  it('runs in a time zone west of UTC', () => {
    expect(new Date(2024, 0, 1).getTimezoneOffset()).toBeGreaterThan(0);
  });

  it('keeps January 1 in January and in the right year', () => {
    expect(parseYmd('2024-01-01')).toEqual({ year: 2024, month: 1, day: 1 });
    expect(readYear('2024-01-01')).toBe(2024);
    expect(readMonthKey('2024-01-01')).toBe('2024-01');
  });

  it('formats 2024-01-01 as January 1', () => {
    expect(formatReadDate('2024-01-01')).toBe(new Date(2024, 0, 1).toLocaleDateString());
    expect(formatReadDate('2024-01-15')).toBe('1/15/2024');
  });

  it('returns null for empty or bad input', () => {
    expect(parseYmd(null)).toBeNull();
    expect(parseYmd('')).toBeNull();
    expect(parseYmd('not a date')).toBeNull();
    expect(readYear(undefined)).toBeNull();
  });

  it('counts days across DST without drift', () => {
    expect(daysBetween('2024-03-01', '2024-04-01')).toBe(31);
    expect(daysBetween('2024-10-01', '2024-11-30')).toBe(60);
    expect(daysBetween('2024-01-01', null)).toBeNull();
  });

  it('builds YYYY-MM-DD from local parts', () => {
    expect(toYmd(new Date(2024, 0, 1, 23, 30))).toBe('2024-01-01');
  });
});
