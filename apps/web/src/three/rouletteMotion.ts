/** Pure wheel, ball and betting-felt geometry for the 3D roulette table. */
import type { RouletteBetKind } from '@velvet-noir/shared-events';
import { pocketAngle } from '../lib/roulette';

const TAU = Math.PI * 2;

export const DROP_SECONDS = 4.6;
/** Ball radius on the outer track and in a pocket, as fractions of the wheel radius. */
export const TRACK_RADIUS = 0.97;
export const POCKET_RADIUS = 0.68;
/** Radians per second the ball runs against the rotor while the result is awaited. */
export const ORBIT_SPEED = 9;

const mod = (a: number) => ((a % TAU) + TAU) % TAU;

export interface BallDrop {
  from: number;
  /** Signed travel in the rotor's frame; negative runs against the rotor. */
  travel: number;
  duration: number;
}

/** A drop from `from` that ends exactly on the winning pocket after whole laps. */
export function planBallDrop(
  from: number,
  winningNumber: number,
  duration = DROP_SECONDS,
  laps = 4
): BallDrop {
  const target = pocketAngle(winningNumber);
  return { from, travel: -(mod(from - target) + laps * TAU), duration };
}

export interface BallState {
  /** Angle in the rotor's frame, clockwise from the far side seen from above. */
  angle: number;
  radius: number;
  /** Height above the pocket floor, as a fraction of the wheel radius. */
  height: number;
  settled: boolean;
}

export function ballState(drop: BallDrop, elapsed: number): BallState {
  const t = Math.min(1, Math.max(0, elapsed / drop.duration));
  const eased = 1 - (1 - t) ** 3;
  // It holds the track, spirals in over the last half and rattles before resting.
  const fall = Math.min(1, Math.max(0, (t - 0.45) / 0.4));
  const radius = TRACK_RADIUS + (POCKET_RADIUS - TRACK_RADIUS) * (fall * fall * (3 - 2 * fall));
  const rattle = t > 0.62 && t < 1 ? Math.abs(Math.sin((t - 0.62) * 34)) * (1 - t) * 0.42 : 0;
  return {
    angle: drop.from + drop.travel * eased,
    radius,
    height: (1 - fall) * 0.09 + rattle,
    settled: t >= 1,
  };
}

/** The printed layout's pixel geometry, shared by the texture and the chip spots. */
export const FELT_GRID = {
  width: 1024,
  height: 436,
  left: 68,
  top: 4,
  cellW: 74,
  cellH: 100,
  outsideH: 64,
} as const;

/** Where a chip for this bet rests, as 0..1 across and down the printed layout. */
export function betSpot(
  betType: RouletteBetKind,
  numbers: readonly number[]
): { u: number; v: number } {
  const { width, height, left, top, cellW, cellH, outsideH } = FELT_GRID;
  const at = (x: number, y: number) => ({ u: x / width, v: y / height });
  const cell = (n: number) =>
    n === 0
      ? { x: left / 2, y: top + cellH * 1.5 }
      : {
          x: left + (Math.floor((n - 1) / 3) + 0.5) * cellW,
          y: top + (2 - ((n - 1) % 3) + 0.5) * cellH,
        };
  const dozenY = top + 3 * cellH + outsideH / 2;
  const evenY = dozenY + outsideH;
  const even = (slot: number) => at(left + (slot * 2 + 1) * cellW, evenY);
  switch (betType) {
    case 'DOZEN_1':
    case 'DOZEN_2':
    case 'DOZEN_3':
      return at(left + (Number(betType.slice(-1)) * 4 - 2) * cellW, dozenY);
    case 'COLUMN_1':
    case 'COLUMN_2':
    case 'COLUMN_3':
      return at(left * 1.5 + 12 * cellW, top + (3 - Number(betType.slice(-1)) + 0.5) * cellH);
    case 'LOW_1_18':
      return even(0);
    case 'EVEN':
      return even(1);
    case 'RED':
      return even(2);
    case 'BLACK':
      return even(3);
    case 'ODD':
      return even(4);
    case 'HIGH_19_36':
      return even(5);
    default: {
      // Inside bets sit on the shared edge or corner of their numbers.
      const cells = (numbers.length ? numbers : [0]).map(cell);
      return at(
        cells.reduce((n, c) => n + c.x, 0) / cells.length,
        cells.reduce((n, c) => n + c.y, 0) / cells.length
      );
    }
  }
}
