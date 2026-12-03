'use client';

/** My chips, rolling to each new figure, with the change floating up beside it. */
import { useEffect, useRef, useState } from 'react';
import type { BalanceDelta } from '../store/types';
import { uiStore } from '../store/uiStore';
import { useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { useRevealed } from './reveal';
import { useCountUp } from './useCountUp';

const FLOAT_MS = 2600;

export function deltaText(delta: Pick<BalanceDelta, 'amount' | 'label' | 'kind'>): string {
  if (delta.kind === 'level' || delta.amount === 0) return delta.label;
  return `${delta.amount > 0 ? '+' : '−'}${formatChips(Math.abs(delta.amount))}`;
}

export function BalanceDeltas() {
  const latest = useRevealed(useCasinoStore((s) => s.lastBalanceDelta));
  const [floating, setFloating] = useState<Array<BalanceDelta & { key: string }>>([]);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  // Each pill keeps its own clock, so a newer one never strands an older one.
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (!latest || Date.now() - latest.ts > 10_000) return;
    const key = `${latest.ts}:${latest.label}:${latest.amount}`;
    setFloating((list) => [...list.filter((d) => d.key !== key).slice(-2), { ...latest, key }]);
    timers.current.add(
      setTimeout(() => setFloating((list) => list.filter((d) => d.key !== key)), FLOAT_MS)
    );
  }, [latest]);

  return (
    <div className="deltas" aria-live="polite">
      {floating.map((d) => (
        <span key={d.key} className={`delta delta--${d.kind}`} title={d.label}>
          {deltaText(d)}
        </span>
      ))}
    </div>
  );
}

export function Bankroll() {
  const chips = useRevealed(useCasinoStore((s) => s.chips));
  const shown = useCountUp(chips);
  return (
    <div className="bankrollwrap">
      <button
        type="button"
        className="bankroll"
        title="Cashier & Boutique"
        onClick={() => uiStore.getState().openPanel('cashier')}
      >
        <span>Bankroll</span>
        <strong>{formatChips(shown)}</strong>
        <i className="bankroll__plus" aria-hidden>
          +
        </i>
      </button>
      <BalanceDeltas />
    </div>
  );
}
