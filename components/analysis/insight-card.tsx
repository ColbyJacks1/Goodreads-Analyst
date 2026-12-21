'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Lightbulb, BookMarked, Clock, Fingerprint, Brain, Eye, TrendingUp } from 'lucide-react';
import type { InsightsAnalysis } from '@/lib/types';

interface InsightCardProps {
  insights: InsightsAnalysis;
}

export function InsightCard({ insights: insightsData }: InsightCardProps) {
  const insightSections = [
    { key: 'portrait', title: 'Literary Portrait', icon: <BookMarked className="w-6 h-6 text-emerald-500" />, content: insightsData.literaryPortrait },
    { key: 'themes', title: 'Dominant Themes', icon: <Lightbulb className="w-6 h-6 text-amber-500" />, content: insightsData.dominantThemes },
    { key: 'journey', title: 'Reading Journey', icon: <Clock className="w-6 h-6 text-blue-500" />, content: insightsData.readingJourney },
    { key: 'archetype', title: 'Reader Archetype', icon: <Fingerprint className="w-6 h-6 text-purple-500" />, content: insightsData.readerArchetype },
    { key: 'intellectual', title: 'Intellectual Profile', icon: <Brain className="w-6 h-6 text-rose-500" />, content: insightsData.intellectualProfile },
    { key: 'hidden', title: 'Hidden Patterns', icon: <Eye className="w-6 h-6 text-indigo-500" />, content: insightsData.hiddenPatterns },
    { key: 'growth', title: 'Growth Areas', icon: <TrendingUp className="w-6 h-6 text-teal-500" />, content: insightsData.growthAreas },
  ].filter(s => s.content);
  
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {insightSections.map((section) => (
          <Card key={section.key} className="h-fit">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-bold flex items-center gap-3">
                {section.icon}
                {section.title}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-base text-foreground/80 leading-relaxed">
                {section.content}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
