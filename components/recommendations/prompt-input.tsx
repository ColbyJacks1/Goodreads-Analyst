'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { MAX_PROMPT_CHARS } from '@/lib/ai/limits';
import { CooldownNote, cooldownLabel } from './cooldown-note';

interface PromptInputProps {
  onSubmit: (prompt: string) => void;
  disabled?: boolean;
  cooldownRemaining?: number;
}

const QUICK_PROMPTS = [
  'Beach read',
  'Mind-bending sci-fi',
  'Historical epic',
  'Cozy mystery',
  'Thought-provoking non-fiction',
  'Page-turner thriller',
  'Literary fiction',
  'Something funny',
];

export function PromptInput({ onSubmit, disabled = false, cooldownRemaining = 0 }: PromptInputProps) {
  // Waiting only blocks sending. Chips and the text box stay usable.
  const cannotSend = disabled || cooldownRemaining > 0;
  const [prompt, setPrompt] = useState('');
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim() && !cannotSend) {
      onSubmit(prompt.trim());
    }
  };
  
  const handleQuickPrompt = (quickPrompt: string) => {
    setPrompt(quickPrompt);
    if (!cannotSend) onSubmit(quickPrompt);
  };
  
  return (
    <div className="space-y-4">
      {/* Quick prompt chips */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((quickPrompt) => {
          const selected = prompt === quickPrompt;
          return (
            <Badge key={quickPrompt} variant={selected ? 'default' : 'secondary'} asChild>
              <button
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() => handleQuickPrompt(quickPrompt)}
                className={cn(
                  'min-h-11 cursor-pointer px-4 text-sm outline-none',
                  !selected && 'enabled:hover:bg-sand',
                  'disabled:cursor-not-allowed disabled:opacity-50'
                )}
              >
                {quickPrompt}
              </button>
            </Badge>
          );
        })}
      </div>
      
      {/* Text input */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="flex-1 relative">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Tell me what you're looking for... (e.g., 'a thriller for a rainy weekend' or 'something like Project Hail Mary')"
            className={cn(
              'w-full resize-none rounded-[20px] border-2 border-ink bg-white px-4 py-3 text-base',
              'focus:outline-none focus:ring-[3px] focus:ring-coral',
              'placeholder:text-ink-muted',
              disabled && 'cursor-not-allowed opacity-50'
            )}
            rows={2}
            maxLength={MAX_PROMPT_CHARS}
            disabled={disabled}
            aria-describedby="prompt-counter"
          />
          <p id="prompt-counter" className="mt-1 text-right text-[13px] text-ink-muted">
            {prompt.length}/{MAX_PROMPT_CHARS}
          </p>
        </div>
        <div className="flex flex-col items-end">
          <Button
            type="submit"
            size="lg"
            disabled={!prompt.trim() || cannotSend}
            className="self-start"
          >
            {cooldownRemaining > 0 ? cooldownLabel(cooldownRemaining, '') : (
              <>
                <Send className="size-4" aria-hidden="true" />
                Send
              </>
            )}
          </Button>
        </div>
      </form>
      <CooldownNote remaining={cooldownRemaining} className="-mt-2 text-[13px] text-ink-muted" />
    </div>
  );
}

