// Browser side of the Readwise import. The token stays in an httpOnly cookie,
// so these calls only send the cookie along; they never see the token.

import type { Book, ReadingSession } from '../types';
import { mapReadwiseBooks, mapReadwiseSessions } from './map';
import type { ReadwiseBooksResponse, ReadwiseErrorResponse, ReadwiseSessionsResponse } from './types';

/** NEXT_PUBLIC_READWISE_MOCK=1 (never in production) uses the made-up library instead of Readwise. */
const MOCK = process.env.NEXT_PUBLIC_READWISE_MOCK === '1' && process.env.NODE_ENV !== 'production';

/** True when the Connect Readwise button can work on this site. */
export const READWISE_CONNECT_AVAILABLE = Boolean(process.env.NEXT_PUBLIC_READWISE_CLIENT_ID) || MOCK;

export const READWISE_CONNECT_URL = '/api/readwise/connect';

export class ReadwiseImportError extends Error {}

/** Messages for the ?readwise=error&reason=... the callback sends back. */
export function callbackErrorMessage(reason: string | null): string {
  switch (reason) {
    case 'access_denied':
      return 'You did not approve access in Readwise, so nothing was imported.';
    case 'expired':
      return 'The Readwise sign-in timed out. Try again.';
    case 'not_configured':
      return 'Connect Readwise is not set up on this site yet. Use an access token instead.';
    case 'readwise_down':
      return 'Could not reach Readwise. Try again in a minute.';
    default:
      return 'Signing in to Readwise did not work. Try again, or use an access token instead.';
  }
}

async function post<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ReadwiseImportError('Could not reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => null) as (T & Partial<ReadwiseErrorResponse>) | null;
  if (!res.ok || !data) {
    throw new ReadwiseImportError(data?.message || 'Something went wrong talking to Readwise. Try again.');
  }
  return data;
}

/** Check a pasted personal access token. Throws with a message to show. */
export async function connectWithToken(token: string): Promise<void> {
  await post('/api/readwise/token', { token });
}

/** Drop the connection without importing, for example after an error. */
export async function disconnectReadwise(): Promise<void> {
  try {
    await fetch('/api/readwise/disconnect', { method: 'POST' });
  } catch {
    // The cookie runs out in 10 minutes anyway
  }
}

export interface ReadwiseLibrary {
  books: Book[];
  sessions: ReadingSession[];
  /** Readwise had more sessions than we fetch, so the oldest were left out. */
  sessionsTruncated: boolean;
  /** Getting sessions failed; the books still came through. */
  sessionsFailed: boolean;
}

/**
 * Fetch the whole library, then the reading sessions. The server revokes the
 * token after the sessions call. Sessions are a bonus: if they fail, the books
 * still import.
 */
export async function importReadwiseLibrary(onStep: (step: 'books' | 'sessions', bookCount: number) => void): Promise<ReadwiseLibrary> {
  onStep('books', 0);
  let books: Book[];
  try {
    const { books: raw } = await post<ReadwiseBooksResponse>('/api/readwise/books');
    books = mapReadwiseBooks(raw);
  } catch (error) {
    await disconnectReadwise();
    throw error;
  }
  if (books.length === 0) {
    await disconnectReadwise();
    throw new ReadwiseImportError('Your Readwise Books library has no books on a shelf yet, so there is nothing to analyze.');
  }

  onStep('sessions', books.length);
  try {
    const { sessions: raw, truncated } = await post<ReadwiseSessionsResponse>('/api/readwise/sessions');
    return { books, sessions: mapReadwiseSessions(raw, books), sessionsTruncated: truncated, sessionsFailed: false };
  } catch {
    // The sessions route already revoked the token and cleared the cookie
    return { books, sessions: [], sessionsTruncated: false, sessionsFailed: true };
  }
}
