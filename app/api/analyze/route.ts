// AI analysis. One section per request: roast, picks, profile or insights.
// The browser sends all four in parallel as soon as books are uploaded, and
// each page can ask for its own section again. A request with a `rewrite`
// field carries the last version and an optional note (see lib/ai/rewrite.ts).

import { NextResponse } from 'next/server';
import { generateJson } from '@/lib/ai/gemini';
import { capLibrary, validateBooks } from '@/lib/ai/library';
import { groundRecommendations } from '@/lib/ai/grounding';
import { buildRoastPrompt, buildPicksPrompt, buildProfilePrompt, buildInsightsPrompt } from '@/lib/ai/prompts';
import { planRewrite } from '@/lib/ai/rewrite';
import { roast, picks, profile, insights, isAnalysisSection, type AnalyzeResponse } from '@/lib/ai/schemas';
import { AiError, toErrorResponse } from '@/lib/ai/errors';
import { readJsonBody, readBookArray } from '@/lib/ai/request';
import { readExclude } from '@/lib/ai/exclude';
import { readHabits } from '@/lib/ai/habits';
import { MAX_GROUNDED_PICKS } from '@/lib/ai/limits';

export const maxDuration = 60;

export async function POST(request: Request): Promise<NextResponse<AnalyzeResponse>> {
  try {
    const body = await readJsonBody(request);
    const section = body.section;
    if (!isAnalysisSection(section)) {
      throw new AiError('bad_request', 'Unknown analysis section.');
    }
    const raw = readBookArray(body);
    const { books, meta } = capLibrary(raw);
    if (meta.readUsed === 0) {
      throw new AiError('bad_request', 'No read books were found to analyze.');
    }
    const rewrite = planRewrite(section, body.rewrite, books);
    // Only sent for libraries with Readwise reading sessions. Picks do not use it.
    const habits = readHabits(body.habits);

    switch (section) {
      case 'roast': {
        const data = await generateJson({ feature: section, ...buildRoastPrompt(books, rewrite, habits), schema: roast });
        return NextResponse.json({ success: true, section, data, meta });
      }
      case 'picks': {
        // The browser adds the last picks to the exclude list on a rewrite.
        const exclude = readExclude(body.exclude);
        const data = await generateJson({ feature: section, ...buildPicksPrompt(books, exclude, rewrite), schema: picks });
        const recommendations = await groundRecommendations(data.recommendations, validateBooks(raw), {
          exclude,
          want: MAX_GROUNDED_PICKS,
        });
        // Every pick was already read, shown or made up. Keep the last list rather than save an empty one.
        if (recommendations.length === 0) throw new AiError('invalid_output');
        return NextResponse.json({ success: true, section, data: { ...data, recommendations }, meta });
      }
      case 'profile': {
        const data = await generateJson({ feature: section, ...buildProfilePrompt(books, rewrite, habits), schema: profile });
        return NextResponse.json({ success: true, section, data, meta });
      }
      case 'insights': {
        const data = await generateJson({ feature: section, ...buildInsightsPrompt(books, rewrite, habits), schema: insights });
        return NextResponse.json({ success: true, section, data, meta });
      }
    }
  } catch (error) {
    const { status, message } = toErrorResponse(error, 'analyze');
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
