'use client';

/** Everyone on their feet: other guests and the wandering House Regulars. */
import type { EquippedCosmetics, FloorPlayer } from '@velvet-noir/shared-events';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { useCasinoStore } from '../store/useCasinoStore';
import { shortestAngle } from './world/camera';
import { facingToYaw, gridToWorld, Obstacle, resolveCollision } from './world/layout';
import { CRIMSON, GOLD, NoirFigure, Plate, SpeechBubble } from './primitives';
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

function Walker({
  target,
  name,
  preset,
  bot,
  level,
  emote,
  cosmetics,
  bubble,
}: {
  target: () => Pose;
  name: string;
  preset: string;
  bot: boolean;
  level?: number;
  emote?: string;
  cosmetics?: EquippedCosmetics;
  bubble?: Bubble;
}) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const placed = useRef(false);
  useFrame((_, dt) => {
    const g = group.current;
    if (!g || !body.current) return;
    const to = target();
    if (!placed.current) {
      placed.current = true;
      g.position.set(to.x, 0, to.z);
      body.current.rotation.y = to.yaw;
      return;
    }
    const k = 1 - Math.exp(-6 * dt);
    g.position.x += (to.x - g.position.x) * k;
    g.position.z += (to.z - g.position.z) * k;
    body.current.rotation.y += shortestAngle(body.current.rotation.y, to.yaw) * k;
  });
  return (
    <group ref={group}>
      <group ref={body}>
        <NoirFigure preset={preset} bot={bot} cosmetics={cosmetics} />
      </group>
      <Plate
        lines={[
          { text: name, size: 32, serif: true },
          bot
            ? { text: '[HOUSE REGULAR]', color: GOLD, size: 22 }
            : { text: level ? `LEVEL ${level}` : 'GUEST', color: '#b9b4ab', size: 22 },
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
  [[4, 1.5], [10, 3], [11, 8], [4, 9]],
  [[-3.5, -8.5], [4, -9], [10, -7.5], [4, -9]],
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
  const walking = (players ?? []).filter((p) => p.playerId !== myId && p.seatedTableId === null);
  // The house only needs to stroll its own regulars when the server sends none.
  const ambient = !(players ?? []).some((p) => p.isBot);

  return (
    <group>
      {walking.map((p) => {
        // Resolved once per update, not once per frame.
        const pose = floorPlayerPose(p, obstacles);
        return (
          <Walker
            key={p.playerId}
            target={() => pose}
            name={p.displayName}
            preset={p.avatarPreset}
            bot={Boolean(p.isBot)}
            level={p.xpLevel}
            emote={emotes[p.playerId]}
            cosmetics={p.equippedCosmetics}
            bubble={bubbles[p.playerId]}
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
          />
        ))}
    </group>
  );
}
