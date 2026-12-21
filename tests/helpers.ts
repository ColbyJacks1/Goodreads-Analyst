import { readFileSync } from 'fs';
import path from 'path';
import { parseGoodreadsCsvString } from '@/lib/csv-parser';
import type { Book } from '@/lib/types';

export function loadFixtureBooks(): Book[] {
  const csv = readFileSync(path.join(__dirname, 'fixtures', 'goodreads-sample.csv'), 'utf-8');
  return parseGoodreadsCsvString(csv).books;
}

/** Minimal in-memory localStorage for tests. */
export class MemoryStorage {
  private data = new Map<string, string>();
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  getItem(key: string) { return this.data.has(key) ? this.data.get(key)! : null; }
  setItem(key: string, value: string) { this.data.set(key, String(value)); }
  removeItem(key: string) { this.data.delete(key); }
  key(i: number) { return Array.from(this.data.keys())[i] ?? null; }
}

export function installMemoryStorage(): MemoryStorage {
  const storage = new MemoryStorage();
  (globalThis as unknown as { localStorage: MemoryStorage }).localStorage = storage;
  return storage;
}
