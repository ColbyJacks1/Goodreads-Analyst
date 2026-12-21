import { describe, it, expect, vi, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  AUTH_COOKIE, PKCE_COOKIE, ReadwiseError, fetchBooks, fetchSessions, readAuth, readPkce, startOAuth,
  trimBook, trimSession, errorResponse,
} from '@/lib/readwise/server';

const API = 'https://readwise.io/books/api/v1';
const auth = { kind: 'pat' as const, token: 'abc123token' };

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('trimBook and trimSession', () => {
  it('keeps only the fields the app uses', () => {
    const book = trimBook({
      id: 5, title: 'T', author: 'A', status: 'finished', rating: 3.75, review: 'r', note: 'private',
      started_reading_at: '2026-01-01T00:00:00Z', finished_reading_at: null, created: '2026-01-01T00:00:00Z',
      creation_origin: 'manual', manual_total_pages: null, list_ids: [1],
      product: { isbn: '9780000000001', page_count: 200, publishing_date: '2020-01-01', summary: 'long text' },
    });
    expect(book).toEqual({
      id: 5, title: 'T', author: 'A', status: 'finished', rating: 3.75, review: 'r',
      started_reading_at: '2026-01-01T00:00:00Z', finished_reading_at: null, created: '2026-01-01T00:00:00Z',
      creation_origin: 'manual', manual_total_pages: null,
      product: { isbn: '9780000000001', page_count: 200, publishing_date: '2020-01-01' },
    });
    expect(trimBook({ title: 'no id' })).toBeNull();
    expect(trimBook(null)).toBeNull();
  });

  it('flattens the session device', () => {
    const session = trimSession({
      id: 1, book_id: 2, started_at: '2026-01-01T03:00:00Z', total_time_seconds: 600, timezone: 'America/Chicago',
      local_date: '2025-12-31', percent_at_start: 0.1, percent_at_end: 0.2, device: { type: 'Handset', model: 'iPhone' },
      is_deleted: false, caption: 'not kept',
    });
    expect(session?.device_type).toBe('Handset');
    expect(session).not.toHaveProperty('caption');
    expect(trimSession({ id: 1, book_id: 2 })).toBeNull();
  });
});

describe('fetchBooks', () => {
  it('follows next links and sends the token header', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ results: [{ id: 1, title: 'A', author: 'X', status: 'finished' }], next: `${API}/books?cursor=abc` }))
      .mockResolvedValueOnce(json({ results: [{ id: 2, title: 'B', author: 'Y', status: 'finished' }], next: null }));
    vi.stubGlobal('fetch', fetchMock);
    const books = await fetchBooks(auth);
    expect(books.map(b => b.id)).toEqual([1, 2]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/books?limit=1000`);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Token abc123token');
  });

  it('uses Bearer for OAuth tokens', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ results: [], next: null }));
    vi.stubGlobal('fetch', fetchMock);
    await fetchBooks({ kind: 'oauth', token: 'xyz' });
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer xyz');
  });

  it('refuses to follow a next link to another site', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ results: [], next: 'https://evil.example/steal' })));
    await expect(fetchBooks(auth)).rejects.toMatchObject({ code: 'readwise_down' });
  });

  it('waits out a 429 and retries', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ error: { code: 'rate_limited' } }, 429, { 'Retry-After': '2' }))
      .mockResolvedValueOnce(json({ results: [{ id: 1, title: 'A', author: 'X', status: 'finished' }], next: null }));
    vi.stubGlobal('fetch', fetchMock);
    const promise = fetchBooks(auth);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await promise).toHaveLength(1);
  });

  it('gives up when the wait would run past the time budget', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 429, { 'Retry-After': '120' })));
    await expect(fetchBooks(auth)).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('maps Readwise errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 401)));
    await expect(fetchBooks(auth)).rejects.toMatchObject({ code: 'bad_token' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ error: { code: 'forbidden' } }, 403)));
    await expect(fetchBooks(auth)).rejects.toMatchObject({ code: 'no_books_access' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 500)));
    await expect(fetchBooks(auth)).rejects.toMatchObject({ code: 'readwise_down' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network')));
    await expect(fetchBooks(auth)).rejects.toMatchObject({ code: 'readwise_down' });
  });

  it('returns the mock library in mock mode without fetching', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect((await fetchBooks({ kind: 'mock', token: 'mock' })).length).toBe(30);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('fetchSessions', () => {
  it('stops at 20 pages and says it was cut', async () => {
    let n = 0;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () =>
      json({ results: [{ id: ++n, book_id: 1, started_at: '2026-01-01T00:00:00Z' }], next: `${API}/sessions?cursor=${n}` })));
    const { sessions, truncated } = await fetchSessions(auth);
    expect(sessions).toHaveLength(20);
    expect(truncated).toBe(true);
  });
});

describe('cookies and OAuth', () => {
  it('starts OAuth with PKCE and read scope', () => {
    const request = new NextRequest('https://example.com/api/readwise/connect');
    const response = startOAuth(request, 'client-1');
    const location = new URL(response.headers.get('location')!);
    expect(location.origin + location.pathname).toBe('https://readwise.io/o/authorize/');
    expect(location.searchParams.get('client_id')).toBe('client-1');
    expect(location.searchParams.get('scope')).toBe('read');
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    expect(location.searchParams.get('redirect_uri')).toBe('https://example.com/api/readwise/callback');
    const cookie = response.cookies.get(PKCE_COOKIE)!;
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.secure).toBe(true);
    expect(cookie.value.startsWith(`${location.searchParams.get('state')}.`)).toBe(true);
  });

  it('reads the auth and PKCE cookies', () => {
    const request = new NextRequest('http://localhost:3000/api/readwise/books', {
      headers: { cookie: `${AUTH_COOKIE}=oauth.tok.en; ${PKCE_COOKIE}=st.ver` },
    });
    expect(readAuth(request)).toEqual({ kind: 'oauth', token: 'tok.en' });
    expect(readPkce(request)).toEqual({ state: 'st', verifier: 'ver' });
    const bad = new NextRequest('http://localhost:3000/', { headers: { cookie: `${AUTH_COOKIE}=weird.tok` } });
    expect(readAuth(bad)).toBeNull();
  });

  it('turns errors into status codes with friendly messages', async () => {
    const res = errorResponse(new ReadwiseError('no_books_access'));
    expect(res.status).toBe(403);
    expect((await res.json()).message).toContain('Readwise Books');
    expect(errorResponse(new Error('boom')).status).toBe(502);
  });
});
