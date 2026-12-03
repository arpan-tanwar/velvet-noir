'use client';

/**
 * Holds back results while an animation is still telling them: the bankroll, delta
 * pills and celebrations must not spoil a spinning wheel, tumbling dice or a deal.
 */
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { casinoStore } from '../store/useCasinoStore';

export const WHEEL_SPIN_MS = 4200;
export const DICE_TUMBLE_MS = 1200;
export const BACCARAT_DEAL_MS = 1600;

export const revealStore = createStore<{ holdUntil: number }>(() => ({ holdUntil: 0 }));

export const holdReveal = (ms: number): void =>
  revealStore.setState((s) => ({ holdUntil: Math.max(s.holdUntil, Date.now() + ms) }));

export const holdRemaining = (): number => Math.max(0, revealStore.getState().holdUntil - Date.now());

// Subscribed at import, so it runs before any component hears of the same change.
casinoStore.subscribe((state, previous) => {
  // A new floor or a fresh visit owes nothing to the last animation.
  if (state.lobby === null) {
    if (revealStore.getState().holdUntil !== 0) revealStore.setState({ holdUntil: 0 });
    return;
  }
  if (state.dailyWheel.result && state.dailyWheel.result !== previous.dailyWheel.result) {
    holdReveal(WHEEL_SPIN_MS);
  }
  if (state.dice.result && state.dice.result !== previous.dice.result) holdReveal(DICE_TUMBLE_MS);
  if (state.baccarat.result && state.baccarat.result !== previous.baccarat.result) {
    holdReveal(BACCARAT_DEAL_MS);
  }
});

/** `value`, except that changes made during a hold appear when it ends. */
export function useRevealed<T>(value: T): T {
  const holdUntil = useStore(revealStore, (s) => s.holdUntil);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const wait = holdUntil - Date.now();
    if (wait <= 0) {
      setShown(() => value);
      return;
    }
    const id = setTimeout(() => setShown(() => value), wait);
    return () => clearTimeout(id);
  }, [value, holdUntil]);
  return holdUntil > Date.now() ? shown : value;
}
