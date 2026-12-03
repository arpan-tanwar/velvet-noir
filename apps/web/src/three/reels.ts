/** Pure reel kinematics for the 3D slot cabinets. */
export const REEL_SYMBOLS = [
  'VELVET_7',
  'WILD_NOIR',
  'DIAMOND',
  'CHAMPAGNE',
  'CIGAR',
  'CHERRY',
] as const;

const TAU = Math.PI * 2;
export const REEL_SPIN_SPEED = 13;

/** Drum rotation that brings a symbol to the pay line. */
export function reelRestAngle(symbol: string): number {
  const index = Math.max(0, (REEL_SYMBOLS as readonly string[]).indexOf(symbol));
  return (TAU * (index + 0.5)) / REEL_SYMBOLS.length;
}

export interface ReelStop {
  from: number;
  to: number;
  duration: number;
}

/** Reels stop left to right, each after at least one more full turn (longer on near-miss reel 3). */
export function planReelStop(
  angle: number,
  symbol: string,
  reel: number,
  nearMiss = false
): ReelStop {
  const rest = reelRestAngle(symbol);
  const turns = Math.ceil((angle - rest) / TAU) + 1 + reel + (nearMiss && reel === 2 ? 2 : 0);
  const duration = 0.9 + reel * 0.35 + (nearMiss && reel === 2 ? 0.65 : 0);
  return { from: angle, to: rest + TAU * turns, duration };
}

/** Smooth deceleration into a slight mechanical overshoot and damped spring settle. */
export function reelStopAngle(stop: ReelStop, elapsed: number): number {
  if (elapsed <= 0) return stop.from;
  if (elapsed >= stop.duration) return stop.to;
  const t = elapsed / stop.duration;
  // Base ease-out settles at t = 0.86, remaining 14% performs a crisp spring overshoot & lock.
  if (t < 0.86) {
    const k = t / 0.86;
    const ease = 1 - (1 - k) ** 3;
    return stop.from + (stop.to + 0.085 - stop.from) * ease;
  }
  const s = (t - 0.86) / 0.14;
  return stop.to + 0.085 * Math.cos(s * Math.PI * 1.5) * (1 - s);
}
