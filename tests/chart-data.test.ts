import { describe, it, expect } from 'vitest';
import { lastTwelveMonths, monthName } from '@/lib/chart-data';

describe('lastTwelveMonths', () => {
  it('fills 12 calendar months ending at the latest month, with zeros', () => {
    const out = lastTwelveMonths([{ month: '2024-03', count: 2 }, { month: '2023-05', count: 1 }, { month: '2022-01', count: 9 }]);
    expect(out).toHaveLength(12);
    expect(out[0]).toEqual({ key: '2023-04', label: 'Apr', count: 0 });
    expect(out[1]).toEqual({ key: '2023-05', label: 'May', count: 1 });
    expect(out[11]).toEqual({ key: '2024-03', label: 'Mar', count: 2 });
  });
  it('is empty with no data', () => {
    expect(lastTwelveMonths([])).toEqual([]);
  });
  it('names a month', () => {
    expect(monthName('2024-03')).toBe('Mar 2024');
  });
});
