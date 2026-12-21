// AI summary of one reading year.

import { NextResponse } from 'next/server';
import { generateJson } from '@/lib/ai/gemini';
import { yearBooks } from '@/lib/ai/library';
import { buildYearPrompt } from '@/lib/ai/prompts';
import { yearSummary, type YearSummaryResponse } from '@/lib/ai/schemas';
import { AiError, toErrorResponse } from '@/lib/ai/errors';
import { readJsonBody, readBookArray } from '@/lib/ai/request';
import { readHabits } from '@/lib/ai/habits';

export const maxDuration = 60;

export async function POST(request: Request): Promise<NextResponse<YearSummaryResponse>> {
  try {
    const body = await readJsonBody(request);
    const year = body.year;
    const maxYear = new Date().getFullYear() + 1;
    if (typeof year !== 'number' || !Number.isInteger(year) || year < 1900 || year > maxYear) {
      throw new AiError('bad_request', 'That year is not valid.');
    }
    const books = yearBooks(readBookArray(body), year);
    if (books.length === 0) throw new AiError('bad_request', `No books read in ${year} were found.`);

    // That year's reading sessions, summed up. Only sent for libraries with Readwise sessions.
    const habits = readHabits(body.habits);
    const { system, user } = buildYearPrompt(books, year, habits);
    const summary = await generateJson({ feature: 'year', system, user, schema: yearSummary });
    return NextResponse.json({ success: true, summary });
  } catch (error) {
    const { status, message } = toErrorResponse(error, 'year-summary');
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
