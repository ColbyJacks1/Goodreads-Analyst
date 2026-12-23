// Statistics calculation for book data

import { Book, BookStats, YearStats } from './types';
import { formatGenreName } from './genre-normalizer';
import { readYear, readMonthKey, readMonthIndex, daysBetween } from './dates';

/**
 * Count ratings per star, lowest first. Whole-star libraries (Goodreads) get
 * five buckets, 1 to 5. If any rating is not a whole star (Readwise allows
 * quarter stars), ratings go to the nearest half star instead, from 1 to 5,
 * with a 0.5 bucket only when something lands there.
 */
export function ratingBuckets(ratings: number[]): { rating: number; count: number }[] {
  const valid = ratings.filter(r => r > 0 && r <= 5);
  const whole = valid.every(r => Number.isInteger(r));
  const step = whole ? 1 : 0.5;
  const counts = new Map<number, number>();
  // The lowest bucket is 1 for whole stars and 0.5 for half stars, so it equals the step
  for (let r = step; r <= 5; r += step) counts.set(r, 0);
  for (const r of valid) {
    const bucket = Math.max(step, Math.round(r / step) * step);
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }
  if (!whole && counts.get(0.5) === 0) counts.delete(0.5);
  return [...counts.entries()].map(([rating, count]) => ({ rating, count }));
}

/**
 * Calculate comprehensive statistics from book data
 * Focuses on "read" books for meaningful stats
 */
export function calculateStats(books: Book[]): BookStats {
  // Filter to only books marked as "read" for accurate stats
  const readBooks = books.filter(b => b.exclusiveShelf === 'read');
  const booksWithRatings = readBooks.filter(b => b.myRating && b.myRating > 0);
  const booksWithPages = readBooks.filter(b => b.pages && b.pages > 0);
  
  // Calculate totals
  const totalPages = booksWithPages.reduce((sum, b) => sum + (b.pages || 0), 0);
  const totalRating = booksWithRatings.reduce((sum, b) => sum + (b.myRating || 0), 0);
  
  // Genre distribution (from read books only)
  const genreCounts: Record<string, number> = {};
  for (const book of readBooks) {
    for (const genre of book.genres) {
      genreCounts[genre] = (genreCounts[genre] || 0) + 1;
    }
  }
  const topGenres = Object.entries(genreCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([genre, count]) => ({ genre: formatGenreName(genre), count }));
  
  // Author distribution (from read books only)
  const authorCounts: Record<string, number> = {};
  for (const book of readBooks) {
    if (book.author) {
      authorCounts[book.author] = (authorCounts[book.author] || 0) + 1;
    }
  }
  const topAuthors = Object.entries(authorCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([author, count]) => ({ author, count }));
  
  const ratingDistribution = ratingBuckets(booksWithRatings.map(b => b.myRating || 0));
  
  // Yearly reading distribution (from read books with dates)
  const yearlyCounts: Record<number, number> = {};
  for (const book of readBooks) {
    const year = readYear(book.dateRead);
    if (year !== null) {
      yearlyCounts[year] = (yearlyCounts[year] || 0) + 1;
    }
  }
  const yearlyReading = Object.entries(yearlyCounts)
    .sort((a, b) => parseInt(a[0]) - parseInt(b[0]))
    .map(([year, count]) => ({ year: parseInt(year), count }));
  
  // Monthly reading distribution (last 12 months or all time)
  const monthlyCounts: Record<string, number> = {};
  for (const book of readBooks) {
    const monthKey = readMonthKey(book.dateRead);
    if (monthKey) {
      monthlyCounts[monthKey] = (monthlyCounts[monthKey] || 0) + 1;
    }
  }
  const monthlyReading = Object.entries(monthlyCounts)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12)
    .map(([month, count]) => ({ month, count }));
  
  // Unique counts (from read books)
  const uniqueAuthors = new Set(readBooks.map(b => b.author).filter(Boolean)).size;
  const uniqueGenres = new Set(readBooks.flatMap(b => b.genres)).size;
  
  // Publication era stats
  const booksWithPubYear = readBooks.filter(b => 
    b.originalPublicationYear && b.originalPublicationYear > 0 && b.originalPublicationYear < 3000
  );
  const pubYears = booksWithPubYear.map(b => b.originalPublicationYear!).sort((a, b) => a - b);
  // Calculate median (displayed as "average" but more robust to outliers)
  const medianPubYear = pubYears.length > 0 
    ? pubYears.length % 2 === 1
      ? pubYears[Math.floor(pubYears.length / 2)]
      : Math.round((pubYears[pubYears.length / 2 - 1] + pubYears[pubYears.length / 2]) / 2)
    : 0;
  
  const sortedByPubYear = [...booksWithPubYear].sort((a, b) => 
    (a.originalPublicationYear || 0) - (b.originalPublicationYear || 0)
  );
  const oldestBook = sortedByPubYear[0] 
    ? { title: sortedByPubYear[0].title, author: sortedByPubYear[0].author, year: sortedByPubYear[0].originalPublicationYear! }
    : null;
  const newestBook = sortedByPubYear[sortedByPubYear.length - 1]
    ? { title: sortedByPubYear[sortedByPubYear.length - 1].title, author: sortedByPubYear[sortedByPubYear.length - 1].author, year: sortedByPubYear[sortedByPubYear.length - 1].originalPublicationYear! }
    : null;
  
  // Group by decade, consolidating pre-1980 into one bucket
  const decadeCounts: Record<string, number> = {};
  for (const book of booksWithPubYear) {
    const year = book.originalPublicationYear!;
    const decadeLabel = year < 1980 ? '≤1970s' : `${Math.floor(year / 10) * 10}s`;
    decadeCounts[decadeLabel] = (decadeCounts[decadeLabel] || 0) + 1;
  }
  const byDecade = Object.entries(decadeCounts)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([decade, count]) => ({ decade, count }));
  
  // Reading pace: days from starting a book (Readwise, StoryGraph) or adding it (Goodreads) to finishing it
  const paceStart = (b: Book) => b.dateStarted || b.dateAdded;
  const booksWithPaceData = readBooks.filter(b => paceStart(b) && b.dateRead);
  const fromStartDates = booksWithPaceData.filter(b => b.dateStarted).length > booksWithPaceData.length / 2;
  const paceData = booksWithPaceData.map(b => {
    const diff = daysBetween(paceStart(b), b.dateRead);
    // Unparseable dates, and a start after the finish (a book added after it was read), become -1
    // and are filtered out below. Counting them as 0 days made them the "fastest" read.
    const days = diff === null || diff < 0 ? -1 : diff;
    return { book: b, days };
  }).filter(p => p.days >= 0 && p.days < 3650); // Filter out unreasonable values (>10 years)
  
  const averageDaysToRead = paceData.length > 0
    ? Math.round(paceData.reduce((sum, p) => sum + p.days, 0) / paceData.length)
    : 0;
  
  const sortedByPace = [...paceData].sort((a, b) => a.days - b.days);
  const fastestRead = sortedByPace[0]
    ? { title: sortedByPace[0].book.title, author: sortedByPace[0].book.author, days: sortedByPace[0].days }
    : null;
  // Get slowest that's not the same as fastest
  const slowestCandidate = sortedByPace[sortedByPace.length - 1];
  const slowestRead = slowestCandidate && slowestCandidate.days > 0
    ? { title: slowestCandidate.book.title, author: slowestCandidate.book.author, days: slowestCandidate.days }
    : null;
  
  return {
    totalBooks: books.length,
    booksRead: readBooks.length,
    booksWithRatings: booksWithRatings.length,
    totalPages,
    averageRating: booksWithRatings.length > 0 
      ? Math.round((totalRating / booksWithRatings.length) * 100) / 100 
      : 0,
    averagePages: booksWithPages.length > 0 
      ? Math.round(totalPages / booksWithPages.length) 
      : 0,
    uniqueAuthors,
    uniqueGenres,
    topGenres,
    topAuthors,
    ratingDistribution,
    yearlyReading,
    monthlyReading,
    publicationEra: {
      averageYear: medianPubYear,
      oldestBook,
      newestBook,
      byDecade,
    },
    readingPace: {
      averageDaysToRead,
      fastestRead,
      slowestRead,
      booksWithPaceData: paceData.length,
      fromStartDates,
    },
  };
}

/**
 * Calculate statistics for a specific year
 */
export function calculateYearStats(books: Book[], year: number): YearStats {
  // Filter books read in the specified year
  const yearBooks = books.filter(book => {
    return readYear(book.dateRead) === year;
  });
  
  const booksWithRatings = yearBooks.filter(b => b.myRating && b.myRating > 0);
  const booksWithPages = yearBooks.filter(b => b.pages && b.pages > 0);
  
  // Total pages
  const pagesRead = booksWithPages.reduce((sum, b) => sum + (b.pages || 0), 0);
  
  // Average rating
  const totalRating = booksWithRatings.reduce((sum, b) => sum + (b.myRating || 0), 0);
  const averageRating = booksWithRatings.length > 0 
    ? Math.round((totalRating / booksWithRatings.length) * 100) / 100 
    : 0;
  
  // Top genres
  const genreCounts: Record<string, number> = {};
  for (const book of yearBooks) {
    for (const genre of book.genres) {
      genreCounts[genre] = (genreCounts[genre] || 0) + 1;
    }
  }
  const sortedGenres = Object.entries(genreCounts).sort((a, b) => b[1] - a[1]);
  const topGenreEntry = sortedGenres[0];
  const topGenre = topGenreEntry ? formatGenreName(topGenreEntry[0]) : 'Unknown';
  const topGenres = sortedGenres
    .slice(0, 8)
    .map(([genre, count]) => ({ genre: formatGenreName(genre), count }));
  
  // Top rated books (5 stars or highest rated)
  const topRatedBooks = [...yearBooks]
    .filter(b => b.myRating && b.myRating > 0)
    .sort((a, b) => (b.myRating || 0) - (a.myRating || 0))
    .slice(0, 5);
  
  // Monthly breakdown
  const monthlyCounts: Record<string, number> = {};
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  for (const book of yearBooks) {
    const month = readMonthIndex(book.dateRead);
    if (month !== null) {
      monthlyCounts[monthNames[month]] = (monthlyCounts[monthNames[month]] || 0) + 1;
    }
  }
  const monthlyBreakdown = monthNames.map(month => ({
    month,
    count: monthlyCounts[month] || 0,
  }));
  
  // Unique authors
  const uniqueAuthors = new Set(yearBooks.map(b => b.author).filter(Boolean)).size;
  
  // Longest and shortest books
  const sortedByPages = booksWithPages.sort((a, b) => (b.pages || 0) - (a.pages || 0));
  const longestBook = sortedByPages[0] || null;
  const shortestBook = sortedByPages[sortedByPages.length - 1] || null;
  
  return {
    year,
    booksRead: yearBooks.length,
    pagesRead,
    averageRating,
    topGenre,
    topGenres,
    topRatedBooks,
    monthlyBreakdown,
    uniqueAuthors,
    longestBook,
    shortestBook,
  };
}

/**
 * Get all years that have reading data
 */
export function getYearsWithData(books: Book[]): number[] {
  const years = new Set<number>();
  
  for (const book of books) {
    const year = readYear(book.dateRead);
    if (year !== null) {
      years.add(year);
    }
  }
  
  return Array.from(years).sort((a, b) => b - a); // Most recent first
}

