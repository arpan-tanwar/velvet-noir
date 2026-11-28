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

/** Reels stop left to right, each after at least one more full turn. */
export function planReelStop(angle: number, symbol: string, reel: number): ReelStop {
  const rest = reelRestAngle(symbol);
  const turns = Math.ceil((angle - rest) / TAU) + 1 + reel;
  return { from: angle, to: rest + TAU * turns, duration: 0.9 + reel * 0.35 };
}

export function reelStopAngle(stop: ReelStop, elapsed: number): number {
  const t = Math.min(1, Math.max(0, elapsed / stop.duration));
  return stop.from + (stop.to - stop.from) * (1 - (1 - t) ** 3);
}
