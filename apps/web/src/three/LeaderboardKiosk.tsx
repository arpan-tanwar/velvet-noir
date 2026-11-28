'use client';

/** The High-Rollers board beside the elevator; clicking it opens the leaderboard. */
import { useMemo } from 'react';
import * as THREE from 'three';
import { gold, UNIT_BOX, UNIT_CYLINDER, UNIT_PLANE } from './materials';
import { RoomMood } from './roomMood';
import { leaderboardTexture } from './textures';
import { LEADERBOARD } from './world/layout';

export function LeaderboardKiosk({ mood }: { mood: RoomMood }) {
  const face = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: leaderboardTexture(),
        // Pushed past 1.0 so the gilt lettering blooms.
        color: new THREE.Color(1.3, 1.3, 1.3),
        toneMapped: false,
      }),
    []
  );
  const trim = gold(mood.accent);
  const height = LEADERBOARD.width * 1.25;
  return (
    <group name="kiosk:leaderboard" position={[LEADERBOARD.x, 0, LEADERBOARD.z]}>
      <mesh geometry={UNIT_BOX} material={trim} position={[0, 1.62, -0.04]} scale={[LEADERBOARD.width + 0.1, height + 0.1, 0.06]} />
      <mesh geometry={UNIT_PLANE} material={face} position={[0, 1.62, 0.001]} scale={[LEADERBOARD.width, height, 1]} />
      {[-0.72, 0.72].map((x) => (
        <mesh key={x} geometry={UNIT_CYLINDER} material={trim} position={[x, 0.28, -0.04]} scale={[0.04, 0.56, 0.04]} />
      ))}
    </group>
  );
}
