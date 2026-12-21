// AI analysis. One section per request: 'quick' (roast and recommendations)
// or 'deep' (profile and insights). The browser runs both in parallel.

import { NextResponse } from 'next/server';
import { generateJson } from '@/lib/ai/gemini';
import { capLibrary, validateBooks } from '@/lib/ai/library';
import { groundRecommendations } from '@/lib/ai/grounding';
import { buildQuickPrompt, buildDeepPrompt } from '@/lib/ai/prompts';
import { quickAnalysis, deepAnalysis, type AnalyzeResponse } from '@/lib/ai/schemas';
import { AiError, toErrorResponse } from '@/lib/ai/errors';
import { readJsonBody, readBookArray } from '@/lib/ai/request';

export const maxDuration = 60;

export async function POST(request: Request): Promise<NextResponse<AnalyzeResponse>> {
  try {
    const body = await readJsonBody(request);
    const section = body.section;
    if (section !== 'quick' && section !== 'deep') {
      throw new AiError('bad_request', 'Unknown analysis section.');
    }
    const raw = readBookArray(body);
    const { books, meta } = capLibrary(raw);
    if (meta.readUsed === 0) {
      throw new AiError('bad_request', 'No read books were found to analyze.');
    }

    if (section === 'quick') {
      const { system, user } = buildQuickPrompt(books);
      const data = await generateJson({ feature: 'quick', system, user, schema: quickAnalysis });
      const recommendations = await groundRecommendations(data.recommendations, validateBooks(raw));
      return NextResponse.json({ success: true, section, data: { ...data, recommendations }, meta });
    }

    const { system, user } = buildDeepPrompt(books);
    const data = await generateJson({ feature: 'deep', system, user, schema: deepAnalysis });
    return NextResponse.json({ success: true, section, data, meta });
  } catch (error) {
    const { status, message } = toErrorResponse(error, 'analyze');
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
