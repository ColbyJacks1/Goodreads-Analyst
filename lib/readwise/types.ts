// Shapes our server sends to the browser after fetching from the Readwise
// Books API (https://readwise.io/books_api). Only the fields the app uses.
// Every Readwise field name lives in lib/readwise/, so an API change touches
// one folder.

export type ReadwiseStatus =
  | 'unsorted'
  | 'interested'
  | 'want_to_read'
  | 'currently_reading'
  | 'paused'
  | 'finished'
  | 'did_not_finish'
  | 'deleted';

export interface ReadwiseProduct {
  isbn: string | null;
  page_count: number | null;
  publishing_date: string | null;
}

export interface ReadwiseBook {
  id: number;
  title: string | null;
  author: string | null;
  status: string;
  rating: number | null;
  review: string | null;
  started_reading_at: string | null;
  finished_reading_at: string | null;
  created: string | null;
  creation_origin: string | null;
  manual_total_pages: number | null;
  product: ReadwiseProduct | null;
}

export interface ReadwiseSession {
  id: number;
  book_id: number;
  started_at: string;
  total_time_seconds: number | null;
  timezone: string | null;
  local_date: string | null;
  percent_at_start: number | null;
  percent_at_end: number | null;
  device_type: string | null;
  is_deleted: boolean;
}

/** Body of POST /api/readwise/books */
export interface ReadwiseBooksResponse {
  books: ReadwiseBook[];
}

/** Body of POST /api/readwise/sessions */
export interface ReadwiseSessionsResponse {
  sessions: ReadwiseSession[];
  /** True when we stopped at the page cap and older sessions were left out. */
  truncated: boolean;
}

/** Error body from any /api/readwise route */
export interface ReadwiseErrorResponse {
  error: ReadwiseErrorCode;
  message: string;
}

export type ReadwiseErrorCode =
  | 'not_connected'
  | 'bad_token'
  | 'no_books_access'
  | 'rate_limited'
  | 'readwise_down'
  | 'bad_request';
