import { describe, it, expect } from 'vitest';
import { loadFixtureBooks } from './helpers';
import { toPromptBooks, capLibrary, libraryBlock, yearBooks } from '@/lib/ai/library';
import { buildQuickPrompt, buildDeepPrompt, buildRecommendPrompt, buildYearPrompt, SYSTEM_INSTRUCTION } from '@/lib/ai/prompts';

const books = capLibrary(toPromptBooks(loadFixtureBooks())).books;

describe('prompts', () => {
  it('share one system instruction and start with the same library block', () => {
    const block = libraryBlock(books);
    const prompts = [buildQuickPrompt(books), buildDeepPrompt(books), buildRecommendPrompt(books, 'cozy mystery')];
    for (const p of prompts) {
      expect(p.system).toBe(SYSTEM_INSTRUCTION);
      expect(p.user.startsWith(block)).toBe(true);
    }
  });

  it('keeps $& and {books} in a review verbatim', () => {
    const tricky = [...books, {
      title: 'Tricky', author: 'Someone', shelf: 'read' as const, rating: 4, avgRating: null,
      dateRead: '2024-06-01', dateAdded: null, genres: [], shelves: [], readCount: null, review: 'Cost $& and {books} and $1',
    }];
    const { user } = buildQuickPrompt(tricky);
    expect(user).toContain('"Cost $& and {books} and $1"');
    // Once from the fixture review, once from this one: nothing was substituted
    expect(user.match(/\{books\}/g)).toHaveLength(2);
  });

  it('puts the request last, once', () => {
    const request = 'Something like $& Project Hail Mary {prompt}';
    const { user } = buildRecommendPrompt(books, request);
    expect(user.split(request)).toHaveLength(2);
    expect(user.trimEnd().endsWith(`"""${request}"""`)).toBe(true);
  });

  it('builds the year prompt in date order with months', () => {
    const { user } = buildYearPrompt(yearBooks(books, 2023), 2023);
    expect(user).toContain('BOOKS YOU READ IN 2023 (10 books');
    const jan = user.indexOf('Jan | 1984');
    const dec = user.indexOf('Dec | Pride and Prejudice');
    expect(jan).toBeGreaterThan(0);
    expect(dec).toBeGreaterThan(jan);
    expect(user).not.toContain('The Great Gatsby');
  });
});
