// Runs the real AI features on a library and saves what comes back, for
// prompt tuning. Uses the same code the API routes use.
//
//   npm run eval -- --feature deep --library mine
//
// Flags:
//   --feature quick|deep|recommend|year|all   (default quick)
//   --library demo|fixture|mine|all           (default mine)
//   --request "..."                           for recommend (default "Something funny")
//   --year 2024                               for year (default: latest year with books)
//   --label "short note"                      added to the run folder name
//
// Needs GOOGLE_GEMINI_API_KEY in .env.local (a dev project key), or AI_MOCK=1.
// Results go to evals/runs/<date-time>-<label>/, which is git-ignored.

import fs from 'node:fs';
import path from 'node:path';
import { parseGoodreadsCsvString } from '../lib/csv-parser';
import { DEMO_BOOKS } from '../lib/demo-data';
import { toPromptBooks, capLibrary, validateBooks, yearBooks } from '../lib/ai/library';
import { buildQuickPrompt, buildDeepPrompt, buildRecommendPrompt, buildYearPrompt, type Prompt } from '../lib/ai/prompts';
import { generateJson, modelList, type Feature } from '../lib/ai/gemini';
import { groundRecommendations } from '../lib/ai/grounding';
import { quickAnalysis, deepAnalysis, promptRecommendations, yearSummary } from '../lib/ai/schemas';
import { readYear } from '../lib/dates';
import type { Book } from '../lib/types';

const ROOT = path.resolve(__dirname, '..');
const FEATURES: Feature[] = ['quick', 'deep', 'recommend', 'year'];
const LIBRARIES = ['demo', 'fixture', 'mine'] as const;
type Library = typeof LIBRARIES[number];

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function pick<T extends string>(value: string | undefined, all: readonly T[], fallback: T): T[] {
  const v = value ?? fallback;
  if (v === 'all') return [...all];
  if (!all.includes(v as T)) throw new Error(`Unknown value "${v}". Use one of: ${all.join(', ')}, all`);
  return [v as T];
}

function loadLibrary(name: Library): Book[] | null {
  if (name === 'demo') return DEMO_BOOKS;
  const file = name === 'fixture'
    ? path.join(ROOT, 'tests/fixtures/goodreads-sample.csv')
    : path.join(ROOT, 'evals/libraries/mine.csv');
  if (!fs.existsSync(file)) return null;
  return parseGoodreadsCsvString(fs.readFileSync(file, 'utf8')).books;
}

/** Collect the one-line JSON logs that generateJson and grounding print. */
async function withLogs<T>(fn: () => Promise<T>): Promise<{ result: T; logs: unknown[] }> {
  const logs: unknown[] = [];
  const original = console.log;
  console.log = (...args: unknown[]) => {
    if (typeof args[0] === 'string' && args[0].startsWith('{')) {
      try { logs.push(JSON.parse(args[0])); return; } catch { /* not ours */ }
    }
    original(...args);
  };
  try {
    return { result: await fn(), logs };
  } finally {
    console.log = original;
  }
}

async function runFeature(feature: Feature, books: Book[]) {
  const raw = toPromptBooks(books);
  const { books: capped, meta } = capLibrary(raw);
  let prompt: Prompt;
  let run: () => Promise<unknown>;

  switch (feature) {
    case 'quick': {
      prompt = buildQuickPrompt(capped);
      run = async () => {
        const data = await generateJson({ feature, ...prompt, schema: quickAnalysis });
        const shown = await groundRecommendations(data.recommendations, validateBooks(raw));
        return { ...data, modelPicks: data.recommendations.map(r => `${r.title} by ${r.author}`), recommendations: shown };
      };
      break;
    }
    case 'deep':
      prompt = buildDeepPrompt(capped);
      run = () => generateJson({ feature, ...prompt, schema: deepAnalysis });
      break;
    case 'recommend': {
      const request = flag('request') ?? 'Something funny';
      prompt = buildRecommendPrompt(capped, request);
      run = async () => {
        const data = await generateJson({ feature, ...prompt, schema: promptRecommendations });
        const shown = await groundRecommendations(data.recommendations, validateBooks(raw));
        return { request, modelPicks: data.recommendations.map(r => `${r.title} by ${r.author}`), recommendations: shown };
      };
      break;
    }
    case 'year': {
      const years = books.map(b => readYear(b.dateRead)).filter((y): y is number => y !== null);
      const year = Number(flag('year') ?? Math.max(...years));
      // The Year Review page sends only that year's books.
      const sent = toPromptBooks(books.filter(b => readYear(b.dateRead) === year));
      prompt = buildYearPrompt(yearBooks(sent, year), year);
      run = async () => ({ year, ...await generateJson({ feature, ...prompt, schema: yearSummary }) });
      break;
    }
  }

  const started = Date.now();
  const { result, logs } = await withLogs(run);
  return { prompt, meta, ms: Date.now() - started, logs, output: result };
}

async function main() {
  const features = pick(flag('feature'), FEATURES, 'quick');
  const libraries = pick(flag('library'), LIBRARIES, 'mine');
  const mock = process.env.AI_MOCK === '1';
  if (!mock && !process.env.GOOGLE_GEMINI_API_KEY) {
    console.error('No GOOGLE_GEMINI_API_KEY in .env.local. Add a dev project key, or set AI_MOCK=1.');
    process.exit(1);
  }

  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const label = (flag('label') ?? (mock ? 'mock' : 'run')).replace(/[^\w-]+/g, '-');
  const dir = path.join(ROOT, 'evals/runs', `${stamp}-${label}`);
  fs.mkdirSync(dir, { recursive: true });

  console.log(`Models: ${modelList().join(', ')}${mock ? ' (mock mode)' : ''}`);
  console.log(`Requests to Gemini: about ${features.length * libraries.length} (more if one is retried)`);

  for (const library of libraries) {
    const books = loadLibrary(library);
    if (!books) {
      console.log(`Skipping ${library}: no file.`);
      continue;
    }
    for (const feature of features) {
      process.stdout.write(`${feature} on ${library} (${books.length} books)... `);
      try {
        const result = await runFeature(feature, books);
        const file = path.join(dir, `${feature}-${library}.json`);
        fs.writeFileSync(file, JSON.stringify({ feature, library, ...result }, null, 2));
        const calls = result.logs.filter(l => (l as { ai?: string }).ai);
        console.log(`done in ${(result.ms / 1000).toFixed(1)}s, ${JSON.stringify(calls)}`);
      } catch (error) {
        console.log(`failed: ${error instanceof Error ? `${error.name} ${error.message}` : String(error)}`);
      }
    }
  }
  console.log(`Saved to ${path.relative(ROOT, dir)}`);
}

main();
