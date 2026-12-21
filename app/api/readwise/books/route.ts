// Step 1 of the import: every book in the user's Readwise Books library.

import { NextResponse, type NextRequest } from 'next/server';
import { errorResponse, fetchBooks, requireAuth } from '@/lib/readwise/server';
import type { ReadwiseBooksResponse } from '@/lib/readwise/types';

export const maxDuration = 60;

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const books = await fetchBooks(requireAuth(request));
    return NextResponse.json<ReadwiseBooksResponse>({ books });
  } catch (error) {
    return errorResponse(error);
  }
}
