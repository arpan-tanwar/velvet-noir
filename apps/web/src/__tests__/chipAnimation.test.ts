import type { TableChipEvent } from '@velvet-noir/shared-events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCasinoStore } from '../store/useCasinoStore';
import { createChipDirector, isMySeat } from '../three/ChipAnimator3D';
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

  it('reports which seat is being paid, so only my own win plays the jingle', () => {
    const { store, tables } = setup();
    const paid: Array<[string, number]> = [];
    const director = createChipDirector(
      () => tables,
      store.getState(),
      (_, kind, seat) => kind === 'award' && paid.push(['pk', seat])
    );
    director.consume(
      {
        ...store.getState(),
        settlement: {
          tableId: 'pk',
          handId: 'h2',
          wonByFold: false,
          awards: [{ potIndex: 0, amount: 300, winnerSeats: [1, 4], winningRankName: 'x' }],
          showdownHands: [],
          updatedBalances: {},
        },
      },
      0
    );
    expect(paid).toEqual([
      ['pk', 1],
      ['pk', 4],
    ]);
    const seatedAt4 = { ...store.getState(), table: { tableId: 'pk', mode: 'seated' as const, seatIndex: 4 } };
    expect(isMySeat(seatedAt4, 'pk', 4)).toBe(true);
    expect(isMySeat(seatedAt4, 'pk', 1)).toBe(false);
    expect(isMySeat(store.getState(), 'pk', 4)).toBe(false);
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

describe('wave 3 motion', () => {
  it('pulls the slot lever down toward the player and springs it back to rest', async () => {
    const { leverPull } = await import('../three/SlotRow');
    expect(leverPull(0)).toBe(0);
    expect(leverPull(0.22)).toBeCloseTo(1.05, 5);
    expect(leverPull(5)).toBe(0);
    expect(Math.abs(leverPull(0.9))).toBeLessThan(0.1);
  });

  it('lands each die on the face the house rolled', async () => {
    const { dieFaceUp, topFace } = await import('../three/DiceZone');
    for (let value = 1; value <= 6; value++) {
      for (const yaw of [0, 0.7, -2.1]) expect(topFace(dieFaceUp(value, yaw))).toBe(value);
    }
  });

  it('stops the lucky wheel on the landing angle, after full turns', async () => {
    const { segmentAt, wheelStopAngle } = await import('../three/WheelKiosk');
    for (let index = 0; index < 12; index++) {
      const stop = wheelStopAngle(3.3, index * 30 + 15, 4);
      expect(stop - 3.3).toBeGreaterThanOrEqual(Math.PI * 8);
      expect(segmentAt(stop)).toBe(index);
    }
  });

  it('raises the glass for a sip and brings it back down', async () => {
    const { SIP_SECONDS, sipLift } = await import('../three/handsMotion');
    expect(sipLift(0)).toBe(0);
    expect(sipLift(SIP_SECONDS * 0.45)).toBe(1);
    expect(sipLift(SIP_SECONDS)).toBe(0);
  });

  it('swings opposite arm and leg, and stands still at rest', async () => {
    const { walkCycle } = await import('../three/FloorAvatars');
    const stride = walkCycle(Math.PI / 2, 1);
    expect(stride.hips[0]).toBeGreaterThan(0);
    expect(stride.hips[1]).toBeLessThan(0);
    // The left arm swings with the right leg.
    expect(Math.sign(stride.shoulders[0])).toBe(Math.sign(stride.hips[1]));
    const still = walkCycle(1.3, 0);
    expect([...still.hips, ...still.knees, still.bob, still.twist].every((v) => Math.abs(v) < 1e-12)).toBe(true);
  });

  it('cues the stage lights from the show phase and the soloist', async () => {
    const { lightingCue } = await import('../three/JazzStage');
    expect(lightingCue({ phase: 'SOLO', soloInstrument: 'sax' }).target).toBe('sax');
    expect(lightingCue({ phase: 'SOLO', soloInstrument: 'bass' }).target).toBe('bass');
    const encore = lightingCue({ phase: 'ENCORE', soloInstrument: 'piano' });
    const interval = lightingCue({ phase: 'INTERMISSION', soloInstrument: 'piano' });
    expect(encore.washPower).toBeGreaterThan(interval.washPower);
    expect(lightingCue(null).target).toBe('centre');
  });
});
