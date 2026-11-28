/** Pure first-person camera math: walking, damped transitions and fixed table views. */
import type { CasinoData } from '../../store/types';
import {
  EYE_HEIGHT,
  Obstacle,
  Point2,
  Point3,
  SlotPlacement,
  TablePlacement,
  InteractionTarget,
  resolveCollision,
  yawToward,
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
export const MAX_PITCH = 1.1;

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

/** Fixed seated view: from the chair, across the felt toward the dealer. */
export function seatedPose(table: TablePlacement, seatIndex: number): CameraPose {
  const seat = table.seats[seatIndex] ?? table.seats[0];
  const eye = {
    x: table.x + Math.sin(seat.angle) * (table.rx + 0.8),
    y: 2.08,
    z: table.z + Math.cos(seat.angle) * (table.rz + 0.8),
  };
  return lookAtPose(eye, {
    x: table.x - Math.sin(seat.angle) * 0.15,
    y: table.feltY,
    z: table.z - Math.cos(seat.angle) * 0.15,
  });
}

export function spectatorPose(table: TablePlacement): CameraPose {
  return lookAtPose(
    { x: table.x, y: 2.9, z: table.z + table.rz + 2 },
    { x: table.x, y: table.feltY, z: table.z - 0.2 }
  );
}

/** Standing at the rail: the wheel on the left, the betting felt on the right. */
export function roulettePose(table: TablePlacement, portrait = false): CameraPose {
  const target = { x: table.x - 0.1, y: table.feltY, z: table.z - 0.1 };
  // A tall screen is narrow: step back along the same line to keep the whole table.
  const back = portrait ? 1.75 : 1;
  return lookAtPose(
    {
      x: target.x,
      y: target.y + (2.35 - table.feltY) * back,
      z: target.z + (table.rz + 0.95) * back,
    },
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

/** A walkable spot just outside a target, facing it. Used for HUD teleports. */
export function approachPose(
  target: InteractionTarget,
  obstacles: readonly Obstacle[]
): CameraPose {
  const from: Point2 =
    target.kind === 'slot' || target.kind === 'bar'
      ? // Wall features are approached from the room side.
        { x: target.x - Math.sign(target.x) * (target.rx + 2.7), z: target.z }
      : { x: target.x, z: target.z + target.rz + 2.2 };
  const p = resolveCollision(from, obstacles);
  const lookY = target.kind === 'elevator' ? 2 : 1;
  return lookAtPose({ ...p, y: EYE_HEIGHT }, { x: target.x, y: lookY, z: target.z });
}

export type CameraMode = 'walk' | 'approach' | 'seated' | 'spectate' | 'slot' | 'roulette';

export interface CameraGoal {
  mode: CameraMode;
  /** Absent while walking: the player owns the camera. */
  pose?: CameraPose;
}

/** Which fixed view, if any, the casino state demands. */
export function cameraGoal(
  state: Pick<CasinoData, 'table' | 'pendingSit'>,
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
      return { mode: 'roulette', pose: roulettePose(placement, portrait) };
    }
    return table.mode === 'seated'
      ? { mode: 'seated', pose: seatedPose(placement, table.seatIndex ?? 0) }
      : { mode: 'spectate', pose: spectatorPose(placement) };
  }
  if (pendingSit) {
    const placement = tables.find((t) => t.tableId === pendingSit.tableId);
    if (placement) return { mode: 'approach', pose: seatedPose(placement, pendingSit.seatIndex) };
  }
  return { mode: 'walk' };
}
