// Step 2 of the import: reading sessions. This is the last call, so the token
// is revoked and its cookie deleted afterwards, whether it worked or not.

import { NextResponse, type NextRequest } from 'next/server';
import { clearAuthCookie, errorResponse, fetchSessions, readAuth, requireAuth, revokeToken } from '@/lib/readwise/server';
import type { ReadwiseSessionsResponse } from '@/lib/readwise/types';

export const maxDuration = 60;

export async function POST(request: NextRequest): Promise<NextResponse> {
  let response: NextResponse;
  try {
    const result = await fetchSessions(requireAuth(request));
    response = NextResponse.json<ReadwiseSessionsResponse>(result);
  } catch (error) {
    response = errorResponse(error);
  }
  await revokeToken(readAuth(request));
  clearAuthCookie(response);
  return response;
}
