'use client';

import { useState, useRef, useCallback } from 'react';
import { Share2, Copy, Check, X, BookOpen, Flame, Download, Image } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FullAnalysis, Book } from '@/lib/types';
import html2canvas from 'html2canvas';

interface ShareCardProps {
  analysis: FullAnalysis;
  books: Book[];
  onClose: () => void;
}

function parseJsonFromRaw(raw: string) {
  try {
    let jsonStr = raw;
    const jsonMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) jsonStr = jsonMatch[1];
    const objectMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (objectMatch) jsonStr = objectMatch[0];
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

function extractHighlights(analysis: FullAnalysis, books: Book[]) {
  // Get reading stats
  const readBooks = books.filter(b => b.exclusiveShelf === 'read');
  const booksRead = readBooks.length;
  // Pages from read books only, to match the Stats page
  const totalPages = readBooks.reduce((sum, b) => sum + (b.pages || 0), 0);
  
  // Parse roast data
  let roastBullets: string[] = [];
  let summary = '';
  
  if (analysis.roast && 'raw' in analysis.roast) {
    const parsed = parseJsonFromRaw(analysis.roast.raw);
    if (parsed) {
      roastBullets = Array.isArray(parsed.roastBullets) ? parsed.roastBullets.slice(0, 2) : [];
      summary = parsed.readerSummary || '';
    }
  }
  
  // Parse insights for literary portrait and reader archetype
  let literaryPortrait = '';
  let readerArchetype = '';
  
  if (analysis.insights && 'raw' in analysis.insights) {
    const parsed = parseJsonFromRaw(analysis.insights.raw);
    if (parsed) {
      literaryPortrait = parsed.literaryPortrait || '';
      readerArchetype = parsed.readerArchetype || '';
    }
  }
  
  return {
    booksRead,
    totalPages,
    roastBullets,
    summary,
    literaryPortrait,
    readerArchetype,
  };
}

function generateShareText(highlights: ReturnType<typeof extractHighlights>): string {
  let text = `📚 My Reading Personality\n\n`;
  
  text += `📖 ${highlights.booksRead} books read`;
  if (highlights.totalPages > 0) {
    text += ` · ${highlights.totalPages.toLocaleString()} pages\n\n`;
  } else {
    text += `\n\n`;
  }
  
  if (highlights.summary) {
    text += `✨ Reader Summary:\n${highlights.summary}\n\n`;
  }
  
  if (highlights.literaryPortrait) {
    text += `📖 Literary Portrait:\n${highlights.literaryPortrait}\n\n`;
  }
  
  if (highlights.readerArchetype) {
    text += `🎭 Reader Archetype:\n${highlights.readerArchetype}\n\n`;
  }
  
  if (highlights.roastBullets.length > 0) {
    text += `🔥 The Roast:\n`;
    highlights.roastBullets.forEach((bullet: string) => {
      text += `• ${bullet}\n`;
    });
    text += `\n`;
  }
  
  text += `— via goodreads-analyst.vercel.app`;
  
  return text;
}

export function ShareButton({ analysis, books }: { analysis: FullAnalysis; books: Book[] }) {
  const [showModal, setShowModal] = useState(false);
  
  return (
    <>
      <Button 
        variant="outline" 
        size="sm" 
        onClick={() => setShowModal(true)}
        className="gap-2"
      >
        <Share2 className="w-4 h-4" />
        Share
      </Button>
      
      {showModal && (
        <ShareModal 
          analysis={analysis} 
          books={books} 
          onClose={() => setShowModal(false)} 
        />
      )}
    </>
  );
}

function ShareModal({ analysis, books, onClose }: ShareCardProps) {
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const highlights = extractHighlights(analysis, books);
  const shareText = generateShareText(highlights);
  
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };
  
  const captureImage = useCallback(async (): Promise<Blob | null> => {
    if (!previewRef.current) {
      console.error('Preview ref is null');
      return null;
    }
    
    try {
      const canvas = await html2canvas(previewRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        allowTaint: true,
        foreignObjectRendering: false,
      });
      
      return new Promise((resolve) => {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              console.error('toBlob returned null');
              // Fallback: try getting data URL and converting
              try {
                const dataUrl = canvas.toDataURL('image/png');
                fetch(dataUrl)
                  .then(res => res.blob())
                  .then(b => resolve(b))
                  .catch(() => resolve(null));
              } catch {
                resolve(null);
              }
            } else {
              resolve(blob);
            }
          },
          'image/png',
          1.0
        );
      });
    } catch (err) {
      console.error('Failed to capture image:', err);
      return null;
    }
  }, []);
  
  const handleSaveImage = useCallback(async () => {
    setSaving(true);
    try {
      const blob = await captureImage();
      if (!blob) throw new Error('Failed to capture');
      
      let sharedSuccessfully = false;
      
      // Try native share with file (works on mobile)
      if (navigator.share && navigator.canShare) {
        try {
          const file = new File([blob], 'my-reading-personality.png', { type: 'image/png' });
          const shareData = { files: [file] };
          
          if (navigator.canShare(shareData)) {
            await navigator.share(shareData);
            sharedSuccessfully = true;
          }
        } catch (shareErr) {
          // Native share failed or was cancelled, fall through to download
          if ((shareErr as Error).name === 'AbortError') {
            setSaving(false);
            return; // User cancelled, don't download
          }
          console.log('Native share not available, downloading instead');
        }
      }
      
      // Fallback: download the image
      if (!sharedSuccessfully) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'my-reading-personality.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Save failed:', err);
      alert('Failed to save image. Please try again.');
    }
    setSaving(false);
  }, [captureImage]);
  
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <Card className="w-full max-w-md max-h-[90vh] overflow-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <h3 className="font-bold text-lg">Share Your Results</h3>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded-full">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        {/* Preview Card - This gets captured as image */}
        {/* Using inline styles with RGB colors because html2canvas doesn't support lab() color function */}
        <div className="p-4">
          <div 
            ref={previewRef} 
            className="rounded-xl p-5"
            style={{ 
              background: 'linear-gradient(to bottom right, #eef2ff, #faf5ff)',
              border: '1px solid rgba(99, 102, 241, 0.2)',
              color: '#1f2937'
            }}
          >
            {/* Branding */}
            <div className="flex items-center gap-2 mb-4 pb-3" style={{ borderBottom: '1px solid rgba(99, 102, 241, 0.1)' }}>
              <BookOpen className="w-5 h-5" style={{ color: '#6366f1' }} />
              <span className="font-bold text-sm">Goodreads Analyzer</span>
            </div>
            
            {/* Stats Row */}
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="text-center">
                <p className="text-2xl font-bold" style={{ color: '#6366f1' }}>{highlights.booksRead}</p>
                <p className="text-xs" style={{ color: '#6b7280' }}>Books Read</p>
              </div>
              {highlights.totalPages > 0 && (
                <div className="text-center">
                  <p className="text-2xl font-bold" style={{ color: '#6366f1' }}>{(highlights.totalPages / 1000).toFixed(1)}k</p>
                  <p className="text-xs" style={{ color: '#6b7280' }}>Pages</p>
                </div>
              )}
            </div>
            
            {/* Reader Summary */}
            {highlights.summary && (
              <div className="mb-3">
                <p className="text-xs font-semibold mb-1" style={{ color: '#6366f1' }}>✨ Reader Summary</p>
                <p className="text-sm leading-relaxed">{highlights.summary}</p>
              </div>
            )}
            
            {/* Literary Portrait */}
            {highlights.literaryPortrait && (
              <div className="mb-3">
                <p className="text-xs font-semibold mb-1" style={{ color: '#059669' }}>📖 Literary Portrait</p>
                <p className="text-xs leading-relaxed" style={{ color: '#374151' }}>{highlights.literaryPortrait}</p>
              </div>
            )}
            
            {/* Reader Archetype */}
            {highlights.readerArchetype && (
              <div className="mb-3">
                <p className="text-xs font-semibold mb-1" style={{ color: '#9333ea' }}>🎭 Reader Archetype</p>
                <p className="text-xs leading-relaxed" style={{ color: '#374151' }}>{highlights.readerArchetype}</p>
              </div>
            )}
            
            {/* Roast Highlights */}
            {highlights.roastBullets.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: '#ea580c' }}>
                  <Flame className="w-3.5 h-3.5" />
                  The Roast
                </div>
                {highlights.roastBullets.map((bullet: string, i: number) => (
                  <p key={i} className="text-xs pl-1" style={{ color: '#374151', borderLeft: '2px solid rgba(251, 146, 60, 0.5)' }}>
                    {bullet}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
        
        {/* Actions */}
        <div className="p-4 pt-0 space-y-2">
          {/* Primary: Save/Share as Image */}
          <Button onClick={handleSaveImage} className="w-full gap-2" disabled={saving}>
            {saving ? (
              <>
                <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Image className="w-4 h-4" />
                Share as Image
              </>
            )}
          </Button>
          
          {/* Secondary: Copy text */}
          <Button variant="outline" onClick={handleCopy} className="w-full gap-2">
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Text Copied!' : 'Copy as Text'}
          </Button>
        </div>
      </Card>
    </div>
  );
}

