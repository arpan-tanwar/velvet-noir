import type { FloorPlayer } from '@velvet-noir/shared-events';

export interface LiveFloorPose {
  x: number;
  z: number;
  yaw: number;
}

const poses = new Map<string, LiveFloorPose>();

export function seedLiveFloorPoses(players: readonly FloorPlayer[]): void {
  const activeIds = new Set<string>();
  for (const p of players) {
    activeIds.add(p.playerId);
    if (p.pos3d) {
      poses.set(p.playerId, { x: p.pos3d.x, z: p.pos3d.z, yaw: p.pos3d.yaw });
    }
  }
  for (const key of poses.keys()) {
    if (!activeIds.has(key)) poses.delete(key);
  }
}

export function setLiveFloorPose(playerId: string, pose: LiveFloorPose): void {
  poses.set(playerId, { x: pose.x, z: pose.z, yaw: pose.yaw });
}

export function getLiveFloorPose(playerId: string): LiveFloorPose | undefined {
  return poses.get(playerId);
}
