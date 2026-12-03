import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  approachPose,
  baccaratPose,
  cameraGoal,
  CameraPose,
  dampPose,
  dicePose,
  hiloPose,
  planRoute,
  poseSettled,
  seatedPose,
  segmentClear,
  shortestAngle,
  walkStep,
  wrapYaw,
} from '../three/world/camera';
import {
  buildObstacles,
  buildTargets,
  EYE_HEIGHT,
  firstOpenSeat,
  GRID_COLS,
  GRID_ROWS,
  gridToWorld,
  HALL,
  layoutSlots,
  layoutTables,
  seatAngle,
  nearbyTarget,
  pickTarget,
  PLAYER_RADIUS,
  resolveCollision,
  SPAWN,
  BACCARAT,
  BAR,
  DICE,
  HILO,
  LOUNGE_SEATS,
  STAGE,
  targetPrompt,
  WHEEL_KIOSK,
  worldToGrid,
  yawToFacing,
  yawToward,
} from '../three/world/layout';
import { LOUNGE_SPOT_IDS } from '../lib/progression';
import { summary, TABLES } from './fixtures3d';

const tables = layoutTables(TABLES);
const slots = layoutSlots(TABLES);
const obstacles = buildObstacles(tables, slots);
const targets = buildTargets(tables, slots);

const forwardOf = (pose: CameraPose) => ({
  x: -Math.sin(pose.yaw) * Math.cos(pose.pitch),
  y: Math.sin(pose.pitch),
  z: -Math.cos(pose.yaw) * Math.cos(pose.pitch),
});

describe('3D floor layout', () => {
  it('places every table, a slot row and one chair per seat', () => {
    expect(tables.map((t) => t.gameType)).toEqual(['teen-patti', 'poker', 'blackjack']);
    expect(tables.map((t) => t.seats.length)).toEqual([5, 6, 5]);
    expect(slots).toHaveLength(4);
    expect(new Set(slots.map((s) => s.tableId))).toEqual(new Set(['sl']));
    expect(layoutSlots([summary('tp', 'teen-patti')])).toEqual([]);
  });

  it('maps world positions onto the server grid bounds and back', () => {
    expect(worldToGrid(HALL.minX, HALL.minZ)).toEqual({ gridX: 0, gridY: 0 });
    expect(worldToGrid(999, 999)).toEqual({ gridX: GRID_COLS - 1, gridY: GRID_ROWS - 1 });
    for (let x = 0; x < GRID_COLS; x += 5) {
      const p = gridToWorld(x, 7);
      expect(worldToGrid(p.x, p.z)).toEqual({ gridX: x, gridY: 7 });
    }
  });

  it('derives compass facing from camera yaw', () => {
    expect(yawToFacing(0)).toBe('N');
    expect(yawToFacing(Math.PI / 2)).toBe('W');
    expect(yawToFacing(-Math.PI / 2)).toBe('E');
    expect(yawToFacing(Math.PI)).toBe('S');
    expect(yawToFacing(-Math.PI * 2)).toBe('N');
  });

  it('turns the hero chair to the front and keeps turn order around the table', () => {
    for (const count of [5, 6]) {
      for (let hero = 0; hero < count; hero++) {
        const angles = Array.from({ length: count }, (_, i) => seatAngle(i, count, 4, hero));
        expect(angles[hero]).toBe(0);
        expect(new Set(angles).size).toBe(count);
        // Walking the seats in order circles one way, wrapping exactly once.
        const rising = angles.filter((a, i) => angles[(i + 1) % count] > a);
        expect(rising).toHaveLength(1);
      }
    }
  });

  it('keeps every chair fixed in the world, whoever sits down', () => {
    const poker = layoutTables(TABLES)[1];
    // Seat 0 faces the entrance for everyone; no per-player re-rotation.
    expect(poker.seats[0].x).toBeCloseTo(poker.x, 6);
    expect(poker.seats[0].z).toBeGreaterThan(poker.z);
    expect(layoutTables(TABLES)).toEqual(tables);
    for (const seat of poker.seats) {
      // Every stool is turned toward the table centre.
      expect(Math.abs(shortestAngle(seat.yaw, yawToward(seat, poker)))).toBeLessThan(1e-9);
    }
  });

  it('finds an open chair and reports a full table', () => {
    const table = summary('tp', 'teen-patti', 2);
    const taken = [{ seatedTableId: 'tp', seatIndex: 0 }];
    expect(firstOpenSeat(table, taken)).toBe(1);
    expect(firstOpenSeat({ ...table, occupiedSeats: 2 }, taken)).toBeNull();
    expect(firstOpenSeat(summary('sl', 'slots'), [])).toBeNull();
  });
});

describe('walking and collision', () => {
  it('keeps the walker inside the hall', () => {
    let pose: CameraPose = { ...SPAWN };
    const backwards = { forward: -1, strafe: 0, run: true };
    for (let i = 0; i < 200; i++) pose = walkStep(pose, backwards, 0.1, obstacles);
    expect(pose.z).toBeLessThanOrEqual(HALL.maxZ);
  });

  it('never walks through a table, even on a slow frame', () => {
    const poker = tables[1];
    let pose: CameraPose = { x: poker.x, y: EYE_HEIGHT, z: poker.z + 5, yaw: 0, pitch: 0 };
    for (let i = 0; i < 40; i++) pose = walkStep(pose, { forward: 1, strafe: 0 }, 0.25, obstacles);
    expect(pose.z).toBeGreaterThanOrEqual(poker.z + poker.rz + PLAYER_RADIUS);
  });

  it('pushes a point out of furniture', () => {
    const t = tables[0];
    const p = resolveCollision({ x: t.x, z: t.z }, obstacles);
    expect(Math.hypot(p.x - t.x, p.z - t.z)).toBeGreaterThan(t.rx);
  });

  it('spawns on open floor', () => {
    expect(resolveCollision(SPAWN, obstacles)).toEqual({ x: SPAWN.x, z: SPAWN.z });
  });
});

describe('picking', () => {
  it('hits the table under the crosshair and nothing in empty air', () => {
    const t = tables[2];
    const origin = { x: t.x, y: EYE_HEIGHT, z: t.z + 4 };
    expect(pickTarget(origin, { x: 0, y: -0.15, z: -0.99 }, targets)?.id).toBe('bj');
    expect(pickTarget(origin, { x: 0, y: 1, z: 0 }, targets)).toBeNull();
  });

  it('offers the bar (or a stool at it) from either end of the counter, only when facing it', () => {
    for (const z of [-1.9, 4.5]) {
      const position = { x: 12, z };
      const toBar = yawToward(position, { x: 14, z });
      const offered = nearbyTarget(position, toBar, targets);
      expect(offered?.id === 'zone:bar' || offered?.spotId?.startsWith('bar-stool')).toBe(true);
      expect(nearbyTarget(position, toBar + Math.PI, targets)).toBeNull();
    }
    // Past the last stool, the counter itself is what is offered.
    const end = { x: 12, z: -1.9 };
    expect(nearbyTarget(end, yawToward(end, { x: 14, z: -1.9 }), targets)?.id).toBe('zone:bar');
  });

  it('can approach every target from walkable floor and still aim at it', () => {
    for (const target of targets) {
      const pose = approachPose(target, obstacles);
      const resolved = resolveCollision(pose, obstacles);
      expect(resolved.x).toBeCloseTo(pose.x, 5);
      expect(resolved.z).toBeCloseTo(pose.z, 5);
      expect(pickTarget(pose, forwardOf(pose), targets)?.kind).toBe(target.kind);
    }
  });
});

describe('camera goals', () => {
  const idle = { table: null, pendingSit: null };

  it('leaves the camera to the player on the floor', () => {
    expect(cameraGoal(idle, tables, slots, 0)).toEqual({ mode: 'walk' });
  });

  it('walks to the chair, then holds a fixed view toward the dealer', () => {
    const pending = { tableId: 'pk', seatIndex: 2, buyInChips: 500, stage: 'walking' as const };
    const approach = cameraGoal({ table: null, pendingSit: pending }, tables, slots, 0);
    const seated = cameraGoal(
      { table: { tableId: 'pk', mode: 'seated', seatIndex: 2 }, pendingSit: null },
      tables,
      slots,
      0
    );
    expect(approach.mode).toBe('approach');
    expect(seated.mode).toBe('seated');
    expect(seated.pose).toEqual(approach.pose);
    const f = forwardOf(seated.pose!);
    const toCentre = { x: tables[1].x - seated.pose!.x, z: tables[1].z - seated.pose!.z };
    expect(f.x * toCentre.x + f.z * toCentre.z).toBeGreaterThan(0);
    expect(f.y).toBeLessThan(0);
  });

  it('faces the chosen slot cabinet', () => {
    const goal = cameraGoal(
      { table: { tableId: 'sl', mode: 'slot', seatIndex: null }, pendingSit: null },
      tables,
      slots,
      2
    );
    expect(goal.mode).toBe('slot');
    expect(goal.pose!.z).toBeCloseTo(slots[2].z, 5);
  });

  it('wraps yaw into the range the server accepts', () => {
    expect(wrapYaw(Math.PI * 40 + 0.5)).toBeCloseTo(0.5, 6);
    expect(Math.abs(wrapYaw(-123))).toBeLessThanOrEqual(Math.PI);
  });

  it('damps smoothly, taking the short way round', () => {
    const from = { x: 0, y: 0, z: 0, yaw: 3, pitch: 0 };
    const to = { x: 4, y: 1, z: -2, yaw: -3, pitch: 0.4 };
    let pose = dampPose(from, to, 5, 0.016);
    expect(pose.yaw).toBeGreaterThan(3);
    expect(poseSettled(pose, to)).toBe(false);
    for (let i = 0; i < 200; i++) pose = dampPose(pose, to, 5, 0.016);
    expect(poseSettled(pose, to)).toBe(true);
  });
});

describe('wave 3 world', () => {
  const disjoint = (a: { x: number; z: number; rx: number; rz: number }, b: typeof a) =>
    Math.abs(a.x - b.x) >= a.rx + b.rx || Math.abs(a.z - b.z) >= a.rz + b.rz;

  it('keeps extra tables clear of each other and of every zone', () => {
    const crowded = [
      ...TABLES,
      summary('tp2', 'teen-patti'),
      summary('tp3', 'teen-patti'),
      summary('pk2', 'poker', 6),
      summary('bj2', 'blackjack'),
      summary('rl1', 'roulette', 8),
      summary('rl2', 'roulette', 8),
    ];
    const placed = layoutTables(crowded);
    expect(placed).toHaveLength(9);
    // The first of each game keeps its designed pit.
    expect(placed.filter((t) => t.primary).map((t) => t.tableId)).toEqual(['tp', 'pk', 'bj', 'rl1']);
    const footprint = (t: (typeof placed)[number]) => ({ x: t.x, z: t.z, rx: t.rx + 0.5, rz: t.rz + 0.5 });
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        expect(disjoint(footprint(placed[i]), footprint(placed[j])), `${placed[i].tableId}/${placed[j].tableId}`).toBe(true);
      }
      const t = placed[i];
      expect(t.x - t.rx).toBeGreaterThan(HALL.minX);
      expect(t.x + t.rx).toBeLessThan(HALL.maxX);
      for (const zone of [
        { x: BACCARAT.x, z: BACCARAT.z, rx: BACCARAT.rx, rz: BACCARAT.rz },
        { x: DICE.x, z: DICE.z, rx: DICE.rx, rz: DICE.rz },
        { x: WHEEL_KIOSK.x, z: WHEEL_KIOSK.z, rx: 0.7, rz: 0.7 },
        { x: STAGE.x, z: STAGE.z, rx: STAGE.width / 2, rz: STAGE.depth / 2 + 2.5 },
        { x: BAR.x, z: BAR.z, rx: 1.5, rz: BAR.length / 2 },
      ]) {
        expect(disjoint(footprint(t), zone), `${t.tableId} vs zone at ${zone.x},${zone.z}`).toBe(true);
      }
    }
  });

  it('places baccarat, dice and the wheel on open floor that can be walked up to', () => {
    for (const id of ['zone:baccarat', 'zone:dice', 'zone:wheel']) {
      const target = targets.find((t) => t.id === id)!;
      expect(target).toBeDefined();
      const pose = approachPose(target, obstacles);
      expect(pickTarget(pose, forwardOf(pose), targets)?.id).toBe(id);
    }
    expect(resolveCollision(SPAWN, obstacles)).toEqual({ x: SPAWN.x, z: SPAWN.z });
  });

  it('offers every bar stool, booth, bistro chair and show seat as a place to sit', () => {
    const spots = targets.filter((t) => t.kind === 'lounge').map((t) => t.spotId);
    expect(new Set(spots)).toEqual(new Set(LOUNGE_SPOT_IDS));
    for (const seat of LOUNGE_SEATS) {
      // Each seat faces what it should: the counter, its table, or the stage.
      const look = { x: seat.look.x - seat.x, z: seat.look.z - seat.z };
      const forward = { x: -Math.sin(seat.yaw), z: -Math.cos(seat.yaw) };
      expect(look.x * forward.x + look.z * forward.z, seat.id).toBeGreaterThan(0);
    }
    expect(LOUNGE_SEATS.filter((s) => s.kind === 'show')).toHaveLength(6);
  });

  it('prompts to watch and tip the show at the stage', () => {
    const stage = targets.find((t) => t.kind === 'stage')!;
    expect(targetPrompt(stage)).toContain('Watch & Tip Jazz Show');
  });

  it('routes a walk-in around tables instead of through them', () => {
    const poker = tables[1];
    const from = { x: poker.x, z: poker.z + 4.5 };
    const seat = seatedPose(poker, 3);
    const route = planRoute(from, seat, obstacles)!;
    expect(route.length).toBeGreaterThan(1);
    let at = from;
    for (const point of route) {
      expect(segmentClear(at, point, obstacles)).toBe(true);
      at = point;
    }
    // A clear line needs no detour.
    expect(planRoute(SPAWN, { x: 0, z: 8 }, obstacles)).toHaveLength(1);
  });

  it('sits low at the card table, pitched down onto the felt', () => {
    for (const table of tables) {
      const pose = seatedPose(table, 0);
      expect(pose.y).toBeGreaterThanOrEqual(1.28);
      expect(pose.y).toBeLessThanOrEqual(1.35);
      expect(pose.pitch).toBeLessThan(-0.2);
    }
  });

  it('settles into lounge and show views, table views taking precedence', () => {
    const bar = cameraGoal({ table: null, pendingSit: null, myLoungeSpotId: 'bar-stool-2' }, tables, slots, 0);
    expect(bar.mode).toBe('lounge');
    expect(bar.pose!.y).toBeLessThan(EYE_HEIGHT);
    const show = cameraGoal({ table: null, pendingSit: null, watchingShow: true, takenSpots: new Set(['show-seat-0']) }, tables, slots, 0);
    expect(show.mode).toBe('show');
    const free = LOUNGE_SEATS.find((s) => s.id === 'show-seat-1')!;
    expect(show.pose!.x).toBeCloseTo(free.x, 6);
    // Looking toward the stage.
    expect(forwardOf(show.pose!).z).toBeLessThan(0);
    const seated = cameraGoal(
      { table: { tableId: 'pk', mode: 'seated', seatIndex: 0 }, pendingSit: null, myLoungeSpotId: 'bar-stool-2' },
      tables,
      slots,
      0
    );
    expect(seated.mode).toBe('seated');
  });
});

describe('interactions', () => {
  it('opens the show panel at the stage and sits me in a lounge seat', async () => {
    const { createCasinoStore } = await import('../store/useCasinoStore');
    const { uiStore } = await import('../store/uiStore');
    const { interact } = await import('../three/interactions');
    const { fakeSocket, lobbyState } = await import('./fixtures3d');
    const net = fakeSocket();
    const store = createCasinoStore(() => net.socket);
    store.getState().setProfile({ playerId: 'me', displayName: 'Me' });
    store.getState().joinLobby({ lobbyType: 'public' });
    net.receive('lobby_state', lobbyState());
    uiStore.setState({ panel: null, watchingShow: false });

    interact(targets.find((t) => t.kind === 'stage')!, store);
    expect(uiStore.getState().panel).toBe('show');
    uiStore.getState().closePanel();

    for (const [id, panel] of [['zone:baccarat', 'baccarat'], ['zone:dice', 'dice'], ['zone:wheel', 'wheel']] as const) {
      interact(targets.find((t) => t.id === id)!, store);
      expect(uiStore.getState().panel).toBe(panel);
      uiStore.getState().closePanel();
    }

    interact(targets.find((t) => t.spotId === 'show-seat-2')!, store);
    expect(net.last('sit_lounge')?.payload).toMatchObject({ spotId: 'show-seat-2' });
    expect(uiStore.getState().watchingShow).toBe(true);
    uiStore.setState({ watchingShow: false });
  });
});

describe('cards on the felt', () => {
  /**
   * Rebuilds Card3D's frame (outer yaw and scale, the lifted and tilted group, the
   * slab laid face up 3mm proud) and returns the lowest corner, felt at y = 0.
   */
  async function lowestCorner(tilt: number, scale = 1, yaw = 0) {
    const THREE = await import('three');
    const { CARD_H, CARD_W, cardTiltLiftY } = await import('../three/primitives');
    const { CARD_THICKNESS } = await import('../three/cardMesh');
    const outer = new THREE.Group();
    outer.rotation.set(0, yaw, 0);
    outer.scale.setScalar(scale);
    const tilted = new THREE.Group();
    tilted.position.set(0, cardTiltLiftY(tilt), 0);
    tilted.rotation.set(tilt, 0, 0);
    const slab = new THREE.Object3D();
    slab.rotation.set(-Math.PI / 2, 0, 0);
    slab.position.set(0, 0.003, 0);
    outer.add(tilted);
    tilted.add(slab);
    outer.updateMatrixWorld(true);
    let low = Infinity;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [0, -CARD_THICKNESS]) {
          const p = slab.localToWorld(new THREE.Vector3((sx * CARD_W) / 2, (sy * CARD_H) / 2, sz));
          low = Math.min(low, p.y);
        }
      }
    }
    return low;
  }

  it.each([0.16, 0.25, 0.45])('keeps every corner of a card tilted %s at or above the felt', async (tilt) => {
    for (const scale of [1, 1.55, 1.7]) {
      for (const yaw of [0, Math.PI / 2]) {
        expect(await lowestCorner(tilt, scale, yaw)).toBeGreaterThanOrEqual(0);
      }
    }
    // ...without floating: the near edge stays within a few millimetres of the cloth.
    expect(await lowestCorner(tilt)).toBeLessThan(0.006);
  });

  it('deals the baccarat hands either side of the printed TIE 8 TO 1', async () => {
    const { cardSpot } = await import('../three/BaccaratZone');
    const { CARD_W } = await import('../three/primitives');
    const half = (CARD_W * 1.7) / 2;
    // "TIE  8 TO 1" in bold 44px serif spans at most about 230 of the felt's 1024px.
    const tieHalf = (230 / 1024) * BACCARAT.rx;
    for (const side of [-1, 1] as const) {
      const inner = Math.abs(cardSpot(side, 0)[0] - BACCARAT.x) - half;
      expect(inner).toBeGreaterThan(tieHalf);
      // The sideways third card still lies on the felt.
      const third = cardSpot(side, 2);
      const outer = Math.abs(third[0] - BACCARAT.x) + (0.245 * 1.7) / 2;
      const dz = third[2] - BACCARAT.z;
      expect((outer / BACCARAT.rx) ** 2 + (dz / BACCARAT.rz) ** 2).toBeLessThan(1);
    }
  });
});

describe('fixed views around the panel games', () => {
  /** A standing croupier's crown, with a little headroom for hair and hats. */
  const CROWN = 1.82;
  const VIEWS = [
    // Desktop: top bar 100px, the game tray down the right-hand side.
    { name: 'desktop', width: 1280, height: 800, top: 100, right: 380, bottom: 0, portrait: false },
    // Phone: top bar and level strip 85px, the tray over the lower half.
    { name: 'phone', width: 390, height: 844, top: 85, right: 0, bottom: 430, portrait: true },
  ];

  /** Projects world points the way the controls frame these views (lens plus the tray slide). */
  function framer(pose: CameraPose, v: (typeof VIEWS)[number]) {
    const camera = new THREE.PerspectiveCamera(v.portrait ? 82 : 62, v.width / v.height, 0.05, 80);
    camera.position.set(pose.x, pose.y, pose.z);
    camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ');
    camera.setViewOffset(v.width, v.height, v.right / 2, (v.bottom - v.top) / 2, v.width, v.height);
    camera.updateMatrixWorld();
    return (x: number, y: number, z: number) => {
      const p = new THREE.Vector3(x, y, z).project(camera);
      return { x: ((p.x + 1) / 2) * v.width, y: ((1 - p.y) / 2) * v.height };
    };
  }
  const inBand = (p: { x: number; y: number }, v: (typeof VIEWS)[number]) =>
    p.x > 0 && p.x < v.width - v.right && p.y > v.top && p.y < v.height - v.bottom;

  it.each(VIEWS)('keeps the baccarat croupier and both hands in the open band ($name)', async (v) => {
    const { cardSpot } = await import('../three/BaccaratZone');
    const see = framer(baccaratPose(v.portrait), v);
    expect(inBand(see(BACCARAT.x, CROWN, BACCARAT.z - BACCARAT.rz - 0.42), v)).toBe(true);
    for (const side of [-1, 1] as const) {
      const [cx, cy, cz] = cardSpot(side, 1);
      const outer = cx + side * 0.15;
      expect(inBand(see(outer, cy, cz - 0.2), v)).toBe(true);
      expect(inBand(see(outer, cy, cz + 0.2), v)).toBe(true);
    }
  });

  it.each(VIEWS)('shows the stickman and the whole front row of dice bets ($name)', (v) => {
    const pose = dicePose(v.portrait);
    const see = framer(pose, v);
    expect(inBand(see(DICE.x, CROWN, DICE.z - DICE.rz - 0.45), v)).toBe(true);
    // The pays printed under DOUBLES and BOXCARS, at the front corners of the layout.
    for (const dx of [-1.45, 1.45]) expect(inBand(see(DICE.x + dx, DICE.feltY, DICE.z + 0.66), v)).toBe(true);
    // ...and the near cushion (16cm proud, its inner face 16cm nearer than that row)
    // does not hide them: the sight line must drop more than 16cm over those 16cm.
    const slope = (pose.y - DICE.feltY) / (pose.z - (DICE.z + 0.66));
    expect(slope).toBeGreaterThan(1);
  });

  it.each(VIEWS)('frames the Hi-Lo croupier and the front of the felt ($name)', (v) => {
    const see = framer(hiloPose(v.portrait), v);
    const front = { x: Math.sin(HILO.faceYaw), z: Math.cos(HILO.faceYaw) };
    const at = (d: number, y: number) => see(HILO.x + front.x * d, y, HILO.z + front.z * d);
    expect(inBand(at(-HILO.rz - 0.34, CROWN), v)).toBe(true);
    expect(inBand(at(HILO.rz - 0.1, HILO.feltY), v)).toBe(true);
  });
});

describe('name plates while seated', () => {
  it('keeps every opponent plate at most a few degrees above my eye line', async () => {
    const { seatedPlateSpot } = await import('../three/TableZone');
    const { seatedEye } = await import('../three/world/camera');
    for (const table of tables.filter((t) => t.seats.length > 1)) {
      for (const me of table.seats) {
        const eye = seatedEye(table, me.seatIndex);
        for (const spot of table.seats) {
          if (spot.seatIndex === me.seatIndex) continue;
          const [x, y, z] = seatedPlateSpot(table, me.seatIndex, spot);
          const rise = Math.atan2(y - eye.y, Math.hypot(x - eye.x, z - eye.z));
          expect(rise).toBeLessThan(0.12);
          // ...and still over the opponent's own side of the table.
          expect(Math.hypot(x - spot.x, z - spot.z)).toBeLessThan(Math.hypot(table.x - spot.x, table.z - spot.z) / 2);
        }
      }
    }
  });
});
