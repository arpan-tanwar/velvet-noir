/** Pure first-person camera math: walking, routed transitions and fixed table views. */
import type { CasinoData } from '../../store/types';
import type { PanelId } from '../../store/uiStore';
import {
  BACCARAT,
  DICE,
  EYE_HEIGHT,
  HALL,
  HILO,
  InteractionTarget,
  isWalkable,
  LoungeSeat,
  loungeSeat,
  LOUNGE_SEATS,
  Obstacle,
  Point2,
  Point3,
  resolveCollision,
  SlotPlacement,
  TablePlacement,
  WHEEL_KIOSK,
  yawToward,
  ROULETTE_WHEEL,
} from './layout';

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export const WALK_SPEED = 4.2;
export const RUN_SPEED = 6.8;
/** Pace of an automatic walk to a chair or a machine. */
export const ROUTE_SPEED = 4.6;
export const MAX_PITCH = 1.1;
/** Seated at a card table: low enough to look across the felt, not down on it. */
export const SEATED_EYE = 1.35;
/** One footfall per this much ground covered. */
export const STRIDE = 0.78;

export interface WalkInput {
  forward: number;
  strafe: number;
  run?: boolean;
}

export function walkStep(
  pose: CameraPose,
  input: WalkInput,
  dt: number,
  obstacles: readonly Obstacle[]
): CameraPose {
  const length = Math.hypot(input.forward, input.strafe);
  if (length === 0 || dt <= 0) return pose;
  const distance = (input.run ? RUN_SPEED : WALK_SPEED) * Math.min(dt, 0.25);
  const f = input.forward / length;
  const s = input.strafe / length;
  const dx = (-Math.sin(pose.yaw) * f + Math.cos(pose.yaw) * s) * distance;
  const dz = (-Math.cos(pose.yaw) * f - Math.sin(pose.yaw) * s) * distance;
  // Sub-steps keep a slow frame from tunnelling through furniture.
  const steps = Math.max(1, Math.ceil(distance / 0.2));
  let p: Point2 = { x: pose.x, z: pose.z };
  for (let i = 0; i < steps; i++) {
    p = resolveCollision({ x: p.x + dx / steps, z: p.z + dz / steps }, obstacles);
  }
  return { ...pose, x: p.x, z: p.z };
}

/** The server bounds yaw, so it is sent wrapped into [-π, π). */
export function wrapYaw(yaw: number): number {
  return shortestAngle(0, yaw);
}

export function clampPitch(pitch: number): number {
  return Math.min(MAX_PITCH, Math.max(-MAX_PITCH, pitch));
}

export function shortestAngle(from: number, to: number): number {
  const tau = Math.PI * 2;
  return ((((to - from + Math.PI) % tau) + tau) % tau) - Math.PI;
}

/** Frame-rate independent exponential approach of one pose toward another. */
export function dampPose(
  current: CameraPose,
  target: CameraPose,
  lambda: number,
  dt: number
): CameraPose {
  const k = 1 - Math.exp(-lambda * dt);
  const mix = (a: number, b: number) => a + (b - a) * k;
  return {
    x: mix(current.x, target.x),
    y: mix(current.y, target.y),
    z: mix(current.z, target.z),
    yaw: current.yaw + shortestAngle(current.yaw, target.yaw) * k,
    pitch: mix(current.pitch, target.pitch),
  };
}

export function poseSettled(a: CameraPose, b: CameraPose, epsilon = 0.06): boolean {
  return (
    Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < epsilon &&
    Math.abs(shortestAngle(a.yaw, b.yaw)) < epsilon &&
    Math.abs(a.pitch - b.pitch) < epsilon
  );
}

export function lookAtPose(eye: Point3, target: Point3): CameraPose {
  const flat = Math.hypot(target.x - eye.x, target.z - eye.z);
  return {
    ...eye,
    yaw: yawToward(eye, target),
    pitch: clampPitch(Math.atan2(target.y - eye.y, flat)),
  };
}

/** Where my eyes are in a chair: over the stool, a little back from the rail. */
export function seatedEye(table: TablePlacement, seatIndex: number): Point3 {
  const seat = table.seats[seatIndex] ?? table.seats[0];
  return {
    x: table.x + Math.sin(seat.angle) * (table.rx + 0.56),
    y: SEATED_EYE,
    z: table.z + Math.cos(seat.angle) * (table.rz + 0.56),
  };
}

/**
 * Fixed seated view: turned square to the table centre, pitched down onto my own
 * cards and the felt, with the dealer still in frame across the table.
 */
export function seatedPose(table: TablePlacement, seatIndex: number): CameraPose {
  const seat = table.seats[seatIndex] ?? table.seats[0];
  const eye = seatedEye(table, seatIndex);
  const pose = lookAtPose(eye, {
    x: table.x + Math.sin(seat.angle) * table.rx * 0.18,
    y: table.feltY,
    z: table.z + Math.cos(seat.angle) * table.rz * 0.18,
  });
  return { ...pose, yaw: yawToward(eye, table), pitch: Math.min(pose.pitch, -0.26) };
}

/** Top of the croupier's head, which a seated view must keep on screen. */
const DEALER_CROWN = 1.92;

/**
 * Lens and vertical view offset for the seated view: the dealer's head and my own
 * cards both fit the band left between the top bar and the table HUD. The lens
 * only widens (up to a limit) when that band is too short for the normal one.
 */
export function seatedFraming(
  table: TablePlacement,
  seatIndex: number,
  view: { width: number; height: number; insetTop: number; insetBottom: number }
): { fov: number; offsetY: number } {
  const seat = table.seats[seatIndex] ?? table.seats[0];
  const pose = seatedPose(table, seatIndex);
  const tangent = (x: number, y: number, z: number) => {
    const flat = Math.max(
      0.2,
      -Math.sin(pose.yaw) * (x - pose.x) - Math.cos(pose.yaw) * (z - pose.z)
    );
    return Math.tan(Math.atan2(y - pose.y, flat) - pose.pitch);
  };
  const top = tangent(table.dealer.x, DEALER_CROWN, table.dealer.z);
  // The near edge of my cards, a little toward my side of their resting spot.
  const near = { x: Math.sin(seat.angle) * 0.14, z: Math.cos(seat.angle) * 0.14 };
  const bottom = tangent(seat.cards.x + near.x, table.feltY, seat.cards.z + near.z);
  const half = view.height / 2;
  const base = view.width < view.height ? 82 : 62;
  const usual = half / Math.tan((base * Math.PI) / 360);
  const widest = half / Math.tan((MAX_SEATED_FOV * Math.PI) / 360);
  const band = Math.max(1, view.height - view.insetTop - view.insetBottom - 28);
  const focal = Math.max(widest, Math.min(usual, band / (top - bottom)));
  const centre = view.insetTop + band / 2 + (focal * (top + bottom)) / 2;
  return { fov: (Math.atan(half / focal) * 360) / Math.PI, offsetY: half - centre };
}

const MAX_SEATED_FOV = 100;

export function spectatorPose(table: TablePlacement): CameraPose {
  return lookAtPose(
    { x: table.x, y: 2.9, z: table.z + table.rz + 2 },
    { x: table.x, y: table.feltY, z: table.z - 0.2 }
  );
}

/** Standing at the rail: the wheel, betting felt and full croupier cleanly framed. */
export function roulettePose(table: TablePlacement, portrait = false, watching = false): CameraPose {
  if (watching) {
    // Lean in over the wheel while the ball runs.
    const wheel = { x: table.x + ROULETTE_WHEEL.dx, y: table.feltY, z: table.z };
    const reach = portrait ? 1 : 1.15;
    return lookAtPose(
      { x: wheel.x, y: wheel.y + 1.2 * reach, z: wheel.z + 1.05 * reach },
      wheel
    );
  }
  if (portrait) {
    // A phone's band between the top bar and the betting sheet is short: stand well
    // back and high so the croupier's crown and the near edge of the layout both
    // fit it, with the full width of the table across the screen.
    return lookAtPose(
      { x: table.x - 0.1, y: 3.0, z: table.z + 4.6 },
      { x: table.x - 0.1, y: table.feltY + 0.29, z: table.z - 0.14 }
    );
  }
  // Desktop stays close inside the rail, which keeps the Daily Wheel kiosk and the
  // neighbouring tables out of the edges while the croupier's head stays in frame.
  const target = { x: table.x - 0.1, y: table.feltY + 0.18, z: table.z - 0.14 };
  return lookAtPose(
    { x: target.x, y: 2.06, z: table.z + (table.rz + 1.15) * 0.96 },
    target
  );
}

export function slotPose(slot: SlotPlacement): CameraPose {
  const front = { x: Math.sin(slot.rotationY), z: Math.cos(slot.rotationY) };
  return lookAtPose(
    { x: slot.x + front.x * 1.9, y: 1.62, z: slot.z + front.z * 1.9 },
    { x: slot.x, y: 1.32, z: slot.z }
  );
}

/** Settled into a bar stool, booth, bistro chair or show seat. */
export function loungePose(seat: LoungeSeat): CameraPose {
  const pose = lookAtPose({ x: seat.x, y: seat.eyeY, z: seat.z }, seat.look);
  return { ...pose, yaw: seat.yaw };
}

/** A walkable spot just outside a target, facing it. Used for HUD teleports. */
export function approachPose(
  target: InteractionTarget,
  obstacles: readonly Obstacle[]
): CameraPose {
  const from: Point2 =
    target.approach ??
    (target.kind === 'slot' || target.kind === 'bar'
      ? // Wall features are approached from the room side.
        { x: target.x - Math.sign(target.x) * (target.rx + 2.7), z: target.z }
      : { x: target.x, z: target.z + target.rz + 2.2 });
  const p = resolveCollision(from, obstacles);
  const lookY = target.kind === 'elevator' || target.kind === 'wheel' ? 1.6 : target.kind === 'lounge' ? 0.6 : 1;
  return lookAtPose({ ...p, y: EYE_HEIGHT }, { x: target.x, y: lookY, z: target.z });
}

/**
 * Behind the player stools, aimed between the dealt hands and the croupier, so the
 * band left between the top bar and the tray holds the croupier's head and both
 * hands. A phone's band is short (the tray takes the lower half), so it stands
 * further back and higher.
 */
export function baccaratPose(portrait = false): CameraPose {
  const back = portrait ? 2.15 : 1.25;
  return lookAtPose(
    { x: BACCARAT.x, y: portrait ? 2.75 : 2.25, z: BACCARAT.z + BACCARAT.rz + back },
    { x: BACCARAT.x, y: BACCARAT.feltY + 0.16, z: BACCARAT.z - 0.3 }
  );
}

/**
 * High over the player's rail, steep enough that the near cushion (16cm proud of
 * the felt) never hides the front row of printed bets, with the stickman's head
 * still in frame. The controls slide the picture clear of a side tray, so the
 * camera itself stays centred on the table.
 */
export function dicePose(portrait = false): CameraPose {
  const back = portrait ? 3.6 : 2.6;
  const rise = portrait ? 3.3 : 2.3;
  return lookAtPose(
    { x: DICE.x, y: DICE.feltY + rise, z: DICE.z + back },
    // Aimed midway (in angle) between the stickman's crown and the front row.
    { x: DICE.x, y: DICE.feltY + (portrait ? 0.58 : 0.5), z: DICE.z - 0.3 }
  );
}

/**
 * Square to the station, high enough that the table top (not the pedestal under
 * it) fills the lower frame, aimed between the felt and the croupier's head.
 */
export function hiloPose(portrait = false): CameraPose {
  const front = { x: Math.sin(HILO.faceYaw), z: Math.cos(HILO.faceYaw) };
  const dist = portrait ? 2.4 : 1.7;
  const aim = portrait ? 0.2 : 0.15;
  return lookAtPose(
    { x: HILO.x + front.x * dist, y: portrait ? 2.3 : 1.95, z: HILO.z + front.z * dist },
    { x: HILO.x - front.x * aim, y: portrait ? 1.26 : 1.25, z: HILO.z - front.z * aim }
  );
}

export function wheelPose(): CameraPose {
  const front = { x: Math.sin(WHEEL_KIOSK.faceYaw), z: Math.cos(WHEEL_KIOSK.faceYaw) };
  return lookAtPose(
    { x: WHEEL_KIOSK.x + front.x * 2.25, y: 1.62, z: WHEEL_KIOSK.z + front.z * 2.25 },
    { x: WHEEL_KIOSK.x, y: 1.55, z: WHEEL_KIOSK.z }
  );
}

export type CameraMode =
  | 'walk'
  | 'approach'
  | 'seated'
  | 'spectate'
  | 'slot'
  | 'roulette'
  | 'baccarat'
  | 'dice'
  | 'hilo'
  | 'wheel'
  | 'lounge'
  | 'show';

export interface CameraGoal {
  mode: CameraMode;
  /** Absent while walking: the player owns the camera. */
  pose?: CameraPose;
}

export type CameraState = Pick<CasinoData, 'table' | 'pendingSit'> & {
  myLoungeSpotId?: string | null;
  /** From the UI store: settled in to watch the band. */
  watchingShow?: boolean;
  /** Lounge seats held by somebody else, so the show view picks a free chair. */
  /** The ball is still running on the roulette wheel. */
  wheelRunning?: boolean;
  takenSpots?: ReadonlySet<string>;
  /** Inspection panel currently framing a 3D minigame. */
  panel?: PanelId | null;
};

/** Which fixed view, if any, the casino state demands. */
export function cameraGoal(
  state: CameraState,
  tables: readonly TablePlacement[],
  slots: readonly SlotPlacement[],
  slotIndex: number,
  portrait = false
): CameraGoal {
  const { table, pendingSit } = state;
  if (table) {
    if (table.mode === 'slot') {
      const matching = slots.filter((s) => s.tableId === table.tableId);
      const slot = matching.find((s) => s.machineIndex === slotIndex) ?? matching[0];
      return slot ? { mode: 'slot', pose: slotPose(slot) } : { mode: 'walk' };
    }
    const placement = tables.find((t) => t.tableId === table.tableId);
    if (!placement) return { mode: 'walk' };
    if (table.mode === 'roulette') {
      return { mode: 'roulette', pose: roulettePose(placement, portrait, state.wheelRunning) };
    }
    return table.mode === 'seated'
      ? { mode: 'seated', pose: seatedPose(placement, table.seatIndex ?? 0) }
      : { mode: 'spectate', pose: spectatorPose(placement) };
  }
  if (pendingSit) {
    const placement = tables.find((t) => t.tableId === pendingSit.tableId);
    if (placement) return { mode: 'approach', pose: seatedPose(placement, pendingSit.seatIndex) };
  }
  if (state.panel === 'baccarat') return { mode: 'baccarat', pose: baccaratPose(portrait) };
  if (state.panel === 'dice') return { mode: 'dice', pose: dicePose(portrait) };
  if (state.panel === 'hilo') return { mode: 'hilo', pose: hiloPose(portrait) };
  if (state.panel === 'wheel') return { mode: 'wheel', pose: wheelPose() };
  const mine = loungeSeat(state.myLoungeSpotId);
  if (mine) return { mode: mine.kind === 'show' ? 'show' : 'lounge', pose: loungePose(mine) };
  if (state.watchingShow) {
    const free =
      LOUNGE_SEATS.find((s) => s.kind === 'show' && !state.takenSpots?.has(s.id)) ??
      LOUNGE_SEATS.find((s) => s.kind === 'show');
    if (free) return { mode: 'show', pose: loungePose(free) };
  }
  return { mode: 'walk' };
}

// ---------------- routing ----------------

const CELL = 0.5;
const COLS = Math.round((HALL.maxX - HALL.minX) / CELL) + 1;
const ROWS = Math.round((HALL.maxZ - HALL.minZ) / CELL) + 1;
const walkGrids = new WeakMap<readonly Obstacle[], Uint8Array>();

function walkGrid(obstacles: readonly Obstacle[]): Uint8Array {
  let grid = walkGrids.get(obstacles);
  if (!grid) {
    grid = new Uint8Array(COLS * ROWS);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        // A little extra clearance keeps routes off the very edge of the furniture.
        const p = { x: HALL.minX + c * CELL, z: HALL.minZ + r * CELL };
        grid[r * COLS + c] = isWalkable(p, obstacles, 0.45) ? 1 : 0;
      }
    }
    walkGrids.set(obstacles, grid);
  }
  return grid;
}

/** True when a walker could go straight from `a` to `b` without touching anything. */
export function segmentClear(a: Point2, b: Point2, obstacles: readonly Obstacle[], step = 0.15): boolean {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(length / step));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (!isWalkable({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, obstacles)) return false;
  }
  return true;
}

export function pathLength(from: Point2, points: readonly Point2[]): number {
  let total = 0;
  let at = from;
  for (const p of points) {
    total += Math.hypot(p.x - at.x, p.z - at.z);
    at = p;
  }
  return total;
}

/**
 * Waypoints from `from` to `to` that walk around tables, rails and counters
 * instead of through them; null when no way exists. The start is not included.
 */
export function planRoute(from: Point2, to: Point2, obstacles: readonly Obstacle[]): Point2[] | null {
  const start = resolveCollision(from, obstacles);
  const goal = resolveCollision(to, obstacles);
  if (segmentClear(start, goal, obstacles)) return [goal];

  const grid = walkGrid(obstacles);
  const cellOf = (p: Point2) => ({
    c: Math.min(COLS - 1, Math.max(0, Math.round((p.x - HALL.minX) / CELL))),
    r: Math.min(ROWS - 1, Math.max(0, Math.round((p.z - HALL.minZ) / CELL))),
  });
  const pointOf = (index: number): Point2 => ({
    x: HALL.minX + (index % COLS) * CELL,
    z: HALL.minZ + Math.floor(index / COLS) * CELL,
  });
  /** The nearest open cell that can be reached in a straight line from `p`. */
  const nearestOpen = (p: Point2): number | null => {
    const { c, r } = cellOf(p);
    let best: number | null = null;
    let bestD = Infinity;
    for (let dr = -3; dr <= 3; dr++) {
      for (let dc = -3; dc <= 3; dc++) {
        const cc = c + dc;
        const rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= COLS || rr >= ROWS) continue;
        const index = rr * COLS + cc;
        if (!grid[index]) continue;
        const q = pointOf(index);
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < bestD && segmentClear(p, q, obstacles)) {
          best = index;
          bestD = d;
        }
      }
    }
    return best;
  };
  const s = nearestOpen(start);
  const g = nearestOpen(goal);
  if (s === null || g === null) return null;

  // A* over the 8-connected grid.
  const size = COLS * ROWS;
  const cost = new Float32Array(size).fill(Infinity);
  const came = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const open: number[] = [s];
  const goalPoint = pointOf(g);
  const h = (i: number) => {
    const p = pointOf(i);
    return Math.hypot(p.x - goalPoint.x, p.z - goalPoint.z);
  };
  const score = new Float32Array(size).fill(Infinity);
  cost[s] = 0;
  score[s] = h(s);
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (score[open[i]] < score[open[bi]]) bi = i;
    const current = open[bi];
    open[bi] = open[open.length - 1];
    open.pop();
    if (current === g) break;
    if (closed[current]) continue;
    closed[current] = 1;
    const cc = current % COLS;
    const cr = Math.floor(current / COLS);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nc = cc + dc;
        const nr = cr + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const next = nr * COLS + nc;
        if (!grid[next] || closed[next]) continue;
        // No cutting a corner between two blocked cells.
        if (dr && dc && (!grid[cr * COLS + nc] || !grid[nr * COLS + cc])) continue;
        const step = dr && dc ? CELL * Math.SQRT2 : CELL;
        const tentative = cost[current] + step;
        if (tentative < cost[next]) {
          cost[next] = tentative;
          came[next] = current;
          score[next] = tentative + h(next);
          open.push(next);
        }
      }
    }
  }
  if (!Number.isFinite(cost[g])) return null;

  const cells: Point2[] = [];
  for (let at = g; at !== -1; at = came[at]) cells.unshift(pointOf(at));
  cells.push(goal);
  // Pull the string taut: skip every waypoint that can be seen past.
  const route: Point2[] = [];
  let anchor = start;
  let i = 0;
  while (i < cells.length) {
    let far = i;
    while (far + 1 < cells.length && segmentClear(anchor, cells[far + 1], obstacles)) far++;
    route.push(cells[far]);
    anchor = cells[far];
    i = far + 1;
  }
  return route;
}

/** Vertical and sideways head offset for the walk, from the ground covered. */
export function headBob(stride: number, amount: number): { y: number; x: number } {
  const phase = (stride / STRIDE) * Math.PI;
  return { y: -Math.abs(Math.sin(phase)) * 0.034 * amount + 0.017 * amount, x: Math.sin(phase) * 0.012 * amount };
}
