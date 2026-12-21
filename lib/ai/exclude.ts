// Books the user dismissed in Find books. Sent with recommendation requests so
// the model is told to skip them and grounding filters them out.
// Safe to import in the browser.

import { z } from 'zod';
import { MAX_AUTHOR_CHARS, MAX_EXCLUDED_BOOKS, MAX_TITLE_CHARS } from './limits';

export interface ExcludedBook {
  title: string;
  author: string;
}

const entry = z.object({
  title: z.string().trim().min(1).max(MAX_TITLE_CHARS),
  author: z.string().trim().max(MAX_AUTHOR_CHARS).catch(''),
});

/** Read an untrusted exclude list. Bad entries are skipped, the rest capped at MAX_EXCLUDED_BOOKS. */
export function readExclude(value: unknown): ExcludedBook[] {
  if (!Array.isArray(value)) return [];
  const out: ExcludedBook[] = [];
  for (const item of value) {
    if (out.length >= MAX_EXCLUDED_BOOKS) break;
    const parsed = entry.safeParse(item);
    if (parsed.success) out.push({ title: parsed.data.title, author: parsed.data.author });
  }
  return out;
}
