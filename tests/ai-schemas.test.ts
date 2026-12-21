import { describe, it, expect } from 'vitest';
import {
  fullAnalysis, yearSummary, promptRecommendations, roast, picks, profile, insights,
} from '@/lib/ai/schemas';
import { toWireSchema, schemaKeywords, SUPPORTED_SCHEMA_KEYWORDS } from '@/lib/ai/wire';
import { DEMO_ANALYSIS, DEMO_YEAR_SUMMARY, DEMO_PROMPT_RECOMMENDATIONS } from '@/lib/demo-data';

describe('schemas', () => {
  it('accept the demo data (keeps demo mode working)', () => {
    expect(() => fullAnalysis.parse(DEMO_ANALYSIS)).not.toThrow();
    expect(() => yearSummary.parse(DEMO_YEAR_SUMMARY)).not.toThrow();
    expect(() => promptRecommendations.parse({ recommendations: DEMO_PROMPT_RECOMMENDATIONS })).not.toThrow();
  });

  it('keep every profile guess, including politics and family status', () => {
    expect(Object.keys(profile.shape.demographics.shape)).toContain('familyStatus');
    expect(Object.keys(profile.shape.mindset.shape)).toContain('politicsValues');
  });

  it('reject empty strings and empty arrays', () => {
    const bad = { ...DEMO_ANALYSIS.roast!, roastBullets: [] };
    expect(roast.safeParse(bad).success).toBe(false);
    expect(roast.safeParse({ ...DEMO_ANALYSIS.roast!, readerSummary: '' }).success).toBe(false);
  });

  const wire = {
    roast: toWireSchema(roast),
    picks: toWireSchema(picks),
    profile: toWireSchema(profile),
    insights: toWireSchema(insights),
    yearSummary: toWireSchema(yearSummary),
    promptRecommendations: toWireSchema(promptRecommendations),
  };

  it('generate object schemas with the expected required keys', () => {
    expect(wire.roast).toMatchObject({ type: 'object', required: ['readerSummary', 'roastBullets', 'habitsExposed', 'predictions'] });
    expect(wire.picks).toMatchObject({ type: 'object', required: ['recommendations', 'genreExpansion'] });
    expect(wire.profile).toMatchObject({ type: 'object', required: ['demographics', 'mindset', 'personality', 'detailedAnalysis'] });
    expect((wire.insights as { required: string[] }).required).toContain('readerArchetype');
    expect((wire.yearSummary as { required: string[] }).required).toEqual([
      'headline', 'overview', 'keyThemes', 'emotionalJourney', 'intellectualPursuits',
      'surprisingConnection', 'readerPortrait', 'lookingAhead',
    ]);
    expect(wire.promptRecommendations).toMatchObject({ type: 'object', required: ['recommendations'] });
    for (const schema of Object.values(wire)) expect(schema).not.toHaveProperty('$schema');
  });

  it('only use keywords Gemini supports', () => {
    for (const [name, schema] of Object.entries(wire)) {
      const unsupported = [...schemaKeywords(schema)].filter(k => !SUPPORTED_SCHEMA_KEYWORDS.has(k));
      expect(unsupported, name).toEqual([]);
    }
  });

  it('stay small enough for Gemini', () => {
    for (const schema of Object.values(wire)) {
      expect(JSON.stringify(schema).length).toBeLessThan(20_000);
    }
  });
});
