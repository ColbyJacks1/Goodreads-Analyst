// Flat cover placeholders: an accent color picked from the title, plus initials.

export type PlaceholderTone = 'coral' | 'sun' | 'mint' | 'lilac';

const TONES: PlaceholderTone[] = ['coral', 'sun', 'mint', 'lilac'];

export const TONE_HEX: Record<PlaceholderTone, string> = {
  coral: '#FF7A59',
  sun: '#FFD23F',
  mint: '#9FE3C9',
  lilac: '#C9B8FF',
};

export const TONE_CLASS: Record<PlaceholderTone, string> = {
  coral: 'bg-coral',
  sun: 'bg-sun',
  mint: 'bg-mint',
  lilac: 'bg-lilac',
};

/** Same title, same color, every time. */
export function placeholderTone(title: string): PlaceholderTone {
  const hash = title.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return TONES[hash % TONES.length];
}

/** Two letters from the title: first letters of the first two words, or the first two letters of a one-word title. */
export function bookInitials(title: string): string {
  const words = title.split(/\s+/).filter(w => w.length > 0);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].substring(0, 2).toUpperCase();
  return words.slice(0, 2).map(w => w[0]).join('').toUpperCase();
}
