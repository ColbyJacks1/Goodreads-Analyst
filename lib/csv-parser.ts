// Goodreads export rows, plus the field parsers other imports share.
// The file itself is read in lib/library-csv.ts.

import { Book } from './types';
import { toYmd } from './dates';

// Goodreads CSV column names
export interface GoodreadsRow {
  'Book Id': string;
  'Title': string;
  'Author': string;
  'Author l-f': string;
  'Additional Authors': string;
  'ISBN': string;
  'ISBN13': string;
  'My Rating': string;
  'Average Rating': string;
  'Publisher': string;
  'Binding': string;
  'Number of Pages': string;
  'Year Published': string;
  'Original Publication Year': string;
  'Date Read': string;
  'Date Added': string;
  'Bookshelves': string;
  'Bookshelves with positions': string;
  'Exclusive Shelf': string;
  'My Review': string;
  'Spoiler': string;
  'Private Notes': string;
  'Read Count': string;
  'Owned Copies': string;
}

/**
 * Parse a date string from various Goodreads formats
 */
export function parseDate(dateStr: string | undefined): string | null {
  if (!dateStr || dateStr.trim() === '') return null;
  
  const value = dateStr.trim();
  
  // Try different date formats
  const formats = [
    /^(\d{4})\/(\d{2})\/(\d{2})$/, // YYYY/MM/DD
    /^(\d{4})-(\d{2})-(\d{2})$/, // YYYY-MM-DD
    /^(\d{2})\/(\d{2})\/(\d{4})$/, // MM/DD/YYYY
  ];
  
  for (const format of formats) {
    const match = value.match(format);
    if (match) {
      // Return ISO format
      if (format === formats[0] || format === formats[1]) {
        return value.replace(/\//g, '-');
      } else {
        // MM/DD/YYYY -> YYYY-MM-DD
        return `${match[3]}-${match[1]}-${match[2]}`;
      }
    }
  }
  
  // Try parsing as a date directly
  try {
    const date = new Date(value);
    if (!isNaN(date.getTime())) {
      return toYmd(date);
    }
  } catch {
    // Invalid date
  }
  
  return null;
}

/**
 * Parse a rating string to a number
 */
export function parseRating(ratingStr: string | undefined): number | null {
  if (!ratingStr || ratingStr.trim() === '') return null;
  
  const rating = parseFloat(ratingStr.trim());
  if (isNaN(rating) || rating <= 0) return null;
  
  return rating;
}

/**
 * Parse a year string to a number
 */
function parseYear(yearStr: string | undefined): number | null {
  if (!yearStr || yearStr.trim() === '') return null;
  
  const year = parseInt(yearStr.trim(), 10);
  if (isNaN(year) || year < 1500 || year > 2030) return null;
  
  return year;
}

/**
 * Parse a pages string to a number
 */
function parsePages(pagesStr: string | undefined): number | null {
  if (!pagesStr || pagesStr.trim() === '') return null;
  
  const pages = parseInt(pagesStr.trim(), 10);
  if (isNaN(pages) || pages <= 0) return null;
  
  return pages;
}

/**
 * Clean text by removing extra whitespace
 */
export function cleanText(text: string | undefined): string | null {
  if (!text || typeof text !== 'string') return null;
  
  const cleaned = text.trim().replace(/\s+/g, ' ');
  return cleaned || null;
}

/**
 * Clean ISBN by removing quotes and formatting characters
 */
export function cleanIsbn(isbn: string | undefined): string | null {
  if (!isbn) return null;
  
  // Remove equals signs, quotes, spaces, and hyphens that Goodreads adds
  const cleaned = isbn.replace(/[="'\s-]/g, '');
  
  // Validate it looks like an ISBN (10 or 13 digits, possibly with X)
  if (cleaned && /^[\dXx]{10,13}$/.test(cleaned)) {
    return cleaned;
  }
  
  return null;
}

/**
 * Parse exclusive shelf value
 */
function parseExclusiveShelf(shelf: string | undefined): 'read' | 'to-read' | 'currently-reading' | null {
  if (!shelf) return null;
  
  const cleaned = shelf.toLowerCase().trim();
  if (cleaned === 'read') return 'read';
  if (cleaned === 'to-read') return 'to-read';
  if (cleaned === 'currently-reading') return 'currently-reading';
  
  return null;
}

const BUILT_IN_SHELVES = new Set(['read', 'to-read', 'currently-reading']);

/**
 * The user's own shelves from the comma-separated "Bookshelves" column,
 * without the built-in ones that the exclusive shelf already covers.
 */
export function parseShelves(value: string | undefined): string[] {
  if (!value) return [];
  const shelves = new Set<string>();
  for (const part of value.split(',')) {
    const shelf = part.trim().toLowerCase();
    if (shelf && !BUILT_IN_SHELVES.has(shelf)) shelves.add(shelf);
  }
  return [...shelves];
}

/** Read count, kept only for rereads (2 or more). */
export function parseReadCount(value: string | undefined): number | null {
  const count = parseInt((value ?? '').trim(), 10);
  return Number.isFinite(count) && count >= 2 ? count : null;
}

/**
 * Generate a unique ID for a book
 */
export function generateId(): string {
  return `book_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Map one Goodreads row, or null when it has no title or author
 */
export function mapGoodreadsRow(row: GoodreadsRow): Book | null {
  const title = cleanText(row['Title']);
  const author = cleanText(row['Author']);
  
  // Skip rows without essential data
  if (!title || !author) {
    return null;
  }
  
  return {
    id: generateId(),
    bookId: row['Book Id'] || '',
    title,
    author,
    isbn: cleanIsbn(row['ISBN']),
    isbn13: cleanIsbn(row['ISBN13']),
    myRating: parseRating(row['My Rating']),
    averageRating: parseRating(row['Average Rating']),
    pages: parsePages(row['Number of Pages']),
    yearPublished: parseYear(row['Year Published']),
    originalPublicationYear: parseYear(row['Original Publication Year']),
    dateRead: parseDate(row['Date Read']),
    dateAdded: parseDate(row['Date Added']),
    exclusiveShelf: parseExclusiveShelf(row['Exclusive Shelf']),
    shelves: parseShelves(row['Bookshelves']),
    readCount: parseReadCount(row['Read Count']),
    myReview: cleanText(row['My Review']),
    // Filled in later from Open Library
    genres: [],
  };
}
