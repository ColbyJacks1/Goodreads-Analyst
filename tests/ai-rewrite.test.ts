import { describe, it, expect } from 'vitest';
import { loadFixtureBooks } from './helpers';
import { toPromptBooks, capLibrary, libraryBlock } from '@/lib/ai/library';
import { citedBooks, pickEvidence, planRewrite, readNote, rewriteBlock, shortTitle, stringLeaves } from '@/lib/ai/rewrite';
import { buildRoastPrompt, buildPicksPrompt, buildProfilePrompt } from '@/lib/ai/prompts';
import { MAX_NOTE_CHARS, REWRITE_EVIDENCE_BOOKS } from '@/lib/ai/limits';
import { DEMO_ANALYSIS } from '@/lib/demo-data';

const books = capLibrary(toPromptBooks(loadFixtureBooks())).books;

/** A fixed sequence, so evidence picks are repeatable. */
function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const roast = {
  ...DEMO_ANALYSIS.roast!,
  readerSummary: 'You read Project Hail Mary twice and still cried at The Martian. Dune sits there judging you.',
  roastBullets: ['Piranesi is your whole personality.', 'You gave 1984 five stars and The Alchemist two.'],
};

describe('rewrite helpers', () => {
  it('shortens titles to what people actually write', () => {
    expect(shortTitle('The Name of the Wind (The Kingkiller Chronicle, #1)')).toBe('The Name of the Wind');
    expect(shortTitle('Sapiens: A Brief History of Humankind')).toBe('Sapiens');
    expect(shortTitle('Circe')).toBe('Circe');
  });

  it('finds the library books a text names, as whole words only', () => {
    const titles = citedBooks(books, 'Dune and Piranesi, but not Educatedness. The Name of the Wind too.').map(b => b.title).sort();
    expect(titles).toEqual(['Dune (Dune, #1)', 'Piranesi', 'The Name of the Wind (The Kingkiller Chronicle, #1)']);
    expect(citedBooks(books, 'Back in 1984').map(b => b.title)).toEqual(['1984']);
    expect(citedBooks(books, '')).toEqual([]);
  });

  it('lists the most mentioned books first', () => {
    const titles = citedBooks(books, 'Piranesi once. Dune, Dune and more Dune.').map(b => b.title);
    expect(titles).toEqual(['Dune (Dune, #1)', 'Piranesi']);
  });

  it('still finds enough evidence when the last version named almost every book', () => {
    const small = books.filter(b => b.shelf !== 'to-read').slice(0, 20);
    const named = small.map(b => shortTitle(b.title)).join('. ');
    const profile = DEMO_ANALYSIS.profile!;
    const previous = { ...profile, demographics: { ...profile.demographics, ageLifeStage: named } };
    const plan = planRewrite('profile', { previous }, small, seeded())!;
    expect(plan.cited).toHaveLength(10);
    expect(plan.evidence).toHaveLength(Math.min(REWRITE_EVIDENCE_BOOKS, small.length - plan.cited.length));
    expect(plan.evidence.some(e => plan.cited.includes(e))).toBe(false);
  });

  it('picks evidence books the last version did not use, never from to-read', () => {
    const avoid = citedBooks(books, stringLeaves(roast).join('\n'));
    const picked = pickEvidence(books, avoid, REWRITE_EVIDENCE_BOOKS, seeded());
    expect(picked).toHaveLength(REWRITE_EVIDENCE_BOOKS);
    expect(new Set(picked).size).toBe(picked.length);
    for (const book of picked) {
      expect(avoid).not.toContain(book);
      expect(book.shelf).not.toBe('to-read');
    }
    expect(pickEvidence(books, avoid, REWRITE_EVIDENCE_BOOKS, seeded())).toEqual(picked);
    expect(pickEvidence(books, avoid, REWRITE_EVIDENCE_BOOKS, seeded(7))).not.toEqual(picked);
  });

  it('reads the note: trims, cleans, caps, and drops empty ones', () => {
    expect(readNote('  too   mean\nabout Dune ')).toBe('too mean about Dune');
    expect(readNote('   ')).toBeNull();
    expect(readNote(42)).toBeNull();
    expect(readNote('x'.repeat(MAX_NOTE_CHARS + 50))).toHaveLength(MAX_NOTE_CHARS);
  });

  it('plans a rewrite from the last version and note', () => {
    const plan = planRewrite('roast', { previous: roast, note: 'You keep leaning on Dune.' }, books, seeded())!;
    expect(plan.previous).toContain('Piranesi is your whole personality.');
    expect(plan.cited).toEqual(expect.arrayContaining(['Project Hail Mary by Andy Weir', 'Piranesi by Susanna Clarke', 'Dune (Dune, #1) by Frank Herbert']));
    expect(plan.evidence.some(e => plan.cited.includes(e))).toBe(false);
    expect(plan.note).toBe('You keep leaning on Dune.');
  });

  it('is not a rewrite without the field, and survives a bad last version', () => {
    expect(planRewrite('roast', undefined, books)).toBeNull();
    expect(planRewrite('roast', 'nope', books)).toBeNull();
    const plan = planRewrite('profile', { previous: { junk: true }, note: 'I am 25.' }, books, seeded())!;
    expect(plan.previous).toBe('');
    expect(plan.cited).toEqual([]);
    expect(plan.evidence).toHaveLength(REWRITE_EVIDENCE_BOOKS);
    expect(rewriteBlock('profile', plan)).not.toContain('YOUR LAST VERSION');
  });

  it('turns the last picks into one line each', () => {
    const plan = planRewrite('picks', { previous: DEMO_ANALYSIS.recommendations, note: null }, books, seeded())!;
    const first = DEMO_ANALYSIS.recommendations!.recommendations[0];
    expect(plan.previous.split('\n')[0].startsWith(`${first.title} by ${first.author}: `)).toBe(true);
    expect(plan.note).toBeNull();
  });
});

describe('rewrite prompts', () => {
  const plan = planRewrite('roast', { previous: roast, note: 'Go easier on $& my {books}' }, books, seeded())!;

  it('keep the library block first, so the cache still matches', () => {
    for (const p of [buildRoastPrompt(books, plan), buildPicksPrompt(books, [], plan), buildProfilePrompt(books, plan)]) {
      expect(p.user.startsWith(libraryBlock(books))).toBe(true);
    }
  });

  it('put the last version and then the note at the end, verbatim', () => {
    const { user } = buildRoastPrompt(books, plan);
    const task = user.indexOf('ROAST TONE GUIDELINES');
    const rewrite = user.indexOf('THIS IS A REWRITE');
    const last = user.indexOf('YOUR LAST VERSION');
    const note = user.indexOf('THE USER\'S FEEDBACK');
    expect(task).toBeGreaterThan(0);
    expect(rewrite).toBeGreaterThan(task);
    expect(last).toBeGreaterThan(rewrite);
    expect(note).toBeGreaterThan(last);
    expect(user).toContain('"""Go easier on $& my {books}"""');
    expect(user).toContain('Mention at most 2 of them this time.');
    expect(user).toContain('Do not reuse its bullets');
  });

  it('say nothing about rewrites on a first run', () => {
    expect(buildRoastPrompt(books).user).not.toContain('REWRITE');
    expect(buildRoastPrompt(books).user).toBe(buildRoastPrompt(books, null).user);
  });

  it('ask the profile to keep good guesses rather than change for the sake of it', () => {
    const profilePlan = planRewrite('profile', { previous: DEMO_ANALYSIS.profile, note: null }, books, seeded())!;
    const { user } = buildProfilePrompt(books, profilePlan);
    expect(user).toContain('Keep a guess if you still think it is right');
    expect(user).not.toContain('THE USER\'S FEEDBACK');
  });
});
