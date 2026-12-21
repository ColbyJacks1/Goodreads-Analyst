// Small helpers for splitting AI text into a heading and body.

/** Splits off the first sentence. The rest is trimmed, and empty when there is one sentence. */
export function splitFirstSentence(text: string): [string, string] {
  const trimmed = text.trim();
  const match = /^([\s\S]+?[.!?]["'\u201d\u2019)]?)\s+(?=\S)/.exec(trimmed);
  if (!match) return [trimmed, ''];
  return [match[1], trimmed.slice(match[0].length).trim()];
}

/** "The Philosophical Adventurer - You want..." -> ["The Philosophical Adventurer", "You want..."]. */
export function splitOnDash(text: string): [string, string] {
  const trimmed = text.trim();
  const i = trimmed.indexOf(' - ');
  if (i < 0) return [trimmed, ''];
  return [trimmed.slice(0, i).trim(), trimmed.slice(i + 3).trim()];
}

const NUMBER_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/** 3 -> "Three". Falls back to digits above ten. */
export function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}
