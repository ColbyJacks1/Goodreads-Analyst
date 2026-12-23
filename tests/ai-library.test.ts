import { describe, it, expect } from 'vitest';
import { loadFixtureBooks } from './helpers';
import {
  toPromptBooks, capLibrary, formatLibrary, libraryFacts, libraryBlock, seriesName,
  yearBooks, yearBlock, fitReviews, validateBooks, type PromptBook,
} from '@/lib/ai/library';
import {
  MAX_READ_BOOKS, MAX_TO_READ_BOOKS, MAX_REVIEW_CHARS, MAX_LONG_REVIEW_CHARS, MAX_LONG_REVIEWS,
  MAX_TITLE_CHARS, MAX_YEAR_BOOKS,
} from '@/lib/ai/limits';

const fixture = loadFixtureBooks();
const promptBooks = toPromptBooks(fixture);

function makeBook(i: number, overrides: Partial<PromptBook> = {}): PromptBook {
  const day = String((i % 28) + 1).padStart(2, '0');
  const month = String((Math.floor(i / 28) % 12) + 1).padStart(2, '0');
  const year = 2000 + Math.floor(i / 336);
  return {
    title: `Book ${i}`,
    author: `Author ${i % 50}`,
    shelf: 'read',
    rating: (i % 5) + 1,
    avgRating: null,
    dateRead: `${year}-${month}-${day}`,
    dateAdded: `${year}-${month}-${day}`,
    genres: ['fiction'],
    shelves: [],
    readCount: null,
    review: null,
    ...overrides,
  };
}

describe('toPromptBooks', () => {
  it('keeps read, currently-reading and to-read books, with slim fields', () => {
    expect(promptBooks).toHaveLength(40);
    expect(promptBooks.filter(b => b.shelf === 'currently-reading').map(b => b.title)).toEqual(['Lonesome Dove']);
    const keys = Object.keys(promptBooks[0]).sort();
    expect(keys).toEqual([
      'author', 'avgRating', 'dateAdded', 'dateRead', 'genres', 'rating', 'readCount', 'review', 'shelf', 'shelves', 'title',
    ]);
  });

  it('carries custom shelves, rereads and the Goodreads average', () => {
    const dune = promptBooks.find(b => b.title.startsWith('Dune'))!;
    expect(dune).toMatchObject({ shelves: ['favs', 'sci-fi'], readCount: 3, avgRating: 4.1 });
    const alchemist = promptBooks.find(b => b.title === 'The Alchemist')!;
    expect(alchemist).toMatchObject({ shelves: ['partially-read'], readCount: null });
    // No rating, so no average is sent
    const klara = promptBooks.find(b => b.title === 'Klara and the Sun')!;
    expect(klara.avgRating).toBeNull();
  });

  it('keeps a long review up to the long limit', () => {
    const road = promptBooks.find(b => b.title === 'The Road')!;
    expect(road.review!.length).toBeGreaterThan(MAX_REVIEW_CHARS);
    expect(road.review!.length).toBeLessThanOrEqual(MAX_LONG_REVIEW_CHARS);
  });
});

describe('fitReviews', () => {
  it('keeps the newest long reviews long and cuts the rest', () => {
    const books = Array.from({ length: MAX_LONG_REVIEWS + 10 }, (_, i) => makeBook(i, { review: 'w'.repeat(1000) }));
    books.push(makeBook(9999, { review: 'short one' }));
    const fitted = fitReviews(books);
    expect(fitted).toHaveLength(books.length);
    const long = fitted.filter(b => b.review!.length === 1000);
    expect(long).toHaveLength(MAX_LONG_REVIEWS);
    // The newest books (highest i) kept the long reviews
    expect(long.map(b => b.title)).toContain(`Book ${MAX_LONG_REVIEWS + 9}`);
    expect(fitted.find(b => b.title === 'Book 0')!.review!.length).toBe(MAX_REVIEW_CHARS);
    expect(fitted.find(b => b.title === 'Book 9999')!.review).toBe('short one');
  });

  it('ignores a read count on a to-read book', () => {
    const [toRead, read] = validateBooks([
      makeBook(1, { shelf: 'to-read', readCount: 2 }),
      makeBook(2, { readCount: 2 }),
    ]);
    expect(toRead.readCount).toBeNull();
    expect(read.readCount).toBe(2);
  });

  it('applies on the server too', () => {
    const raw = Array.from({ length: MAX_LONG_REVIEWS + 5 }, (_, i) => makeBook(i, { review: 'w'.repeat(5000) }));
    const valid = validateBooks(raw);
    expect(valid.filter(b => b.review!.length === MAX_LONG_REVIEW_CHARS)).toHaveLength(MAX_LONG_REVIEWS);
    expect(valid.filter(b => b.review!.length === MAX_REVIEW_CHARS)).toHaveLength(5);
  });
});

describe('capLibrary', () => {
  it('passes a small library through untouched', () => {
    const { books, meta } = capLibrary(promptBooks);
    expect(books).toHaveLength(40);
    expect(meta).toEqual({ readUsed: 30, readTotal: 30, toReadUsed: 9, toReadTotal: 9, reviewsDropped: 0 });
  });

  it('keeps the most recent read and to-read books above the caps', () => {
    const read = Array.from({ length: MAX_READ_BOOKS + 200 }, (_, i) => makeBook(i));
    const toRead = Array.from({ length: MAX_TO_READ_BOOKS + 50 }, (_, i) =>
      makeBook(i, { title: `Want ${i}`, shelf: 'to-read', dateRead: null, rating: null }));
    const { books, meta } = capLibrary([...read, ...toRead]);
    expect(meta.readUsed).toBe(MAX_READ_BOOKS);
    expect(meta.readTotal).toBe(MAX_READ_BOOKS + 200);
    expect(meta.toReadUsed).toBe(MAX_TO_READ_BOOKS);
    // Oldest read books (lowest i) were dropped
    expect(books.some(b => b.title === 'Book 0')).toBe(false);
    expect(books.some(b => b.title === `Book ${MAX_READ_BOOKS + 199}`)).toBe(true);
  });

  it('fits the character budget: reviews first, then to-read, then oldest read', () => {
    const books = [
      ...Array.from({ length: 20 }, (_, i) => makeBook(i, { review: 'r'.repeat(200) })),
      ...Array.from({ length: 10 }, (_, i) => makeBook(i, { title: `Want ${i}`, shelf: 'to-read', dateRead: null })),
    ];
    const full = formatLibrary(capLibrary(books).books).length;

    // Budget that only needs a few reviews dropped
    const a = capLibrary(books, full - 500);
    expect(a.meta.reviewsDropped).toBeGreaterThan(0);
    expect(a.meta.toReadUsed).toBe(10);
    expect(formatLibrary(a.books).length).toBeLessThanOrEqual(full - 500);
    // Oldest books lost their reviews first
    const oldest = a.books.find(b => b.title === 'Book 0')!;
    const newest = a.books.find(b => b.title === 'Book 19')!;
    expect(oldest.review).toBeNull();
    expect(newest.review).not.toBeNull();

    // Budget so small that to-read books and then read books go
    const budget = formatLibrary([]).length + 600;
    const b = capLibrary(books, budget);
    expect(b.meta.reviewsDropped).toBe(20);
    expect(b.meta.toReadUsed).toBe(0);
    expect(b.meta.readUsed).toBeLessThan(20);
    expect(b.books.some(x => x.title === 'Book 19')).toBe(true);
    expect(formatLibrary(b.books).length).toBeLessThanOrEqual(budget);
  });

  it('keeps quarter-star ratings and drops odd ones', () => {
    const { books } = capLibrary([
      { title: 'Quarter', author: 'A', shelf: 'read', rating: 3.75, dateRead: '2026-01-01' },
      { title: 'Odd', author: 'A', shelf: 'read', rating: 3.3, dateRead: '2026-01-02' },
      { title: 'Zero', author: 'A', shelf: 'read', rating: 0, dateRead: '2026-01-03' },
    ]);
    expect(books.find(b => b.title === 'Quarter')!.rating).toBe(3.75);
    expect(books.find(b => b.title === 'Odd')!.rating).toBeNull();
    expect(books.find(b => b.title === 'Zero')!.rating).toBeNull();
    const facts = libraryFacts(books);
    expect(facts).toContain('4 stars: 1');
    expect(formatLibrary(books)).toContain('3.75/5');
  });

  it('survives hostile input', () => {
    const hostile: unknown[] = [
      null, 5, 'string', [], {},
      { title: 123, author: 'x', shelf: 'read' },
      { title: 'Ok', author: 'Fine', shelf: 'currently-reading' },
      { title: 'Nope', author: 'Fine', shelf: 'abandoned' },
      { title: 'Good', author: 'Author', shelf: 'read', rating: 'five', avgRating: 99, dateRead: 'yesterday', genres: 'not an array', shelves: [1, 'x'.repeat(500), 'a|b'], readCount: -4, review: { a: 1 } },
      { title: 'x'.repeat(10_000), author: 'y'.repeat(10_000), shelf: 'read', review: 'z'.repeat(100_000) },
    ];
    const { books } = capLibrary(hostile);
    expect(books).toHaveLength(3);
    const good = books.find(b => b.title === 'Good')!;
    expect(good).toMatchObject({ rating: null, avgRating: null, dateRead: null, genres: [], readCount: null, review: null });
    // Non-strings dropped, long ones cut, pipes removed
    expect(good.shelves).toEqual(['x'.repeat(40), 'a b']);
    const big = books.find(b => b.title.startsWith('x'))!;
    expect(big.title.length).toBeLessThanOrEqual(MAX_TITLE_CHARS);
    expect(big.review!.length).toBeLessThanOrEqual(MAX_LONG_REVIEW_CHARS);
  });

  it('handles 10,000 books quickly', () => {
    const many = Array.from({ length: 10_000 }, (_, i) => makeBook(i, { review: 'nice book '.repeat(30) }));
    const started = Date.now();
    const { books, meta } = capLibrary(many);
    expect(Date.now() - started).toBeLessThan(2000);
    expect(meta.readUsed).toBeLessThanOrEqual(MAX_READ_BOOKS);
    expect(books.length).toBeGreaterThan(0);
  });
});

describe('formatLibrary', () => {
  const text = formatLibrary(capLibrary(promptBooks).books);
  const headerLines = text.split('\n').findIndex(line => line.startsWith('READ | '));
  const lines = text.split('\n').slice(headerLines);

  it('lists read books newest first, then currently reading, then to-read', () => {
    expect(lines[0]).toBe('READ | 2024-12 | 3/5 | avg 4.10 | The Midnight Library | Matt Haig');
    const firstReading = lines.findIndex(l => l.startsWith('READING NOW'));
    const firstToRead = lines.findIndex(l => l.startsWith('TO-READ'));
    expect(lines.slice(0, firstReading).every(l => l.startsWith('READ |'))).toBe(true);
    expect(lines[firstReading]).toBe('READING NOW | Lonesome Dove | Larry McMurtry');
    expect(firstToRead).toBe(firstReading + 1);
    expect(lines.slice(firstToRead).every(l => l.startsWith('TO-READ'))).toBe(true);
    expect(lines).toContain('READ | 2024-01 | 5/5 | avg 4.10 | The Great Gatsby | F. Scott Fitzgerald | "A gorgeous little book."');
  });

  it('shows custom shelves and rereads', () => {
    expect(lines).toContain('READ | 2024-02 | 4/5 | avg 4.10 | Dune (Dune, #1) | Frank Herbert | shelves: favs, sci-fi | read 3 times');
  });

  it('strips newlines and pipes from values', () => {
    const phm = lines.find(l => l.includes('Project Hail Mary'))!;
    // READ, month, rating, average, title, author, review: the pipe inside the review is gone
    expect(phm.split(' | ')).toHaveLength(7);
    expect(phm).toContain('a pipe in the middle with a second line');
    expect(phm).toContain('$&');
    expect(lines).toHaveLength(40);
  });

  it('leaves out empty parts', () => {
    const klara = lines.find(l => l.includes('Klara and the Sun'))!;
    expect(klara).toBe('READ | 2024-12 | Klara and the Sun | Kazuo Ishiguro');
  });
});

describe('libraryFacts and libraryBlock', () => {
  const capped = capLibrary(promptBooks).books;
  const facts = libraryFacts(capped);

  it('reports the real numbers', () => {
    expect(facts).toContain('Books read: 30. Currently reading: 1. Books on the to-read shelf: 9.');
    expect(facts).toContain('Reading now: Lonesome Dove by Larry McMurtry.');
    expect(facts).toContain('Your own shelves, with book counts: favs (1), partially-read (1), sci-fi (1).');
    expect(facts).toContain('Books you have read more than once: Dune (Dune, #1) (3 times).');
    expect(facts).toContain('Rated well below the Goodreads average: The Alchemist (you 2, average 4.10);');
    expect(facts).not.toContain('Rated well above');
    // 29 rated read books
    const rated = promptBooks.filter(b => b.shelf === 'read' && b.rating);
    const avg = rated.reduce((s, b) => s + b.rating!, 0) / rated.length;
    expect(facts).toContain(`Average rating: ${avg.toFixed(2)} from 29 rated books`);
    expect(facts).toContain('Books read per year: 2024: 17, 2023: 10, 2022: 3.');
    expect(facts).toContain('Andy Weir (2)');
    expect(facts).toContain('Series already started: Dune; Remembrance of Earth\'s Past; The Kingkiller Chronicle.');
  });

  it('gives identical text on every call', () => {
    expect(libraryBlock(capped)).toBe(libraryBlock(capLibrary(toPromptBooks(loadFixtureBooks())).books));
  });

  it('reads series names from title suffixes', () => {
    expect(seriesName('The Name of the Wind (The Kingkiller Chronicle, #1)')).toBe('The Kingkiller Chronicle');
    expect(seriesName('Dune (Dune, #1)')).toBe('Dune');
    expect(seriesName('Harry Potter (Harry Potter #2.5)')).toBe('Harry Potter');
    expect(seriesName('Moby-Dick; or, The Whale')).toBeNull();
  });
});

describe('year books', () => {
  it('filters one year and sorts by date with months', () => {
    const books = yearBooks(promptBooks, 2024);
    expect(books).toHaveLength(17);
    const block = yearBlock(books, 2024);
    const lines = block.split('\n').slice(2);
    expect(lines[0].startsWith('Jan | The Great Gatsby')).toBe(true);
    expect(lines[lines.length - 1].startsWith('Dec | The Midnight Library')).toBe(true);
    const order = books.map(b => b.dateRead!);
    expect([...order].sort()).toEqual(order);
  });

  it('caps at 200, preferring rated or reviewed books, in date order', () => {
    const many = Array.from({ length: 300 }, (_, i) => makeBook(i, {
      dateRead: `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
      rating: i < 150 ? null : 4,
      review: i < 100 ? null : 'ok',
    }));
    const kept = yearBooks(many, 2024);
    expect(kept).toHaveLength(MAX_YEAR_BOOKS);
    // All 150 books with a rating are kept (they also have reviews from 100 up)
    expect(kept.filter(b => b.rating).length).toBe(150);
    const order = kept.map(b => b.dateRead!);
    expect([...order].sort()).toEqual(order);
  });
});

describe('reviewText', () => {
  it('turns Goodreads HTML into plain text', async () => {
    const { reviewText, validateBooks } = await import('@/lib/ai/library');
    expect(reviewText('Loved it.<br/><br/>Unique to book 5:<br />1. More <b>meta</b> &amp; more')).toBe('Loved it. Unique to book 5: 1. More meta & more');
    const [book] = validateBooks([{ title: 'T', author: 'A', shelf: 'read', review: 'a<br/>b' }]);
    expect(book.review).toBe('a b');
  });
});

