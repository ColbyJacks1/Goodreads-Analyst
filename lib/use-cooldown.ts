'use client';

import { useCallback, useEffect, useState } from 'react';

// End times for keyed cooldowns, so a wait survives switching tabs.
const endTimes = new Map<string, number>();

function secondsLeft(until: number): number {
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

/**
 * A countdown that blocks repeat AI requests for a few seconds.
 * Call start() when a request goes out. `remaining` counts down to 0.
 * With a key, the countdown is shared by every component using that key and
 * keeps going while none of them is on screen.
 */
export function useCooldown(seconds: number, key?: string): { remaining: number; start: () => void } {
  const [until, setUntil] = useState(() => (key ? endTimes.get(key) ?? 0 : 0));
  const [remaining, setRemaining] = useState(() => secondsLeft(until));

  useEffect(() => {
    if (until === 0) return;
    const interval = setInterval(() => {
      const left = secondsLeft(until);
      setRemaining(left);
      if (left === 0) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [until]);

  const start = useCallback(() => {
    const end = Date.now() + seconds * 1000;
    if (key) endTimes.set(key, end);
    setUntil(end);
    setRemaining(seconds);
  }, [seconds, key]);

  return { remaining, start };
}
