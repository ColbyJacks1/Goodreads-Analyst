// Made-up reading sessions for the demo library, so the demo shows the
// "How you read" section. The same every time: a seeded random generator.

import type { Book, ReadingSession, SessionDevice } from './types';
import { DEMO_BOOKS } from './demo-data';
import { parseYmd } from './dates';

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Mostly evenings, some late nights, a few lunch breaks and early mornings.
const HOURS = [6, 7, 12, 12, 19, 20, 20, 21, 21, 21, 22, 22, 22, 23, 23, 0];
const DEVICES: SessionDevice[] = ['phone', 'phone', 'phone', 'tablet', 'tablet'];

function addDays(ymd: string, days: number): string {
  const p = parseYmd(ymd)!;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + days));
  return d.toISOString().slice(0, 10);
}

export function makeDemoSessions(books: Book[] = DEMO_BOOKS): ReadingSession[] {
  const random = seeded(7);
  const sessions: ReadingSession[] = [];
  const reads = books.filter(b => b.exclusiveShelf === 'read' && b.dateRead?.startsWith('2026'));

  for (const book of reads) {
    const count = Math.max(3, Math.round((book.pages ?? 300) / 45));
    const span = Math.max(count, Math.round(count * 1.6));
    const start = addDays(book.dateRead!, -span);
    let pct = 0;
    for (let i = 0; i < count; i++) {
      const localDate = addDays(start, Math.round(((i + 1) / count) * span));
      const hour = HOURS[Math.floor(random() * HOURS.length)];
      const minute = Math.floor(random() * 60);
      const next = i === count - 1 ? 1 : Math.min(1, pct + (1 / count) * (0.7 + random() * 0.6));
      const p = parseYmd(localDate)!;
      // Demo times are written as Chicago standard time (UTC-6)
      const startedAt = new Date(Date.UTC(p.year, p.month - 1, p.day, hour + 6, minute)).toISOString();
      sessions.push({
        bookId: book.bookId,
        startedAt,
        seconds: Math.round((15 + random() * 45) * 60),
        localDate,
        hour,
        weekday: new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(),
        pctStart: pct,
        pctEnd: next,
        device: DEVICES[Math.floor(random() * DEVICES.length)],
      });
      pct = next;
    }
  }
  return sessions.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

export const DEMO_SESSIONS: ReadingSession[] = makeDemoSessions();
