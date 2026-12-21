'use client';

import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { BookOpen, Sparkles, ExternalLink } from 'lucide-react';
import type { BookRecommendation, RecommendationsAnalysis } from '@/lib/types';

interface RecommendationCardProps {
  recommendation: BookRecommendation;
}

export function RecommendationCard({ recommendation }: RecommendationCardProps) {
  const [imageError, setImageError] = useState(false);
  
  const coverUrl = recommendation.coverUrl && !imageError 
    ? recommendation.coverUrl 
    : null;
  
  return (
    <Card className="w-full max-w-full overflow-hidden hover:shadow-md transition-shadow">
      <div className="flex flex-col sm:flex-row w-full">
        <div className="sm:w-32 flex-shrink-0 bg-muted">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={recommendation.title}
              className="w-full h-48 sm:h-full object-cover"
              onError={() => setImageError(true)}
            />
          ) : (
            <div className="w-full h-48 sm:h-full flex items-center justify-center">
              <BookOpen className="w-12 h-12 text-primary/40" />
            </div>
          )}
        </div>
        
        <div className="flex-1 min-w-0 p-4 space-y-3 overflow-hidden" style={{ maxWidth: 'calc(100% - 8rem)' }}>
          <div>
            <h3 className="font-bold text-xl text-foreground" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              {recommendation.title}
            </h3>
            <p className="text-base text-foreground/70" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              {recommendation.author}
            </p>
          </div>
          
          {recommendation.whyThisBook && (
            <div>
              <p className="text-sm font-medium text-primary mb-1">Why this book:</p>
              <p className="text-base" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                {recommendation.whyThisBook}
              </p>
            </div>
          )}
          
          {recommendation.connectionToReading && (
            <div>
              <p className="text-sm font-medium text-primary mb-1">Connection to your reading:</p>
              <p className="text-base text-foreground/75" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                {recommendation.connectionToReading}
              </p>
            </div>
          )}
          
          {recommendation.whatToExpect && (
            <div className="p-3 bg-primary/5 rounded-lg border border-primary/10">
              <p className="text-sm font-medium text-primary mb-1">What to expect:</p>
              <p className="text-base text-foreground/80" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                {recommendation.whatToExpect}
              </p>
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

function SingleRecommendationCard({ rec, index }: { rec: BookRecommendation; index: number }) {
  const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(`${rec.title} ${rec.author} book`)}`;
  
  return (
    <Card className="overflow-hidden hover:shadow-lg transition-all duration-200 border-l-4 border-l-primary/60">
      <CardContent className="p-5 overflow-hidden">
        {/* Header with number badge */}
        <div className="flex items-start gap-4 mb-4">
          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
            <span className="text-sm font-bold text-primary">{index + 1}</span>
          </div>
          <div className="flex-1 min-w-0 overflow-hidden">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-xl leading-tight text-foreground break-words">
                  {rec.title}
                </h3>
                <p className="text-base text-foreground/70 mt-0.5 break-words">by {rec.author}</p>
              </div>
              <a 
                href={searchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-shrink-0 p-2 rounded-lg hover:bg-muted transition-colors"
                title="Search for this book"
              >
                <ExternalLink className="w-4 h-4 text-primary/60" />
              </a>
            </div>
          </div>
        </div>
        
        {/* Why this book */}
        {rec.whyThisBook && (
          <div className="mb-4 pl-12 pr-2 overflow-hidden">
            <p className="text-sm font-semibold text-primary uppercase tracking-wide mb-1.5">
              Why this book
            </p>
            <p className="text-base text-foreground/90 leading-relaxed break-words">{rec.whyThisBook}</p>
          </div>
        )}
        
        {/* Connection to reading */}
        {rec.connectionToReading && (
          <div className="mb-4 pl-12 pr-2 overflow-hidden">
            <p className="text-sm font-semibold text-primary uppercase tracking-wide mb-1.5">
              Connection to your reading
            </p>
            <p className="text-base text-foreground/75 leading-relaxed break-words">{rec.connectionToReading}</p>
          </div>
        )}
        
        {/* Themes */}
        {rec.themes.length > 0 && (
          <div className="pl-12 pr-2 pt-1 overflow-hidden">
            <div className="flex flex-wrap gap-2">
              {rec.themes.map((theme, i) => (
                <Badge 
                  key={i} 
                  variant="secondary" 
                  className="text-sm px-3 py-1 bg-secondary/50"
                >
                  {theme}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </CardContent>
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
          <SingleRecommendationCard key={index} rec={rec} index={index} />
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
