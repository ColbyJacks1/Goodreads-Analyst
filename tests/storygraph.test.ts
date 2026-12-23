import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { detectSource, parseLibraryCsvString } from '@/lib/library-csv';
import { parseDatesRead } from '@/lib/storygraph';
import { formatLibrary, toPromptBooks, validateBooks, yearBlock } from '@/lib/ai/library';
import { calculateStats } from '@/lib/stats';
import { loadFixtureBooks } from './helpers';

const csv = readFileSync(path.join(__dirname, 'fixtures', 'storygraph-sample.csv'), 'utf-8');
const result = parseLibraryCsvString(csv);
const book = (title: string) => result.books.find(b => b.title === title)!;

describe('library-csv', () => {
  it('tells the two exports apart and rejects other files', () => {
    expect(result.source).toBe('storygraph');
    expect(detectSource(['Title', 'Author', 'Exclusive Shelf'])).toBe('goodreads');
    const other = parseLibraryCsvString('Name,Price\nLamp,20\n');
    expect(other).toMatchObject({ success: false, source: null, books: [] });
    expect(other.errors[0]).toContain('Goodreads or StoryGraph');
  });

  it('says so when an export has no books', () => {
    const empty = parseLibraryCsvString(csv.split('\n')[0] + '\n');
    expect(empty.success).toBe(false);
    expect(empty.errors[0]).toBe('No books found in this file.');
  });

  it('reads files saved with semicolons and a byte order mark', () => {
    const semi = parseLibraryCsvString('\uFEFFTitle;Authors;Read Status;Star Rating\nDune;Frank Herbert;read;4.5\n');
    expect(semi.books[0]).toMatchObject({ title: 'Dune', myRating: 4.5, source: 'storygraph' });
  });
});

describe('storygraph', () => {
  it('maps shelves and skips books with no reading status', () => {
    expect(result.books).toHaveLength(7);
    expect(result.skippedRows).toBe(1);
    expect(book('The Vegetarian')).toMatchObject({ exclusiveShelf: 'read', shelves: ['dnf'], dateRead: null });
    expect(book('Middlemarch')).toMatchObject({ exclusiveShelf: 'currently-reading', shelves: ['dnf-maybe', 'paused'], dateStarted: '2024-08-02' });
    expect(book('Infinite Jest').exclusiveShelf).toBe('to-read');
  });

  it('keeps part-star ratings, tags, rereads and the first author', () => {
    expect(book('Piranesi')).toMatchObject({ myRating: 4.25, readCount: 2, shelves: ['comfort', 'favorites'] });
    expect(book('Good Omens')).toMatchObject({ author: 'Terry Pratchett', isbn: '0060853980', isbn13: null, myRating: 3.5 });
    expect(book('A Kindle Book')).toMatchObject({ isbn: null, isbn13: null, myRating: null });
  });

  it('takes the start date from the read that finished last', () => {
    expect(book('Piranesi')).toMatchObject({ dateStarted: '2024-03-01', dateRead: '2024-03-20' });
    expect(book('Good Omens')).toMatchObject({ dateStarted: null, dateRead: '2022-07-09' });
    expect(book('Dune')).toMatchObject({ dateStarted: '2024-09-03', dateRead: null });
  });

  it('reads every shape of "Dates Read"', () => {
    expect(parseDatesRead('2024/01/02-2024/02/03, 2024/05/06, -2024/07/08, junk')).toEqual([
      { start: '2024-01-02', end: '2024-02-03' },
      { start: null, end: '2024-05-06' },
      { start: null, end: '2024-07-08' },
    ]);
    expect(parseDatesRead('')).toEqual([]);
  });

  it('gives the AI clean books and never mentions a Goodreads average', () => {
    const prompt = validateBooks(toPromptBooks(result.books));
    expect(prompt).toHaveLength(7);
    const text = formatLibrary(prompt);
    expect(text).toContain('4.25/5');
    expect(text).toContain('"Quiet, and "strange"."');
    expect(text + yearBlock(prompt.filter(b => b.dateRead), 2024)).not.toContain('Goodreads');
    expect(formatLibrary(validateBooks(toPromptBooks(loadFixtureBooks())))).toContain('Goodreads average rating');
  });

  it('works in the stats without page counts', () => {
    const stats = calculateStats(result.books);
    expect(stats).toMatchObject({ totalPages: 0, averagePages: 0, booksRead: 4 });
    expect(stats.readingPace.booksWithPaceData).toBeGreaterThan(0);
  });
});
