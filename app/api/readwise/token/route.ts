// "Use an access token instead": check a pasted personal access token and keep
// it in the short-lived httpOnly cookie for the import that follows.

import { NextResponse, type NextRequest } from 'next/server';
import { ReadwiseError, checkToken, errorResponse, isMockMode, setAuthCookie, type ReadwiseAuth } from '@/lib/readwise/server';

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const body = await request.json().catch(() => null) as { token?: unknown } | null;
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    if (!/^[A-Za-z0-9_-]{8,200}$/.test(token)) throw new ReadwiseError('bad_token');

    // In mock mode any token works except one starting with "bad", to test the error.
    if (isMockMode() && token.startsWith('bad')) throw new ReadwiseError('bad_token');
    const auth: ReadwiseAuth = isMockMode() ? { kind: 'mock', token: 'mock' } : { kind: 'pat', token };
    await checkToken(auth);

    const response = NextResponse.json({ ok: true });
    setAuthCookie(response, request, auth);
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
