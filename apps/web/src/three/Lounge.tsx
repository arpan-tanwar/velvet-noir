'use client';

/** Candlelit booths and bistro tables beside the bar and the jazz stage. */
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCasinoStore } from '../store/useCasinoStore';
import { DrinkGlass } from './drinks';
import { Instances, Placement } from './instancing';
import { gold, MAT, standard, TINTED, UNIT_CYLINDER, UNIT_RING } from './materials';
import { RoomMood } from './roomMood';
import { GOLD, NoirFigure, Plate, SpeechBubble } from './primitives';
import { LOUNGE, loungeSeat, SHOW_TABLES } from './world/layout';

/** An arc of banquette centred on local -z, standing on y = 0. */
function banquette(inner: number, outer: number, height: number): THREE.ExtrudeGeometry {
  const from = Math.PI * 0.08;
  const to = Math.PI * 0.92;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outer, from, to, false);
  shape.absarc(0, 0, inner, to, from, true);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 20,
  });
  // Shape y becomes world -z, and the extrusion rises along +y.
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

const SEAT = banquette(0.62, 1.04, 0.2);
const BACK = banquette(0.93, 1.09, 0.78);
const PLINTH = banquette(0.68, 1.02, 0.34);
const PIPING = banquette(0.91, 1.11, 0.035);
const FLAME = new THREE.ConeGeometry(0.016, 0.055, 8);
const FLAME_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#ffd08a',
  emissive: '#ff9d2e',
  emissiveIntensity: 3,
});

const PARTS = (() => {
  const seats: Placement[] = [];
  const backs: Placement[] = [];
  const plinths: Placement[] = [];
  const piping: Placement[] = [];
  const tops: Placement[] = [];
  const rims: Placement[] = [];
  const stems: Placement[] = [];
  const candles: Placement[] = [];
  const flames: Placement[] = [];
  const glasses: Placement[] = [];
  const drinks: Placement[] = [];

  LOUNGE.forEach((spot, n) => {
    const { x, z, yaw } = spot;
    if (spot.kind === 'booth') {
      const turn: [number, number, number] = [0, yaw, 0];
      plinths.push({ position: [x, 0, z], rotation: turn });
      seats.push({ position: [x, 0.34, z], rotation: turn });
      backs.push({ position: [x, 0.34, z], rotation: turn });
      piping.push({ position: [x, 1.12, z], rotation: turn });
    }
    tops.push({ position: [x, 0.74, z], scale: [0.4, 0.045, 0.4] });
    rims.push({ position: [x, 0.74, z], rotation: [Math.PI / 2, 0, 0], scale: 0.405 });
    stems.push(
      { position: [x, 0.37, z], scale: [0.04, 0.72, 0.04] },
      { position: [x, 0.02, z], scale: [0.24, 0.035, 0.24] }
    );
    candles.push({ position: [x, 0.81, z], scale: [0.025, 0.095, 0.025] });
    flames.push({ position: [x, 0.885, z] });
    for (const side of [-1, 1]) {
      const gx = x + side * 0.2;
      const gz = z + side * 0.08;
      glasses.push({ position: [gx, 0.828, gz], scale: [0.042, 0.12, 0.042] });
      drinks.push({
        position: [gx, 0.805, gz],
        scale: [0.036, 0.065, 0.036],
        color: (n + side) % 2 ? '#b8651b' : '#8e1226',
      });
    }
  });
  // The little round tables in front of the show seats.
  SHOW_TABLES.forEach(({ x, z }) => {
    tops.push({ position: [x, 0.72, z], scale: [0.3, 0.04, 0.3] });
    rims.push({ position: [x, 0.72, z], rotation: [Math.PI / 2, 0, 0], scale: 0.305 });
    stems.push(
      { position: [x, 0.36, z], scale: [0.035, 0.7, 0.035] },
      { position: [x, 0.02, z], scale: [0.2, 0.035, 0.2] }
    );
    candles.push({ position: [x, 0.78, z], scale: [0.022, 0.08, 0.022] });
    flames.push({ position: [x, 0.845, z] });
  });
  return { seats, backs, plinths, piping, tops, rims, stems, candles, flames, glasses, drinks };
})();

export function Lounge({ mood }: { mood: RoomMood }) {
  const trim = gold(mood.accent);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    FLAME_MATERIAL.emissiveIntensity = 2.8 + Math.sin(t * 11) * 0.5 + Math.sin(t * 17.3) * 0.35;
  });
  const leather = standard({ color: '#6d0f1c', emissive: '#24040a', roughness: 0.55, metalness: 0.08 });
  return (
    <group>
      <Instances geometry={PLINTH} material={MAT.lacquer} items={PARTS.plinths} castShadow />
      <Instances geometry={SEAT} material={leather} items={PARTS.seats} castShadow />
      <Instances geometry={BACK} material={leather} items={PARTS.backs} castShadow />
      <Instances geometry={PIPING} material={trim} items={PARTS.piping} />
      <Instances geometry={UNIT_CYLINDER} material={MAT.onyx} items={PARTS.tops} />
      <Instances geometry={UNIT_RING} material={trim} items={PARTS.rims} />
      <Instances geometry={UNIT_CYLINDER} material={trim} items={PARTS.stems} />
      <Instances geometry={UNIT_CYLINDER} material={MAT.ivory} items={PARTS.candles} />
      <Instances geometry={FLAME} material={FLAME_MATERIAL} items={PARTS.flames} />
      <Instances geometry={UNIT_CYLINDER} material={TINTED.liquid} items={PARTS.drinks} />
      <Instances geometry={UNIT_CYLINDER} material={MAT.glass} items={PARTS.glasses} />
    </group>
  );
}

/** Other guests sitting in booths, at bistro tables, on bar stools and in show seats. */
export function LoungeSitters() {
  const occupancy = useCasinoStore((s) => s.loungeOccupancy);
  const players = useCasinoStore((s) => s.lobby?.players);
  const myId = useCasinoStore((s) => s.lobby?.yourPlayerId);
  const bubbles = useCasinoStore((s) => s.bubbles);
  // Seated at a card table, far lounge plates only land among the corner buttons.
  const seatedAtTable = useCasinoStore((s) => s.table?.mode === 'seated');
  return (
    <group name="lounge:sitters">
      {Object.values(occupancy).map((spot) => {
        const seat = loungeSeat(spot.spotId);
        if (!seat || !spot.playerId || spot.playerId === myId) return null;
        const player = players?.find((p) => p.playerId === spot.playerId);
        const bubble = bubbles[spot.playerId];
        // Banquettes sit lower than stools.
        const drop = seat.kind === 'booth' ? -0.16 : 0;
        return (
          <group key={spot.spotId}>
            <group position={[seat.x, drop, seat.z]} rotation={[0, seat.yaw, 0]}>
              <NoirFigure
                preset={player?.avatarPreset ?? 'inspector'}
                bot={Boolean(player?.isBot)}
                seated
                reach={seat.kind === 'show' || seat.kind === 'bar' ? 0.15 : 0.6}
                phase={seat.x}
                seed={spot.playerId}
                cosmetics={player?.equippedCosmetics}
                rightHand={
                  player?.heldDrinkId ? (
                    <group position={[0, -0.02, -0.04]} rotation={[0.15, 0, 0]} scale={0.9}>
                      <DrinkGlass drink={player.heldDrinkId} />
                    </group>
                  ) : undefined
                }
              />
            </group>
            <Plate
              visible={!seatedAtTable}
              lines={[
                { text: player?.displayName ?? spot.displayName ?? 'Guest', size: 30, serif: true },
                { text: seat.kind === 'show' ? 'ENJOYING THE SHOW' : 'IN THE LOUNGE', color: GOLD, size: 20 },
              ]}
              position={[seat.x, 1.82 + drop, seat.z]}
              width={0.6}
            />
            {bubble && <SpeechBubble key={bubble.id} text={bubble.text} position={[seat.x, 2.05 + drop, seat.z]} width={0.7} />}
          </group>
        );
      })}
    </group>
  );
}
