import { describe, it, expect, vi } from 'vitest';
import { genreForSubject, mapSubjectsToGenres } from '@/lib/genres';
import { lookupBooks, pickDoc, countUnchecked, ISBN_BATCH_SIZE, MAX_TITLE_LOOKUPS } from '@/lib/open-library';
import { getCoverUrl } from '@/lib/covers';
import type { Book } from '@/lib/types';

function book(id: string, extra: Partial<Book> = {}): Book {
  return {
    id, bookId: id, title: `Book ${id}`, author: `Author ${id}`,
    isbn: null, isbn13: null, myRating: null, averageRating: null, publisher: null,
    pages: null, yearPublished: null, originalPublicationYear: null,
    dateRead: null, dateAdded: null, bookshelves: null, exclusiveShelf: 'read',
    myReview: null, genres: [],
    ...extra,
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const noSleep = { sleep: async () => {}, now: () => 0 };

describe('genre mapping', () => {
  it('does not match parts of words', () => {
    expect(genreForSubject('Nineteenth century')).toBeNull();
    expect(genreForSubject('Martial arts')).toBeNull();
    expect(genreForSubject('Software')).toBeNull();
    expect(genreForSubject('Maya')).toBeNull();
  });

  it('prefers the longer, more specific key', () => {
    expect(genreForSubject('Science fiction')).toBe('science_fiction');
    expect(genreForSubject('Fiction, science fiction, general')).toBe('science_fiction');
    expect(genreForSubject('Historical fiction')).toBe('historical_fiction');
    expect(genreForSubject('Fiction, historical, general')).toBe('historical_fiction');
    expect(genreForSubject('Political science')).toBe('politics');
    expect(genreForSubject('Self-help techniques')).toBe('self_help');
  });

  it('scores subjects and picks the dominant genres', () => {
    const subjects = [
      'Fiction', 'Fantasy', 'Fantasy fiction', 'Magic', 'Epic fantasy',
      'Romance', 'Nineteenth century', 'Adventure stories', 'Adventure', 'Thrillers',
    ];
    expect(mapSubjectsToGenres(subjects)).toEqual(['fantasy', 'adventure', 'romance']);
  });

  it('uses plain fiction only when nothing more specific scored', () => {
    expect(mapSubjectsToGenres(['Fiction', 'Novels', 'Nineteenth century'])).toEqual(['fiction']);
    expect(mapSubjectsToGenres(['Fiction', 'Fiction', 'Horror tales'])).toEqual(['horror']);
    expect(mapSubjectsToGenres(['Nineteenth century'])).toEqual([]);
  });
});

describe('getCoverUrl', () => {
  it('uses the cover id first', () => {
    expect(getCoverUrl({ coverId: 123, isbn: '111', isbn13: '978111' })).toBe('https://covers.openlibrary.org/b/id/123-M.jpg');
  });
  it('falls back to the ISBN with default=false', () => {
    expect(getCoverUrl({ isbn: '111', isbn13: '978111' })).toBe('https://covers.openlibrary.org/b/isbn/978111-M.jpg?default=false');
    expect(getCoverUrl({ isbn: '111', isbn13: null })).toBe('https://covers.openlibrary.org/b/isbn/111-M.jpg?default=false');
  });
  it('returns null with nothing to go on', () => {
    expect(getCoverUrl({ isbn: null, isbn13: null })).toBeNull();
  });
});

describe('pickDoc', () => {
  it('prefers the matching doc with a cover, then more subjects', () => {
    const b = book('1', { isbn13: '9780000000001' });
    const docs = [
      { key: 'a', isbn: ['9780000000001'], subject: ['x', 'y', 'z'] },
      { key: 'b', isbn: ['9780000000001'], cover_i: 5, subject: ['x'] },
      { key: 'c', isbn: ['9780000000001'], cover_i: 6, subject: ['x', 'y'] },
      { key: 'd', isbn: ['9999999999999'], cover_i: 7, subject: ['x', 'y', 'z', 'w'] },
    ];
    expect(pickDoc(b, docs)?.key).toBe('c');
  });
});

describe('lookupBooks', () => {
  it('batches ISBN lookups, matches docs back and marks books checked', async () => {
    const books = Array.from({ length: 20 }, (_, i) =>
      book(String(i), { isbn13: `978${String(i).padStart(10, '0')}` }));
    books[3].genres = ['fantasy'];
    const urls: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => {
      urls.push(url);
      const q = new URL(url).searchParams.get('q') ?? '';
      if (q.startsWith('isbn:')) {
        // Every book in the batch is found except book 1.
        const isbns = q.slice(6, -1).split(' OR ').filter(i => !i.endsWith('0000000001'));
        return json({ docs: isbns.map(isbn => ({ isbn: [isbn], cover_i: Number(isbn.slice(-4)), subject: ['Science fiction'] })) });
      }
      return json({ docs: [] });
    });

    const batches: number[] = [];
    const result = await lookupBooks(books, {
      fetchImpl, ...noSleep,
      onBatch: (_, progress) => batches.push(progress.checked),
    });

    const isbnCalls = urls.filter(u => new URL(u).searchParams.get('q')?.startsWith('isbn:'));
    expect(isbnCalls).toHaveLength(Math.ceil(20 / ISBN_BATCH_SIZE));
    expect(result.every(b => b.olChecked)).toBe(true);
    expect(result[5].coverId).toBe(5);
    expect(result[5].genres).toEqual(['science_fiction']);
    // Existing genres are kept.
    expect(result[3].genres).toEqual(['fantasy']);
    // Book 1 had no ISBN match, so it got a title and author lookup.
    expect(urls.some(u => u.includes('title=Book+1&author=Author+1'))).toBe(true);
    expect(result[1].coverId).toBeUndefined();
    expect(batches[0]).toBe(ISBN_BATCH_SIZE);
  });

  it('looks up books without an ISBN by title and author, at most 40', async () => {
    const books = Array.from({ length: 45 }, (_, i) => book(String(i)));
    const fetchImpl = vi.fn(async () => json({ docs: [{ cover_i: 9, subject: ['Poetry'] }] }));
    const result = await lookupBooks(books, { fetchImpl, ...noSleep });
    expect(fetchImpl).toHaveBeenCalledTimes(MAX_TITLE_LOOKUPS);
    expect(countUnchecked(result)).toBe(5);
    expect(result[0]).toMatchObject({ olChecked: true, coverId: 9, genres: ['poetry'] });
  });

  it('stops quietly and marks nothing when the request fails', async () => {
    for (const failure of [() => json({}, 429), () => json({}, 403), () => { throw new TypeError('network'); }]) {
      const books = [book('1', { isbn: '0000000001' }), book('2')];
      const fetchImpl = vi.fn(async () => failure());
      const result = await lookupBooks(books, { fetchImpl, ...noSleep });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(result.some(b => b.olChecked)).toBe(false);
    }
  });

  it('skips books already checked', async () => {
    const fetchImpl = vi.fn(async () => json({ docs: [] }));
    await lookupBooks([book('1', { olChecked: true })], { fetchImpl, ...noSleep });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('waits at least 1.1 seconds between requests', async () => {
    let clock = 0;
    const waits: number[] = [];
    const fetchImpl = async () => json({ docs: [] });
    await lookupBooks([book('1'), book('2'), book('3')], {
      fetchImpl,
      now: () => clock,
      sleep: async ms => { waits.push(ms); clock += ms; },
    });
    expect(waits).toEqual([1100, 1100]);
  });
});
