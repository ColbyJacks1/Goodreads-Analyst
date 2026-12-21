import { describe, it, expect } from 'vitest';
import { splitFirstSentence, splitOnDash, numberWord } from '@/lib/text';

describe('splitFirstSentence', () => {
  it('splits at the first sentence end', () => {
    expect(splitFirstSentence("You're a seeker. You read a lot. Truly.")).toEqual(["You're a seeker.", 'You read a lot. Truly.']);
  });
  it('keeps a closing quote with the sentence', () => {
    expect(splitFirstSentence('He said "go." Then left.')).toEqual(['He said "go."', 'Then left.']);
  });
  it('returns the whole text when there is one sentence', () => {
    expect(splitFirstSentence('Just one sentence.')).toEqual(['Just one sentence.', '']);
    expect(splitFirstSentence('No period at all')).toEqual(['No period at all', '']);
  });
});

describe('splitOnDash', () => {
  it('splits a name from its description', () => {
    expect(splitOnDash('The Philosophical Adventurer - You want ideas.')).toEqual(['The Philosophical Adventurer', 'You want ideas.']);
  });
  it('keeps text without a dash as the name', () => {
    expect(splitOnDash('The Escapist')).toEqual(['The Escapist', '']);
  });
});

describe('numberWord', () => {
  it('spells small numbers', () => {
    expect(numberWord(5)).toBe('Five');
    expect(numberWord(12)).toBe('12');
  });
});
