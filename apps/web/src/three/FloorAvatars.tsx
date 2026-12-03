'use client';

/** Everyone on their feet: other guests and the wandering House Regulars. */
import type { BarDrinkId, EquippedCosmetics, FloorPlayer } from '@velvet-noir/shared-events';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { totalXpForLevel, vipTierForXp, vipTierInfo } from '../lib/progression';
import { useCasinoStore } from '../store/useCasinoStore';
import { preloadCharacterModels } from './characterModels';
import { DrinkGlass } from './drinks';
import { getLiveFloorPose } from './floorPositions';
import { shortestAngle } from './world/camera';
import { facingToYaw, gridToWorld, Obstacle, resolveCollision } from './world/layout';
import { CRIMSON, FigureAnimator, GOLD, NoirFigure, Plate, SpeechBubble } from './primitives';
import type { SpeechBubble as Bubble } from '../store/types';

export function floorPlayerPose(player: FloorPlayer, obstacles: readonly Obstacle[]) {
  if (player.pos3d) {
    return { x: player.pos3d.x, z: player.pos3d.z, yaw: player.pos3d.yaw };
  }
  // Grid-only players are nudged off any furniture their tile maps onto.
  const p = resolveCollision(gridToWorld(player.gridX, player.gridY), obstacles);
  return { ...p, yaw: facingToYaw(player.facing) };
}

type Pose = { x: number; z: number; yaw: number };

/** Ground covered per full gait cycle (two steps). */
const GAIT = 1.35;
/** Nobody walks through me: drawn figures keep this far from my eyes. */
const PERSONAL_SPACE = 0.8;

/** Joint angles for a walk at `speed` (0..1 of a brisk pace) and gait phase. */
export function walkCycle(phase: number, speed: number) {
  const s = Math.min(1, Math.max(0, speed));
  const left = Math.sin(phase);
  const right = Math.sin(phase + Math.PI);
  return {
    hips: [left * 0.48 * s, right * 0.48 * s] as const,
    knees: [-Math.max(0, -Math.cos(phase)) * 0.85 * s, -Math.max(0, -Math.cos(phase + Math.PI)) * 0.85 * s] as const,
    // Arms swing against the leg on their own side.
    shoulders: [right * 0.42 * s, left * 0.42 * s] as const,
    elbows: [0.2 + Math.max(0, right) * 0.35 * s, 0.2 + Math.max(0, left) * 0.35 * s] as const,
    bob: (Math.abs(Math.cos(phase)) - 0.6) * 0.035 * s,
    twist: Math.sin(phase) * 0.07 * s,
  };
}

function Walker({
  target,
  name,
  preset,
  bot,
  level,
  xp,
  emote,
  cosmetics,
  heldDrinkId,
  bubble,
  phaseOffset = 0,
  seed,
}: {
  target: () => Pose;
  name: string;
  preset: string;
  bot: boolean;
  level?: number;
  xp?: number;
  emote?: string;
  cosmetics?: EquippedCosmetics;
  heldDrinkId?: BarDrinkId | null;
  bubble?: Bubble;
  phaseOffset?: number;
  seed?: string;
}) {
  const camera = useThree((s) => s.camera);
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const placed = useRef(false);
  const gait = useRef({ phase: phaseOffset, speed: 0 });

  useFrame((_, rawDt) => {
    const g = group.current;
    const dt = Math.min(rawDt, 0.1);
    if (!g || !body.current) return;
    const to = target();
    if (!placed.current) {
      placed.current = true;
      g.position.set(to.x, 0, to.z);
      body.current.rotation.y = to.yaw;
      return;
    }
    const k = 1 - Math.exp(-6 * dt);
    const px = g.position.x;
    const pz = g.position.z;
    g.position.x += (to.x - g.position.x) * k;
    g.position.z += (to.z - g.position.z) * k;
    // Step aside around the player rather than through them.
    if (camera.position.y < 2.4) {
      const dx = g.position.x - camera.position.x;
      const dz = g.position.z - camera.position.z;
      const d = Math.hypot(dx, dz);
      if (d < PERSONAL_SPACE) {
        const nx = d > 1e-4 ? dx / d : 1;
        const nz = d > 1e-4 ? dz / d : 0;
        g.position.x = camera.position.x + nx * PERSONAL_SPACE;
        g.position.z = camera.position.z + nz * PERSONAL_SPACE;
      }
    }
    const moved = Math.hypot(g.position.x - px, g.position.z - pz);
    const speed = dt > 0 ? moved / dt : 0;
    const m = gait.current;
    m.speed += (Math.min(1, speed / 1.3) - m.speed) * (1 - Math.exp(-8 * dt));
    m.phase += (moved / GAIT) * Math.PI * 2;
    // Face the way I am walking; turn to the reported heading when standing.
    const heading = moved > 0.002 ? Math.atan2(-(g.position.x - px), -(g.position.z - pz)) : to.yaw;
    body.current.rotation.y += shortestAngle(body.current.rotation.y, heading) * k;
  });

  const animate = useMemo<FigureAnimator>(
    () => (rig) => {
      const m = gait.current;
      if (m.speed < 0.02) return;
      const w = walkCycle(m.phase, m.speed);
      rig.legs.forEach((leg, i) => {
        if (leg.hip) leg.hip.rotation.x = w.hips[i];
        if (leg.knee) leg.knee.rotation.x = w.knees[i];
      });
      rig.arms.forEach((arm, i) => {
        if (arm.shoulder) arm.shoulder.rotation.x = w.shoulders[i];
        if (arm.elbow) arm.elbow.rotation.x = w.elbows[i];
      });
      if (rig.body) {
        rig.body.position.y += w.bob;
        rig.body.rotation.y = w.twist;
      }
    },
    []
  );

  const vip = !bot && level !== undefined ? vipTierInfo(vipTierForXp(totalXpForLevel(level))) : null;
  // Seated at a card table the frame is about that table: a passer-by's plate in the
  // distance only lands among the corner buttons.
  const seatedAtTable = useCasinoStore((s) => s.table?.mode === 'seated');
  return (
    <group ref={group}>
      <group ref={body}>
        <NoirFigure
          preset={preset}
          bot={bot}
          cosmetics={cosmetics}
          animate={animate}
          phase={phaseOffset}
          seed={seed ?? name}
          rightHand={
            heldDrinkId ? (
              <group position={[0, -0.02, -0.04]} rotation={[0.15, 0, 0]} scale={0.9}>
                <DrinkGlass drink={heldDrinkId} />
              </group>
            ) : undefined
          }
        />
      </group>
      <Plate
        visible={!seatedAtTable}
        lines={[
          { text: name, size: 32, serif: true },
          bot
            ? { text: '[HOUSE REGULAR]', color: GOLD, size: 22 }
            : {
                text: `${vip && vip.id !== 'bronze' ? `♛ ${vip.name.toUpperCase()} · ` : ''}${level ? `LVL ${level}` : 'GUEST'}`,
                color: vip && vip.id !== 'bronze' ? vip.color : '#b9b4ab',
                size: 22,
              },
          ...(emote ? [{ text: emote, color: CRIMSON, size: 26 }] : []),
        ]}
        position={[0, 2.2, 0]}
        width={0.68}
      />
      {bubble && <SpeechBubble key={bubble.id} text={bubble.text} position={[0, 2.45, 0]} />}
    </group>
  );
}

// Loops through open floor for the decorative regulars.
const ROUTES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[-4, 2], [-4, 8], [-12, 8], [-12, 2]],
  [[4, 1.5], [10.5, 2.8], [11, 8.2], [4, 9]],
  [[-3.5, -8.6], [4, -11], [12, -11.3], [4, -11]],
];
const AMBIENT_NAMES = ['Dutch', 'Marlowe', 'Vesper'];

const ROUTE_LEGS = ROUTES.map((points) => {
  const lengths = points.map((p, i) => {
    const q = points[(i + 1) % points.length];
    return Math.hypot(q[0] - p[0], q[1] - p[1]);
  });
  return { lengths, total: lengths.reduce((a, b) => a + b, 0) };
});

/** Pass `out` to reuse one object frame after frame. */
export function routePose(route: number, seconds: number, out: Pose = { x: 0, z: 0, yaw: 0 }): Pose {
  const points = ROUTES[route % ROUTES.length];
  const { lengths, total } = ROUTE_LEGS[route % ROUTES.length];
  let distance = (seconds * 0.8) % total;
  let leg = 0;
  while (distance > lengths[leg]) distance -= lengths[leg++];
  const from = points[leg];
  const to = points[(leg + 1) % points.length];
  const t = distance / lengths[leg];
  out.x = from[0] + (to[0] - from[0]) * t;
  out.z = from[1] + (to[1] - from[1]) * t;
  out.yaw = Math.atan2(-(to[0] - from[0]), -(to[1] - from[1]));
  return out;
}

const AMBIENT_POSES: Pose[] = AMBIENT_NAMES.map(() => ({ x: 0, z: 0, yaw: 0 }));

export function FloorAvatars({ obstacles }: { obstacles: readonly Obstacle[] }) {
  const players = useCasinoStore((s) => s.lobby?.players);
  const myId = useCasinoStore((s) => s.lobby?.yourPlayerId);
  const emotes = useCasinoStore((s) => s.emotes);
  const bubbles = useCasinoStore((s) => s.bubbles);
  const occupancy = useCasinoStore((s) => s.loungeOccupancy);
  // Guests in a booth, on a bar stool or in a show seat are drawn sitting there.
  const lounging = new Set(
    Object.values(occupancy)
      .map((spot) => spot.playerId)
      .filter(Boolean)
  );
  const walking = (players ?? []).filter(
    (p) => p.playerId !== myId && p.seatedTableId === null && !lounging.has(p.playerId)
  );
  // The house only needs to stroll its own regulars when the server sends none.
  const ambient = !(players ?? []).some((p) => p.isBot);
  // Every cut of suit and gown, fetched once, so guests arrive already dressed.
  useEffect(() => preloadCharacterModels(), []);

  return (
    <group>
      {walking.map((p) => {
        const fallback = floorPlayerPose(p, obstacles);
        return (
          <Walker
            key={p.playerId}
            target={() => getLiveFloorPose(p.playerId) ?? fallback}
            name={p.displayName}
            preset={p.avatarPreset}
            bot={Boolean(p.isBot)}
            level={p.xpLevel}
            emote={emotes[p.playerId]}
            cosmetics={p.equippedCosmetics}
            heldDrinkId={p.heldDrinkId}
            bubble={bubbles[p.playerId]}
            seed={p.playerId}
          />
        );
      })}
      {ambient &&
        AMBIENT_NAMES.map((name, i) => (
          <Walker
            key={name}
            target={() => routePose(i, performance.now() / 1000 + i * 7, AMBIENT_POSES[i])}
            name={name}
            preset="regular"
            bot
            phaseOffset={i * 1.7}
          />
        ))}
    </group>
  );
}
