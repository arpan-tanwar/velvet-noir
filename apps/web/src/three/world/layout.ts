/** Pure world geometry for the 3D hall: placements, collision, picking and grid mapping. */
import type { Direction8, GameKind, TableSummary } from '@velvet-noir/shared-events';
import { LOUNGE_SPOT_IDS } from '../../lib/progression';

export interface Point2 {
  x: number;
  z: number;
}

export interface Point3 extends Point2 {
  y: number;
}

export const HALL = { minX: -18, maxX: 18, minZ: -14, maxZ: 14 } as const;
export const EYE_HEIGHT = 1.65;
export const PLAYER_RADIUS = 0.35;
/** Mirrors the server's integer floor grid. */
export const GRID_COLS = 24;
export const GRID_ROWS = 16;

export const SPAWN = { x: 0, y: EYE_HEIGHT, z: 10.5, yaw: 0, pitch: -0.1 } as const;

export const BAR = { x: 14, z: 2, length: 8, depth: 1, height: 1.12 } as const;
export const STAGE = { x: -9, z: -11.4, width: 8, depth: 4.2, height: 0.42 } as const;
export const ELEVATOR = { x: 0, z: -14.4 } as const;
export const SLOT_ROW = { x: -16.4, startZ: -0.5, gap: 1.55, count: 4 } as const;
/** The High-Rollers board, standing beside the elevator doors. */
export const LEADERBOARD = { x: 4.4, z: -14.7, width: 1.7 } as const;

export interface LoungeSpot extends Point2 {
  kind: 'booth' | 'bistro';
  /** A booth's banquette sits on its local -z side. */
  yaw: number;
}

/** Candlelit cocktail tables beside the bar and the jazz stage. */
export const LOUNGE: readonly LoungeSpot[] = [
  { kind: 'booth', x: 12.8, z: 9.6, yaw: Math.PI },
  { kind: 'bistro', x: 9.4, z: 11.6, yaw: 0 },
  { kind: 'booth', x: -13.4, z: -7.1, yaw: Math.PI / 2 },
];

/** Round cocktail tables ringing the front of the jazz stage, two chairs at each. */
const SHOW_ARC = { radius: 4.4, tableRadius: 3.72, spread: 0.2 } as const;
export const SHOW_SEATS: ReadonlyArray<Point2 & { yaw: number }> = Array.from({ length: 6 }, (_, i) => {
  const angle = (i - 2.5) * SHOW_ARC.spread;
  const p = {
    x: STAGE.x + Math.sin(angle) * SHOW_ARC.radius,
    z: STAGE.z + Math.cos(angle) * SHOW_ARC.radius,
  };
  return { ...p, yaw: yawToward(p, { x: STAGE.x, z: STAGE.z }) };
});
export const SHOW_TABLES: readonly Point2[] = [-1, 0, 1].map((k) => {
  const angle = k * SHOW_ARC.spread * 2;
  return {
    x: STAGE.x + Math.sin(angle) * SHOW_ARC.tableRadius,
    z: STAGE.z + Math.cos(angle) * SHOW_ARC.tableRadius,
  };
});

/** Punto Banco, across the floor from the stage. Players sit on its +z side. */
export const BACCARAT = { x: 9, z: -8.6, rx: 1.9, rz: 1.05, feltY: 0.94 } as const;
/** Five chairs along the baccarat table's player side, each turned to the dealer. */
export const BACCARAT_STOOLS: ReadonlyArray<Point2 & { yaw: number }> = [-2, -1, 0, 1, 2].map((k) => {
  const angle = k * 0.42;
  const p = {
    x: BACCARAT.x + Math.sin(angle) * (BACCARAT.rx + 0.42),
    z: BACCARAT.z + Math.cos(angle) * (BACCARAT.rz + 0.42),
  };
  return { ...p, yaw: yawToward(p, BACCARAT) };
});
/** The Noir Dice table, mirroring the roulette wheel on the east side. */
export const DICE = { x: 7.4, z: 5.6, rx: 1.7, rz: 0.95, feltY: 0.92 } as const;
/** The Daily Lucky Wheel stands just inside the grand entrance, turned to the runner. */
export const WHEEL_KIOSK = { x: -4.4, z: 11.2, radius: 0.75, faceYaw: Math.atan2(4.4, -0.7) } as const;
/** High-Low Crimson Card Station, just inside the east side of the grand entrance. */
export const HILO = {
  x: 2.9,
  z: 12.4,
  rx: 0.85,
  rz: 0.6,
  feltY: 0.94,
  faceYaw: -Math.PI * 0.18,
} as const;

/** The Onyx Lounge galleries: one along each side wall, above the artwork. */
export const MEZZANINE = { wallX: 19.2, depth: 1.7, deckY: 4.3, halfLength: 12.4, railY: 0.92 } as const;
/** The penthouse's glass roof, over the high-stakes pit. */
export const SKYLIGHT = { x: 0, z: -5, width: 13, depth: 8, y: 6.2 } as const;
/** Bays between window mullions on the penthouse curtain wall. */
export const WINDOW_BAY = 2.4;

/** Velvet rope barriers, each running along z at a fixed x. */
export const ROPE_RUNS: ReadonlyArray<{ x: number; z0: number; z1: number }> = [
  // Framing the entrance runner.
  { x: -1.75, z0: 3.2, z1: 7.2 },
  { x: 1.75, z0: 3.2, z1: 7.2 },
  // Either flank of the high-stakes pit.
  { x: -3.5, z0: -7.4, z1: -3 },
  { x: 3.5, z0: -7.4, z1: -3 },
];

export const BAR_STOOL_Z = [-2.8, -1.4, 0, 1.4, 2.8] as const;

/** Chair positions at the lounge bistro tables. */
export const BISTRO_STOOLS: readonly Point2[] = LOUNGE.filter((l) => l.kind === 'bistro').flatMap(
  (l) => [
    { x: l.x - 0.66, z: l.z },
    { x: l.x + 0.66, z: l.z },
  ]
);

export type LoungeSeatKind = 'bar' | 'booth' | 'bistro' | 'show';

/** A place to sit that is not a card table: bar stools, booths, bistro chairs, show seats. */
export interface LoungeSeat extends Point2 {
  id: string;
  kind: LoungeSeatKind;
  /** Camera yaw of someone sitting there. */
  yaw: number;
  eyeY: number;
  /** What a seated guest naturally looks at. */
  look: Point3;
}

function boothSeat(spot: LoungeSpot): Point2 {
  // The banquette is on the booth's local -z side.
  return { x: spot.x - Math.sin(spot.yaw) * 0.8, z: spot.z - Math.cos(spot.yaw) * 0.8 };
}

function buildLoungeSeats(): LoungeSeat[] {
  const seats: LoungeSeat[] = BAR_STOOL_Z.map((dz, i) => {
    const p = { x: BAR.x - 0.95, z: BAR.z + dz };
    return {
      id: `bar-stool-${i}`,
      kind: 'bar',
      ...p,
      yaw: yawToward(p, { x: BAR.x, z: p.z }),
      eyeY: 1.38,
      look: { x: BAR.x + 0.6, y: 1.32, z: p.z },
    };
  });
  const booth = (id: string, spot: LoungeSpot): LoungeSeat => {
    const p = boothSeat(spot);
    return { id, kind: 'booth', ...p, yaw: yawToward(p, spot), eyeY: 1.16, look: { x: spot.x, y: 0.82, z: spot.z } };
  };
  const bistro = LOUNGE.find((l) => l.kind === 'bistro')!;
  seats.push(booth('lounge-booth-east', LOUNGE[0]));
  BISTRO_STOOLS.forEach((p, i) =>
    seats.push({
      id: `lounge-bistro-${i}`,
      kind: 'bistro',
      ...p,
      yaw: yawToward(p, bistro),
      eyeY: 1.3,
      look: { x: bistro.x, y: 0.84, z: bistro.z },
    })
  );
  seats.push(booth('lounge-booth-stage', LOUNGE[2]));
  SHOW_SEATS.forEach((p, i) =>
    seats.push({
      id: `show-seat-${i}`,
      kind: 'show',
      x: p.x,
      z: p.z,
      yaw: p.yaw,
      eyeY: 1.3,
      look: { x: STAGE.x, y: STAGE.height + 1.15, z: STAGE.z + 0.4 },
    })
  );
  return seats;
}

export const LOUNGE_SEATS: readonly LoungeSeat[] = buildLoungeSeats().filter((seat) =>
  LOUNGE_SPOT_IDS.includes(seat.id)
);
export const loungeSeat = (id: string | null | undefined): LoungeSeat | undefined =>
  id ? LOUNGE_SEATS.find((s) => s.id === id) : undefined;

/** Yaw (three.js camera convention: 0 looks toward -z) that faces `to` from `from`. */
export function yawToward(from: Point2, to: Point2): number {
  return Math.atan2(-(to.x - from.x), -(to.z - from.z));
}

const FACINGS: readonly Direction8[] = ['N', 'NW', 'W', 'SW', 'S', 'SE', 'E', 'NE'];

export function yawToFacing(yaw: number): Direction8 {
  const step = Math.round(yaw / (Math.PI / 4));
  return FACINGS[((step % 8) + 8) % 8];
}

export function facingToYaw(facing: Direction8): number {
  return FACINGS.indexOf(facing) * (Math.PI / 4);
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function worldToGrid(x: number, z: number): { gridX: number; gridY: number } {
  const u = (x - HALL.minX) / (HALL.maxX - HALL.minX);
  const v = (z - HALL.minZ) / (HALL.maxZ - HALL.minZ);
  return {
    gridX: clamp(Math.round(u * (GRID_COLS - 1)), 0, GRID_COLS - 1),
    gridY: clamp(Math.round(v * (GRID_ROWS - 1)), 0, GRID_ROWS - 1),
  };
}

export function gridToWorld(gridX: number, gridY: number): Point2 {
  return {
    x: HALL.minX + (clamp(gridX, 0, GRID_COLS - 1) / (GRID_COLS - 1)) * (HALL.maxX - HALL.minX),
    z: HALL.minZ + (clamp(gridY, 0, GRID_ROWS - 1) / (GRID_ROWS - 1)) * (HALL.maxZ - HALL.minZ),
  };
}

// ---------------- tables ----------------

export type CardGame = Exclude<GameKind, 'slots' | 'roulette'>;
/** Everything that stands on the floor as a felt table. */
export type TableGame = Exclude<GameKind, 'slots'>;

interface TableShape {
  anchor: Point2;
  /** Half extents of the table top. */
  rx: number;
  rz: number;
  feltY: number;
  /** Angular spread of the chairs, centred on the side facing the entrance. */
  arc: number;
}

export const TABLE_SHAPES: Record<TableGame, TableShape> = {
  'teen-patti': { anchor: { x: -7.5, z: -2 }, rx: 1.55, rz: 1.55, feltY: 0.995, arc: Math.PI * 1.45 },
  poker: { anchor: { x: 0, z: -5 }, rx: 2.05, rz: 1.24, feltY: 0.975, arc: Math.PI * 1.5 },
  blackjack: { anchor: { x: 7.5, z: -2 }, rx: 1.8, rz: 1.34, feltY: 0.945, arc: Math.PI * 1.05 },
  // Bettors stand at the rail, so the wheel has no chairs.
  roulette: { anchor: { x: -8, z: 5 }, rx: 1.73, rz: 0.93, feltY: 0.972, arc: 0 },
};

/** The wheel's seat on the roulette model, relative to the table centre. */
export const ROULETTE_WHEEL = { dx: -0.9, y: 1.102, radius: 0.55 } as const;

export interface SeatSpot {
  seatIndex: number;
  /** 0 faces the entrance (+z); positive turns toward +x. */
  angle: number;
  /** Stool position on the floor. */
  x: number;
  z: number;
  /** Faces the table centre. */
  yaw: number;
  stack: Point3;
  cards: Point3;
}

export interface TablePlacement {
  tableId: string;
  gameType: TableGame;
  label: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
  feltY: number;
  seats: SeatSpot[];
  dealer: Point2 & { yaw: number };
  pot: Point3;
  /** The first table of its game, at the designed spot; extras skip shadows. */
  primary: boolean;
}

/**
 * Chairs run in turn order around the table, seat 0 at the front. Every guest
 * sees the same chairs in the same place; `hero` only rotates the numbering and is
 * kept for the 2D table view.
 */
export function seatAngle(index: number, count: number, arc: number, hero = 0): number {
  if (count <= 1) return 0;
  const half = Math.floor(count / 2);
  const step = arc / (2 * half);
  const relative = (((index - hero) % count) + count) % count;
  return relative <= half ? 0 - relative * step : (count - relative) * step;
}

export function placeTable(table: TableSummary, at?: Point2): TablePlacement {
  const gameType = table.gameType as TableGame;
  const shape = TABLE_SHAPES[gameType];
  const x = at?.x ?? shape.anchor.x;
  const z = at?.z ?? shape.anchor.z;
  const count = gameType === 'roulette' ? 0 : Math.max(1, table.maxSeats);
  const onRing = (angle: number, scale: number): Point2 => ({
    x: x + Math.sin(angle) * shape.rx * scale,
    z: z + Math.cos(angle) * shape.rz * scale,
  });

  const seats = Array.from({ length: count }, (_, seatIndex): SeatSpot => {
    // Fixed in the world: every player sees each chair where everyone else does.
    const angle = seatAngle(seatIndex, count, shape.arc);
    const stool = {
      x: x + Math.sin(angle) * (shape.rx + 0.42),
      z: z + Math.cos(angle) * (shape.rz + 0.42),
    };
    // The stack sits beside the cards, on the player's right.
    const stack = onRing(angle + 0.2, 0.74);
    const cards = onRing(angle - 0.04, 0.66);
    return {
      seatIndex,
      angle,
      ...stool,
      yaw: yawToward(stool, { x, z }),
      stack: { ...stack, y: shape.feltY },
      cards: { ...cards, y: shape.feltY },
    };
  });

  return {
    tableId: table.tableId,
    gameType,
    label: table.label,
    x,
    z,
    rx: shape.rx,
    rz: shape.rz,
    feltY: shape.feltY,
    seats,
    // The croupier stands off-centre, clear of the number marquee.
    dealer: { x: gameType === 'roulette' ? x + 0.95 : x, z: z - shape.rz - 0.4, yaw: Math.PI },
    pot: { x, y: shape.feltY, z: z + 0.12 },
    primary: x === shape.anchor.x && z === shape.anchor.z,
  };
}

export interface HeroSeat {
  tableId: string;
  seatIndex: number;
}

/** A table's footprint, chairs and a walkway included, as a circle. */
const tableClearance = (game: TableGame) => {
  const shape = TABLE_SHAPES[game];
  return Math.max(shape.rx, shape.rz) + (game === 'roulette' ? 1.1 : 1.3);
};

/** Everything a table may not be dropped onto, beyond the other tables. */
export function reservedFloor(): Obstacle[] {
  return [
    ...staticObstacles(),
    // The entrance runner and the spawn point.
    box(-2.4, 2.4, 2.4, HALL.maxZ),
    // The show seating and the stage apron.
    box(STAGE.x - STAGE.width / 2 - 0.4, STAGE.x + STAGE.width / 2 + 0.4, HALL.minZ, -5.9),
    // The elevator lobby and the leaderboard.
    box(-3, LEADERBOARD.x + 1.4, HALL.minZ, -12.2),
    // The slot row along the west wall.
    box(
      HALL.minX,
      SLOT_ROW.x + 0.6,
      SLOT_ROW.startZ - 0.7,
      SLOT_ROW.startZ + SLOT_ROW.gap * (SLOT_ROW.count - 1) + 0.7
    ),
  ];
}

function clearOf(p: Point2, radius: number, obstacle: Obstacle): boolean {
  if (obstacle.kind === 'ellipse') {
    return Math.hypot(p.x - obstacle.x, p.z - obstacle.z) >= radius + Math.max(obstacle.rx, obstacle.rz);
  }
  const dx = Math.max(obstacle.minX - p.x, 0, p.x - obstacle.maxX);
  const dz = Math.max(obstacle.minZ - p.z, 0, p.z - obstacle.maxZ);
  return Math.hypot(dx, dz) >= radius;
}

/**
 * Where the `ordinal`-th extra table of a game stands: the clear spot nearest the
 * game's own pit that overlaps no other table, zone, wall feature or walkway.
 */
export function findTableSpot(
  game: TableGame,
  ordinal: number,
  placed: ReadonlyArray<{ x: number; z: number; gameType: TableGame }>
): Point2 {
  const anchor = TABLE_SHAPES[game].anchor;
  const radius = tableClearance(game);
  const blocked = reservedFloor();
  const want = { x: anchor.x, z: anchor.z + Math.min(ordinal, 2) * 3 };
  let best: Point2 | null = null;
  let bestScore = Infinity;
  for (let x = HALL.minX + radius; x <= HALL.maxX - radius; x += 0.5) {
    for (let z = HALL.minZ + radius; z <= HALL.maxZ - radius; z += 0.5) {
      const p = { x, z };
      const score = Math.hypot(x - want.x, z - want.z);
      if (score >= bestScore) continue;
      if (!blocked.every((o) => clearOf(p, radius - 0.6, o))) continue;
      if (!placed.every((t) => Math.hypot(t.x - x, t.z - z) >= radius + tableClearance(t.gameType))) {
        continue;
      }
      best = p;
      bestScore = score;
    }
  }
  return best ?? want;
}

/** Lays out every felt table; the first of each game stands at its designed pit. */
export function layoutTables(tables: readonly TableSummary[]): TablePlacement[] {
  const ordinals: Partial<Record<GameKind, number>> = {};
  const felt = tables.filter((t) => t.gameType !== 'slots');
  const ordinal = felt.map((table) => {
    const n = ordinals[table.gameType] ?? 0;
    ordinals[table.gameType] = n + 1;
    return n;
  });
  // Every game's own pit is claimed first, so no extra table lands on one.
  const placed: Array<TablePlacement | null> = felt.map((table, i) => (ordinal[i] === 0 ? placeTable(table) : null));
  felt.forEach((table, i) => {
    if (placed[i]) return;
    const taken = placed.filter((p): p is TablePlacement => p !== null);
    placed[i] = placeTable(table, findTableSpot(table.gameType as TableGame, ordinal[i], taken));
  });
  return placed as TablePlacement[];
}

// ---------------- slot machines ----------------

export interface SlotPlacement {
  machineIndex: number;
  tableId: string;
  label: string;
  x: number;
  z: number;
  /** Model front is +z; this turns it into the room. */
  rotationY: number;
}

/** The server may expose one slot descriptor; the row of cabinets shares it. */
export function layoutSlots(tables: readonly TableSummary[]): SlotPlacement[] {
  const machines = tables.filter((t) => t.gameType === 'slots');
  if (machines.length === 0) return [];
  const count = Math.max(SLOT_ROW.count, machines.length);
  return Array.from({ length: count }, (_, machineIndex) => {
    const table = machines[machineIndex % machines.length];
    return {
      machineIndex,
      tableId: table.tableId,
      label: table.label,
      x: SLOT_ROW.x,
      z: SLOT_ROW.startZ + machineIndex * SLOT_ROW.gap,
      rotationY: Math.PI / 2,
    };
  });
}

// ---------------- collision ----------------

export type Obstacle =
  | { kind: 'ellipse'; x: number; z: number; rx: number; rz: number }
  | { kind: 'box'; minX: number; maxX: number; minZ: number; maxZ: number };

function box(minX: number, maxX: number, minZ: number, maxZ: number): Obstacle {
  return { kind: 'box', minX, maxX, minZ, maxZ };
}

const round = (x: number, z: number, r: number): Obstacle => ({ kind: 'ellipse', x, z, rx: r, rz: r });

/** Fixed furniture, independent of which tables the house runs. */
export function staticObstacles(): Obstacle[] {
  const obstacles: Obstacle[] = [];
  // Bar counter (front foot rail to the east wall). The stools stand clear of it.
  obstacles.push(box(BAR.x - 0.62, HALL.maxX + 1, BAR.z - BAR.length / 2, BAR.z + BAR.length / 2));
  for (const z of BAR_STOOL_Z) obstacles.push(round(BAR.x - 0.95, BAR.z + z, 0.22));
  obstacles.push(
    box(STAGE.x - STAGE.width / 2, STAGE.x + STAGE.width / 2, HALL.minZ - 1, STAGE.z + STAGE.depth / 2)
  );
  for (const [x, z] of [[-16, -12], [16, -12], [-16, 12], [16, 12]]) obstacles.push(round(x, z, 0.8));
  for (const spot of LOUNGE) {
    obstacles.push(round(spot.x, spot.z, spot.kind === 'booth' ? 1.05 : 0.42));
  }
  for (const stool of BISTRO_STOOLS) obstacles.push(round(stool.x, stool.z, 0.22));
  for (const seat of SHOW_SEATS) obstacles.push(round(seat.x, seat.z, 0.22));
  for (const table of SHOW_TABLES) obstacles.push(round(table.x, table.z, 0.3));
  for (const rope of ROPE_RUNS) obstacles.push(box(rope.x - 0.06, rope.x + 0.06, rope.z0, rope.z1));
  obstacles.push({ kind: 'ellipse', x: BACCARAT.x, z: BACCARAT.z, rx: BACCARAT.rx + 0.55, rz: BACCARAT.rz + 0.55 });
  obstacles.push(box(DICE.x - DICE.rx - 0.2, DICE.x + DICE.rx + 0.2, DICE.z - DICE.rz - 0.2, DICE.z + DICE.rz + 0.2));
  obstacles.push(round(WHEEL_KIOSK.x, WHEEL_KIOSK.z, WHEEL_KIOSK.radius));
  obstacles.push(round(HILO.x, HILO.z, 0.95));
  return obstacles;
}

export function buildObstacles(
  tables: readonly TablePlacement[],
  slots: readonly SlotPlacement[]
): Obstacle[] {
  const obstacles: Obstacle[] = tables.map((t) => ({
    kind: 'ellipse',
    x: t.x,
    z: t.z,
    rx: t.rx + 0.6,
    rz: t.rz + 0.6,
  }));
  for (const slot of slots) {
    obstacles.push(box(HALL.minX - 1, slot.x + 0.45, slot.z - 0.5, slot.z + 0.5));
  }
  obstacles.push(...staticObstacles());
  return obstacles;
}

function pushOut(p: Point2, o: Obstacle, radius: number): Point2 {
  if (o.kind === 'ellipse') {
    const rx = o.rx + radius;
    const rz = o.rz + radius;
    const nx = (p.x - o.x) / rx;
    const nz = (p.z - o.z) / rz;
    const d = Math.hypot(nx, nz);
    if (d >= 1) return p;
    if (d < 1e-6) return { x: o.x, z: o.z + rz };
    return { x: o.x + (nx / d) * rx, z: o.z + (nz / d) * rz };
  }
  const minX = o.minX - radius;
  const maxX = o.maxX + radius;
  const minZ = o.minZ - radius;
  const maxZ = o.maxZ + radius;
  if (p.x <= minX || p.x >= maxX || p.z <= minZ || p.z >= maxZ) return p;
  const exits: Array<[number, Point2]> = [
    [p.x - minX, { x: minX, z: p.z }],
    [maxX - p.x, { x: maxX, z: p.z }],
    [p.z - minZ, { x: p.x, z: minZ }],
    [maxZ - p.z, { x: p.x, z: maxZ }],
  ];
  // Never eject a walker through the hall walls.
  const inside = exits.filter(
    ([, q]) => q.x >= HALL.minX && q.x <= HALL.maxX && q.z >= HALL.minZ && q.z <= HALL.maxZ
  );
  return (inside.length ? inside : exits).sort((a, b) => a[0] - b[0])[0][1];
}

export function resolveCollision(
  point: Point2,
  obstacles: readonly Obstacle[],
  radius = PLAYER_RADIUS
): Point2 {
  let p: Point2 = {
    x: clamp(point.x, HALL.minX, HALL.maxX),
    z: clamp(point.z, HALL.minZ, HALL.maxZ),
  };
  // Repeat until nothing moves, so a point squeezed between neighbouring pieces settles.
  for (let pass = 0; pass < 6; pass++) {
    const before = p;
    for (const o of obstacles) p = pushOut(p, o, radius);
    if (Math.abs(p.x - before.x) < 1e-9 && Math.abs(p.z - before.z) < 1e-9) break;
  }
  return { x: clamp(p.x, HALL.minX, HALL.maxX), z: clamp(p.z, HALL.minZ, HALL.maxZ) };
}

/** True when a walker can stand exactly here. */
export function isWalkable(point: Point2, obstacles: readonly Obstacle[], radius = PLAYER_RADIUS): boolean {
  const p = resolveCollision(point, obstacles, radius);
  return Math.abs(p.x - point.x) < 1e-4 && Math.abs(p.z - point.z) < 1e-4;
}

// ---------------- interaction targets ----------------

export type TargetKind =
  | 'table'
  | 'slot'
  | 'bar'
  | 'elevator'
  | 'stage'
  | 'leaderboard'
  | 'lounge'
  | 'baccarat'
  | 'dice'
  | 'hilo'
  | 'wheel';

export interface InteractionTarget {
  id: string;
  kind: TargetKind;
  label: string;
  tableId?: string;
  machineIndex?: number;
  game?: GameKind;
  /** Lounge, bar or show seat id, for `sitLounge`. */
  spotId?: string;
  /** Where to stand when walking up to it, when the front is not its +z side. */
  approach?: Point2;
  x: number;
  z: number;
  rx: number;
  rz: number;
  height: number;
}

const LOUNGE_LABEL: Record<LoungeSeatKind, string> = {
  bar: 'Bar Stool',
  booth: 'Candlelit Booth',
  bistro: 'Bistro Table',
  show: 'Show Seat',
};

export function loungeTargets(): InteractionTarget[] {
  return LOUNGE_SEATS.map((seat) => {
    const r = seat.kind === 'booth' ? 0.5 : 0.32;
    // Walk up from behind the chair, on the side away from what it faces.
    const back = seat.kind === 'booth' ? 2.1 : 1.6;
    return {
      id: `lounge:${seat.id}`,
      kind: 'lounge',
      label: LOUNGE_LABEL[seat.kind],
      spotId: seat.id,
      approach: { x: seat.x + Math.sin(seat.yaw) * back, z: seat.z + Math.cos(seat.yaw) * back },
      x: seat.x,
      z: seat.z,
      rx: r,
      rz: r,
      height: seat.kind === 'booth' ? 1.15 : 1,
    };
  });
}

export function zoneTargets(): InteractionTarget[] {
  const kioskFront = { x: Math.sin(WHEEL_KIOSK.faceYaw), z: Math.cos(WHEEL_KIOSK.faceYaw) };
  const hiloFront = { x: Math.sin(HILO.faceYaw), z: Math.cos(HILO.faceYaw) };
  return [
    {
      id: 'zone:bar',
      kind: 'bar',
      label: 'The Velvet Bar',
      x: BAR.x,
      z: BAR.z,
      rx: 1.1,
      rz: BAR.length / 2,
      height: 2,
    },
    {
      id: 'zone:elevator',
      kind: 'elevator',
      label: 'Room Elevator',
      x: ELEVATOR.x,
      z: ELEVATOR.z,
      rx: 2,
      rz: 0.6,
      height: 3.6,
    },
    {
      id: 'zone:leaderboard',
      kind: 'leaderboard',
      label: 'High-Rollers Board',
      x: LEADERBOARD.x,
      z: LEADERBOARD.z,
      rx: LEADERBOARD.width / 2,
      rz: 0.3,
      height: 2.8,
    },
    {
      id: 'zone:stage',
      kind: 'stage',
      label: 'Jazz Show',
      x: STAGE.x,
      z: STAGE.z,
      rx: STAGE.width / 2,
      rz: STAGE.depth / 2,
      height: 2,
    },
    {
      id: 'zone:baccarat',
      kind: 'baccarat',
      label: 'Punto Banco',
      x: BACCARAT.x,
      z: BACCARAT.z,
      rx: BACCARAT.rx + 0.25,
      rz: BACCARAT.rz + 0.25,
      height: 1.3,
    },
    {
      id: 'zone:dice',
      kind: 'dice',
      label: 'Noir Dice',
      x: DICE.x,
      z: DICE.z,
      rx: DICE.rx + 0.2,
      rz: DICE.rz + 0.2,
      height: 1.3,
    },
    {
      id: 'zone:wheel',
      kind: 'wheel',
      label: 'Daily Lucky Wheel',
      approach: { x: WHEEL_KIOSK.x + kioskFront.x * 2.4, z: WHEEL_KIOSK.z + kioskFront.z * 2.4 },
      x: WHEEL_KIOSK.x,
      z: WHEEL_KIOSK.z,
      rx: 0.7,
      rz: 0.7,
      height: 2.7,
    },
    {
      id: 'zone:hilo',
      kind: 'hilo',
      label: 'Crimson Hi-Lo',
      approach: { x: HILO.x + hiloFront.x * 2.35, z: HILO.z + hiloFront.z * 2.35 },
      x: HILO.x,
      z: HILO.z,
      rx: 0.85,
      rz: 0.85,
      height: 1.85,
    },
  ];
}

export function buildTargets(
  tables: readonly TablePlacement[],
  slots: readonly SlotPlacement[]
): InteractionTarget[] {
  return [
    ...tables.map(
      (t): InteractionTarget => ({
        id: t.tableId,
        kind: 'table',
        label: t.label,
        tableId: t.tableId,
        game: t.gameType,
        x: t.x,
        z: t.z,
        rx: t.rx + 0.3,
        rz: t.rz + 0.3,
        height: 1.3,
      })
    ),
    ...slots.map(
      (s): InteractionTarget => ({
        id: `slot:${s.machineIndex}`,
        kind: 'slot',
        label: s.label,
        tableId: s.tableId,
        machineIndex: s.machineIndex,
        x: s.x,
        z: s.z,
        rx: 0.6,
        rz: 0.6,
        height: 2.2,
      })
    ),
    ...zoneTargets(),
    ...loungeTargets(),
  ];
}

/** Distance along the ray to a vertical elliptical cylinder, or null on a miss. */
export function rayHit(
  origin: Point3,
  dir: Point3,
  target: InteractionTarget
): number | null {
  const ox = (origin.x - target.x) / target.rx;
  const oz = (origin.z - target.z) / target.rz;
  const dx = dir.x / target.rx;
  const dz = dir.z / target.rz;
  const a = dx * dx + dz * dz;
  const b = 2 * (ox * dx + oz * dz);
  const c = ox * ox + oz * oz - 1;
  const hits: number[] = [];
  if (a > 1e-9) {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      for (const sign of [-1, 1]) {
        const t = (-b + sign * Math.sqrt(disc)) / (2 * a);
        const y = origin.y + dir.y * t;
        if (t >= 0 && y >= 0 && y <= target.height) hits.push(t);
      }
    }
  }
  // Looking down onto the top of the cylinder.
  if (dir.y < 0) {
    const t = (target.height - origin.y) / dir.y;
    const px = ox + dx * t;
    const pz = oz + dz * t;
    if (t >= 0 && px * px + pz * pz <= 1) hits.push(t);
  }
  return hits.length ? Math.min(...hits) : null;
}

/** Beyond this, a click walks nowhere: the player has to come closer first. */
export const PICK_RANGE = 14;

export function pickTarget(
  origin: Point3,
  dir: Point3,
  targets: readonly InteractionTarget[],
  maxDistance = PICK_RANGE
): InteractionTarget | null {
  let best: InteractionTarget | null = null;
  let bestT = maxDistance;
  for (const target of targets) {
    const t = rayHit(origin, dir, target);
    if (t !== null && t <= bestT) {
      best = target;
      bestT = t;
    }
  }
  return best;
}

/** The closest target within reach that the walker is roughly facing. */
export function nearbyTarget(
  position: Point2,
  yaw: number,
  targets: readonly InteractionTarget[],
  reach = 2.4
): InteractionTarget | null {
  let best: InteractionTarget | null = null;
  let bestGap = reach;
  for (const t of targets) {
    // Distance to the nearest point of the footprint, so long counters count end to end.
    const near = {
      x: clamp(position.x, t.x - t.rx, t.x + t.rx),
      z: clamp(position.z, t.z - t.rz, t.z + t.rz),
    };
    const gap = Math.hypot(near.x - position.x, near.z - position.z);
    if (gap >= bestGap) continue;
    const delta = yawToward(position, near) - yaw;
    if (gap > 0.2 && Math.cos(delta) < 0.35) continue;
    best = t;
    bestGap = gap;
  }
  return best;
}

export function targetPrompt(target: InteractionTarget): string {
  switch (target.kind) {
    case 'table':
      return target.game === 'roulette'
        ? `Click or Press E to Play — ${target.label}`
        : `Click or Press E to Sit — ${target.label}`;
    case 'leaderboard':
      return 'Click or Press E to Read — High-Rollers Board';
    case 'slot':
      return `Click or Press E to Play — ${target.label}`;
    case 'bar':
      return 'Click or Press E to Order — The Velvet Bar';
    case 'elevator':
      return 'Click or Press E to Ride — Room Elevator';
    case 'stage':
      return 'Click or Press E to Watch & Tip Jazz Show';
    case 'lounge':
      return target.spotId?.startsWith('show-seat')
        ? 'Click or Press E to Watch Show — Front-Row Seat'
        : `Click or Press E to Sit — ${target.label}`;
    case 'baccarat':
      return 'Click or Press E to Play — Punto Banco Baccarat';
    case 'dice':
      return 'Click or Press E to Roll — Noir Dice';
    case 'hilo':
      return 'Click or Press E to Play — Crimson Hi-Lo';
    case 'wheel':
      return 'Click or Press E to Spin — Daily Lucky Wheel';
  }
}

export function firstOpenSeat(
  table: TableSummary,
  players: ReadonlyArray<{ seatedTableId: string | null; seatIndex: number | null }>
): number | null {
  if (table.gameType === 'slots' || table.gameType === 'roulette') return null;
  if (table.occupiedSeats >= table.maxSeats) return null;
  for (let seat = 0; seat < table.maxSeats; seat++) {
    if (!players.some((p) => p.seatedTableId === table.tableId && p.seatIndex === seat)) {
      return seat;
    }
  }
  return null;
}
