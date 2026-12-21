// Turns stats into the label and count lists the bar charts draw.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The 12 calendar months ending at the latest month with data, with 0 for
 * months without books. Keys look like "2024-03".
 */
export function lastTwelveMonths(monthly: { month: string; count: number }[]): { key: string; label: string; count: number }[] {
  if (monthly.length === 0) return [];
  const counts = new Map(monthly.map(m => [m.month, m.count]));
  const latest = [...monthly].sort((a, b) => a.month.localeCompare(b.month)).at(-1)!.month;
  let year = Number(latest.slice(0, 4));
  let month = Number(latest.slice(5, 7)) - 1;
  const out: { key: string; label: string; count: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}`;
    out.unshift({ key, label: MONTHS[month], count: counts.get(key) ?? 0 });
    month--;
    if (month < 0) { month = 11; year--; }
  }
  return out;
}

/** "Mar 2024" for a "2024-03" key. */
export function monthName(key: string): string {
  return `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
}
