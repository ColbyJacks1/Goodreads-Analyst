// Book recommendations for a typed request, using the whole library as context.

import { NextResponse } from 'next/server';
import { generateJson } from '@/lib/ai/gemini';
import { capLibrary } from '@/lib/ai/library';
import { buildRecommendPrompt } from '@/lib/ai/prompts';
import { promptRecommendations, type RecommendResponse } from '@/lib/ai/schemas';
import { AiError, toErrorResponse } from '@/lib/ai/errors';
import { readJsonBody, readBookArray } from '@/lib/ai/request';
import { MAX_PROMPT_CHARS } from '@/lib/ai/limits';

export const maxDuration = 60;

export async function POST(request: Request): Promise<NextResponse<RecommendResponse>> {
  try {
    const body = await readJsonBody(request);
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) throw new AiError('bad_request', 'Tell us what you are in the mood for.');
    if (prompt.length > MAX_PROMPT_CHARS) {
      throw new AiError('bad_request', `That request is too long. Keep it under ${MAX_PROMPT_CHARS} characters.`);
    }
    const { books } = capLibrary(readBookArray(body));
    if (books.length === 0) throw new AiError('bad_request', 'No books were found in your library.');

    const { system, user } = buildRecommendPrompt(books, prompt);
    const data = await generateJson({ feature: 'recommend', system, user, schema: promptRecommendations });
    return NextResponse.json({ success: true, recommendations: data.recommendations.slice(0, 5) });
  } catch (error) {
    const { status, message } = toErrorResponse(error, 'recommend');
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
