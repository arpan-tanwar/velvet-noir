/** Pure placement and timing for the seated hands and the toast. */
import type { Point3, TablePlacement } from './world/layout';

export const TOAST_SECONDS = 1.5;
/** The moment the glass meets its partner. */
export const CLINK_AT = 0.45;

/** 0 resting, 1 raised; with a small rebound off the clink. */
export function toastLift(elapsed: number): number {
  const t = elapsed / TOAST_SECONDS;
  if (t <= 0 || t >= 1) return 0;
  const smooth = (x: number) => x * x * (3 - 2 * x);
  if (t < CLINK_AT) return smooth(t / CLINK_AT);
  const knock = t < CLINK_AT + 0.14 ? -Math.sin(((t - CLINK_AT) / 0.14) * Math.PI) * 0.09 : 0;
  if (t < 0.68) return 1 + knock;
  return 1 - smooth((t - 0.68) / 0.32);
}

export const SIP_SECONDS = 1.5;

/** 0 resting, 1 at my lips; up, a held sip, and back down. */
export function sipLift(elapsed: number): number {
  const t = elapsed / SIP_SECONDS;
  if (t <= 0 || t >= 1) return 0;
  const smooth = (x: number) => x * x * (3 - 2 * x);
  if (t < 0.3) return smooth(t / 0.3);
  if (t < 0.62) return 1;
  return 1 - smooth((t - 0.62) / 0.38);
}

/**
 * Camera-space height of the lowest visible line at `depth`, allowing for the
 * HUD that covers `inset` of the canvas's `height` pixels.
 */
export function visibleFloorY(depth: number, fovDeg: number, inset: number, height: number): number {
  const half = depth * Math.tan((fovDeg * Math.PI) / 360);
  const covered = height > 0 ? Math.min(0.6, Math.max(0, inset / height)) : 0;
  return (covered - 1) * half;
}

/** Where my glass stands: past my chip stack, on the felt. */
export function drinkSpot(table: TablePlacement, seatIndex: number): Point3 {
  const seat = table.seats[seatIndex] ?? table.seats[0];
  const angle = (seat?.angle ?? 0) + 0.37;
  return {
    x: table.x + Math.sin(angle) * table.rx * 0.76,
    y: table.feltY,
    z: table.z + Math.cos(angle) * table.rz * 0.76,
  };
}
