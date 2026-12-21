'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Flame, Target, TrendingUp, Laugh } from 'lucide-react';
import type { RoastAnalysis } from '@/lib/types';

interface RoastCardProps {
  roast: RoastAnalysis;
}

export function RoastCard({ roast: roastData }: RoastCardProps) {
  return (
    <div className="space-y-6">
      {/* Reader Summary */}
      {roastData.readerSummary && (
        <Card className="border-amber-300 dark:border-amber-700 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-xl font-bold text-foreground">
              <Laugh className="w-6 h-6 text-amber-600" />
              Reader Summary
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg leading-relaxed text-foreground">{roastData.readerSummary}</p>
          </CardContent>
        </Card>
      )}
      
      {/* Literary Roast */}
      {roastData.roastBullets.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-xl font-bold">
              <Flame className="w-6 h-6 text-orange-500" />
              Literary Roast
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-4">
              {roastData.roastBullets.map((bullet, i) => (
                <li key={i} className="flex gap-3">
                  <span className="text-orange-500 mt-0.5 text-lg">🔥</span>
                  <span className="text-base leading-relaxed">{bullet}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      
      {/* Reading Habits Exposed */}
      {roastData.habitsExposed && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-xl font-bold text-foreground">
              <TrendingUp className="w-6 h-6 text-primary" />
              Reading Habits Exposed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4">
              {roastData.habitsExposed.mostReadGenre && (
                <div className="p-4 bg-secondary/50 rounded-lg border border-border/50">
                  <p className="text-base font-bold text-foreground">Most Read Genre: {roastData.habitsExposed.mostReadGenre}</p>
                  <p className="text-base text-foreground/80 mt-1">{roastData.habitsExposed.mostReadGenreComment}</p>
                </div>
              )}
              {roastData.habitsExposed.readingSpeed && (
                <div className="p-4 bg-secondary/50 rounded-lg border border-border/50">
                  <p className="text-base font-bold text-foreground">Reading Speed: {roastData.habitsExposed.readingSpeed}</p>
                  <p className="text-base text-foreground/80 mt-1">{roastData.habitsExposed.readingSpeedComment}</p>
                </div>
              )}
              {roastData.habitsExposed.ratingPattern && (
                <div className="p-4 bg-secondary/50 rounded-lg border border-border/50">
                  <p className="text-base font-bold text-foreground">Rating Pattern: {roastData.habitsExposed.ratingPattern}</p>
                  <p className="text-base text-foreground/80 mt-1">{roastData.habitsExposed.ratingPatternComment}</p>
                </div>
              )}
              {roastData.habitsExposed.bookSelectionMethod && (
                <div className="p-4 bg-secondary/50 rounded-lg border border-border/50">
                  <p className="text-base font-bold text-foreground">Book Selection: {roastData.habitsExposed.bookSelectionMethod}</p>
                  <p className="text-base text-foreground/80 mt-1">{roastData.habitsExposed.bookSelectionComment}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
      
      {/* Predictions */}
      {roastData.predictions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-xl font-bold">
              <Target className="w-6 h-6 text-purple-500" />
              Brutally Honest Predictions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-4">
              {roastData.predictions.map((prediction, i) => (
                <li key={i} className="flex gap-3">
                  <span className="text-purple-500 mt-0.5 text-lg">🔮</span>
                  <span className="text-base leading-relaxed">{prediction}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
