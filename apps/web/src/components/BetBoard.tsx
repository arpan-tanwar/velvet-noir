'use client';

/** Shared by Baccarat and Noir Dice: pick a chip, tap the spots, deal, repeat. */
import type { RoomTierId } from '@velvet-noir/shared-events';
import { useState } from 'react';
import { noirAudio } from '../audio/noirAudio';
import { ROOM_TIER_RULES } from '../lib/progression';
import { useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';

const BASE_CHIPS = [10, 25, 100, 500, 1000] as const;

export interface Limits {
  minBet: number;
  maxBet: number;
}

/** Per-spot limits for the floor I am on; private rooms stay at the ground floor's. */
export function floorLimits(base: Limits, roomTier: RoomTierId, isPrivate: boolean): Limits {
  const k = isPrivate ? 1 : ROOM_TIER_RULES[roomTier].stakeScale;
  return { minBet: base.minBet * k, maxBet: base.maxBet * k };
}

export function useFloorLimits(base: Limits): Limits {
  const roomTier = useCasinoStore((s) => s.roomTier);
  const isPrivate = useCasinoStore((s) => s.lobby?.lobbyType === 'private');
  return floorLimits(base, roomTier, isPrivate);
}

export type Stakes<K extends string> = Partial<Record<K, number>>;

export const stakeTotal = (stakes: Stakes<string>): number =>
  Object.values(stakes).reduce<number>((sum, amount) => sum + (amount ?? 0), 0);

export const stakeList = <K extends string>(stakes: Stakes<K>): Array<{ type: K; amount: number }> =>
  (Object.entries(stakes) as Array<[K, number]>)
    .filter(([, amount]) => amount > 0)
    .map(([type, amount]) => ({ type, amount }));

/**
 * A spot's stake after adding `chip`, in whole `step`s: rounded up to the next one, and never
 * above the largest step that fits under the table maximum.
 */
export function stakeOnSpot(current: number, chip: number, maxBet: number, step = 1): number {
  const wanted = Math.ceil((current + chip) / step) * step;
  return Math.min(wanted, Math.floor(maxBet / step) * step);
}

export function useBetSlip<K extends string>(limits: Limits, steps: Partial<Record<K, number>> = {}) {
  const chips = useCasinoStore((s) => s.chips);
  const scale = Math.max(1, Math.round(limits.minBet / 10));
  const values = BASE_CHIPS.map((n) => n * scale).filter(
    (n) => n >= limits.minBet && n <= limits.maxBet
  );
  const [chip, setChip] = useState(values[0] ?? limits.minBet);
  const [stakes, setStakes] = useState<Stakes<K>>({});
  const [last, setLast] = useState<Stakes<K>>({});
  const selected = values.includes(chip) ? chip : (values[0] ?? limits.minBet);
  const total = stakeTotal(stakes);

  return {
    values,
    chip: selected,
    setChip,
    stakes,
    total,
    last,
    chips,
    add(kind: K) {
      const next = stakeOnSpot(stakes[kind] ?? 0, selected, limits.maxBet, steps[kind]);
      if (total - (stakes[kind] ?? 0) + next > chips) return;
      noirAudio.play('chip');
      setStakes({ ...stakes, [kind]: next });
    },
    clear: () => setStakes({}),
    repeat: () => setStakes({ ...last }),
    double() {
      const next = Object.fromEntries(
        stakeList(stakes).map((b) => [b.type, stakeOnSpot(b.amount, b.amount, limits.maxBet, steps[b.type])])
      ) as Stakes<K>;
      if (stakeTotal(next) <= chips) setStakes(next);
    },
    remember: () => setLast({ ...stakes }),
  };
}

export type BetSlip<K extends string> = ReturnType<typeof useBetSlip<K>>;

export function ChipPicker({
  values,
  value,
  onPick,
}: {
  values: readonly number[];
  value: number;
  onPick: (value: number) => void;
}) {
  return (
    <div className="chippick" role="group" aria-label="Chip denomination">
      {values.map((n, i) => (
        <button
          type="button"
          key={n}
          data-sfx="own"
          className={`chippick__chip chippick__chip--${i}`}
          aria-pressed={n === value}
          onClick={() => {
            noirAudio.play('chip');
            onPick(n);
          }}
        >
          {n >= 1000 ? `${n / 1000}K` : n}
        </button>
      ))}
    </div>
  );
}

export function BetSpot({
  label,
  odds,
  staked,
  tone,
  won,
  disabled,
  onAdd,
}: {
  label: string;
  odds: string;
  staked: number;
  tone: string;
  won?: boolean;
  disabled: boolean;
  onAdd: () => void;
}) {
  return (
    <button
      type="button"
      data-sfx="own"
      className={`betspot betspot--${tone}${won ? ' betspot--won' : ''}`}
      disabled={disabled}
      aria-label={`${label}, pays ${odds}${staked ? `, ${staked} staked` : ''}`}
      onClick={onAdd}
    >
      <strong>{label}</strong>
      <span>{odds}</span>
      {staked > 0 && <i className="betspot__chip">{formatChips(staked)}</i>}
    </button>
  );
}

export function SlipActions<K extends string>({
  slip,
  busy,
  verb,
  busyVerb,
  onPlay,
}: {
  slip: BetSlip<K>;
  busy: boolean;
  verb: string;
  busyVerb: string;
  onPlay: (stakes: Array<{ type: K; amount: number }>) => void;
}) {
  const repeatTotal = stakeTotal(slip.last);
  return (
    <div className="slipbar">
      <ChipPicker values={slip.values} value={slip.chip} onPick={slip.setChip} />
      <span className="slipbar__total">
        On the felt <strong>{formatChips(slip.total)}</strong>
      </span>
      <div className="slipbar__actions">
        <button type="button" className="btn btn--small" disabled={busy || slip.total === 0} onClick={slip.clear}>
          Clear
        </button>
        <button
          type="button"
          className="btn btn--small"
          disabled={busy || repeatTotal === 0 || repeatTotal > slip.chips}
          onClick={slip.repeat}
        >
          Rebet
        </button>
        <button type="button" className="btn btn--small" disabled={busy || slip.total === 0} onClick={slip.double}>
          2×
        </button>
        <button
          type="button"
          className="btn btn--primary btn--lead"
          disabled={busy || slip.total === 0 || slip.total > slip.chips}
          onClick={() => {
            slip.remember();
            onPlay(stakeList(slip.stakes));
          }}
        >
          {busy ? busyVerb : verb}
        </button>
      </div>
    </div>
  );
}
