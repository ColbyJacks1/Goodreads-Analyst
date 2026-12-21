'use client';

import { useId, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useCooldown } from '@/lib/use-cooldown';
import { rewriteSection } from '@/lib/background-analysis';
import { MAX_NOTE_CHARS } from '@/lib/ai/limits';
import type { AnalysisSection } from '@/lib/ai/schemas';
import type { Book } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { CooldownNote, cooldownLabel } from '@/components/recommendations/cooldown-note';

const COOLDOWN_SECONDS = 30;

const PLACEHOLDER: Record<AnalysisSection, string> = {
  roast: 'For example: go harder on my TBR pile, or leave my romance phase alone.',
  picks: 'For example: no more sci-fi, or more short books.',
  profile: 'For example: I\'m 25, not 40. Or: you leaned on the same few books.',
  insights: 'For example: you missed my poetry phase.',
};

interface RewriteControlsProps {
  section: AnalysisSection;
  books: Book[];
  /** Button text, such as "Try again" or "New picks". */
  label?: string;
  className?: string;
}

/** "Try again" for one section, with an optional note on what to change. */
export function RewriteControls({ section, books, label = 'Try again', className }: RewriteControlsProps) {
  const { remaining, start } = useCooldown(COOLDOWN_SECONDS, `rewrite-${section}`);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const noteId = useId();
  const waiting = remaining > 0;

  const go = (withNote: string) => {
    if (waiting) return;
    start();
    rewriteSection(section, books, withNote);
    setNote('');
    setNoteOpen(false);
  };

  return (
    <div className={cn('mt-12 flex flex-col items-center', className)}>
      {noteOpen ? (
        <form
          className="w-full max-w-xl"
          onSubmit={e => {
            e.preventDefault();
            go(note);
          }}
        >
          <label htmlFor={noteId} className="mb-2 block text-[15px] font-semibold">What should change?</label>
          <textarea
            id={noteId}
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder={PLACEHOLDER[section]}
            rows={3}
            maxLength={MAX_NOTE_CHARS}
            autoFocus
            className={cn(
              'w-full resize-none rounded-[20px] border-2 border-ink bg-white px-4 py-3 text-base',
              'focus:outline-none focus:ring-[3px] focus:ring-coral',
              'placeholder:text-ink-muted',
            )}
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-ink-muted">{note.length}/{MAX_NOTE_CHARS}</p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setNoteOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={waiting || !note.trim()}>
                <RefreshCw className="size-4" aria-hidden="true" />
                {cooldownLabel(remaining, label)}
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button variant="outline" onClick={() => go('')} disabled={waiting}>
            <RefreshCw className="size-4" aria-hidden="true" />
            {cooldownLabel(remaining, label)}
          </Button>
          <Button variant="link" onClick={() => setNoteOpen(true)}>
            {label} with a note
          </Button>
        </div>
      )}
      <CooldownNote remaining={remaining} />
    </div>
  );
}
