'use client';

import { useMemo, useState } from 'react';
import { Share2 } from 'lucide-react';
import type { Book, FullAnalysis } from '@/lib/types';
import { calculateStats } from '@/lib/stats';
import { recentReads, pickRoastLine } from '@/lib/share-picks';
import { splitOnDash } from '@/lib/text';
import { Button } from '@/components/ui/button';
import { ShareDialog } from '@/components/share/share-dialog';
import type { CardStat } from '@/components/share/story-card';

interface ShareButtonProps {
  analysis: FullAnalysis;
  books: Book[];
}

/** "Share" on About you. Opens the reader type card as a story-sized image. */
export function ShareButton({ analysis, books }: ShareButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} className="shrink-0">
        <Share2 className="size-4" aria-hidden="true" />
        Share
      </Button>
      {open && <ProfileShareDialog analysis={analysis} books={books} onClose={() => setOpen(false)} />}
    </>
  );
}

function ProfileShareDialog({ analysis, books, onClose }: ShareButtonProps & { onClose: () => void }) {
  const stats = useMemo(() => calculateStats(books), [books]);
  const coverBooks = useMemo(() => recentReads(books, 5), [books]);

  const mbti = analysis.profile?.personality.myersBriggs.type;
  const [archetypeName] = splitOnDash(analysis.insights?.readerArchetype ?? '');
  const title = archetypeName || mbti || 'My reading, roasted';

  const cardStats: CardStat[] = [{ label: 'Books read', value: stats.booksRead.toLocaleString(), color: 'paper' }];
  if (stats.booksWithRatings > 0) {
    cardStats.push({ label: 'Avg rating', value: stats.averageRating.toFixed(1), color: 'sun' });
  }
  if (stats.readingPace.booksWithPaceData > 0) {
    cardStats.push({ label: 'Days per book', value: stats.readingPace.averageDaysToRead.toLocaleString(), color: 'mint' });
  }

  return (
    <ShareDialog
      heading="Share your reader type"
      fileName="my-reader-type.png"
      shareText={archetypeName || mbti ? `My reader type is ${title}. What's yours?` : 'Here is what my bookshelf says about me.'}
      coverBooks={coverBooks}
      onClose={onClose}
      card={{
        background: 'lilac',
        chip: mbti ? `My reader type · ${mbti}` : 'My reader type',
        title,
        titleSize: title.length > 28 ? 34 : 40,
        sticker: pickRoastLine(analysis.roast?.roastBullets ?? []),
        stats: cardStats,
        footerQuestion: "What's your reader type?",
      }}
    />
  );
}
