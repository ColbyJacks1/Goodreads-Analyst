// A made-up Readwise Books library, used by tests and by READWISE_MOCK=1.
// Not anyone's real data. It covers every shelf, quarter-star ratings,
// date-only timestamps, missing catalog matches and odd sessions.

import type { ReadwiseBook, ReadwiseSession } from './types';

type Row = [
  id: number,
  title: string,
  author: string,
  status: string,
  rating: number | null,
  started: string | null,
  finished: string | null,
  isbn: string | null,
  pages: number | null,
  published: string | null,
  origin?: string,
  review?: string,
];

// Dates are UTC. "T00:00:00Z" ones look like Goodreads imports.
const ROWS: Row[] = [
  [101, 'Project Hail Mary', 'Andy Weir', 'finished', 4.75, '2026-01-03T02:10:00Z', '2026-01-19T05:40:00Z', '9780593135204', 476, '2021-05-04', 'manual', 'Pure fun. The friendship carries it.'],
  [102, 'The Name of the Wind', 'Patrick Rothfuss', 'finished', 4.5, '2026-01-20T03:00:00Z', '2026-02-14T06:30:00Z', '9780756404741', 662, '2007-03-27'],
  [103, 'Piranesi', 'Susanna Clarke', 'finished', 5, '2026-02-15T01:00:00Z', '2026-02-24T04:15:00Z', '9781635575996', 272, '2020-09-15', 'manual', 'Strange and lovely. Read it in a week of late nights.'],
  [104, 'Klara and the Sun', 'Kazuo Ishiguro', 'finished', 3.75, '2026-02-25T02:00:00Z', '2026-03-10T03:20:00Z', '9780593318171', 303, '2021-03-02'],
  [105, 'The Midnight Library', 'Matt Haig', 'finished', 3, '2026-03-11T01:30:00Z', '2026-03-20T04:00:00Z', '9780525559474', 304, '2020-09-29', 'manual', 'Nice idea, very neat bow on top.'],
  [106, 'Educated', 'Tara Westover', 'finished', 4.25, '2026-03-21T02:00:00Z', '2026-04-08T05:00:00Z', '9780399590504', 334, '2018-02-20'],
  [107, 'Dune', 'Frank Herbert', 'finished', 4.5, '2026-04-09T01:00:00Z', '2026-05-11T06:00:00Z', '9780441172719', 688, '1965-08-01'],
  [108, 'Tomorrow, and Tomorrow, and Tomorrow', 'Gabrielle Zevin', 'finished', 4, '2026-05-12T02:00:00Z', '2026-05-30T04:30:00Z', '9780593321201', 416, '2022-07-05'],
  [109, 'The Seven Husbands of Evelyn Hugo', 'Taylor Jenkins Reid', 'finished', 3.5, '2026-06-01T01:00:00Z', '2026-06-09T03:00:00Z', '9781501161933', 400, '2017-06-13'],
  [110, 'Mistborn: The Final Empire', 'Brandon Sanderson', 'finished', 4.25, '2026-06-10T02:00:00Z', '2026-07-02T05:00:00Z', '9780765311788', 541, '2006-07-17'],
  [111, 'A Psalm for the Wild-Built', 'Becky Chambers', 'finished', 4, '2026-07-03T01:00:00Z', '2026-07-06T03:00:00Z', '9781250236210', 160, '2021-07-13'],
  [112, 'The Martian', 'Andy Weir', 'finished', 4.5, '2026-07-07T02:00:00Z', '2026-07-21T04:00:00Z', '9780553418026', 387, '2014-02-11'],
  [113, 'Circe', 'Madeline Miller', 'finished', 4, '2026-07-22T01:00:00Z', '2026-08-12T05:00:00Z', '9780316556347', 393, '2018-04-10'],
  [114, 'Sea of Tranquility', 'Emily St. John Mandel', 'finished', 3.75, '2026-08-13T02:00:00Z', '2026-08-22T03:00:00Z', '9780593321447', 255, '2022-04-05'],
  [115, 'The Way of Kings', 'Brandon Sanderson', 'finished', 5, '2026-08-23T01:00:00Z', '2026-10-04T06:00:00Z', '9780765326355', 1007, '2010-08-31'],
  [116, 'Babel', 'R. F. Kuang', 'did_not_finish', 2, '2026-10-05T02:00:00Z', '2026-10-15T03:00:00Z', '9780063021426', 545, '2022-08-23', 'manual', 'The footnotes won.'],
  [117, 'Throne of Glass', 'Sarah J. Maas', 'finished', 3, '2025-10-24T00:00:00Z', '2025-11-16T00:00:00Z', '9781599909394', 416, '2012-08-07', 'goodreads'],
  [118, 'The Hobbit', 'J.R.R. Tolkien', 'finished', 4, '2025-06-02T00:00:00Z', '2025-06-20T00:00:00Z', '9780547928227', 300, '2012-09-18', 'goodreads'],
  [119, 'Normal People', 'Sally Rooney', 'finished', 3.25, '2025-08-01T00:00:00Z', '2025-08-09T00:00:00Z', '9781984822185', 273, '2019-04-16', 'goodreads'],
  [120, 'Gideon the Ninth', 'Tamsyn Muir', 'did_not_finish', null, '2025-09-01T00:00:00Z', '2025-09-10T00:00:00Z', '9781250313188', 448, '2019-09-10', 'goodreads'],
  [121, 'A Local Zine With No Catalog Match', 'Sam Example', 'finished', 4, '2026-10-16T01:00:00Z', '2026-10-17T03:00:00Z', null, null, null, 'uploaded_ebook'],
  [122, 'The Left Hand of Darkness', 'Ursula K. Le Guin', 'currently_reading', null, '2026-11-20T02:00:00Z', null, '9780441478125', 304, '1969-03-01'],
  [123, 'Fourth Wing', 'Rebecca Yarros', 'currently_reading', null, '2026-12-01T01:00:00Z', null, '9781649374042', 517, '2023-05-02'],
  [124, 'Infinite Jest', 'David Foster Wallace', 'paused', null, '2026-06-15T02:00:00Z', null, '9780316066525', 1079, '1996-02-01'],
  [125, 'Middlemarch', 'George Eliot', 'want_to_read', null, null, null, '9780141439549', 880, '2003-04-29'],
  [126, 'The Overstory', 'Richard Powers', 'want_to_read', null, null, null, '9780393635522', 502, '2018-04-03'],
  [127, 'Station Eleven', 'Emily St. John Mandel', 'want_to_read', null, null, null, '9780804172448', 333, '2015-06-02'],
  [128, 'Lonesome Dove', 'Larry McMurtry', 'interested', null, null, null, '9781439195260', 858, '2010-11-30'],
  [129, 'Some Uploaded Article Collection', 'Various', 'unsorted', null, null, null, null, null, null, 'uploaded_ebook'],
  [130, 'A Book I Deleted', 'Someone Else', 'deleted', 4, null, null, '9780000000002', 100, '2020-01-01'],
];

export function mockReadwiseBooks(): ReadwiseBook[] {
  return ROWS.map(([id, title, author, status, rating, started, finished, isbn, pages, published, origin, review]) => ({
    id,
    title,
    author,
    status,
    rating,
    review: review ?? null,
    started_reading_at: started,
    finished_reading_at: finished,
    // Goodreads imports all landed on one day, like the real thing.
    created: origin === 'goodreads' ? '2026-10-29T19:35:10Z' : (started ?? '2026-09-01T12:00:00Z'),
    creation_origin: origin ?? 'manual',
    manual_total_pages: null,
    product: isbn || pages || published ? { isbn, page_count: pages, publishing_date: published } : null,
  }));
}

/** Small seeded random numbers, so the mock library is the same every time. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Local start hours, weighted toward evenings and late nights.
const HOURS = [7, 7, 12, 13, 18, 19, 20, 20, 21, 21, 21, 22, 22, 23, 23, 0, 1];
const DEVICES = ['Handset', 'Handset', 'Handset', 'Tablet', 'Tablet', null];

/**
 * Sessions for the 2026 books (Readwise imports from Goodreads have none).
 * Times are Chicago local, written with a fixed -06:00 offset.
 */
export function mockReadwiseSessions(): ReadwiseSession[] {
  const random = seeded(42);
  const sessions: ReadwiseSession[] = [];
  let id = 9000;

  for (const [bookId, , , status, , started, finished, , pages, , origin] of ROWS) {
    if (!started || origin === 'goodreads' || status === 'deleted') continue;
    const start = Date.parse(started);
    const end = finished ? Date.parse(finished) : Date.parse('2026-12-20T05:00:00Z');
    const days = Math.max(1, Math.round((end - start) / 86_400_000));
    // About one session per 30 pages, at least 2
    const count = Math.max(2, Math.round((pages ?? 120) / 30 * (status === 'finished' ? 1 : 0.4)));
    const goal = status === 'finished' ? 1 : status === 'did_not_finish' ? 0.35 : 0.3 + random() * 0.3;
    let pct = 0;

    for (let i = 0; i < count; i++) {
      const dayOffset = Math.floor((i / count) * days);
      const day = new Date(start + dayOffset * 86_400_000);
      const ymd = day.toISOString().slice(0, 10);
      const hour = HOURS[Math.floor(random() * HOURS.length)];
      const minute = Math.floor(random() * 60);
      const seconds = Math.round((10 + random() * 50) * 60);
      const next = i === count - 1 ? goal : Math.min(goal, pct + (goal / count) * (0.6 + random() * 0.8));
      sessions.push({
        id: id++,
        book_id: bookId,
        started_at: `${ymd}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00-06:00`,
        total_time_seconds: seconds,
        timezone: 'America/Chicago',
        local_date: ymd,
        percent_at_start: pct,
        percent_at_end: next,
        device_type: DEVICES[Math.floor(random() * DEVICES.length)],
        is_deleted: false,
      });
      pct = next;
    }
  }

  // Odd cases the mapper must skip or handle
  sessions.push(
    { id: 1, book_id: 101, started_at: '2026-01-05T03:00:00Z', total_time_seconds: 900, timezone: 'America/Chicago', local_date: '2026-01-04', percent_at_start: 0.1, percent_at_end: 0.12, device_type: 'Handset', is_deleted: true },
    { id: 2, book_id: 999, started_at: '2026-01-05T03:00:00Z', total_time_seconds: 900, timezone: 'America/Chicago', local_date: '2026-01-04', percent_at_start: 0, percent_at_end: 0.1, device_type: 'Handset', is_deleted: false },
    { id: 3, book_id: 101, started_at: '2026-01-06T03:00:00Z', total_time_seconds: 0, timezone: 'America/Chicago', local_date: '2026-01-05', percent_at_start: 0.2, percent_at_end: 0.2, device_type: 'Handset', is_deleted: false },
    { id: 4, book_id: 130, started_at: '2026-01-06T03:00:00Z', total_time_seconds: 600, timezone: 'America/Chicago', local_date: '2026-01-05', percent_at_start: 0, percent_at_end: 0.1, device_type: 'Handset', is_deleted: false },
  );
  return sessions;
}
