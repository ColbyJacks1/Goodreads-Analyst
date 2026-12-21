// Zod schemas for every AI response, and the types inferred from them.
// The JSON Schema sent to Gemini is generated from these same schemas.
// Safe to import in the browser.

import { z } from 'zod';

const text = (description: string) => z.string().min(1).describe(description);
const list = (item: z.ZodString, description: string) => z.array(item).min(1).describe(description);

export const level = z.enum(['High', 'Medium', 'Low']);
export const confidence = z.enum(['high', 'medium', 'low']);

// ---------- Analysis sections: roast, picks, profile, insights ----------

export const roast = z.object({
  readerSummary: text('A hilariously accurate 2 to 3 sentence roast of your reading personality. Playfully sarcastic but insightful.'),
  roastBullets: list(z.string().min(1), '3 to 5 witty roast points, each based on your actual reading patterns and naming specific books, authors or genres.'),
  habitsExposed: z.object({
    mostReadGenre: text('Your most read genre, from the facts block.'),
    mostReadGenreComment: text('Sassy comment about what this genre says about you.'),
    readingSpeed: text('Fast, Moderate or Slow, based on the books per year in the facts block.'),
    readingSpeedComment: text('Funny observation about your pace.'),
    ratingPattern: text('Your rating pattern, for example generous, harsh or all 4s, from the rating counts in the facts block.'),
    ratingPatternComment: text('Witty interpretation of your rating style.'),
    bookSelectionMethod: text('How you seem to choose books.'),
    bookSelectionComment: text('Humorous analysis of your selection process.'),
  }),
  predictions: list(z.string().min(1), '2 to 4 comedic predictions about your future reading or life, referencing your patterns.'),
});

export const recommendation = z.object({
  title: text('Exact published title of the book.'),
  author: text('Author name.'),
  whyThisBook: text('1 to 3 sentences on why this book is right for you (or, for a request, why it matches the request).'),
  connectionToReading: text('1 to 2 sentences connecting it to specific books you have read.'),
  whatToExpect: z.string().min(1).optional().describe('Brief description of the book, its vibe and content.'),
  themes: list(z.string().min(1), '2 to 6 themes, each 1 to 3 words.'),
});

export const picks = z.object({
  recommendations: z.array(recommendation).min(1).describe('Book recommendations, none of which appear in the library.'),
  genreExpansion: text('2 to 3 sentences about new genres you should explore.'),
});

const trait = z.object({
  level,
  explanation: text('Brief explanation based on your reading.'),
});

export const profile = z.object({
  demographics: z.object({
    ageLifeStage: text('You appear to be... (age and life stage inference with brief reasoning)'),
    educationLevel: text('Your education level suggests... (inference with brief reasoning)'),
    professionalField: text('You likely work in... (career or profession inference with brief reasoning)'),
    geographicLocation: text('You seem to be from... (location or culture inference with brief reasoning)'),
    familyStatus: text('Your family situation appears to be... (inference with brief reasoning)'),
  }),
  mindset: z.object({
    politicsValues: text('Your values and orientation suggest...'),
    riskTolerance: text('Your approach to risk appears to be...'),
    learningStyle: text('You seem to learn by...'),
    informationDiet: text('Your media consumption suggests...'),
    lifeArc: text('Your life trajectory appears to be...'),
  }),
  personality: z.object({
    myersBriggs: z.object({
      type: text('A 4-letter Myers-Briggs type, for example INTJ.'),
      reasoning: text('2 to 3 sentences explaining why this type fits you based on your reading patterns.'),
    }),
    bigFive: z.object({
      openness: trait.describe('Based on your reading diversity and book content.'),
      conscientiousness: trait.describe('Based on your reading habits and book completion.'),
      extraversion: trait.describe('Based on your genre preferences, for example introspective or social themes.'),
      agreeableness: trait.describe('Based on book themes and values you gravitate toward.'),
      neuroticism: trait.describe('Based on your book content choices.'),
    }),
  }),
  detailedAnalysis: z.array(z.object({
    title: text('Section title.'),
    conclusion: text('Your main conclusion.'),
    evidence: list(z.string().min(1), 'Evidence that names specific books from the library.'),
    confidence,
  })).min(1).describe('5 sections, titled: Age and Life Stage, Professional & Career, Values & Worldview, Personality Traits, Lifestyle & Interests.'),
});

export const insights = z.object({
  literaryPortrait: text('2 to 3 sentences about your reading identity: what kind of reader are you at your core?'),
  dominantThemes: text('2 to 3 sentences about recurring themes: what topics keep drawing you back?'),
  readingJourney: text('2 to 3 sentences about how your reading has evolved over time.'),
  readerArchetype: text('2 to 3 sentences about your reader archetype (escapist, knowledge-seeker, explorer, and so on).'),
  intellectualProfile: text('2 to 3 sentences about your cognitive reading preferences.'),
  hiddenPatterns: text('2 to 3 sentences about surprising patterns that reveal something interesting about you.'),
  growthAreas: text('2 to 3 sentences about genres or authors that could expand your horizons.'),
});

/** The schema Gemini fills for each analysis section. */
export const SECTION_SCHEMAS = { roast, picks, profile, insights } as const;

// ---------- Year summary ----------

export const yearSummary = z.object({
  headline: text('A compelling 5 to 8 word title capturing the essence of this reading year.'),
  overview: text('2 to 3 sentences on the overall character of this reading year.'),
  keyThemes: z.array(z.object({
    theme: text('Theme name, for example Finding Home or The Nature of Memory.'),
    insight: text('2 to 3 sentences on how this theme appeared across books and what it might mean.'),
    books: list(z.string().min(1), 'Titles from this year that show the theme.'),
  })).min(1).describe('3 to 4 themes that truly stand out.'),
  emotionalJourney: text('2 to 3 sentences about the emotional landscape of this reading year.'),
  intellectualPursuits: text('2 to 3 sentences about the ideas or questions you seemed to be pursuing.'),
  surprisingConnection: z.object({
    connection: text('An unexpected link between 2 to 3 books that seem very different.'),
    books: list(z.string().min(1), 'The titles involved.'),
    insight: text('Why this connection is interesting or meaningful.'),
  }),
  readerPortrait: text('2 to 3 sentences on who you were as a reader this year: mindset, curiosities and emotional needs, not demographics.'),
  lookingAhead: text('1 to 2 sentences suggesting what kinds of books might resonate next.'),
});

// ---------- Prompt-based recommendations ----------

export const requestRecommendation = recommendation.extend({
  whyThisBook: text('1 to 2 sentences on how this book matches the request.'),
  connectionToReading: text('1 to 2 sentences connecting it to your reading history, naming specific books.'),
  whatToExpect: text('Brief description of the book, its vibe and content.'),
});

export const promptRecommendations = z.object({
  recommendations: z.array(requestRecommendation).min(1),
});

// ---------- Stored shape ----------

export const storedRecommendation = recommendation.extend({
  coverUrl: z.string().optional(),
});

export const fullAnalysis = z.object({
  roast: roast.optional(),
  recommendations: z.object({
    recommendations: z.array(storedRecommendation),
    genreExpansion: z.string(),
  }).optional(),
  profile: profile.optional(),
  insights: insights.optional(),
  generatedAt: z.string().optional(),
});

// ---------- Types ----------

export type Level = z.infer<typeof level>;
export type Confidence = z.infer<typeof confidence>;
export type RoastAnalysis = z.infer<typeof roast>;
export type BookRecommendation = z.infer<typeof storedRecommendation>;
export type PicksAnalysis = z.infer<typeof picks>;
export type ProfileAnalysis = z.infer<typeof profile>;
export type InsightsAnalysis = z.infer<typeof insights>;
export type YearSummaryData = z.infer<typeof yearSummary>;
export type YearSummaryTheme = YearSummaryData['keyThemes'][number];
export type PromptRecommendations = z.infer<typeof promptRecommendations>;
export type RecommendationsAnalysis = NonNullable<z.infer<typeof fullAnalysis>['recommendations']>;
export type FullAnalysis = z.infer<typeof fullAnalysis>;

/** One request and one page each. */
export const ANALYSIS_SECTIONS = ['roast', 'picks', 'profile', 'insights'] as const;
export type AnalysisSection = typeof ANALYSIS_SECTIONS[number];

export function isAnalysisSection(value: unknown): value is AnalysisSection {
  return typeof value === 'string' && (ANALYSIS_SECTIONS as readonly string[]).includes(value);
}

/** What each section returns once the route is done with it. */
export interface SectionData {
  roast: RoastAnalysis;
  picks: RecommendationsAnalysis;
  profile: ProfileAnalysis;
  insights: InsightsAnalysis;
}

/** Returned by routes when the library was trimmed to fit the caps. */
export interface LibraryMeta {
  readUsed: number;
  readTotal: number;
  toReadUsed: number;
  toReadTotal: number;
  reviewsDropped: number;
}

export type AnalyzeResponse =
  | { [S in AnalysisSection]: { success: true; section: S; data: SectionData[S]; meta: LibraryMeta } }[AnalysisSection]
  | { success: false; error: string };

export type RecommendResponse =
  | { success: true; recommendations: BookRecommendation[] }
  | { success: false; error: string };

export type YearSummaryResponse =
  | { success: true; summary: YearSummaryData }
  | { success: false; error: string };
