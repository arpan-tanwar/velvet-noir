/** European single-zero wheel facts and the felt's bet catalogue. The server stays authoritative. */
import type { RouletteBetKind } from '@velvet-noir/shared-events';

export type RouletteColor = 'RED' | 'BLACK' | 'GREEN';

export interface RouletteNumber {
  number: number;
  color: RouletteColor;
}

/** Pocket order clockwise round a European wheel, starting at zero. */
export const WHEEL_ORDER: readonly number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

export const RED_NUMBERS: ReadonlySet<number> = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export const POCKET_ARC = (Math.PI * 2) / WHEEL_ORDER.length;

export function colorOf(n: number): RouletteColor {
  if (n === 0) return 'GREEN';
  return RED_NUMBERS.has(n) ? 'RED' : 'BLACK';
}

/** Angle of a pocket's centre in the wheel's own frame. */
export function pocketAngle(n: number): number {
  const index = WHEEL_ORDER.indexOf(n);
  return Math.max(0, index) * POCKET_ARC;
}

export const OUTSIDE_LABEL: Partial<Record<RouletteBetKind, string>> = {
  DOZEN_1: '1st 12',
  DOZEN_2: '2nd 12',
  DOZEN_3: '3rd 12',
  COLUMN_1: 'Column 1',
  COLUMN_2: 'Column 2',
  COLUMN_3: 'Column 3',
  RED: 'Red',
  BLACK: 'Black',
  ODD: 'Odd',
  EVEN: 'Even',
  LOW_1_18: '1–18',
  HIGH_19_36: '19–36',
};

export interface BetSelection {
  betType: RouletteBetKind;
  /** Only the inside bets name their numbers. */
  numbers: number[];
}

export const selectionKey = (s: BetSelection): string => `${s.betType}:${s.numbers.join(',')}`;

export function selectionLabel(s: BetSelection): string {
  if (s.betType === 'STRAIGHT') return `Number ${s.numbers[0]}`;
  return OUTSIDE_LABEL[s.betType] ?? `${s.betType.toLowerCase()} ${s.numbers.join('-')}`;
}

/** Winnings per chip staked, excluding the returned stake. */
export function payoutOdds(betType: RouletteBetKind): number {
  switch (betType) {
    case 'STRAIGHT':
      return 35;
    case 'SPLIT':
      return 17;
    case 'STREET':
      return 11;
    case 'CORNER':
      return 8;
    case 'DOZEN_1':
    case 'DOZEN_2':
    case 'DOZEN_3':
    case 'COLUMN_1':
    case 'COLUMN_2':
    case 'COLUMN_3':
      return 2;
    default:
      return 1;
  }
}

/** Hot and cold numbers over the recent run, newest first in `history`. */
export function hotAndCold(
  history: readonly RouletteNumber[],
  count = 3
): { hot: number[]; cold: number[] } {
  if (history.length === 0) return { hot: [], cold: [] };
  const seen = new Map<number, number>();
  history.forEach((h) => seen.set(h.number, (seen.get(h.number) ?? 0) + 1));
  const hot = [...seen.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, count)
    .map(([n]) => n);
  // Cold: the pockets that have gone longest without landing; never-seen first.
  const age = (n: number) => {
    const i = history.findIndex((h) => h.number === n);
    return i === -1 ? Number.POSITIVE_INFINITY : i;
  };
  const cold = [...WHEEL_ORDER]
    .filter((n) => !hot.includes(n))
    .sort((a, b) => (age(b) === age(a) ? a - b : age(b) > age(a) ? 1 : -1))
    .slice(0, count);
  return { hot, cold };
}
