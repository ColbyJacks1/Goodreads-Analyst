// Gemini client. Server only: nothing that runs in the browser may import this.

import 'server-only';
import { GoogleGenAI, ThinkingLevel, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';
import { z } from 'zod';
import { AiError, type AiErrorKind } from './errors';
import { isMockMode, mockResponse } from './mock';
import { toWireSchema, stripMarkdown } from './wire';

export type Feature = 'roast' | 'picks' | 'profile' | 'insights' | 'recommend' | 'year';

export const DEFAULT_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'];

/** GEMINI_MODEL may be one id or a comma-separated list, tried in order. */
export function modelList(): string[] {
  const raw = process.env.GEMINI_MODEL?.trim();
  if (!raw) return DEFAULT_MODELS;
  const list = raw.split(',').map(s => s.trim()).filter(Boolean);
  return list.length ? list : DEFAULT_MODELS;
}

/**
 * Flash-Lite already defaults to minimal thinking, so send nothing.
 * Everything else, including Helium (which defaults to high), gets low.
 * Do not send minimal to a full Flash model: 3.8 Flash rejects it.
 * Keep this the same for every feature, because changing it resets the prompt cache.
 */
export function thinkingFor(model: string): { thinkingLevel: ThinkingLevel } | undefined {
  if (model.includes('flash-lite')) return undefined;
  return { thinkingLevel: ThinkingLevel.LOW };
}

/** The part of the SDK client this file uses, so tests can pass a fake. */
export interface GeminiLike {
  models: {
    generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse>;
  };
}

let client: GeminiLike | null = null;

function getClient(): GeminiLike {
  if (client) return client;
  const apiKey = process.env.GOOGLE_GEMINI_API_KEY;
  if (!apiKey) throw new AiError('config');
  // Pass the key explicitly: the SDK looks for a different env var by default.
  client = new GoogleGenAI({ apiKey });
  return client;
}

/** For tests only. */
export function setGeminiClientForTests(fake: GeminiLike | null): void {
  client = fake;
}

const MAX_CALLS = 3;
const TIMEOUT_MS = 50_000;
const BLOCKED_FINISH = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION', 'IMAGE_SAFETY']);

type CallOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; kind: 'invalid' };

function readResponse<T>(response: GenerateContentResponse, schema: z.ZodType<T>): CallOutcome<T> {
  if (response.promptFeedback?.blockReason) throw new AiError('blocked');
  const candidate = response.candidates?.[0];
  const finish = candidate?.finishReason ? String(candidate.finishReason) : '';
  if (BLOCKED_FINISH.has(finish)) throw new AiError('blocked');
  if (finish === 'MAX_TOKENS') return { ok: false, kind: 'invalid' };

  const text = response.text;
  if (!text || !text.trim()) return { ok: false, kind: 'invalid' };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, kind: 'invalid' };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) return { ok: false, kind: 'invalid' };
  return { ok: true, data: parsed.data };
}

function errorStatus(error: unknown): number | 'timeout' | 'network' | null {
  if (error && typeof error === 'object') {
    const e = error as { status?: unknown; name?: unknown; message?: unknown };
    if (typeof e.status === 'number') return e.status;
    if (e.name === 'TimeoutError' || e.name === 'AbortError') return 'timeout';
    if (typeof e.message === 'string' && /aborted|timed? ?out/i.test(e.message)) return 'timeout';
    if (e.name === 'TypeError') return 'network';
  }
  return null;
}

function logCall(feature: Feature, model: string, ms: number, response?: GenerateContentResponse, outcome = 'ok') {
  const u = response?.usageMetadata;
  // Never log prompt or response text.
  console.log(JSON.stringify({
    ai: feature,
    model,
    outcome,
    inputTokens: u?.promptTokenCount ?? null,
    cachedInputTokens: u?.cachedContentTokenCount ?? null,
    outputTokens: u?.candidatesTokenCount ?? null,
    thoughtTokens: u?.thoughtsTokenCount ?? null,
    ms,
  }));
}

export async function generateJson<T>(opts: {
  feature: Feature;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  maxOutputTokens?: number;
}): Promise<T> {
  const { feature, system, user, schema, maxOutputTokens = 16_000 } = opts;

  if (isMockMode()) {
    const data = await mockResponse(feature);
    return stripMarkdown(schema.parse(data));
  }

  const ai = getClient();
  const wireSchema = toWireSchema(schema);
  const models = modelList();
  let calls = 0;
  let lastKind: AiErrorKind = 'overloaded';

  for (const model of models) {
    let invalidRetried = false;
    let transientRetried = false;

    while (calls < MAX_CALLS) {
      calls++;
      const started = Date.now();
      let response: GenerateContentResponse;
      try {
        response = await ai.models.generateContent({
          model,
          contents: user,
          config: {
            systemInstruction: system,
            responseMimeType: 'application/json',
            responseJsonSchema: wireSchema,
            maxOutputTokens,
            thinkingConfig: thinkingFor(model),
            abortSignal: AbortSignal.timeout(TIMEOUT_MS),
          },
        });
      } catch (error) {
        const status = errorStatus(error);
        logCall(feature, model, Date.now() - started, undefined, `error ${status ?? 'unknown'}`);
        if (status === 429) {
          lastKind = 'rate_limited';
          break; // next model
        }
        if (status === 500 || status === 503 || status === 'timeout' || status === 'network') {
          lastKind = 'overloaded';
          if (!transientRetried) {
            transientRetried = true;
            continue; // same model once more
          }
          break; // next model
        }
        if (status === 402) throw new AiError('billing');
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[gemini] ${feature} ${model} status=${status ?? 'none'}: ${message.slice(0, 300)}`);
        throw new AiError('unknown');
      }

      const outcome = readResponse(response, schema);
      logCall(feature, model, Date.now() - started, response, outcome.ok ? 'ok' : 'invalid');
      if (outcome.ok) return stripMarkdown(outcome.data);
      if (!invalidRetried) {
        invalidRetried = true;
        lastKind = 'invalid_output';
        continue;
      }
      throw new AiError('invalid_output');
    }
    if (calls >= MAX_CALLS) break;
  }

  throw new AiError(lastKind);
}
