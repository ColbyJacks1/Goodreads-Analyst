// Browser helper for calling our API routes.
// Checks the status and content type before parsing, so a non-JSON page
// (for example a Vercel firewall 429) shows a friendly message instead of a
// JSON parse error.

const GENERIC = 'Something went wrong. Try again.';

export class ApiRequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

export async function postJson<T>(url: string, body: unknown, init?: { signal?: AbortSignal }): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: init?.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiRequestError('Could not reach the server. Check your connection and try again.', 0);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    if (response.status === 429) throw new ApiRequestError('Too many requests. Wait a minute and try again.', 429);
    if (response.status === 413) throw new ApiRequestError('Your library is too large to send. Try again with a smaller export.', 413);
    if (response.status === 504) throw new ApiRequestError('The AI took too long to answer. Try again.', 504);
    throw new ApiRequestError(GENERIC, response.status);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new ApiRequestError(GENERIC, response.status);
  }

  const record = data as { success?: boolean; error?: unknown } | null;
  if (!response.ok || !record || record.success === false) {
    const message = typeof record?.error === 'string' && record.error ? record.error : GENERIC;
    throw new ApiRequestError(message, response.status);
  }
  return data as T;
}
