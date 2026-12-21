// Date helpers for the YYYY-MM-DD strings stored on books.
// Never pass these strings to `new Date(string)`: that parses them as UTC
// midnight, which shows the previous day for anyone west of UTC.

export interface YmdParts {
  year: number;
  month: number; // 1 to 12
  day: number;
}

const YMD = /^(\d{4})-(\d{1,2})-(\d{1,2})/;

export function parseYmd(s: string | null | undefined): YmdParts | null {
  if (!s) return null;
  const match = YMD.exec(s.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function readYear(s: string | null | undefined): number | null {
  return parseYmd(s)?.year ?? null;
}

/** Month key such as "2024-01". */
export function readMonthKey(s: string | null | undefined): string | null {
  const parts = parseYmd(s);
  if (!parts) return null;
  return `${parts.year}-${String(parts.month).padStart(2, '0')}`;
}

/** Month index from 0 to 11, or null. */
export function readMonthIndex(s: string | null | undefined): number | null {
  const parts = parseYmd(s);
  return parts ? parts.month - 1 : null;
}

/** Local date string for display, for example "1/15/2024". */
export function formatReadDate(s: string | null | undefined): string {
  const parts = parseYmd(s);
  if (!parts) return s ?? '';
  return new Date(parts.year, parts.month - 1, parts.day).toLocaleDateString();
}

/** Whole days from a to b. Uses Date.UTC so time zones and DST cannot shift it. */
export function daysBetween(a: string | null | undefined, b: string | null | undefined): number | null {
  const pa = parseYmd(a);
  const pb = parseYmd(b);
  if (!pa || !pb) return null;
  const ta = Date.UTC(pa.year, pa.month - 1, pa.day);
  const tb = Date.UTC(pb.year, pb.month - 1, pb.day);
  return Math.round((tb - ta) / 86_400_000);
}

/** Format a local Date as YYYY-MM-DD without converting to UTC. */
export function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
