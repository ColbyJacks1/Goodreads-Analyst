// Readwise sends the user back here after they approve (or decline) access.

import { NextResponse, type NextRequest } from 'next/server';
import {
  ReadwiseError, clearPkceCookie, exchangeCode, oauthClientId, readPkce, setAuthCookie,
} from '@/lib/readwise/server';

function backHome(request: NextRequest, query: string): NextResponse {
  const response = NextResponse.redirect(new URL(`/?${query}`, request.url));
  clearPkceCookie(response);
  return response;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const params = request.nextUrl.searchParams;
  if (params.get('error')) {
    const reason = params.get('error') === 'access_denied' ? 'access_denied' : 'oauth';
    return backHome(request, `readwise=error&reason=${reason}`);
  }

  const pkce = readPkce(request);
  const code = params.get('code');
  const clientId = oauthClientId();
  if (!pkce || !code || !clientId || params.get('state') !== pkce.state) {
    return backHome(request, 'readwise=error&reason=expired');
  }

  try {
    const token = await exchangeCode(request, code, pkce.verifier, clientId);
    const response = backHome(request, 'readwise=ready');
    setAuthCookie(response, request, { kind: 'oauth', token });
    return response;
  } catch (error) {
    const reason = error instanceof ReadwiseError && error.code === 'readwise_down' ? 'readwise_down' : 'oauth';
    return backHome(request, `readwise=error&reason=${reason}`);
  }
}
