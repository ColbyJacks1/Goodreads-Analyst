import { describe, it, expect } from 'vitest';
import { loadFixtureBooks } from './helpers';
import {
  toPromptBooks, capLibrary, formatLibrary, libraryFacts, libraryBlock, seriesName,
  yearBooks, yearBlock, type PromptBook,
} from '@/lib/ai/library';
import { MAX_READ_BOOKS, MAX_TO_READ_BOOKS, MAX_REVIEW_CHARS, MAX_TITLE_CHARS, MAX_YEAR_BOOKS } from '@/lib/ai/limits';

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
    dateRead: `${year}-${month}-${day}`,
    dateAdded: `${year}-${month}-${day}`,
    genres: ['fiction'],
    review: null,
    ...overrides,
  };
}

describe('toPromptBooks', () => {
  it('keeps read and to-read books only, with slim fields', () => {
    expect(promptBooks).toHaveLength(39); // 40 minus 1 currently-reading
    const keys = Object.keys(promptBooks[0]).sort();
    expect(keys).toEqual(['author', 'dateAdded', 'dateRead', 'genres', 'rating', 'review', 'shelf', 'title']);
  });

  it('cuts long reviews', () => {
    const road = promptBooks.find(b => b.title === 'The Road')!;
    expect(road.review!.length).toBeLessThanOrEqual(MAX_REVIEW_CHARS);
  });
});

describe('capLibrary', () => {
  it('passes a small library through untouched', () => {
    const { books, meta } = capLibrary(promptBooks);
    expect(books).toHaveLength(39);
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
    const b = capLibrary(books, 600);
    expect(b.meta.reviewsDropped).toBe(20);
    expect(b.meta.toReadUsed).toBe(0);
    expect(b.meta.readUsed).toBeLessThan(20);
    expect(b.books.some(x => x.title === 'Book 19')).toBe(true);
    expect(formatLibrary(b.books).length).toBeLessThanOrEqual(600);
  });

  it('survives hostile input', () => {
    const hostile: unknown[] = [
      null, 5, 'string', [], {},
      { title: 123, author: 'x', shelf: 'read' },
      { title: 'Ok', author: 'Fine', shelf: 'currently-reading' },
      { title: 'Good', author: 'Author', shelf: 'read', rating: 'five', dateRead: 'yesterday', genres: 'not an array', review: { a: 1 } },
      { title: 'x'.repeat(10_000), author: 'y'.repeat(10_000), shelf: 'read', review: 'z'.repeat(100_000) },
    ];
    const { books } = capLibrary(hostile);
    expect(books).toHaveLength(2);
    const good = books.find(b => b.title === 'Good')!;
    expect(good).toMatchObject({ rating: null, dateRead: null, genres: [], review: null });
    const big = books.find(b => b.title.startsWith('x'))!;
    expect(big.title.length).toBeLessThanOrEqual(MAX_TITLE_CHARS);
    expect(big.review!.length).toBeLessThanOrEqual(MAX_REVIEW_CHARS);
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
  const lines = text.split('\n');

  it('lists read books newest first with the month, then to-read books', () => {
    expect(lines[1]).toBe('READ | 2024-12 | 3/5 | The Midnight Library | Matt Haig');
    const firstToRead = lines.findIndex(l => l.startsWith('TO-READ'));
    expect(lines.slice(1, firstToRead).every(l => l.startsWith('READ'))).toBe(true);
    expect(lines.slice(firstToRead).every(l => l.startsWith('TO-READ'))).toBe(true);
    expect(lines.indexOf('READ | 2024-01 | 5/5 | The Great Gatsby | F. Scott Fitzgerald | "A gorgeous little book."')).toBeGreaterThan(0);
  });

  it('strips newlines and pipes from values', () => {
    const phm = lines.find(l => l.includes('Project Hail Mary'))!;
    // READ, month, rating, title, author, review: the pipe inside the review is gone
    expect(phm.split(' | ')).toHaveLength(6);
    expect(phm).toContain('a pipe in the middle with a second line');
    expect(phm).toContain('$&');
    expect(text.split('\n').length).toBe(1 + 39);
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
    expect(facts).toContain('Books read: 30. Books on the to-read shelf: 9.');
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

