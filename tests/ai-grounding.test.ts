import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  normalizeTitle, authorKey, buildLibraryIndex, isInLibrary,
  verifyPicks, groundRecommendations, hasSelfTalk, type Pick, type Verified,
} from '@/lib/ai/grounding';
import { toPromptBooks } from '@/lib/ai/library';
import { loadFixtureBooks } from './helpers';

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('normalizeTitle', () => {
  it('drops a series suffix', () => {
    expect(normalizeTitle('The Name of the Wind (The Kingkiller Chronicle, #1)')).toBe('name of the wind');
  });
  it('drops a subtitle', () => {
    expect(normalizeTitle('Sapiens: A Brief History of Humankind')).toBe('sapiens');
  });
  it('drops a leading article', () => {
    expect(normalizeTitle('A Man Called Ove')).toBe('man called ove');
    expect(normalizeTitle('An Absolutely Remarkable Thing')).toBe('absolutely remarkable thing');
  });
  it('removes accents and punctuation', () => {
    expect(normalizeTitle('Les Misérables')).toBe('les miserables');
    expect(normalizeTitle("The Wise Man's Fear")).toBe('wise mans fear');
    expect(normalizeTitle('Tomorrow, and Tomorrow, and Tomorrow')).toBe('tomorrow and tomorrow and tomorrow');
  });
});

describe('authorKey', () => {
  it('uses the last name', () => {
    expect(authorKey('Andy Weir')).toBe('weir');
    expect(authorKey('Gabriel García Márquez')).toBe('marquez');
    expect(authorKey('Martin Luther King Jr.')).toBe('king');
  });
});

describe('isInLibrary', () => {
  const index = buildLibraryIndex([
    { title: 'Dune (Dune, #1)', author: 'Frank Herbert' },
    { title: 'Circe', author: 'Madeline Miller' },
  ]);
  it('matches the same book across editions', () => {
    expect(isInLibrary({ title: 'Dune', author: 'Frank Herbert' }, index)).toBe(true);
  });
  it('keeps a book with the same title by a different author', () => {
    expect(isInLibrary({ title: 'Circe', author: 'Jane Smith' }, index)).toBe(false);
  });
});

describe('groundRecommendations', () => {
  const library = toPromptBooks(loadFixtureBooks());
  const pick = (title: string, author: string) => ({ title, author, whyThisBook: 'x', connectionToReading: 'y', themes: ['z'] });

  it('drops library books, started series, duplicates and invented books, keeps unknown, returns 5', async () => {
    const picks = [
      pick('Project Hail Mary', 'Andy Weir'), // read
      pick('Pachinko', 'Min Jin Lee'), // to-read
      pick('The Doors of Stone (The Kingkiller Chronicle, #3)', 'Patrick Rothfuss'), // started series
      pick('Invented Book', 'Nobody Real'), // not found
      pick('Book A', 'Author A'),
      pick('Book B', 'Author B'),
      pick('book a', 'A. Author A'), // duplicate of Book A
      pick('Book C', 'Author C'),
      pick('Book D', 'Author D'),
      pick('Book E', 'Author E'),
      pick('Book F', 'Author F'),
    ];
    const verify = vi.fn(async (list: Pick[]): Promise<Verified[]> => list.map(p => {
      if (p.title === 'Invented Book') return { status: 'not_found' };
      if (p.title === 'Book B') return { status: 'unknown' };
      return { status: 'found', coverUrl: `https://covers/${p.title}` };
    }));

    const result = await groundRecommendations(picks, library, { verify });
    const titles = result.map(r => r.title);

    expect(verify.mock.calls[0][0].map(p => p.title)).toEqual(['Invented Book', 'Book A', 'Book B', 'Book C', 'Book D', 'Book E', 'Book F']);
    expect(titles).toEqual(['Book A', 'Book C', 'Book D', 'Book E', 'Book F']);
    expect(result[0].coverUrl).toBe('https://covers/Book A');
  });

  it('drops books the user dismissed, across editions', async () => {
    const verify = async (list: Pick[]): Promise<Verified[]> => list.map(() => ({ status: 'found' }));
    const picks = [pick('The Glass Orchard', 'Ruth Calder'), pick('Book A', 'A'), pick('The Remains of the Day: A Novel', 'Kazuo Ishiguro')];
    expect((await groundRecommendations(picks, library, { verify })).map(r => r.title)).toHaveLength(3);
    const result = await groundRecommendations(picks, library, {
      verify,
      exclude: [{ title: 'Glass Orchard (Signed Edition)', author: 'R. Calder' }, { title: 'Remains of the Day', author: 'K. Ishiguro' }],
    });
    expect(result.map(r => r.title)).toEqual(['Book A']);
  });

  it('keeps up to want picks', async () => {
    const verify = async (list: Pick[]): Promise<Verified[]> => list.map(() => ({ status: 'found' }));
    const picks = Array.from({ length: 10 }, (_, i) => pick(`Spare ${i}`, `Writer ${i}`));
    const result = await groundRecommendations(picks, library, { verify, want: 8 });
    expect(result).toHaveLength(8);
  });

  it('puts unknown picks after found ones and returns fewer when few survive', async () => {
    const verify = async (list: Pick[]): Promise<Verified[]> =>
      list.map(p => (p.title === 'Book A' ? { status: 'unknown' } : { status: 'found' }));
    const result = await groundRecommendations([pick('Book A', 'A'), pick('Book B', 'B')], library, { verify });
    expect(result.map(r => r.title)).toEqual(['Book B', 'Book A']);
    expect(result[1].coverUrl).toBeUndefined();
  });
});

describe('verifyPicks', () => {
  function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }

  it('marks found, not found, rate limited and timed out picks', async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
      calls.push(url);
      const params = new URL(url).searchParams;
      const text = params.get('title') ?? params.get('q') ?? '';
      expect((init.headers as Record<string, string>)['User-Agent']).toContain('GoodreadsAnalyzer/1.0');
      if (text.startsWith('Real')) return json({ docs: [{ cover_i: 42 }] });
      if (text.startsWith('Fake')) return json({ docs: [] });
      if (text.startsWith('Limited')) return json({}, 429);
      // Slow: never answers until aborted.
      return new Promise<Response>((_, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    });

    const result = await verifyPicks(
      [
        { title: 'Real Book', author: 'A' },
        { title: 'Fake Book', author: 'B' },
        { title: 'Limited Book', author: 'C' },
        { title: 'Slow Book', author: 'D' },
      ],
      { fetchImpl, overallTimeoutMs: 300 },
    );

    expect(result[0]).toEqual({ status: 'found', coverUrl: 'https://covers.openlibrary.org/b/id/42-M.jpg' });
    expect(result[1]).toEqual({ status: 'not_found' });
    expect(result[2]).toEqual({ status: 'unknown' });
    expect(result[3]).toEqual({ status: 'unknown' });
    // The not-found pick was retried once with a free text query.
    expect(calls.filter(u => u.includes('Fake')).length).toBe(2);
    expect(calls.some(u => u.includes('q=Fake+Book+B'))).toBe(true);
  });

  it('finds a book on the second, looser search', async () => {
    const fetchImpl = async (url: string) =>
      new URL(url).searchParams.has('q') ? json({ docs: [{}] }) : json({ docs: [] });
    const [result] = await verifyPicks([{ title: 'X', author: 'Y' }], { fetchImpl });
    expect(result).toEqual({ status: 'found', coverUrl: undefined });
  });
});

describe('hasSelfTalk', () => {
  const pick = (whyThisBook: string, title = 'The Martian') => ({ title, author: 'Andy Weir', whyThisBook });

  it('catches the model thinking out loud', () => {
    expect(hasSelfTalk(pick('You loved Project Hail Mary. Wait, let me double-check the author rule: prefer new authors.'))).toBe(true);
    expect(hasSelfTalk(pick('Big survival energy. Let\'s pick Recursion instead\u2014Wait, no, Dark Matter.'))).toBe(true);
    expect(hasSelfTalk(pick('Hmm, maybe something lighter fits better.'))).toBe(true);
  });

  it('leaves normal picks alone', () => {
    expect(hasSelfTalk(pick('It shares the quiet ache of Never Let Me Go.'))).toBe(false);
    expect(hasSelfTalk(pick('You will not want to wait for the sequel.'))).toBe(false);
    expect(hasSelfTalk(pick('A cozy mystery that breaks the golden rule of the genre.'))).toBe(false);
    expect(hasSelfTalk(pick('A sharp, funny read.', 'Wait, What?'))).toBe(false);
  });

  it('drops those picks during grounding', async () => {
    const library = toPromptBooks(loadFixtureBooks());
    const picks = [
      pick('Wait, let me double-check the author rule.', 'Leaky Pick'),
      pick('A clean reason.', 'Clean Pick'),
    ];
    const verify = async (p: Pick[]): Promise<Verified[]> => p.map(() => ({ status: 'found' as const }));
    const result = await groundRecommendations(picks, library, { verify });
    expect(result.map(r => r.title)).toEqual(['Clean Pick']);
  });
});
