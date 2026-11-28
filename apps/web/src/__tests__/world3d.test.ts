import { describe, expect, it } from 'vitest';
import {
  approachPose,
  cameraGoal,
  CameraPose,
  dampPose,
  poseSettled,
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
  worldToGrid,
  yawToFacing,
  yawToward,
} from '../three/world/layout';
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
    const seated = layoutTables(TABLES, { tableId: 'pk', seatIndex: 4 })[1];
    expect(seated.seats[4].x).toBeCloseTo(seated.x, 6);
    expect(seated.seats[4].z).toBeGreaterThan(seated.z);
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

  it('offers the bar from either end of the counter, only when facing it', () => {
    const position = { x: 11.5, z: 4.5 };
    const toBar = yawToward(position, { x: 14, z: 4.5 });
    expect(nearbyTarget(position, toBar, targets)?.id).toBe('zone:bar');
    expect(nearbyTarget(position, toBar + Math.PI, targets)).toBeNull();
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
