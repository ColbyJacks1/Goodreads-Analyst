// Mock mode for local testing without a Gemini key.
// AI_MOCK=1 (never in production) returns canned demo data after a short wait.
// AI_MOCK_FAIL=roast|picks|profile|insights|recommend|year (comma-separated) makes that feature fail with a rate-limit error.

import { AiError } from './errors';
import { DEMO_ANALYSIS, DEMO_YEAR_SUMMARY, DEMO_PROMPT_RECOMMENDATIONS } from '../demo-data';
import type { Feature } from './gemini';

// Extra picks so the mock list has 8, like a real answer. One is a book from
// tests/fixtures/goodreads-sample.csv and one is invented. Grounding should
// drop both.
const EXTRA_PICKS = [
  {
    title: 'The Martian',
    author: 'Andy Weir',
    whyThisBook: 'Funny survival science fiction with a lot of problem solving.',
    connectionToReading: 'You loved Project Hail Mary.',
    whatToExpect: 'An astronaut stranded on Mars uses science and jokes to stay alive.',
    themes: ['Survival', 'Science'],
  },
  {
    title: 'The Clockwork Librarian of Vell',
    author: 'Mara Quillfeather',
    whyThisBook: 'A cozy fantasy about a library that rearranges itself.',
    connectionToReading: 'It shares the quiet wonder of Piranesi.',
    whatToExpect: 'A gentle mystery inside a living library.',
    themes: ['Books', 'Magic'],
  },
  {
    title: 'The Remains of the Day',
    author: 'Kazuo Ishiguro',
    whyThisBook: 'A quiet, sad novel about duty and regret.',
    connectionToReading: 'You read Never Let Me Go and Klara and the Sun.',
    whatToExpect: 'An English butler looks back on his life on a road trip.',
    themes: ['Memory', 'Regret'],
  },
];

export function isMockMode(): boolean {
  return process.env.AI_MOCK === '1' && process.env.NODE_ENV !== 'production';
}

export async function mockResponse(feature: Feature): Promise<unknown> {
  await new Promise(resolve => setTimeout(resolve, 800));

  const failing = (process.env.AI_MOCK_FAIL ?? '').split(',').map(s => s.trim());
  if (failing.includes(feature)) throw new AiError('rate_limited');

  switch (feature) {
    case 'roast':
      return DEMO_ANALYSIS.roast;
    case 'picks':
      return {
        recommendations: [...DEMO_ANALYSIS.recommendations!.recommendations, ...EXTRA_PICKS],
        genreExpansion: DEMO_ANALYSIS.recommendations!.genreExpansion,
      };
    case 'profile':
      return DEMO_ANALYSIS.profile;
    case 'insights':
      return DEMO_ANALYSIS.insights;
    case 'year':
      return DEMO_YEAR_SUMMARY;
    case 'recommend':
      return { recommendations: [...DEMO_PROMPT_RECOMMENDATIONS, ...EXTRA_PICKS] };
  }
}
