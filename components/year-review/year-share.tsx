'use client';

import { useMemo, useState } from 'react';
import { Share2 } from 'lucide-react';
import type { Book, YearStats, YearSummaryData } from '@/lib/types';
import { yearCoverBooks } from '@/lib/share-picks';
import { calculateYearStats } from '@/lib/stats';
import { yearChangeLine } from '@/lib/takeaways';
import { Button } from '@/components/ui/button';
import { ShareDialog } from '@/components/share/share-dialog';
import type { CardStat } from '@/components/share/story-card';

interface YearShareButtonProps {
  stats: YearStats;
  summary: YearSummaryData | null;
  books: Book[];
}

/** "Share my year" on Year review. Opens the year card as a story-sized image. */
export function YearShareButton({ stats, summary, books }: YearShareButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} className="gap-2">
        <Share2 className="size-4" aria-hidden="true" />
        Share my year
      </Button>
      {open && (
        <YearShareDialog stats={stats} summary={summary} books={books} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

function YearShareDialog({ stats, summary, books, onClose }: YearShareButtonProps & { onClose: () => void }) {
  const { year } = stats;
  const coverBooks = useMemo(() => yearCoverBooks(books, year, 5), [books, year]);
  const previousBooks = useMemo(() => calculateYearStats(books, year - 1).booksRead, [books, year]);
  const title = summary?.headline || `${stats.booksRead.toLocaleString()} ${stats.booksRead === 1 ? 'book' : 'books'} in ${year}`;

  const cardStats: CardStat[] = [{ label: 'Books', value: stats.booksRead.toLocaleString(), color: 'paper' }];
  if (stats.pagesRead > 0) cardStats.push({ label: 'Pages', value: stats.pagesRead.toLocaleString(), color: 'sun' });
  if (stats.topGenre && stats.topGenre !== 'Unknown') cardStats.push({ label: 'Top genre', value: stats.topGenre, color: 'mint' });

  return (
    <ShareDialog
      heading={`Share your ${year}`}
      fileName={`my-${year}-in-books.png`}
      shareText={`My ${year} in books: ${title}. How was yours?`}
      coverBooks={coverBooks}
      onClose={onClose}
      card={{
        background: 'lilac',
        chip: `My ${year} in books`,
        title,
        titleSize: title.length > 28 ? 32 : 40,
        sticker: yearChangeLine(stats.booksRead, previousBooks, year - 1),
        stats: cardStats,
        footerQuestion: 'How was your year in books?',
      }}
    />
  );
}
