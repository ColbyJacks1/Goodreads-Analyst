'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * A countdown that blocks repeat AI requests for a few seconds.
 * Call start() when a request goes out. `remaining` counts down to 0.
 */
export function useCooldown(seconds: number): { remaining: number; start: () => void } {
  const [until, setUntil] = useState(0);
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (until === 0) return;
    const interval = setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [until]);

  const start = useCallback(() => {
    setUntil(Date.now() + seconds * 1000);
    setRemaining(seconds);
  }, [seconds]);

  return { remaining, start };
}
