// Turns Open Library subjects into the app's genres.
//
// Open Library returns 20 to 120 subjects per work in no useful order, so the
// genres are picked by score: each subject votes for at most one genre, and
// the 3 genres with the most votes win. Plain "fiction" only counts when
// nothing more specific scored.
//
// Keys match whole words or phrases only. "art" would match "Martial arts"
// and "war" would match "Software", so short ambiguous keys are left out.

const SUBJECT_TO_GENRE: Record<string, string> = {
  // Fiction
  'fiction': 'fiction',
  'literature': 'fiction',
  'novels': 'fiction',
  'novel': 'fiction',
  'literary fiction': 'fiction',
  'general fiction': 'fiction',
  'american literature': 'fiction',
  'english literature': 'fiction',
  'british literature': 'fiction',
  'science fiction': 'science_fiction',
  'fiction science fiction': 'science_fiction',
  'sci fi': 'science_fiction',
  'scifi': 'science_fiction',
  'space opera': 'science_fiction',
  'dystopian': 'science_fiction',
  'dystopias': 'science_fiction',
  'cyberpunk': 'science_fiction',
  'fantasy': 'fantasy',
  'fantasy fiction': 'fantasy',
  'epic fantasy': 'fantasy',
  'urban fantasy': 'fantasy',
  'high fantasy': 'fantasy',
  'dark fantasy': 'fantasy',
  'mystery': 'mystery',
  'mystery fiction': 'mystery',
  'detective': 'mystery',
  'detective and mystery stories': 'mystery',
  'detective fiction': 'mystery',
  'crime': 'mystery',
  'crime fiction': 'mystery',
  'thriller': 'thriller',
  'thrillers': 'thriller',
  'suspense': 'thriller',
  'psychological thriller': 'thriller',
  'romance': 'romance',
  'love stories': 'romance',
  'romantic fiction': 'romance',
  'contemporary romance': 'romance',
  'historical fiction': 'historical_fiction',
  'fiction historical': 'historical_fiction',
  'historical novel': 'historical_fiction',
  'history': 'history',
  'world war': 'history',
  'military history': 'history',
  'military': 'history',
  'horror': 'horror',
  'horror fiction': 'horror',
  'horror tales': 'horror',
  'supernatural': 'horror',
  'gothic': 'horror',
  'adventure': 'adventure',
  'adventure stories': 'adventure',

  // Non-fiction
  'biography': 'biography',
  'biographies': 'biography',
  'autobiography': 'biography',
  'autobiographies': 'biography',
  'memoir': 'biography',
  'memoirs': 'biography',
  'philosophy': 'philosophy',
  'philosophers': 'philosophy',
  'ethics': 'philosophy',
  'science': 'science',
  'popular science': 'science',
  'physics': 'science',
  'biology': 'science',
  'chemistry': 'science',
  'natural history': 'science',
  'psychology': 'psychology',
  'self help': 'self_help',
  'personal development': 'self_help',
  'business': 'business',
  'economics': 'business',
  'finance': 'business',
  'management': 'business',
  'politics': 'politics',
  'political science': 'politics',
  'religion': 'religion',
  'spirituality': 'religion',
  'christianity': 'religion',
  'buddhism': 'religion',
  'art history': 'art',
  'artists': 'art',
  'poetry': 'poetry',
  'poems': 'poetry',
  'humor': 'humor',
  'humour': 'humor',
  'comedy': 'humor',
  'humorous fiction': 'humor',
  'travel': 'travel',
  'cooking': 'cookbook',
  'cookbooks': 'cookbook',
  'cookery': 'cookbook',

  // Age groups
  'young adult': 'young_adult',
  'young adult fiction': 'young_adult',
  'juvenile fiction': 'children',
  'childrens fiction': 'children',
  'childrens literature': 'children',
  'picture books': 'children',

  // Other
  'classics': 'classics',
  'classic literature': 'classics',
  'graphic novels': 'comics',
  'comics': 'comics',
  'manga': 'comics',
};

/** Lowercase, no apostrophes, every other non-letter becomes a space. */
function words(value: string): string {
  return value
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Longer keys first, so "science fiction" wins over "science" and "fiction".
const KEYS = Object.keys(SUBJECT_TO_GENRE)
  .map(key => ({ key: words(key), genre: SUBJECT_TO_GENRE[key] }))
  .sort((a, b) => b.key.length - a.key.length);

/** The genre one subject points to, or null. A specific genre beats plain fiction. */
export function genreForSubject(subject: string): string | null {
  const padded = ` ${words(subject)} `;
  let fallback: string | null = null;
  for (const { key, genre } of KEYS) {
    if (!padded.includes(` ${key} `)) continue;
    if (genre !== 'fiction') return genre;
    fallback ??= genre;
  }
  return fallback;
}

/** Up to 3 genres for a list of subjects, picked by how many subjects point to each. */
export function mapSubjectsToGenres(subjects: string[], max = 3): string[] {
  const scores = new Map<string, number>();
  for (const subject of subjects) {
    const genre = genreForSubject(subject);
    if (genre) scores.set(genre, (scores.get(genre) ?? 0) + 1);
  }
  const specific = [...scores.entries()].filter(([genre]) => genre !== 'fiction');
  if (specific.length === 0) return scores.has('fiction') ? ['fiction'] : [];
  // Map keeps insertion order, and sort is stable, so ties go to the subject seen first.
  return specific.sort((a, b) => b[1] - a[1]).slice(0, max).map(([genre]) => genre);
}
