// Server side of the Readwise import: OAuth with PKCE, the short-lived token
// cookie, and paged fetches from the Readwise Books API.
// Docs: https://readwise.io/books_api
//
// The token never reaches browser JavaScript. It lives in an httpOnly cookie
// for 10 minutes, is used for one import, then revoked and deleted.
// Never log the token, request headers or Readwise response bodies.

import 'server-only';
import { createHash, randomBytes } from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { mockReadwiseBooks, mockReadwiseSessions } from './mock-data';
import type { ReadwiseBook, ReadwiseErrorCode, ReadwiseErrorResponse, ReadwiseSession } from './types';

const API_BASE = 'https://readwise.io/books/api/v1';
const OAUTH_BASE = 'https://readwise.io/o';

export const AUTH_COOKIE = 'rw_auth';
export const PKCE_COOKIE = 'rw_pkce';
const COOKIE_PATH = '/api/readwise';
const COOKIE_SECONDS = 600;

/** Stop paging after this many pages of 1000 (20,000 books or sessions). */
const MAX_PAGES = 20;
/** Give up waiting on rate limits after this long, under the 60-second route limit. */
const TIME_BUDGET_MS = 50_000;

export type AuthKind = 'oauth' | 'pat' | 'mock';
export interface ReadwiseAuth {
  kind: AuthKind;
  token: string;
}

export function isMockMode(): boolean {
  return process.env.NEXT_PUBLIC_READWISE_MOCK === '1' && process.env.NODE_ENV !== 'production';
}

export function oauthClientId(): string | null {
  return process.env.NEXT_PUBLIC_READWISE_CLIENT_ID?.trim() || null;
}

// ---------- Errors ----------

const ERROR_STATUS: Record<ReadwiseErrorCode, number> = {
  not_connected: 401,
  bad_token: 401,
  no_books_access: 403,
  rate_limited: 429,
  readwise_down: 502,
  bad_request: 400,
};

const ERROR_MESSAGE: Record<ReadwiseErrorCode, string> = {
  not_connected: 'Your Readwise connection timed out. Connect again.',
  bad_token: 'Readwise did not accept that token. Check it and try again.',
  no_books_access: 'This Readwise account does not have Readwise Books, which needs a paid Readwise plan.',
  rate_limited: 'Readwise is busy right now. Wait a minute and try again.',
  readwise_down: 'Could not reach Readwise. Try again in a minute.',
  bad_request: 'Something was wrong with that request.',
};

export class ReadwiseError extends Error {
  constructor(public code: ReadwiseErrorCode, message: string = ERROR_MESSAGE[code]) {
    super(message);
  }
}

export function errorResponse(error: unknown): NextResponse<ReadwiseErrorResponse> {
  const known = error instanceof ReadwiseError ? error : null;
  if (!known) console.error('Readwise import failed:', error instanceof Error ? error.name : 'unknown error');
  const code = known?.code ?? 'readwise_down';
  return NextResponse.json({ error: code, message: known?.message ?? ERROR_MESSAGE[code] }, { status: ERROR_STATUS[code] });
}

// ---------- Cookies ----------

function cookieBase(request: NextRequest) {
  return {
    httpOnly: true,
    secure: request.nextUrl.protocol === 'https:',
    sameSite: 'lax' as const,
    path: COOKIE_PATH,
    maxAge: COOKIE_SECONDS,
  };
}

export function setAuthCookie(response: NextResponse, request: NextRequest, auth: ReadwiseAuth): void {
  response.cookies.set(AUTH_COOKIE, `${auth.kind}.${auth.token}`, cookieBase(request));
}

export function clearAuthCookie(response: NextResponse): void {
  response.cookies.set(AUTH_COOKIE, '', { path: COOKIE_PATH, maxAge: 0 });
}

export function readAuth(request: NextRequest): ReadwiseAuth | null {
  const value = request.cookies.get(AUTH_COOKIE)?.value;
  if (!value) return null;
  const dot = value.indexOf('.');
  const kind = value.slice(0, dot) as AuthKind;
  const token = value.slice(dot + 1);
  if (dot < 1 || !token || (kind !== 'oauth' && kind !== 'pat' && kind !== 'mock')) return null;
  return { kind, token };
}

export function requireAuth(request: NextRequest): ReadwiseAuth {
  const auth = readAuth(request);
  if (!auth) throw new ReadwiseError('not_connected');
  return auth;
}

// ---------- OAuth with PKCE ----------

function base64url(bytes: Buffer): string {
  return bytes.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function redirectUri(request: NextRequest): string {
  return `${request.nextUrl.origin}/api/readwise/callback`;
}

/** Start the sign-in: a redirect to Readwise, with state and verifier kept in a cookie. */
export function startOAuth(request: NextRequest, clientId: string): NextResponse {
  const verifier = base64url(randomBytes(32));
  const state = base64url(randomBytes(16));
  const challenge = base64url(createHash('sha256').update(verifier).digest());
  const url = new URL(`${OAUTH_BASE}/authorize/`);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri(request));
  url.searchParams.set('scope', 'read');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  const response = NextResponse.redirect(url);
  response.cookies.set(PKCE_COOKIE, `${state}.${verifier}`, cookieBase(request));
  return response;
}

export function readPkce(request: NextRequest): { state: string; verifier: string } | null {
  const value = request.cookies.get(PKCE_COOKIE)?.value;
  const dot = value?.indexOf('.') ?? -1;
  if (!value || dot < 1) return null;
  return { state: value.slice(0, dot), verifier: value.slice(dot + 1) };
}

export function clearPkceCookie(response: NextResponse): void {
  response.cookies.set(PKCE_COOKIE, '', { path: COOKIE_PATH, maxAge: 0 });
}

/** Swap the code from the callback for an access token. */
export async function exchangeCode(request: NextRequest, code: string, verifier: string, clientId: string): Promise<string> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(request),
    client_id: clientId,
    code_verifier: verifier,
  });
  const secret = process.env.READWISE_CLIENT_SECRET?.trim();
  if (secret) body.set('client_secret', secret);
  const res = await fetch(`${OAUTH_BASE}/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
    cache: 'no-store',
  });
  if (!res.ok) throw new ReadwiseError(res.status >= 500 ? 'readwise_down' : 'bad_token');
  const data = await res.json().catch(() => null) as { access_token?: unknown } | null;
  if (typeof data?.access_token !== 'string' || !data.access_token) throw new ReadwiseError('bad_token');
  return data.access_token;
}

/** Cancel an OAuth token at Readwise. Personal tokens belong to the user, so they are left alone. */
export async function revokeToken(auth: ReadwiseAuth | null): Promise<void> {
  const clientId = oauthClientId();
  if (!auth || auth.kind !== 'oauth' || !clientId) return;
  const body = new URLSearchParams({ token: auth.token, token_type_hint: 'access_token', client_id: clientId });
  const secret = process.env.READWISE_CLIENT_SECRET?.trim();
  if (secret) body.set('client_secret', secret);
  try {
    await fetch(`${OAUTH_BASE}/revoke-token/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      cache: 'no-store',
    });
  } catch {
    // The token runs out on its own. Nothing else to do.
  }
}

// ---------- Books API ----------

function authHeader(auth: ReadwiseAuth): string {
  return auth.kind === 'oauth' ? `Bearer ${auth.token}` : `Token ${auth.token}`;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** One GET with rate-limit retries. Throws a ReadwiseError for anything but 200. */
async function getJson(url: string, auth: ReadwiseAuth, deadline: number): Promise<unknown> {
  // Only follow links back to the Books API, whatever a response says
  if (!url.startsWith(`${API_BASE}/`)) throw new ReadwiseError('readwise_down');
  for (;;) {
    let res: Response;
    try {
      res = await fetch(url, { headers: { Authorization: authHeader(auth), Accept: 'application/json' }, cache: 'no-store' });
    } catch {
      throw new ReadwiseError('readwise_down');
    }
    if (res.ok) return res.json();
    if (res.status === 429) {
      const wait = (Number(res.headers.get('Retry-After')) || 10) * 1000;
      if (Date.now() + wait > deadline) throw new ReadwiseError('rate_limited');
      await sleep(wait);
      continue;
    }
    if (res.status === 401) throw new ReadwiseError('bad_token');
    if (res.status === 403) {
      const body = await res.json().catch(() => null) as { error?: { code?: unknown } } | null;
      throw new ReadwiseError(body?.error?.code === 'insufficient_scope' ? 'bad_token' : 'no_books_access');
    }
    throw new ReadwiseError('readwise_down');
  }
}

interface Page {
  results: unknown[];
  next: string | null;
}

async function getAllPages(firstUrl: string, auth: ReadwiseAuth): Promise<{ items: unknown[]; truncated: boolean }> {
  const deadline = Date.now() + TIME_BUDGET_MS;
  const items: unknown[] = [];
  let url: string | null = firstUrl;
  for (let page = 0; url; page++) {
    if (page === MAX_PAGES) return { items, truncated: true };
    const data = await getJson(url, auth, deadline) as Partial<Page> | null;
    if (!data || !Array.isArray(data.results)) throw new ReadwiseError('readwise_down');
    items.push(...data.results);
    url = typeof data.next === 'string' && data.next ? data.next : null;
  }
  return { items, truncated: false };
}

type Raw = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const obj = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : null);

/** Keep only the book fields the app uses. */
export function trimBook(value: unknown): ReadwiseBook | null {
  const b = obj(value);
  const id = num(b?.id);
  if (!b || id === null) return null;
  const product = obj(b.product);
  return {
    id,
    title: str(b.title),
    author: str(b.author),
    status: str(b.status) ?? 'unsorted',
    rating: num(b.rating),
    review: str(b.review),
    started_reading_at: str(b.started_reading_at),
    finished_reading_at: str(b.finished_reading_at),
    created: str(b.created),
    creation_origin: str(b.creation_origin),
    manual_total_pages: num(b.manual_total_pages),
    product: product
      ? { isbn: str(product.isbn), page_count: num(product.page_count), publishing_date: str(product.publishing_date) }
      : null,
  };
}

/** Keep only the session fields the app uses. */
export function trimSession(value: unknown): ReadwiseSession | null {
  const s = obj(value);
  const id = num(s?.id);
  const bookId = num(s?.book_id);
  const startedAt = str(s?.started_at);
  if (!s || id === null || bookId === null || !startedAt) return null;
  return {
    id,
    book_id: bookId,
    started_at: startedAt,
    total_time_seconds: num(s.total_time_seconds),
    timezone: str(s.timezone),
    local_date: str(s.local_date),
    percent_at_start: num(s.percent_at_start),
    percent_at_end: num(s.percent_at_end),
    device_type: str(obj(s.device)?.type),
    is_deleted: s.is_deleted === true,
  };
}

function compact<T>(list: (T | null)[]): T[] {
  return list.filter((x): x is T => x !== null);
}

export async function fetchBooks(auth: ReadwiseAuth): Promise<ReadwiseBook[]> {
  if (auth.kind === 'mock') return mockReadwiseBooks();
  const { items } = await getAllPages(`${API_BASE}/books?limit=1000`, auth);
  return compact(items.map(trimBook));
}

/** Newest first, so a cut at the page cap drops the oldest sessions. */
export async function fetchSessions(auth: ReadwiseAuth): Promise<{ sessions: ReadwiseSession[]; truncated: boolean }> {
  if (auth.kind === 'mock') return { sessions: mockReadwiseSessions(), truncated: false };
  const { items, truncated } = await getAllPages(`${API_BASE}/sessions?limit=1000&order=-started_at`, auth);
  return { sessions: compact(items.map(trimSession)), truncated };
}

/** One small request to check a pasted token. */
export async function checkToken(auth: ReadwiseAuth): Promise<void> {
  if (auth.kind === 'mock') return;
  await getJson(`${API_BASE}/books?limit=1`, auth, Date.now() + 10_000);
}
