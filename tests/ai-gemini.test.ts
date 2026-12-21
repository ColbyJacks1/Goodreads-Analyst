import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ApiError, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';
import { generateJson, setGeminiClientForTests, thinkingFor, modelList } from '@/lib/ai/gemini';
import { AiError } from '@/lib/ai/errors';
import { stripMarkdown } from '@/lib/ai/wire';
import { yearSummary } from '@/lib/ai/schemas';
import { DEMO_YEAR_SUMMARY } from '@/lib/demo-data';

type Step = { text?: string; finishReason?: string; blockReason?: string } | Error;

function fakeClient(steps: Step[]) {
  const calls: GenerateContentParameters[] = [];
  const client = {
    models: {
      async generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse> {
        calls.push(params);
        const step = steps.shift();
        if (!step) throw new Error('no more steps');
        if (step instanceof Error) throw step;
        return {
          text: step.text,
          candidates: [{ finishReason: step.finishReason ?? 'STOP' }],
          promptFeedback: step.blockReason ? { blockReason: step.blockReason } : undefined,
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
        } as unknown as GenerateContentResponse;
      },
    },
  };
  return { client, calls };
}

const good = JSON.stringify(DEMO_YEAR_SUMMARY);
const run = () => generateJson({ feature: 'year', system: 'sys', user: 'user', schema: yearSummary });

describe('generateJson', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('GOOGLE_GEMINI_API_KEY', 'test-not-a-real-key');
    vi.stubEnv('GEMINI_MODEL', '');
    vi.stubEnv('AI_MOCK', '');
  });
  afterEach(() => {
    setGeminiClientForTests(null);
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('returns parsed data and sends the expected config', async () => {
    const { client, calls } = fakeClient([{ text: good }]);
    setGeminiClientForTests(client);
    await expect(run()).resolves.toEqual(DEMO_YEAR_SUMMARY);
    expect(calls).toHaveLength(1);
    const config = calls[0].config!;
    expect(calls[0].model).toBe('gemini-helium');
    expect(config.responseMimeType).toBe('application/json');
    expect(config.responseJsonSchema).toBeTypeOf('object');
    expect(config.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
    expect(config).not.toHaveProperty('temperature');
    expect(config.systemInstruction).toBe('sys');
  });

  it('retries once on invalid JSON', async () => {
    const { client, calls } = fakeClient([{ text: 'not json' }, { text: good }]);
    setGeminiClientForTests(client);
    await expect(run()).resolves.toEqual(DEMO_YEAR_SUMMARY);
    expect(calls).toHaveLength(2);
    expect(calls[1].model).toBe('gemini-helium');
  });

  it('gives up after two invalid answers', async () => {
    const { client } = fakeClient([{ text: '{}' }, { text: good, finishReason: 'MAX_TOKENS' }]);
    setGeminiClientForTests(client);
    await expect(run()).rejects.toMatchObject({ kind: 'invalid_output' });
  });

  it('moves to the next model on 429, then maps it to the rate-limit error', async () => {
    const rateLimit = () => new ApiError({ message: 'quota', status: 429 });
    const { client, calls } = fakeClient([rateLimit(), { text: good }]);
    setGeminiClientForTests(client);
    await expect(run()).resolves.toEqual(DEMO_YEAR_SUMMARY);
    expect(calls.map(c => c.model)).toEqual(['gemini-helium', 'gemini-3.5-flash-lite']);
    expect(calls[1].config!.thinkingConfig).toBeUndefined();

    const second = fakeClient([rateLimit(), rateLimit()]);
    setGeminiClientForTests(second.client);
    const error = await run().catch(e => e);
    expect(error).toBeInstanceOf(AiError);
    expect(error.kind).toBe('rate_limited');
    expect(error.status).toBe(429);
  });

  it('retries a 503 once, then moves on, with at most 3 calls', async () => {
    const busy = () => new ApiError({ message: 'busy', status: 503 });
    const { client, calls } = fakeClient([busy(), busy(), busy(), { text: good }]);
    setGeminiClientForTests(client);
    await expect(run()).rejects.toMatchObject({ kind: 'overloaded' });
    expect(calls.map(c => c.model)).toEqual(['gemini-helium', 'gemini-helium', 'gemini-3.5-flash-lite']);
  });

  it('maps 402, 400 and blocked answers', async () => {
    setGeminiClientForTests(fakeClient([new ApiError({ message: 'pay', status: 402 })]).client);
    await expect(run()).rejects.toMatchObject({ kind: 'billing' });
    setGeminiClientForTests(fakeClient([new ApiError({ message: 'bad schema', status: 400 })]).client);
    await expect(run()).rejects.toMatchObject({ kind: 'unknown' });
    setGeminiClientForTests(fakeClient([{ blockReason: 'SAFETY' }]).client);
    await expect(run()).rejects.toMatchObject({ kind: 'blocked' });
    setGeminiClientForTests(fakeClient([{ text: '', finishReason: 'SAFETY' }]).client);
    await expect(run()).rejects.toMatchObject({ kind: 'blocked' });
  });

  it('strips markdown from every string', async () => {
    const withMarkdown = {
      ...DEMO_YEAR_SUMMARY,
      headline: '**The Year** of *Big* Ideas',
      overview: '## Overview\nYou read snake_case_books and The *Overstory*.',
    };
    setGeminiClientForTests(fakeClient([{ text: JSON.stringify(withMarkdown) }]).client);
    const result = await run();
    expect(result.headline).toBe('The Year of Big Ideas');
    expect(result.overview).toBe('Overview\nYou read snake_case_books and The Overstory.');
  });

  it('throws a config error without a key', async () => {
    vi.stubEnv('GOOGLE_GEMINI_API_KEY', '');
    await expect(run()).rejects.toMatchObject({ kind: 'config', status: 503 });
  });

  it('reads GEMINI_MODEL as a list', () => {
    vi.stubEnv('GEMINI_MODEL', 'a-model, gemini-3.5-flash-lite ,');
    expect(modelList()).toEqual(['a-model', 'gemini-3.5-flash-lite']);
    expect(thinkingFor('gemini-3.5-flash-lite')).toBeUndefined();
    expect(thinkingFor('gemini-helium')).toEqual({ thinkingLevel: 'LOW' });
  });
});

describe('stripMarkdown', () => {
  it('walks nested objects and keeps series numbers and underscores', () => {
    expect(stripMarkdown({ a: ['**x**', { b: '# Title' }], c: 'Book #1 my_var', d: 3 })).toEqual({
      a: ['x', { b: 'Title' }], c: 'Book #1 my_var', d: 3,
    });
  });
});
