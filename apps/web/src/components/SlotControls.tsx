'use client';

/** The machine's panel: bet stepper, auto-spin, paytable and free spins. */
import { useEffect, useRef, useState } from 'react';
import { noirAudio } from '../audio/noirAudio';
import { ROOM_TIER_RULES } from '../lib/progression';
import { slotPayout, SOLO_FREE_SPIN_BET, SoloSlotSymbol } from '../network/solo/rules';
import { activeTableSummary } from '../store/selectors';
import type { CasinoState } from '../store/types';
import { casinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';

const BASE_STEPS = [10, 25, 50, 100, 500] as const;
export const AUTO_SPINS = [5, 10, 25] as const;
const AUTO_GAP_MS = 900;

/** The stepper's rungs, scaled to the floor and kept inside the machine's limits. */
export function slotSteps(minBet: number, maxBet: number): number[] {
  const scale = Math.max(1, Math.round(minBet / 10));
  const steps = BASE_STEPS.map((n) => n * scale).filter(
    (n) => n >= minBet && (maxBet <= 0 || n <= maxBet)
  );
  return steps.length > 0 ? steps : [minBet];
}

/**
 * What one free spin plays at. The house fixes it whatever the stepper says; only
 * the Solo House scales it with the floor.
 */
export function freeSpinValue(state: Pick<CasinoState, 'isSoloMode' | 'roomTier'>): number {
  return SOLO_FREE_SPIN_BET * (state.isSoloMode ? ROOM_TIER_RULES[state.roomTier].stakeScale : 1);
}

const LINES: ReadonlyArray<[label: string, reels: SoloSlotSymbol[]]> = [
  ['Three Velvet Sevens (jackpot)', ['VELVET_7', 'VELVET_7', 'VELVET_7']],
  ['Three Wild Noir', ['WILD_NOIR', 'WILD_NOIR', 'WILD_NOIR']],
  ['Three Diamonds', ['DIAMOND', 'DIAMOND', 'DIAMOND']],
  ['Three Champagnes', ['CHAMPAGNE', 'CHAMPAGNE', 'CHAMPAGNE']],
  ['Three Cigars', ['CIGAR', 'CIGAR', 'CIGAR']],
  ['Three Cherries', ['CHERRY', 'CHERRY', 'CHERRY']],
  ['Two Cherries, or Cherry + Wild', ['CHERRY', 'CHERRY', 'CIGAR']],
];

export function Paytable({ bet, free = false }: { bet: number; free?: boolean }) {
  return (
    <div className="paytable" role="region" aria-label="Paytable">
      <table>
        <tbody>
          {LINES.map(([label, reels]) => {
            const multiple = slotPayout(reels, 1).payout;
            return (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{multiple}×</td>
                <td>{formatChips(multiple * bet)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>
        {free ? `Showing free spin pays at ${formatChips(bet)}. ` : ''}Wild Noir stands in for any symbol. One payline across the centre.</p>
    </div>
  );
}

export function SlotControls({ state }: { state: CasinoState }) {
  const summary = activeTableSummary(state)!;
  const { slot, stagedBet, chips, freeSpinsRemaining, connection } = state;
  const bet = stagedBet || summary.minBet;
  const freeValue = freeSpinValue(state);
  const busy = slot.spinning;
  const steps = slotSteps(summary.minBet, summary.maxBet);
  const lower = [...steps].reverse().find((n) => n < bet);
  const higher = steps.find((n) => n > bet && n <= chips);
  const [autoLeft, setAutoLeft] = useState(0);
  const [paytable, setPaytable] = useState(false);
  /** The spin auto-play is waiting on. */
  const awaited = useRef<number | null>(null);

  useEffect(() => {
    if (autoLeft <= 0) return;
    if (connection !== 'online') {
      setAutoLeft(0);
      return;
    }
    if (slot.spinning || (slot.result && !slot.revealed)) return;
    if (awaited.current !== null) {
      if (slot.spinSerial < awaited.current) return;
      // Refused by the house, or a jackpot worth stopping to admire.
      if (!slot.result || slot.result.isJackpot) {
        awaited.current = null;
        setAutoLeft(0);
        return;
      }
    }
    const id = setTimeout(() => {
      const store = casinoStore.getState();
      const before = store.slot.spinSerial;
      store.spinSlot(store.freeSpinsRemaining > 0);
      const after = casinoStore.getState().slot.spinSerial;
      awaited.current = after;
      setAutoLeft((n) => (after > before ? n - 1 : 0));
    }, AUTO_GAP_MS);
    return () => clearTimeout(id);
  }, [autoLeft, slot, connection]);

  const pick = (amount: number) => {
    noirAudio.play('chip');
    casinoStore.getState().setStake(amount);
  };
  const stop = () => {
    awaited.current = null;
    setAutoLeft(0);
  };

  return (
    <div className="slotpanel">
      <div className="tablehud__row">
        <div className="slotpanel__bet">
          <div className="stepper" role="group" aria-label="Bet stepper">
            <button
              type="button"
              data-sfx="own"
              aria-label="Lower bet"
              disabled={busy || lower === undefined}
              onClick={() => lower !== undefined && pick(lower)}
            >
              −
            </button>
            <output aria-label="Bet">
              <span>{freeSpinsRemaining > 0 ? 'Paid bet' : 'Bet'}</span>
              <strong>{formatChips(bet)}</strong>
            </output>
            <button
              type="button"
              data-sfx="own"
              aria-label="Raise bet"
              disabled={busy || higher === undefined}
              onClick={() => higher !== undefined && pick(higher)}
            >
              +
            </button>
          </div>
          <div className="presets" role="group" aria-label="Quick bet sizes">
            {steps.map((value) => (
              <button
                type="button"
                key={value}
                data-sfx="own"
                aria-pressed={bet === value}
                disabled={busy || value > chips}
                onClick={() => pick(value)}
              >
                {formatChips(value)}
              </button>
            ))}
          </div>
        </div>

        <div className="tablehud__actions">
          {freeSpinsRemaining > 0 ? (
            <>
              <span className="freepill">
                Free Spins × {freeSpinsRemaining} · each plays at {formatChips(freeValue)}
              </span>
              <button
                type="button"
                className="btn btn--small"
                disabled={busy || autoLeft > 0 || bet <= 0 || bet > chips}
                onClick={() => casinoStore.getState().spinSlot(false)}
              >
                Paid spin · {formatChips(bet)}
              </button>
              <button
                type="button"
                className="btn btn--primary btn--lead"
                disabled={busy || autoLeft > 0}
                onClick={() => casinoStore.getState().spinSlot(true)}
              >
                Free spin
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn--primary btn--lead"
              disabled={busy || autoLeft > 0 || bet <= 0 || bet > chips}
              onClick={() => casinoStore.getState().spinSlot(false)}
            >
              Spin
            </button>
          )}
        </div>
      </div>

      <div className="slotpanel__foot">
        {autoLeft > 0 ? (
          <button type="button" className="btn btn--small btn--danger" onClick={stop}>
            Stop auto-spin · {autoLeft} left
          </button>
        ) : (
          <div className="presets" role="group" aria-label="Auto-spin">
            <span className="presets__label">Auto</span>
            {AUTO_SPINS.map((count) => (
              <button
                type="button"
                key={count}
                disabled={busy || (freeSpinsRemaining <= 0 && bet > chips)}
                title={`Spin ${count} times, free spins first. Stops on a jackpot.`}
                onClick={() => {
                  awaited.current = null;
                  setAutoLeft(count);
                }}
              >
                {count}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className="link"
          aria-expanded={paytable}
          onClick={() => setPaytable((v) => !v)}
        >
          Paytable
        </button>
      </div>
      {paytable && (
        <Paytable bet={freeSpinsRemaining > 0 ? freeValue : bet} free={freeSpinsRemaining > 0} />
      )}
    </div>
  );
}
