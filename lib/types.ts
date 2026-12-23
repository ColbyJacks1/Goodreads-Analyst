// Core data types for Goodreads Analyzer

export interface Book {
  id: string;
  bookId: string;
  title: string;
  author: string;
  isbn: string | null;
  isbn13: string | null;
  myRating: number | null;
  averageRating: number | null;
  // Read from the CSV by older versions. Not stored any more.
  publisher?: string | null;
  pages: number | null;
  yearPublished: number | null;
  originalPublicationYear: number | null;
  dateRead: string | null;
  dateAdded: string | null;
  /** When the user started the book. Readwise and StoryGraph have it, Goodreads exports do not. */
  dateStarted?: string | null;
  /** Where the library came from. Unset for Goodreads CSV uploads. */
  source?: 'readwise' | 'storygraph';
  bookshelves?: string | null;
  exclusiveShelf: 'read' | 'to-read' | 'currently-reading' | null;
  /** The user's own shelves from the "Bookshelves" column, such as "favs" or "dnf". Read, to-read and currently-reading are left out. */
  shelves?: string[];
  /** How many times the user has read the book. Only set when it is 2 or more. */
  readCount?: number | null;
  myReview: string | null;
  // From Open Library, filled in by lib/open-library.ts
  genres: string[];
  coverId?: number | null;
  /** True once an Open Library lookup for this book has come back, found or not. */
  olChecked?: boolean;
  // Stored by older versions of the app. Not written any more, not read.
  coverUrl?: string | null;
  description?: string | null;
}

export type SessionDevice = 'phone' | 'tablet' | 'computer' | 'other';

/** One reading session imported from Readwise Books, trimmed to what the stats use. */
export interface ReadingSession {
  /** Matches Book.bookId */
  bookId: string;
  /** ISO time the session started */
  startedAt: string;
  /** Time spent reading, pauses left out */
  seconds: number;
  /** YYYY-MM-DD in the reader's own time zone */
  localDate: string;
  /** 0 to 23, start hour in the reader's own time zone */
  hour: number;
  /** 0 (Sunday) to 6 (Saturday) */
  weekday: number;
  /** Position in the book from 0 to 1 */
  pctStart: number | null;
  pctEnd: number | null;
  device: SessionDevice;
}

export interface BookStats {
  totalBooks: number;
  booksRead: number;
  booksWithRatings: number;
  totalPages: number;
  averageRating: number;
  averagePages: number;
  uniqueAuthors: number;
  uniqueGenres: number;
  topGenres: { genre: string; count: number }[];
  topAuthors: { author: string; count: number }[];
  ratingDistribution: { rating: number; count: number }[];
  yearlyReading: { year: number; count: number }[];
  monthlyReading: { month: string; count: number }[];
  // Publication era stats
  publicationEra: {
    averageYear: number;
    oldestBook: { title: string; author: string; year: number } | null;
    newestBook: { title: string; author: string; year: number } | null;
    byDecade: { decade: string; count: number }[];
  };
  // Reading pace stats
  readingPace: {
    averageDaysToRead: number;
    fastestRead: { title: string; author: string; days: number } | null;
    slowestRead: { title: string; author: string; days: number } | null;
    booksWithPaceData: number;
    /** True when most pace data runs from a start date (Readwise, StoryGraph), not the date added (Goodreads). */
    fromStartDates: boolean;
  };
}

export interface YearStats {
  year: number;
  booksRead: number;
  pagesRead: number;
  averageRating: number;
  topGenre: string;
  topGenres: { genre: string; count: number }[];
  topRatedBooks: Book[];
  monthlyBreakdown: { month: string; count: number }[];
  uniqueAuthors: number;
  longestBook: Book | null;
  shortestBook: Book | null;
}

// Analysis types come from the zod schemas (one source of truth)
export type {
  RoastAnalysis,
  BookRecommendation,
  RecommendationsAnalysis,
  ProfileAnalysis,
  InsightsAnalysis,
  FullAnalysis,
  YearSummaryData,
  YearSummaryTheme,
  AnalyzeResponse,
  RecommendResponse,
  YearSummaryResponse,
  LibraryMeta,
} from './ai/schemas';

// Import progress
export interface ImportProgress {
  stage: 'idle' | 'parsing' | 'complete' | 'error';
  current: number;
  total: number;
  message: string;
}

// Storage keys
export const STORAGE_KEYS = {
  BOOKS: 'goodreads-analyzer-books',
  ANALYSIS: 'goodreads-analyzer-analysis-v2',
  YEAR_SUMMARIES: 'goodreads-analyzer-year-summaries',
  LAST_UPDATED: 'goodreads-analyzer-last-updated',
  /** 'true' once the user has opened About you after the roast arrived. */
  ROAST_SEEN: 'goodreads-analyzer-roast-seen',
  /** Picks the user marked "Already read it" or "Not for me". */
  DISMISSED: 'goodreads-analyzer-dismissed-picks',
  /** Reading sessions imported from Readwise Books. */
  SESSIONS: 'goodreads-analyzer-sessions',
} as const;

export type DismissReason = 'read' | 'not_for_me';

export interface DismissedBook {
  title: string;
  author: string;
  reason: DismissReason;
}

