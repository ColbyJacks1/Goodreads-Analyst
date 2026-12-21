'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';
import { Book } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { formatGenreName } from '@/lib/genre-normalizer';
import { formatReadDate } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { getCoverUrl } from '@/lib/covers';
import { bookInitials, placeholderTone, TONE_CLASS } from '@/lib/book-placeholder';

interface BookCardProps {
  book: Book;
  showGenres?: boolean;
  compact?: boolean;
}

function getBookInitials(title: string): string {
  return bookInitials(title);
}

/** 4 -> "4", 3.75 -> "3.75" */
function formatRating(rating: number): string {
  return String(Math.round(rating * 100) / 100);
}

function getPlaceholderColor(title: string): string {
  return TONE_CLASS[placeholderTone(title)];
}

export function BookCard({ book, showGenres = true, compact = false }: BookCardProps) {
  // Tracked per URL, so a cover found later replaces one that failed.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  
  const renderRating = () => {
    if (!book.myRating) return null;
    const rating = book.myRating;

    return (
      <div className="flex items-center gap-1" role="img" aria-label={`${formatRating(rating)} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((star) => {
          // How much of this star to fill, 0 to 1. Readwise ratings can be quarter stars.
          const fill = Math.min(1, Math.max(0, rating - (star - 1)));
          return (
            <span key={star} className="relative inline-block w-3.5 h-3.5" aria-hidden="true">
              <Star className="absolute inset-0 w-3.5 h-3.5 text-ink/25" />
              {fill > 0 && (
                <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                  <Star className="w-3.5 h-3.5 fill-ink text-ink" />
                </span>
              )}
            </span>
          );
        })}
        {!Number.isInteger(rating) && (
          <span className="ml-0.5 text-xs font-semibold text-ink-muted">{formatRating(rating)}</span>
        )}
      </div>
    );
  };
  
  const cover = getCoverUrl(book);
  const coverUrl = cover && cover !== failedUrl ? cover : null;
  const imageLoaded = coverUrl !== null && coverUrl === loadedUrl;
  
  if (compact) {
    return (
      <div className="flex items-center gap-3 p-3 bg-white rounded-[18px] border-2 border-ink hover:bg-sand transition-colors">
        {/* Cover */}
        <div className="w-10 h-14 flex-shrink-0 rounded-md border-2 border-ink overflow-hidden">
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- covers come from Open Library, and next/image would add optimizer cost for no gain
            <img
              src={coverUrl}
              alt={book.title}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
              onError={() => setFailedUrl(coverUrl)}
            />
          ) : (
            <div className={cn(
              'w-full h-full flex items-center justify-center',
              getPlaceholderColor(book.title)
            )}>
              <span className="text-xs font-bold text-ink">{getBookInitials(book.title)}</span>
            </div>
          )}
        </div>
        
        {/* Info */}
        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-sm truncate">{book.title}</h4>
          <p className="text-xs text-muted-foreground truncate">{book.author}</p>
        </div>
        
        {/* Rating */}
        {book.myRating && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Star className="w-3 h-3 fill-ink text-ink" aria-hidden="true" />
            {formatRating(book.myRating)}
          </div>
        )}
      </div>
    );
  }
  
  return (
    <div className="group lift bg-white rounded-[20px] border-2 border-ink overflow-hidden">
      {/* Cover Image */}
      <div className="aspect-[2/3] bg-sand relative overflow-hidden border-b-2 border-ink">
        {coverUrl ? (
          <>
            {/* Show placeholder while loading */}
            {!imageLoaded && (
              <div className={cn(
                'absolute inset-0 flex flex-col items-center justify-center',
                getPlaceholderColor(book.title)
              )}>
                <span className="font-display text-3xl font-extrabold text-ink">{getBookInitials(book.title)}</span>
              </div>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element -- covers come from Open Library, and next/image would add optimizer cost for no gain */}
            <img
              src={coverUrl}
              alt={book.title}
              loading="lazy"
              decoding="async"
              className={cn(
                'w-full h-full object-cover',
                !imageLoaded && 'opacity-0'
              )}
              onLoad={() => setLoadedUrl(coverUrl)}
              onError={() => setFailedUrl(coverUrl)}
            />
          </>
        ) : (
          <div className={cn(
            'w-full h-full flex flex-col items-center justify-center p-4 text-center',
            getPlaceholderColor(book.title)
          )}>
            <span className="font-display text-3xl font-extrabold text-ink mb-2">{getBookInitials(book.title)}</span>
            <span className="text-xs text-ink/80 line-clamp-2 px-2">{book.title}</span>
          </div>
        )}
      </div>
      
      {/* Content */}
      <div className="p-4 space-y-2">
        <h3 className="font-display text-base font-semibold line-clamp-2 leading-tight tracking-[-0.02em]">{book.title}</h3>
        <p className="text-sm text-ink-muted">{book.author}</p>
        
        {/* Rating */}
        {renderRating()}
        
        {/* Date Read */}
        {book.dateRead && (
          <p className="text-[13px] text-ink-muted">
            Read: {formatReadDate(book.dateRead)}
          </p>
        )}
        
        {/* Genres */}
        {showGenres && book.genres.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {book.genres.slice(0, 3).map((genre) => (
              <Badge key={genre} variant="secondary" className="px-2 py-0.5 text-xs">
                {formatGenreName(genre)}
              </Badge>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

