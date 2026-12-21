import { describe, it, expect } from 'vitest';
import { recentReads, yearCoverBooks, pickRoastLine, MAX_STICKER_CHARS } from '@/lib/share-picks';
import type { Book } from '@/lib/types';

function book(id: string, dateRead: string | null, extra: Partial<Book> = {}): Book {
  return {
    id, bookId: id, title: `Book ${id}`, author: 'A', isbn: null, isbn13: null,
    myRating: null, averageRating: null, pages: null, yearPublished: null,
    originalPublicationYear: null, dateRead, dateAdded: null, exclusiveShelf: 'read',
    myReview: null, genres: [], ...extra,
  };
}

describe('recentReads', () => {
  it('puts the newest read first and skips other shelves', () => {
    const books = [
      book('a', '2023-05-01'),
      book('b', '2024-01-02'),
      book('c', null),
      book('d', '2024-03-09', { exclusiveShelf: 'to-read' }),
      book('e', '2023-12-31'),
    ];
    expect(recentReads(books, 3).map(b => b.id)).toEqual(['b', 'e', 'a']);
  });
});

describe('yearCoverBooks', () => {
  it('keeps one year, highest rated first, then newest', () => {
    const books = [
      book('a', '2024-01-01', { myRating: 3 }),
      book('b', '2024-06-01', { myRating: 5 }),
      book('c', '2024-02-01', { myRating: 5 }),
      book('d', '2023-06-01', { myRating: 5 }),
    ];
    expect(yearCoverBooks(books, 2024).map(b => b.id)).toEqual(['b', 'c', 'a']);
  });
});

describe('pickRoastLine', () => {
  it('takes the first bullet that fits', () => {
    const long = 'x'.repeat(MAX_STICKER_CHARS + 1);
    expect(pickRoastLine([long, ' Short one. ', 'Another.'])).toBe('Short one.');
  });
  it('is null when none fit', () => {
    expect(pickRoastLine(['x'.repeat(MAX_STICKER_CHARS + 1)])).toBeNull();
    expect(pickRoastLine([])).toBeNull();
  });
});
