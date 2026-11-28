import type { TableChipEvent } from '@velvet-noir/shared-events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCasinoStore } from '../store/useCasinoStore';
import { createChipDirector } from '../three/ChipAnimator3D';
import { chipBreakdown, flightPosition, planChipFlights } from '../three/chipAnimation';
import { planReelStop, REEL_SYMBOLS, reelRestAngle, reelStopAngle } from '../three/reels';
import { layoutTables } from '../three/world/layout';
import { fakeSocket, lobbyState, TABLES } from './fixtures3d';

const chipEvent = (patch: Partial<TableChipEvent> = {}): TableChipEvent => ({
  tableId: 'pk',
  handId: 'h1',
  seatIndex: 1,
  playerId: 'bot',
  isBot: true,
  action: 'RAISE',
  amount: 635,
  potAfter: 700,
  ts: 1,
  ...patch,
});

describe('chip planning', () => {
  it('breaks an amount into capped denominations', () => {
    expect(chipBreakdown(635)).toEqual([500, 100, 25, 10]);
    expect(chipBreakdown(0)).toEqual([]);
    expect(chipBreakdown(5)).toEqual([10]);
    expect(chipBreakdown(1_000_000)).toHaveLength(8);
  });

  it('arcs from the seat to the pot', () => {
    const [flight] = planChipFlights('a', { x: 0, y: 1, z: 1 }, { x: 0, y: 1, z: 0 }, 100, 1000);
    expect(flightPosition(flight, 900)).toMatchObject({ progress: 0, z: 1 });
    const mid = flightPosition(flight, 1000 + flight.durationMs / 4);
    expect(mid.y).toBeGreaterThan(flight.from.y + 0.1);
    const end = flightPosition(flight, 5000);
    expect(end.done).toBe(true);
    expect(end.z).toBeCloseTo(flight.to.z, 6);
  });
});

describe('chip director', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function setup() {
    const net = fakeSocket();
    const store = createCasinoStore(() => net.socket);
    store.getState().setProfile({ playerId: 'me', displayName: 'Me' });
    store.getState().joinLobby({ lobbyType: 'public' });
    net.receive('lobby_state', lobbyState());
    const tables = layoutTables(TABLES);
    return { net, store, tables };
  }

  it('slides each new chip event exactly once, from that seat to the pot', () => {
    const { net, store, tables } = setup();
    net.receive('table_chip_event', chipEvent({ amount: 100 }));
    const seen: string[] = [];
    // History from before mounting is not replayed.
    const director = createChipDirector(
      () => tables,
      store.getState(),
      (id) => seen.push(id)
    );
    director.consume(store.getState(), 0);
    expect(director.active(0)).toHaveLength(0);

    net.receive('table_chip_event', chipEvent());
    director.consume(store.getState(), 0);
    director.consume(store.getState(), 0);
    const flights = director.active(0);
    expect(flights).toHaveLength(4);
    expect(flights[0].from.x).toBeCloseTo(tables[1].seats[1].stack.x, 5);
    expect(seen).toEqual(['pk']);
    expect(director.active(10_000)).toHaveLength(0);
  });

  it('ignores zero-chip actions and unknown tables, and pays winners from the pot', () => {
    const { net, store, tables } = setup();
    const director = createChipDirector(() => tables, store.getState());
    net.receive('table_chip_event', chipEvent({ amount: 0, action: 'CHECK' }));
    net.receive('table_chip_event', chipEvent({ tableId: 'nowhere' }));
    director.consume(store.getState(), 0);
    expect(director.active(0)).toHaveLength(0);

    director.consume(
      {
        ...store.getState(),
        settlement: {
          tableId: 'pk',
          handId: 'h1',
          wonByFold: true,
          awards: [{ potIndex: 0, amount: 200, winnerSeats: [3], winningRankName: 'x' }],
          showdownHands: [],
          updatedBalances: {},
        },
      },
      0
    );
    const [flight] = director.active(0);
    expect(flight.to.x).toBeCloseTo(tables[1].seats[3].stack.x, 1);
  });
});

describe('slot reels', () => {
  it('stops on the dealt symbol after at least one more turn, left to right', () => {
    const stops = REEL_SYMBOLS.slice(0, 3).map((symbol, i) => planReelStop(17.3, symbol, i));
    stops.forEach((stop, i) => {
      expect(stop.to - stop.from).toBeGreaterThanOrEqual(Math.PI * 2);
      const turn = Math.PI * 2;
      expect(((stop.to % turn) + turn) % turn).toBeCloseTo(reelRestAngle(REEL_SYMBOLS[i]), 6);
      expect(reelStopAngle(stop, 99)).toBeCloseTo(stop.to, 8);
      expect(reelStopAngle(stop, 0)).toBeCloseTo(17.3, 8);
    });
    expect(stops[2].duration).toBeGreaterThan(stops[0].duration);
  });
});
