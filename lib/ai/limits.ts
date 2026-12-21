// Caps on what the AI routes accept and send to Gemini.

/** Larger request bodies get HTTP 413. */
export const MAX_BODY_BYTES = 1_500_000;
/** More books than this in one request gets HTTP 400. */
export const MAX_BOOKS_IN_REQUEST = 6000;
/** Above these counts the library is trimmed (most recent kept), not rejected. */
export const MAX_READ_BOOKS = 1500;
export const MAX_TO_READ_BOOKS = 300;
export const MAX_CURRENTLY_READING_BOOKS = 50;
/** Over-long strings are cut silently. */
export const MAX_REVIEW_CHARS = 300;
/** The newest long reviews keep up to this many characters instead of MAX_REVIEW_CHARS. */
export const MAX_LONG_REVIEW_CHARS = 1500;
export const MAX_LONG_REVIEWS = 25;
export const MAX_SHELF_CHARS = 40;
export const MAX_SHELVES_PER_BOOK = 5;
export const MAX_TITLE_CHARS = 200;
export const MAX_AUTHOR_CHARS = 120;
export const MAX_GENRE_CHARS = 40;
export const MAX_GENRES_PER_BOOK = 2;
/** A longer recommendation request gets HTTP 400. */
export const MAX_PROMPT_CHARS = 300;
/** Books sent for one year summary. */
export const MAX_YEAR_BOOKS = 200;
/** Budget for the formatted library text, about 50k tokens. */
export const MAX_LIBRARY_CHARS = 200_000;
/** Books the user dismissed ("Already read it", "Not for me") sent with a request, at most. */
export const MAX_EXCLUDED_BOOKS = 200;
/** Picks kept after grounding, so Find books has spares to swap in. */
export const MAX_GROUNDED_PICKS = 8;
/** Longest note the user can add when asking for a section again. */
export const MAX_NOTE_CHARS = 500;
/** The last version of a section, as text, sent back with a rewrite. */
export const MAX_PREVIOUS_CHARS = 8000;
/** Books picked in code for a rewrite to build on instead. */
export const REWRITE_EVIDENCE_BOOKS = 15;
/** Books the last version named most, listed for the model to move away from. */
export const MAX_CITED_BOOKS = 10;
