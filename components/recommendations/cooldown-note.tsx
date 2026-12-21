/** Shown under a send button while the 30 second wait runs. */
export function CooldownNote({ remaining, className }: { remaining: number; className?: string }) {
  if (remaining <= 0) return null;
  return (
    <p className={className ?? 'mt-2 text-[13px] text-ink-muted'} aria-live="polite">
      One request every 30 seconds keeps this free.
    </p>
  );
}

/** Button text while waiting: "Ready in 12s". */
export function cooldownLabel(remaining: number, ready: string): string {
  return remaining > 0 ? `Ready in ${remaining}s` : ready;
}
