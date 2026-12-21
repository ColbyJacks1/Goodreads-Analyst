import { describe, it, expect } from 'vitest';
import { loadFixtureBooks } from './helpers';

describe('csv-parser', () => {
  const books = loadFixtureBooks();

  it('parses every row of the fixture', () => {
    expect(books).toHaveLength(40);
    expect(books.filter(b => b.exclusiveShelf === 'read')).toHaveLength(30);
    expect(books.filter(b => b.exclusiveShelf === 'to-read')).toHaveLength(9);
    expect(books.filter(b => b.exclusiveShelf === 'currently-reading')).toHaveLength(1);
  });

  it('cleans ISBNs written as ="..."', () => {
    const gatsby = books.find(b => b.title === 'The Great Gatsby')!;
    expect(gatsby.isbn).toBe('0743273565');
    expect(gatsby.isbn13).toBe('9780743273565');
    const zine = books.find(b => b.title === 'A Local Zine Without ISBN')!;
    expect(zine.isbn).toBeNull();
    expect(zine.isbn13).toBeNull();
  });

  it('normalizes dates to YYYY-MM-DD', () => {
    const gatsby = books.find(b => b.title === 'The Great Gatsby')!;
    expect(gatsby.dateRead).toBe('2024-01-01');
    expect(gatsby.dateAdded).toBe('2023-12-20');
    const toRead = books.find(b => b.title === 'Infinite Jest')!;
    expect(toRead.dateRead).toBeNull();
  });

  it('turns rating 0 into null', () => {
    expect(books.find(b => b.title === 'Klara and the Sun')!.myRating).toBeNull();
    expect(books.find(b => b.title === 'The Great Gatsby')!.myRating).toBe(5);
  });

  it('keeps the series suffix and tricky review text', () => {
    expect(books.some(b => b.title === 'The Name of the Wind (The Kingkiller Chronicle, #1)')).toBe(true);
    const phm = books.find(b => b.title === 'Project Hail Mary')!;
    expect(phm.myReview).toContain('$&');
    expect(phm.myReview).toContain('"worth it"');
  });
});
