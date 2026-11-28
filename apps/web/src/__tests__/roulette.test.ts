import type { RouletteResultEvent } from '@velvet-noir/shared-events';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TableHud } from '../components/TableHud';
import { colorOf, hotAndCold, pocketAngle, WHEEL_ORDER } from '../lib/roulette';
import { casinoStore, createCasinoStore } from '../store/useCasinoStore';
import { interact } from '../three/interactions';
import { ballState, betSpot, planBallDrop, POCKET_RADIUS } from '../three/rouletteMotion';
import { cameraGoal, roulettePose } from '../three/world/camera';
import {
  buildObstacles,
  buildTargets,
  firstOpenSeat,
  layoutTables,
  resolveCollision,
  SPAWN,
  targetPrompt,
} from '../three/world/layout';
import { fakeSocket, lobbyState, summary, TABLES } from './fixtures3d';

const ROULETTE = { ...summary('rl', 'roulette', 8), minBet: 10, maxBet: 5000 };
const ALL = [...TABLES, ROULETTE];

const result = (patch: Partial<RouletteResultEvent> = {}): RouletteResultEvent => ({
  tableId: 'rl',
  roundId: 'r1',
  winningNumber: 17,
  winningColor: 'BLACK',
  totalPayouts: { me: 360 },
  bets: [
    { playerId: 'me', displayName: 'Me', betType: 'STRAIGHT', numbers: [17], amount: 10, payout: 360 },
  ],
  serverSeedHash: 'h',
  serverSeed: 's',
  newBalances: { me: 10_350 },
  ts: 1,
  ...patch,
});

function joined() {
  const net = fakeSocket();
  const store = createCasinoStore(() => net.socket);
  store.getState().setProfile({ playerId: 'me', displayName: 'Me' });
  store.getState().joinLobby({ lobbyType: 'public' });
  net.receive('lobby_state', lobbyState({ tables: ALL }));
  return { net, store };
}

describe('the European wheel', () => {
  it('holds 37 distinct pockets, alternating red and black after zero', () => {
    expect(new Set(WHEEL_ORDER).size).toBe(37);
    for (let i = 1; i < WHEEL_ORDER.length - 1; i++) {
      expect(colorOf(WHEEL_ORDER[i])).not.toBe(colorOf(WHEEL_ORDER[i + 1]));
    }
    expect(colorOf(0)).toBe('GREEN');
  });

  it('drops the ball exactly into the winning pocket from anywhere', () => {
    for (const n of [0, 17, 26, 32]) {
      for (const from of [0, 2.5, -40]) {
        const drop = planBallDrop(from, n);
        const end = ballState(drop, drop.duration + 1);
        const tau = Math.PI * 2;
        const off = ((((end.angle - pocketAngle(n)) % tau) + tau + Math.PI) % tau) - Math.PI;
        expect(Math.abs(off)).toBeLessThan(1e-6);
        expect(end).toMatchObject({ radius: POCKET_RADIUS, height: 0, settled: true });
        // It only ever runs one way, slowing as it goes.
        expect(ballState(drop, 1).angle).toBeLessThan(from);
        expect(ballState(drop, 2).angle).toBeLessThan(ballState(drop, 1).angle);
      }
    }
  });

  it('puts every bet chip on the printed layout', () => {
    expect(betSpot('STRAIGHT', [1]).v).toBeGreaterThan(betSpot('STRAIGHT', [3]).v);
    expect(betSpot('RED', []).u).toBeLessThan(betSpot('BLACK', []).u);
    for (const kind of ['DOZEN_3', 'COLUMN_1', 'HIGH_19_36', 'ODD'] as const) {
      const spot = betSpot(kind, []);
      expect(spot.u).toBeGreaterThan(0);
      expect(spot.u).toBeLessThan(1);
      expect(spot.v).toBeLessThan(1);
    }
  });

  it('names hot and cold numbers from the recent run', () => {
    const history = [5, 5, 9].map((number) => ({ number, color: colorOf(number) }));
    const { hot, cold } = hotAndCold(history, 2);
    expect(hot).toEqual([5, 9]);
    expect(cold).toEqual([0, 1]);
    expect(hotAndCold([])).toEqual({ hot: [], cold: [] });
  });

  it('stands on open floor with a rail view and no chairs', () => {
    const tables = layoutTables(ALL);
    const wheel = tables.find((t) => t.tableId === 'rl')!;
    expect(wheel.seats).toEqual([]);
    expect(firstOpenSeat(ROULETTE, [])).toBeNull();
    const obstacles = buildObstacles(tables, []);
    expect(resolveCollision(SPAWN, obstacles)).toEqual({ x: SPAWN.x, z: SPAWN.z });
    const target = buildTargets(tables, []).find((t) => t.id === 'rl')!;
    expect(targetPrompt(target)).toContain('Play');
    const goal = cameraGoal(
      { table: { tableId: 'rl', mode: 'roulette', seatIndex: null }, pendingSit: null },
      tables,
      [],
      0
    );
    expect(goal.mode).toBe('roulette');
    expect(goal.pose!.pitch).toBeLessThan(0);

    // Wheel and layout both fit, on a desktop above the HUD and on an upright phone.
    for (const [width, height, inset] of [[1440, 900, 390], [390, 760, 380]]) {
      const pose = roulettePose(wheel, width < height);
      const camera = new THREE.PerspectiveCamera(width < height ? 82 : 62, width / height);
      camera.position.set(pose.x, pose.y, pose.z);
      camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ');
      camera.updateMatrixWorld();
      for (const [dx, dz] of [[-1.45, 0], [-0.9, -0.55], [-0.9, 0.55], [1.45, 0.38], [1.45, -0.38]]) {
        const seen = new THREE.Vector3(wheel.x + dx, wheel.feltY, wheel.z + dz).project(camera);
        expect(Math.abs(seen.x)).toBeLessThan(1);
        expect(Math.abs(seen.y)).toBeLessThan(1 - inset / height);
      }
    }
  });
});

describe('roulette betting', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('opens from the floor, subscribes, bets within limits and spins once', () => {
    const { net, store } = joined();
    const target = buildTargets(layoutTables(ALL), []).find((t) => t.id === 'rl')!;
    interact(target, store);
    expect(store.getState().table).toMatchObject({ tableId: 'rl', mode: 'roulette' });
    expect(net.last('spectate_table').payload).toEqual({ tableId: 'rl', active: true });

    store.getState().placeRouletteBet('STRAIGHT', [17]);
    expect(net.last('roulette_bet').payload).toMatchObject({
      tableId: 'rl',
      betType: 'STRAIGHT',
      numbers: [17],
      amount: 10,
    });
    store.getState().setStake(9999);
    expect(store.getState().stagedBet).toBe(5000);

    store.getState().spinRoulette();
    store.getState().spinRoulette();
    store.getState().placeRouletteBet('RED', []);
    expect(net.sent.filter((s) => s.event === 'roulette_spin')).toHaveLength(1);
    expect(net.sent.filter((s) => s.event === 'roulette_bet')).toHaveLength(1);

    store.getState().leaveTable();
    expect(net.last('spectate_table').payload).toEqual({ tableId: 'rl', active: false });
  });

  it('keeps the number and the money secret until the ball lands', () => {
    const { net, store } = joined();
    store.getState().openRoulette('rl');
    store.getState().spinRoulette();
    net.receive('roulette_result', result());
    expect(store.getState().chips).toBe(10_000);
    net.receive('lobby_state', lobbyState({ tables: ALL, yourChips: 10_350 }));
    expect(store.getState().chips).toBe(10_000);
    expect(store.getState().rouletteHistory.rl).toBeUndefined();

    store.getState().revealRoulette('r1');
    store.getState().revealRoulette('r1');
    expect(store.getState().chips).toBe(10_350);
    expect(store.getState().rouletteHistory.rl).toEqual([{ number: 17, color: 'BLACK' }]);
    expect(store.getState().notices.at(-1)!.text).toBe('17 black — you are paid 360 chips');
  });

  it('reveals on its own if the 3D wheel never reports, and recovers from refusal', () => {
    const { net, store } = joined();
    store.getState().openRoulette('rl');
    store.getState().spinRoulette();
    net.receive('action_rejected', { event: 'roulette_spin', code: 'INVALID_STATE', message: 'no' });
    expect(store.getState().roulette.spinning).toBe(false);
    net.receive('roulette_result', result());
    vi.advanceTimersByTime(7000);
    expect(store.getState().roulette.revealed).toBe(true);
  });

  it("keeps the house's newest-first history", () => {
    const { net, store } = joined();
    net.receive('table_snapshot', {
      tableId: 'rl',
      gameType: 'roulette',
      handId: 'r0',
      seats: [],
      rouletteHistory: [
        { number: 2, color: 'BLACK' },
        { number: 1, color: 'RED' },
      ],
    });
    expect(store.getState().rouletteHistory.rl.map((e) => e.number)).toEqual([2, 1]);
  });
});

describe('roulette HUD', () => {
  const initial = casinoStore.getState();
  beforeEach(() => {
    vi.spyOn(casinoStore, 'getInitialState').mockImplementation(casinoStore.getState);
    casinoStore.setState({
      lobby: lobbyState({ tables: ALL }),
      chips: 5000,
      table: { tableId: 'rl', mode: 'roulette', seatIndex: null },
      rouletteHistory: { rl: [{ number: 32, color: 'RED' }] },
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    casinoStore.setState(initial, true);
  });

  const render = () => renderToStaticMarkup(h(TableHud, { rootRef: () => undefined }));

  it('lays out the whole European felt with chips, bet, spin and recent numbers', () => {
    const html = render();
    for (let n = 0; n <= 36; n++) expect(html).toContain(`aria-label="Number ${n}, pays 35 to 1`);
    for (const label of ['RED', 'BLACK', 'ODD', 'EVEN', '1–18', '19–36', '1st 12', '2nd 12', '3rd 12']) {
      expect(html).toContain(label);
    }
    expect(html.match(/>2:1</g)).toHaveLength(3);
    expect(html).toContain('Place Bet');
    expect(html).toContain('Spin Wheel');
    expect(html).toContain('Chip selector');
    expect(html).toContain('Recent winning numbers');
    expect(html).toContain('Tip Dealer (25)');
    expect(html).toContain('class="fair"');
  });

  it('calls the spin only with my own chips down, and never during settlement', () => {
    const button = (html: string) => html.match(/<button[^>]*>Spin Wheel<\/button>/)![0];
    expect(button(render())).toContain('disabled');
    const snapshot = {
      tableId: 'rl',
      gameType: 'roulette',
      handId: 'r1',
      phase: 'BETTING',
      seats: [],
      turnExpiresAtMs: Date.now() + 9000,
      rouletteBets: [
        { playerId: 'me', displayName: 'Me', betType: 'RED', numbers: [], amount: 25 },
      ],
    };
    casinoStore.setState({ snapshots: { rl: snapshot as never } });
    expect(button(render())).not.toContain('disabled');
    expect(render()).toContain('25 on the layout');
    expect(render()).toContain('Wheel spins');
    casinoStore.setState({ snapshots: { rl: { ...snapshot, phase: 'POT_SETTLEMENT' } as never } });
    expect(button(render())).toContain('disabled');
    expect(render()).toContain('Clearing the felt');
  });

  it('announces the payout only after the reveal', () => {
    casinoStore.setState({
      roulette: { spinning: false, spinSerial: 1, result: result(), revealed: false },
    });
    expect(render()).toContain('No more bets');
    expect(render()).not.toContain('data-testid="payout"');
    casinoStore.setState({
      roulette: { spinning: false, spinSerial: 1, result: result(), revealed: true },
    });
    expect(render()).toContain('Paid 360 on 10 staked');
  });
});
