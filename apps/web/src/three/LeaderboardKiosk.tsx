'use client';

/** The High-Rollers board beside the elevator; clicking it opens the leaderboard. */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { fetchLeaderboard } from '../network/socketClient';
import { useCasinoStore } from '../store/useCasinoStore';
import { gold, UNIT_BOX, UNIT_CYLINDER, UNIT_PLANE } from './materials';
import { RoomMood } from './roomMood';
import { LeaderboardEntryTex, leaderboardTexture, paintLeaderboard } from './textures';
import { LEADERBOARD } from './world/layout';

export function LeaderboardKiosk({ mood }: { mood: RoomMood }) {
  const isSolo = useCasinoStore((s) => s.isSoloMode);
  const players = useCasinoStore((s) => s.lobby?.players);
  const yourId = useCasinoStore((s) => s.lobby?.yourPlayerId);
  const myChips = useCasinoStore((s) => s.chips);
  const myLevel = useCasinoStore((s) => s.xpLevel);
  const myName = useCasinoStore((s) => s.profile.displayName);

  const texture = useMemo(() => leaderboardTexture(), []);
  const face = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: texture,
        // Pushed past 1.0 so the gilt lettering blooms.
        color: new THREE.Color(1.3, 1.3, 1.3),
        toneMapped: false,
      }),
    [texture]
  );

  useEffect(
    () => () => {
      texture.dispose();
      face.dispose();
    },
    [texture, face]
  );

  useEffect(() => {
    let alive = true;
    const repaint = (rows?: readonly LeaderboardEntryTex[]) => {
      const img = texture.image as HTMLCanvasElement | undefined;
      const ctx = img?.getContext?.('2d');
      if (!ctx) return;
      paintLeaderboard(ctx, rows);
      texture.needsUpdate = true;
    };

    if (isSolo && players) {
      const soloRows: LeaderboardEntryTex[] = [
        ...players
          .filter((p) => p.playerId !== yourId)
          .map((p, i) => ({
            rank: i + 1,
            displayName: p.displayName,
            bankroll: 12_000 + (p.xpLevel ?? 2) * 3_500,
            xpLevel: p.xpLevel ?? 2,
          })),
        { rank: 0, displayName: myName || 'You', bankroll: myChips, xpLevel: myLevel },
      ]
        .sort((a, b) => b.bankroll - a.bankroll)
        .slice(0, 5)
        .map((r, i) => ({ ...r, rank: i + 1 }));
      repaint(soloRows);
      return;
    }

    if (!isSolo) {
      void fetchLeaderboard('bankroll', undefined, 5).then((rows) => {
        if (!alive || !rows?.length) return;
        repaint(rows);
      });
    }
    return () => {
      alive = false;
    };
  }, [isSolo, players, yourId, myChips, myLevel, myName, texture]);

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
