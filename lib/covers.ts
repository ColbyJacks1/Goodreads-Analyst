import type { Book } from './types';

/**
 * Cover image for a book. A cover id from Open Library is best (not rate
 * limited). Otherwise try the ISBN, with default=false so a missing cover
 * returns 404 and the card shows its placeholder instead of a blank image.
 */
export function getCoverUrl(book: Pick<Book, 'isbn' | 'isbn13'> & { coverId?: number | null }): string | null {
  if (typeof book.coverId === 'number') {
    return `https://covers.openlibrary.org/b/id/${book.coverId}-M.jpg`;
  }
  const isbn = book.isbn13 || book.isbn;
  if (isbn) {
    return `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;
  }
  return null;
}
