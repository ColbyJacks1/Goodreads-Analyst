import { describe, it, expect } from 'vitest';
import { bookInitials, placeholderTone } from '@/lib/book-placeholder';

describe('book placeholders', () => {
  it('makes initials', () => {
    expect(bookInitials('The Great Gatsby')).toBe('TG');
    expect(bookInitials('Dune')).toBe('DU');
    expect(bookInitials('')).toBe('?');
  });
  it('picks the same tone for the same title', () => {
    expect(placeholderTone('Circe')).toBe(placeholderTone('Circe'));
    expect(['coral', 'sun', 'mint', 'lilac']).toContain(placeholderTone('Anything'));
  });
});
