// Start "Connect Readwise": send the user to Readwise to approve read access.

import { NextResponse, type NextRequest } from 'next/server';
import { isMockMode, oauthClientId, setAuthCookie, startOAuth } from '@/lib/readwise/server';

export async function GET(request: NextRequest): Promise<NextResponse> {
  if (isMockMode()) {
    // Local testing: skip Readwise and use the made-up library
    const response = NextResponse.redirect(new URL('/?readwise=ready', request.url));
    setAuthCookie(response, request, { kind: 'mock', token: 'mock' });
    return response;
  }
  const clientId = oauthClientId();
  if (!clientId) {
    return NextResponse.redirect(new URL('/?readwise=error&reason=not_configured', request.url));
  }
  return startOAuth(request, clientId);
}
