/** Pure chip-slide planning: denominations, arcs and which store events are new. */
import type { Point3 } from './world/layout';

export const CHIP_DENOMINATIONS = [1000, 500, 100, 25, 10] as const;

export const CHIP_COLOR: Record<number, string> = {
  10: '#f1eee6',
  25: '#1f8f5f',
  100: '#17181f',
  500: '#6d2bb8',
  1000: '#d4af37',
};

export const FLIGHT_MS = 720;
export const STAGGER_MS = 70;
export const MAX_CHIPS_PER_FLIGHT = 8;

/** Greedy denominations, capped so an all-in stays a handful of meshes. */
export function chipBreakdown(amount: number, cap = MAX_CHIPS_PER_FLIGHT): number[] {
  if (!(amount > 0)) return [];
  const chips: number[] = [];
  let rest = Math.floor(amount);
  for (const value of CHIP_DENOMINATIONS) {
    while (rest >= value && chips.length < cap) {
      chips.push(value);
      rest -= value;
    }
  }
  return chips.length ? chips : [CHIP_DENOMINATIONS[CHIP_DENOMINATIONS.length - 1]];
}

export interface ChipFlight {
  key: string;
  value: number;
  from: Point3;
  to: Point3;
  startMs: number;
  durationMs: number;
}

export function planChipFlights(
  id: string,
  from: Point3,
  to: Point3,
  amount: number,
  startMs: number
): ChipFlight[] {
  return chipBreakdown(amount).map((value, i) => {
    // Golden-angle scatter: stable, and chips never land exactly on top of each other.
    const angle = i * 2.39996;
    const spread = 0.025 + (i % 3) * 0.022;
    return {
      key: `${id}:${i}`,
      value,
      from: { x: from.x, y: from.y + 0.02 + i * 0.012, z: from.z },
      to: {
        x: to.x + Math.cos(angle) * spread,
        y: to.y + 0.02 + i * 0.006,
        z: to.z + Math.sin(angle) * spread,
      },
      startMs: startMs + i * STAGGER_MS,
      durationMs: FLIGHT_MS,
    };
  });
}

export interface FlightSample extends Point3 {
  progress: number;
  done: boolean;
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

export function flightPosition(flight: ChipFlight, nowMs: number, arc = 0.28): FlightSample {
  const progress = Math.min(1, Math.max(0, (nowMs - flight.startMs) / flight.durationMs));
  const t = easeOut(progress);
  const { from, to } = flight;
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t + Math.sin(Math.PI * t) * arc,
    z: from.z + (to.z - from.z) * t,
    progress,
    done: progress >= 1,
  };
}

export function newEvents<T extends { seq: number }>(events: readonly T[], lastSeq: number): T[] {
  return events.filter((e) => e.seq > lastSeq);
}

export function latestSeq(events: ReadonlyArray<{ seq: number }>, fallback = 0): number {
  return events.reduce((max, e) => Math.max(max, e.seq), fallback);
}
