// Shared request handling for the AI routes: size check, JSON parse, book list checks.

import 'server-only';
import { AiError } from './errors';
import { MAX_BODY_BYTES, MAX_BOOKS_IN_REQUEST } from './limits';

export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > MAX_BODY_BYTES) throw new AiError('too_large');
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) throw new AiError('too_large');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new AiError('bad_request', 'The request was not valid JSON.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AiError('bad_request', 'The request was not valid.');
  }
  return body as Record<string, unknown>;
}

export function readBookArray(body: Record<string, unknown>): unknown[] {
  const books = body.books;
  if (!Array.isArray(books) || books.length === 0) {
    throw new AiError('bad_request', 'No books were sent.');
  }
  if (books.length > MAX_BOOKS_IN_REQUEST) {
    throw new AiError('bad_request', `That library has too many books. The limit is ${MAX_BOOKS_IN_REQUEST.toLocaleString('en-US')}.`);
  }
  return books;
}
