// Drop the Readwise connection when an import is cancelled or fails part way.

import { NextResponse, type NextRequest } from 'next/server';
import { clearAuthCookie, readAuth, revokeToken } from '@/lib/readwise/server';

export async function POST(request: NextRequest): Promise<NextResponse> {
  await revokeToken(readAuth(request));
  const response = NextResponse.json({ ok: true });
  clearAuthCookie(response);
  return response;
}
