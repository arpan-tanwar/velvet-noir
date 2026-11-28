'use client';

import { useMemo } from 'react';
import { useNow } from './useNow';

interface TurnTimerProps {
  expiresAtMs: number;
  label: string;
}

export function TurnTimer({ expiresAtMs, label }: TurnTimerProps) {
  const now = useNow(expiresAtMs > 0, 100);
  // The contract carries only the deadline, so the bar is scaled to first sight.
  const total = useMemo(() => Math.max(1, expiresAtMs - Date.now()), [expiresAtMs]);
  if (expiresAtMs <= 0) return <div className="timer timer--idle" />;

  const remaining = Math.max(0, expiresAtMs - now);
  const fraction = Math.min(1, remaining / total);
  const urgent = remaining < 6000;

  return (
    <div
      className={`timer${urgent ? ' timer--urgent' : ''}`}
      role="timer"
      aria-label={`${label}: ${Math.ceil(remaining / 1000)} seconds left`}
    >
      <div className="timer__track">
        <div className="timer__fill" style={{ transform: `scaleX(${fraction})` }} />
      </div>
      <span className="timer__label">
        {label} · {Math.ceil(remaining / 1000)}s
      </span>
    </div>
  );
}
