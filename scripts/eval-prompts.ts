// Runs the real AI features on a library and saves what comes back, for
// prompt tuning. Uses the same code the API routes use.
//
//   npm run eval -- --feature profile --library mine
//   npm run eval -- --feature roast --rewrite --note "you leaned on the same books"
//
// Flags:
//   --feature roast|picks|profile|insights|recommend|year|all   (default roast)
//   --library demo|fixture|mine|all           (default mine)
//   --request "..."                           for recommend (default "Something funny")
//   --year 2024                               for year (default: latest year with books)
//   --label "short note"                      added to the run folder name
//   --rewrite                                 for roast, picks, profile and insights: run the
//                                             section, then rewrite it with that first answer
//                                             as history, the way "Try again" does
//   --note "..."                              feedback sent with the rewrite
//   --habits off                              leave the demo reading habits out of roast,
//                                             profile, insights and year
//
// Needs GOOGLE_GEMINI_API_KEY in .env.local (a dev project key), or AI_MOCK=1.
// Results go to evals/runs/<date-time>-<label>/, which is git-ignored.

import fs from 'node:fs';
import path from 'node:path';
import { parseGoodreadsCsvString } from '../lib/csv-parser';
import { DEMO_BOOKS } from '../lib/demo-data';
import { DEMO_SESSIONS } from '../lib/demo-sessions';
import { readingHabits, type PromptHabits } from '../lib/ai/habits';
import { sessionsInYear } from '../lib/sessions';
import { toPromptBooks, capLibrary, validateBooks, yearBooks } from '../lib/ai/library';
import {
  buildRoastPrompt, buildPicksPrompt, buildProfilePrompt, buildInsightsPrompt, buildRecommendPrompt, buildYearPrompt,
  type Prompt,
} from '../lib/ai/prompts';
import { planRewrite, type RewritePlan } from '../lib/ai/rewrite';
import type { ExcludedBook } from '../lib/ai/exclude';
import { generateJson, modelList, type Feature } from '../lib/ai/gemini';
import { groundRecommendations } from '../lib/ai/grounding';
import { MAX_GROUNDED_PICKS } from '../lib/ai/limits';
import {
  roast, picks, profile, insights, promptRecommendations, yearSummary, type AnalysisSection,
} from '../lib/ai/schemas';
import type { PromptBook } from '../lib/ai/library';
import { readYear } from '../lib/dates';
import type { Book, ReadingSession } from '../lib/types';

const ROOT = path.resolve(__dirname, '..');
const FEATURES: Feature[] = ['roast', 'picks', 'profile', 'insights', 'recommend', 'year'];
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

/** Run one analysis section the way the route does. */
async function sectionOnce(
  section: AnalysisSection, books: PromptBook[], raw: PromptBook[], rewrite: RewritePlan | null, exclude: ExcludedBook[],
  habits: PromptHabits | null,
) {
  switch (section) {
    case 'roast': {
      const prompt = buildRoastPrompt(books, rewrite, habits);
      return { prompt, output: await generateJson({ feature: section, ...prompt, schema: roast }) as unknown };
    }
    case 'picks': {
      const prompt = buildPicksPrompt(books, exclude, rewrite);
      const data = await generateJson({ feature: section, ...prompt, schema: picks });
      const shown = await groundRecommendations(data.recommendations, validateBooks(raw), { exclude, want: MAX_GROUNDED_PICKS });
      return { prompt, output: { ...data, modelPicks: data.recommendations.map(r => `${r.title} by ${r.author}`), recommendations: shown } as unknown };
    }
    case 'profile': {
      const prompt = buildProfilePrompt(books, rewrite, habits);
      return { prompt, output: await generateJson({ feature: section, ...prompt, schema: profile }) as unknown };
    }
    case 'insights': {
      const prompt = buildInsightsPrompt(books, rewrite, habits);
      return { prompt, output: await generateJson({ feature: section, ...prompt, schema: insights }) as unknown };
    }
  }
}

/** A section, and with --rewrite a second pass that gets the first as history. */
async function runSection(section: AnalysisSection, books: PromptBook[], raw: PromptBook[], meta: unknown, habits: PromptHabits | null) {
  const started = Date.now();
  const { result, logs } = await withLogs(async () => {
    const first = await sectionOnce(section, books, raw, null, [], habits);
    if (!process.argv.includes('--rewrite')) return { first, second: null };
    const plan = planRewrite(section, { previous: first.output, note: flag('note') }, books)!;
    const lastPicks = section === 'picks'
      ? ((first.output as { recommendations: ExcludedBook[] }).recommendations).map(({ title, author }) => ({ title, author }))
      : [];
    const second = await sectionOnce(section, books, raw, plan, lastPicks, habits);
    return { first, rewritePlan: plan, second };
  });
  const prompt = (result.second ?? result.first).prompt;
  return { prompt, meta, habits, ms: Date.now() - started, logs, output: result };
}

async function runFeature(feature: Feature, books: Book[], sessions: ReadingSession[]) {
  const raw = toPromptBooks(books);
  let habits = readingHabits(sessions, books);
  const { books: capped, meta } = capLibrary(raw);
  let prompt: Prompt;
  let run: () => Promise<unknown>;

  switch (feature) {
    case 'roast':
    case 'picks':
    case 'profile':
    case 'insights':
      return runSection(feature, capped, raw, meta, habits);
    case 'recommend': {
      habits = null; // Mood picks do not use the habits.
      const request = flag('request') ?? 'Something funny';
      prompt = buildRecommendPrompt(capped, request);
      run = async () => {
        const data = await generateJson({ feature, ...prompt, schema: promptRecommendations });
        const shown = await groundRecommendations(data.recommendations, validateBooks(raw), { want: MAX_GROUNDED_PICKS });
        return { request, modelPicks: data.recommendations.map(r => `${r.title} by ${r.author}`), recommendations: shown };
      };
      break;
    }
    case 'year': {
      const years = books.map(b => readYear(b.dateRead)).filter((y): y is number => y !== null);
      const year = Number(flag('year') ?? Math.max(...years));
      // The Year Review page sends only that year's books.
      const sent = toPromptBooks(books.filter(b => readYear(b.dateRead) === year));
      // Like the page: only that year's sessions.
      habits = readingHabits(sessionsInYear(sessions, year), books);
      prompt = buildYearPrompt(yearBooks(sent, year), year, habits);
      run = async () => ({ year, ...await generateJson({ feature, ...prompt, schema: yearSummary }) });
      break;
    }
  }

  const started = Date.now();
  const { result, logs } = await withLogs(run);
  return { prompt, meta, habits, ms: Date.now() - started, logs, output: result };
}

async function main() {
  const features = pick(flag('feature'), FEATURES, 'roast');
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
    // The demo library has made-up reading sessions, like a Readwise import.
    const sessions = library === 'demo' && flag('habits') !== 'off' ? DEMO_SESSIONS : [];
    for (const feature of features) {
      process.stdout.write(`${feature} on ${library} (${books.length} books)... `);
      try {
        const result = await runFeature(feature, books, sessions);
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
