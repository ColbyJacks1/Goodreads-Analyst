// Genre display helpers

/**
 * Format a normalized genre name for display
 * e.g., "science_fiction" -> "Science Fiction"
 */
export function formatGenreName(genre: string): string {
  return genre
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
