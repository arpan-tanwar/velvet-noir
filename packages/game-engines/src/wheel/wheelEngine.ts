import { RejectionCode } from '@velvet-noir/shared-protocol';
import { FairByteStream, FairRoundSeedInput, ResolvedFairSeed, resolveFairSeed } from '../crypto/pureFairRng';

/**
 * Daily Lucky Wheel — 12 weighted segments awarding chips (250 – 10,000),
 * slot Free Spins, or timed XP Boosts. Browser-safe & pure (no `node:crypto`).
 */

export type WheelPrizeKind = 'CHIPS' | 'FREE_SPINS' | 'XP_BOOST';

export interface WheelSegment {
  index: number;
  id: string;
  label: string;
  kind: WheelPrizeKind;
  /** Chips awarded (CHIPS only, else 0). */
  chips: number;
  /** Slot free spins awarded (FREE_SPINS only, else 0). */
  freeSpins: number;
  /** XP multiplier while the boost is active (XP_BOOST only, else 1). */
  xpMultiplier: number;
  /** Boost duration in ms (XP_BOOST only, else 0). */
  xpBoostDurationMs: number;
  /** Relative selection weight; all weights sum to WHEEL_TOTAL_WEIGHT. */
  weight: number;
  color: string;
}

const MIN = 60_000;

export const WHEEL_SEGMENTS: readonly WheelSegment[] = [
  { index: 0, id: 'chips-250', label: '250 Chips', kind: 'CHIPS', chips: 250, freeSpins: 0, xpMultiplier: 1, xpBoostDurationMs: 0, weight: 220, color: '#2b1d2f' },
  { index: 1, id: 'xp-2x-30m', label: '2x XP · 30m', kind: 'XP_BOOST', chips: 0, freeSpins: 0, xpMultiplier: 2, xpBoostDurationMs: 30 * MIN, weight: 100, color: '#6b2737' },
  { index: 2, id: 'chips-500', label: '500 Chips', kind: 'CHIPS', chips: 500, freeSpins: 0, xpMultiplier: 1, xpBoostDurationMs: 0, weight: 180, color: '#1c2a3a' },
  { index: 3, id: 'spins-3', label: '3 Free Spins', kind: 'FREE_SPINS', chips: 0, freeSpins: 3, xpMultiplier: 1, xpBoostDurationMs: 0, weight: 90, color: '#3d2b56' },
  { index: 4, id: 'chips-750', label: '750 Chips', kind: 'CHIPS', chips: 750, freeSpins: 0, xpMultiplier: 1, xpBoostDurationMs: 0, weight: 130, color: '#2b1d2f' },
  { index: 5, id: 'chips-1000', label: '1,000 Chips', kind: 'CHIPS', chips: 1000, freeSpins: 0, xpMultiplier: 1, xpBoostDurationMs: 0, weight: 100, color: '#1c2a3a' },
  { index: 6, id: 'xp-3x-15m', label: '3x XP · 15m', kind: 'XP_BOOST', chips: 0, freeSpins: 0, xpMultiplier: 3, xpBoostDurationMs: 15 * MIN, weight: 50, color: '#6b2737' },
  { index: 7, id: 'chips-1500', label: '1,500 Chips', kind: 'CHIPS', chips: 1500, freeSpins: 0, xpMultiplier: 1, xpBoostDurationMs: 0, weight: 60, color: '#2b1d2f' },
  { index: 8, id: 'spins-5', label: '5 Free Spins', kind: 'FREE_SPINS', chips: 0, freeSpins: 5, xpMultiplier: 1, xpBoostDurationMs: 0, weight: 30, color: '#3d2b56' },
  { index: 9, id: 'chips-2500', label: '2,500 Chips', kind: 'CHIPS', chips: 2500, freeSpins: 0, xpMultiplier: 1, xpBoostDurationMs: 0, weight: 25, color: '#1c2a3a' },
  { index: 10, id: 'chips-5000', label: '5,000 Chips', kind: 'CHIPS', chips: 5000, freeSpins: 0, xpMultiplier: 1, xpBoostDurationMs: 0, weight: 10, color: '#8a6d1f' },
  { index: 11, id: 'chips-10000', label: '10,000 Jackpot', kind: 'CHIPS', chips: 10000, freeSpins: 0, xpMultiplier: 1, xpBoostDurationMs: 0, weight: 5, color: '#c9a227' },
];

export const WHEEL_TOTAL_WEIGHT = WHEEL_SEGMENTS.reduce((acc, s) => acc + s.weight, 0);
export const WHEEL_SEGMENT_ANGLE_DEG = 360 / WHEEL_SEGMENTS.length;
export const DAILY_WHEEL_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** Maps a ticket in [0, WHEEL_TOTAL_WEIGHT) to its segment. */
export function wheelSegmentForTicket(ticket: number): WheelSegment {
  let acc = 0;
  for (const seg of WHEEL_SEGMENTS) {
    acc += seg.weight;
    if (ticket < acc) return seg;
  }
  return WHEEL_SEGMENTS[WHEEL_SEGMENTS.length - 1];
}

/** Expected chip value of a single spin (CHIPS segments only). */
export function wheelExpectedChips(): number {
  return WHEEL_SEGMENTS.reduce((acc, s) => acc + s.chips * s.weight, 0) / WHEEL_TOTAL_WEIGHT;
}

export interface SpinLuckyWheelInput extends FairRoundSeedInput {
  /** Epoch ms of the player's previous daily spin, if any. */
  lastSpinAt?: number | null;
  nowMs?: number;
  cooldownMs?: number;
  /** Skip the daily cooldown (e.g. a bonus spin granted by a mission). */
  ignoreCooldown?: boolean;
}

export interface LuckyWheelSpinResult {
  segmentIndex: number;
  segment: WheelSegment;
  /** Centre angle of the winning segment, clockwise from 12 o'clock, for client animation. */
  landingAngleDeg: number;
  spunAt: number;
  nextSpinAvailableAt: number;
  fairness: ResolvedFairSeed;
}

export type LuckyWheelSpinResponse =
  | { ok: true; value: LuckyWheelSpinResult }
  | { ok: false; code: RejectionCode; message: string; nextSpinAvailableAt?: number };

export function spinLuckyWheel(input: SpinLuckyWheelInput = {}): LuckyWheelSpinResponse {
  const nowMs = input.nowMs ?? Date.now();
  const cooldownMs = input.cooldownMs ?? DAILY_WHEEL_COOLDOWN_MS;

  if (!input.ignoreCooldown && typeof input.lastSpinAt === 'number') {
    const availableAt = input.lastSpinAt + cooldownMs;
    if (nowMs < availableAt) {
      return {
        ok: false,
        code: RejectionCode.RATE_LIMITED,
        message: 'Daily wheel already spun — come back later',
        nextSpinAvailableAt: availableAt,
      };
    }
  }

  let fairness: ResolvedFairSeed;
  try {
    fairness = resolveFairSeed(input, 'lucky-wheel');
  } catch (err) {
    return { ok: false, code: RejectionCode.INVALID_INPUT, message: (err as Error).message };
  }

  const stream = new FairByteStream(fairness.serverSeed, fairness.clientSeed, fairness.nonce);
  const segment = wheelSegmentForTicket(stream.nextInt(WHEEL_TOTAL_WEIGHT));

  return {
    ok: true,
    value: {
      segmentIndex: segment.index,
      segment,
      landingAngleDeg: segment.index * WHEEL_SEGMENT_ANGLE_DEG + WHEEL_SEGMENT_ANGLE_DEG / 2,
      spunAt: nowMs,
      nextSpinAvailableAt: nowMs + cooldownMs,
      fairness,
    },
  };
}
