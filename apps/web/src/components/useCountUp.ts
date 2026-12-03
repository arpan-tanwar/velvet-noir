'use client';

import { useEffect, useRef, useState } from 'react';

/** Rolls the displayed number toward `value`; renders it outright on first paint. */
export function useCountUp(value: number, durationMs = 700): number {
  const [shown, setShown] = useState(value);
  const latest = useRef(value);

  useEffect(() => {
    const from = latest.current;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // The first chips to arrive (from an empty wallet) are not a win.
    if (from === value || from === 0 || reduced) {
      latest.current = value;
      setShown(value);
      return;
    }
    const started = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - started) / durationMs);
      const next = Math.round(from + (value - from) * (1 - (1 - t) ** 3));
      latest.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs]);

  return shown;
}
