'use client';

import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { BookOpen, Sparkles, ExternalLink } from 'lucide-react';
import type { BookRecommendation, RecommendationsAnalysis } from '@/lib/types';

interface RecommendationCardProps {
  recommendation: BookRecommendation;
}

/** Goodreads search link for a book. */
export function goodreadsSearchUrl(title: string, author: string): string {
  return `https://www.goodreads.com/search?q=${encodeURIComponent(`${title} ${author}`)}`;
}

/** One recommendation, used on both the Analyze and Find Books pages. */
export function RecommendationCard({ recommendation }: RecommendationCardProps) {
  const [imageError, setImageError] = useState(false);
  const coverUrl = recommendation.coverUrl && !imageError ? recommendation.coverUrl : null;

  return (
    <Card className="w-full max-w-full overflow-hidden hover:shadow-md transition-shadow">
      <div className="flex flex-col sm:flex-row w-full">
        <div className="sm:w-32 flex-shrink-0 bg-muted">
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- covers come from Open Library, and next/image would add optimizer cost for no gain
            <img
              src={coverUrl}
              alt={`Cover of ${recommendation.title}`}
              loading="lazy"
              decoding="async"
              className="w-full h-48 sm:h-full object-cover"
              onError={() => setImageError(true)}
            />
          ) : (
            <div className="w-full h-48 sm:h-full sm:min-h-48 flex items-center justify-center">
              <BookOpen className="w-12 h-12 text-primary/40" />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 p-4 space-y-3 break-words">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-bold text-xl text-foreground">{recommendation.title}</h3>
              <p className="text-base text-foreground/70">{recommendation.author}</p>
            </div>
            <a
              href={goodreadsSearchUrl(recommendation.title, recommendation.author)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-shrink-0 inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-primary hover:bg-muted transition-colors"
            >
              Find on Goodreads
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          {recommendation.whyThisBook && (
            <div>
              <p className="text-sm font-medium text-primary mb-1">Why this book:</p>
              <p className="text-base">{recommendation.whyThisBook}</p>
            </div>
          )}

          {recommendation.connectionToReading && (
            <div>
              <p className="text-sm font-medium text-primary mb-1">Connection to your reading:</p>
              <p className="text-base text-foreground/75">{recommendation.connectionToReading}</p>
            </div>
          )}

          {recommendation.whatToExpect && (
            <div className="p-3 bg-primary/5 rounded-lg border border-primary/10">
              <p className="text-sm font-medium text-primary mb-1">What to expect:</p>
              <p className="text-base text-foreground/80">{recommendation.whatToExpect}</p>
            </div>
          )}

          {recommendation.themes && recommendation.themes.length > 0 && (
            <div className="flex flex-wrap gap-1.5 max-w-full">
              {recommendation.themes.map((theme, i) => (
                <Badge key={i} variant="secondary" className="text-sm max-w-full truncate">
                  {theme}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

type RecommendationListProps = RecommendationsAnalysis;

export function RecommendationList({ recommendations, genreExpansion }: RecommendationListProps) {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <div className="p-3 rounded-lg bg-primary/10">
          <Sparkles className="w-7 h-7 text-primary" />
        </div>
        <div>
          <h2 className="text-2xl font-bold">Curated Book Recommendations</h2>
          <p className="text-base text-foreground/70">
            {recommendations.length} books picked just for you
          </p>
        </div>
      </div>
      
      {/* Recommendation Cards */}
      <div className="space-y-4">
        {recommendations.map((rec, index) => (
          <RecommendationCard key={`${rec.title}-${index}`} recommendation={rec} />
        ))}
      </div>
      
      {/* Genre Expansion */}
      {genreExpansion && (
        <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20">
          <CardContent className="p-6">
            <div className="flex items-start gap-4">
              <div className="p-2.5 rounded-lg bg-primary/20 flex-shrink-0">
                <BookOpen className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <h3 className="font-bold text-xl mb-3 text-primary">Expand Your Horizons</h3>
                <p className="text-base text-foreground/80 leading-relaxed">
                  {genreExpansion}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
