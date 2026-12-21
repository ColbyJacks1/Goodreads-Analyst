// Checks the model's book picks before they reach the user.
//
// 1. Drop picks that are already in the library (read or to-read), that the
//    user dismissed, or that belong to a series the user has started.
// 2. Look each remaining pick up on Open Library. A pick with no match at all
//    is most likely invented, so it is dropped. A failed lookup (timeout,
//    rate limit, server error) is not evidence the book is fake, so the pick
//    stays, just without a cover.

import 'server-only';
import { seriesName, startedSeries, type PromptBook } from './library';

export interface Pick {
  title: string;
  author: string;
}

export type VerifyStatus = 'found' | 'not_found' | 'unknown';

export interface Verified {
  status: VerifyStatus;
  coverUrl?: string;
}

const SEARCH_URL = 'https://openlibrary.org/search.json';
const USER_AGENT = 'GoodreadsAnalyzer/1.0 (+https://goodreads-analyst.vercel.app)';
const MAX_IN_FLIGHT = 3;
const REQUEST_TIMEOUT_MS = 2500;
const OVERALL_TIMEOUT_MS = 5000;
const MAX_TO_VERIFY = 10;

// ---------- Matching ----------

function plain(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Title in a form that matches across editions: no series suffix, subtitle, leading article, punctuation or accents. */
export function normalizeTitle(title: string): string {
  let t = title.replace(/\s*\([^()]*\)\s*$/, '');
  const colon = t.indexOf(':');
  if (colon > 0) t = t.slice(0, colon);
  return plain(t).replace(/^(the|a|an) /, '');
}

const NAME_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'phd', 'md']);

/** Lowercased last name, ignoring suffixes like "Jr.". */
export function authorKey(author: string): string {
  const words = plain(author).split(' ').filter(Boolean);
  while (words.length > 1 && NAME_SUFFIXES.has(words[words.length - 1])) words.pop();
  return words[words.length - 1] ?? '';
}

export type LibraryIndex = Map<string, Set<string>>;

export function buildLibraryIndex(books: Pick[]): LibraryIndex {
  const index: LibraryIndex = new Map();
  for (const book of books) {
    const title = normalizeTitle(book.title);
    if (!title) continue;
    const authors = index.get(title) ?? new Set<string>();
    authors.add(authorKey(book.author));
    index.set(title, authors);
  }
  return index;
}

/** Same title and same author. A matching title by a different author is a different book. */
export function isInLibrary(pick: Pick, index: LibraryIndex): boolean {
  const authors = index.get(normalizeTitle(pick.title));
  return !!authors && authors.has(authorKey(pick.author));
}

// ---------- Open Library lookups ----------

type Lookup = { ok: true; docs: { cover_i?: number }[] } | { ok: false };

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

async function search(params: Record<string, string>, fetchImpl: FetchLike, overall: AbortSignal): Promise<Lookup> {
  if (overall.aborted) return { ok: false };
  const url = `${SEARCH_URL}?${new URLSearchParams({ ...params, fields: 'key,title,author_name,cover_i', limit: '1' })}`;
  try {
    const response = await fetchImpl(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.any([overall, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    });
    if (response.status !== 200) return { ok: false };
    const body = await response.json() as { docs?: { cover_i?: number }[] };
    return { ok: true, docs: Array.isArray(body.docs) ? body.docs : [] };
  } catch {
    return { ok: false };
  }
}

function coverFor(docs: { cover_i?: number }[]): string | undefined {
  const id = docs[0]?.cover_i;
  return typeof id === 'number' ? `https://covers.openlibrary.org/b/id/${id}-M.jpg` : undefined;
}

async function verifyOne(pick: Pick, fetchImpl: FetchLike, overall: AbortSignal): Promise<Verified> {
  const first = await search({ title: pick.title, author: pick.author }, fetchImpl, overall);
  if (!first.ok) return { status: 'unknown' };
  if (first.docs.length > 0) return { status: 'found', coverUrl: coverFor(first.docs) };

  const second = await search({ q: `${pick.title} ${pick.author}` }, fetchImpl, overall);
  if (!second.ok) return { status: 'unknown' };
  if (second.docs.length > 0) return { status: 'found', coverUrl: coverFor(second.docs) };
  return { status: 'not_found' };
}

export interface VerifyOptions {
  fetchImpl?: FetchLike;
  overallTimeoutMs?: number;
}

/** Look each pick up on Open Library, at most 3 at a time. Results are in the same order as the picks. */
export async function verifyPicks(picks: Pick[], options: VerifyOptions = {}): Promise<Verified[]> {
  const fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init));
  const overall = AbortSignal.timeout(options.overallTimeoutMs ?? OVERALL_TIMEOUT_MS);
  const results: Verified[] = picks.map(() => ({ status: 'unknown' }));
  let next = 0;

  async function worker() {
    while (next < picks.length) {
      const i = next++;
      results[i] = await verifyOne(picks[i], fetchImpl, overall);
    }
  }

  await Promise.all(Array.from({ length: Math.min(MAX_IN_FLIGHT, picks.length) }, worker));
  return results;
}

// ---------- Leaked reasoning ----------

// Now and then the model argues with itself inside a pick ("Wait, let me
// double-check the author rule..."). Those picks are dropped, not shown.
const SELF_TALK = [
  // "Wait," or "Hmm." opening a sentence. A title like "Wait Till Next Year" does not match.
  /(^|[.!?]\s+|[\u2013\u2014]\s*)(wait|hmm)[,.!\u2013\u2014]/i,
  // Not plain "let me", which would catch Never Let Me Go.
  /\blet me (double-?check|check|think|reconsider|rethink|pick|swap|try)\b/i,
  /\bdouble-check\b/i,
  /\bthe (author|title|series|library|exclude|pick) rule\b/i,
];

/** True when a pick's own text, not its title or author, reads like the model thinking out loud. */
export function hasSelfTalk(pick: Pick): boolean {
  return Object.entries(pick).some(([key, v]) =>
    key !== 'title' && key !== 'author' && typeof v === 'string' && SELF_TALK.some(re => re.test(v)));
}

// ---------- Putting it together ----------

export interface GroundOptions {
  want?: number;
  /** Books the user dismissed. Treated like books already in the library. */
  exclude?: Pick[];
  verify?: (picks: Pick[]) => Promise<Verified[]>;
}

export async function groundRecommendations<T extends Pick>(
  picks: T[],
  library: PromptBook[],
  options: GroundOptions = {},
): Promise<(T & { coverUrl?: string })[]> {
  const want = options.want ?? 5;
  const verify = options.verify ?? (p => verifyPicks(p));
  const index = buildLibraryIndex([...library, ...(options.exclude ?? [])]);
  const series = new Set(startedSeries(library).map(plain));

  const seen = new Set<string>();
  const candidates: T[] = [];
  let inLibrary = 0;
  let selfTalk = 0;
  for (const pick of picks) {
    if (hasSelfTalk(pick)) { selfTalk++; continue; }
    if (isInLibrary(pick, index)) { inLibrary++; continue; }
    const name = seriesName(pick.title);
    if (name && series.has(plain(name))) { inLibrary++; continue; }
    const key = `${normalizeTitle(pick.title)}|${authorKey(pick.author)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push(pick);
  }

  const toVerify = candidates.slice(0, MAX_TO_VERIFY);
  const verified = await verify(toVerify.map(({ title, author }) => ({ title, author })));

  const found: (T & { coverUrl?: string })[] = [];
  const unknown: T[] = [];
  toVerify.forEach((pick, i) => {
    const result = verified[i] ?? { status: 'unknown' };
    if (result.status === 'found') found.push(result.coverUrl ? { ...pick, coverUrl: result.coverUrl } : pick);
    else if (result.status === 'unknown') unknown.push(pick);
  });

  console.log(JSON.stringify({
    event: 'grounding',
    picks: picks.length,
    inLibrary,
    selfTalk,
    duplicates: picks.length - selfTalk - inLibrary - candidates.length,
    found: found.length,
    unknown: unknown.length,
    notFound: toVerify.length - found.length - unknown.length,
  }));

  return [...found, ...unknown].slice(0, want);
}
