'use client';

/** The curtain calls: a quiet line for a win, gold and crimson for the big nights. */
import { CSSProperties, useEffect, useState } from 'react';
import { activeSnapshot, activeTableSummary, mySeat } from '../store/selectors';
import type { Celebration, CelebrationTier } from '../store/types';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { holdRemaining } from './reveal';

const RANK: Record<CelebrationTier, number> = { win: 0, big: 1, level: 2, jackpot: 3 };
const SHOW_MS: Record<CelebrationTier, number> = { win: 2600, big: 3800, level: 3800, jackpot: 5000 };
const SPARKS = 18;

/** A smaller moment never talks over a bigger one that has just begun. */
export const outranks = (current: Celebration | null, next: Celebration): boolean =>
  current !== null && RANK[current.tier] > RANK[next.tier] && next.ts - current.ts < 2500;

export function CelebrationBanner({
  moment,
  onDismiss,
  tucked = false,
}: {
  moment: Celebration;
  onDismiss: () => void;
  /** Kept small and out of the way while a result card is on screen. */
  tucked?: boolean;
}) {
  const grand = moment.tier !== 'win';
  return (
    <div className={`celebrate celebrate--${moment.tier}${tucked ? ' celebrate--tucked' : ''}`} role="status">
      {grand && (
        <div className="celebrate__burst" aria-hidden>
          {Array.from({ length: SPARKS }, (_, i) => (
            <i
              key={i}
              style={
                {
                  '--a': `${(360 / SPARKS) * i}deg`,
                  animationDelay: `${(i % 5) * 70}ms`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}
      <button type="button" className="celebrate__card" title="Dismiss" onClick={onDismiss}>
        <strong>{moment.title}</strong>
        {moment.amount !== undefined && moment.amount > 0 && (
          <em>+{formatChips(moment.amount)}</em>
        )}
        <span>{moment.subtitle}</span>
      </button>
    </div>
  );
}

export function Celebrations() {
  const celebration = useCasinoStore((s) => s.celebration);
  /** The hand in which I hold a natural, if any. */
  const natural = useCasinoStore((s) => {
    if (s.table?.mode !== 'seated' || activeTableSummary(s)?.gameType !== 'blackjack') return null;
    return mySeat(s)?.blackjackHands?.some((h) => h.isBlackjack)
      ? (activeSnapshot(s)?.handId ?? null)
      : null;
  });
  const [shown, setShown] = useState<Celebration | null>(null);
  // The showdown card has the floor first: a level-up waits for it to close.
  const settling = useCasinoStore((s) => s.settlement !== null);
  const waiting = settling && shown?.tier === 'level';

  useEffect(() => {
    if (!celebration) return;
    // A wheel or a pair of dice finishes its story first.
    const id = setTimeout(
      () => setShown((current) => (outranks(current, celebration) ? current : celebration)),
      holdRemaining()
    );
    return () => clearTimeout(id);
  }, [celebration]);

  useEffect(() => {
    if (!natural) return;
    setShown({
      tier: 'big',
      title: 'Blackjack!',
      subtitle: 'A natural twenty-one',
      ts: Date.now(),
    });
  }, [natural]);

  useEffect(() => {
    if (!shown || waiting) return;
    const id = setTimeout(() => setShown(null), SHOW_MS[shown.tier]);
    return () => clearTimeout(id);
  }, [shown, waiting]);

  if (!shown || waiting) return null;
  return (
    <CelebrationBanner
      moment={shown}
      tucked={settling}
      onDismiss={() => {
        setShown(null);
        casinoStore.getState().dismissCelebration();
      }}
    />
  );
}
