'use client';

/**
 * Crimson Hi-Lo: an intimate Art Deco card station inside the grand entrance. A
 * tiered walnut-and-brass pedestal carries an oval table with a padded rail and a
 * printed crimson felt; a banker's desk lamp and a sloped dealing shoe sit at the
 * back, the croupier behind them. The live Hi-Lo ladder is dealt in 3D, and a gold
 * burst marks a cash-out.
 */
import type { CardView } from '@velvet-noir/shared-events';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useUiStore } from '../store/uiStore';
import { useCasinoStore } from '../store/useCasinoStore';
import { feltGeometry, railGeometry } from './BaccaratZone';
import { poseArm } from './characterModels';
import { Burst, BurstHandle } from './effects';
import { glow, gold, MAT, standard, UNIT_BOX, UNIT_CYLINDER } from './materials';
import { CARD_H, CARD_W, Card3D, CRIMSON, FigureAnimator, GOLD, NoirFigure, Plate, Spot } from './primitives';
import { RoomMood } from './roomMood';
import { SHADE, SHADE_CAP } from './TableProps';
import { cardBackSkin, cardTexture, hiloFeltTexture } from './textures';
import { HILO } from './world/layout';

const MAX_DISPLAY_CARDS = 6;
/** Padded rail width; the printed felt sits inside it. */
const RAIL = 0.1;
/** Shoe, in the station's own frame (player at +z, croupier at -z). */
const SHOE: [number, number] = [0.47, -0.27];
const SHOE_YAW = -0.35;
const LAMP: [number, number] = [-0.5, -0.43];

export function HiLoZone({ mood }: { mood: RoomMood }) {
  const round = useCasinoStore((s) => s.hilo.round);
  const myDeck = useCasinoStore((s) => s.equippedCosmetics?.deck);
  const active = useUiStore((s) => s.panel === 'hilo');
  const burst = useRef<BurstHandle>(null);
  const prevStatus = useRef<string | null>(null);
  const prevCards = useRef(0);
  const dealAt = useRef(-10);

  const { x, z, rx, rz, feltY, faceYaw } = HILO;
  const fx = rx - RAIL;
  const fz = rz - RAIL;
  const parts = useMemo(
    () => ({
      felt: feltGeometry(fx, fz),
      rail: railGeometry(fx, fz, RAIL + 0.02),
    }),
    [fx, fz]
  );
  const feltMaterial = useMemo(() => {
    const map = hiloFeltTexture();
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.92,
      metalness: 0.02,
      emissive: '#2a0408',
      emissiveMap: map,
      emissiveIntensity: 0.3,
    });
  }, []);
  useEffect(
    () => () => {
      parts.felt.dispose();
      parts.rail.dispose();
      feltMaterial.dispose();
    },
    [parts, feltMaterial]
  );

  const skin = cardBackSkin(myDeck);
  const backMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: cardTexture({ rank: 14, suit: 'spades', faceUp: false }, skin),
        roughness: 0.5,
        metalness: 0.05,
      }),
    [skin]
  );
  useEffect(() => () => backMaterial.dispose(), [backMaterial]);

  const trim = gold(mood.accent);
  const walnut = standard({ color: '#3d1c0c', roughness: 0.34, metalness: 0.18 });
  const plinth = standard({ color: '#1e0e07', roughness: 0.4, metalness: 0.15 });
  const leather = standard({ color: '#4a0a14', roughness: 0.45, metalness: 0.1, emissive: '#12020a' });

  useEffect(() => {
    if (!round) {
      prevStatus.current = null;
      prevCards.current = 0;
      return;
    }
    if (round.cards.length > prevCards.current) {
      dealAt.current = performance.now() / 1000;
    }
    prevCards.current = round.cards.length;
    if (round.status === 'cashed' && prevStatus.current !== 'cashed') {
      burst.current?.fire('sparkle', [GOLD, '#fff3c4', CRIMSON], 75);
    }
    prevStatus.current = round.status;
  }, [round]);

  // Turned to face the player, the croupier's own left hand (arms[0]) is on +x,
  // the shoe's side: it draws the card; the right rests by the ladder.
  const dealerAnimate = useMemo<FigureAnimator>(
    () => (rig, time) => {
      const since = performance.now() / 1000 - dealAt.current;
      const reach = since >= 0 && since < 0.65 ? Math.sin((Math.PI * since) / 0.65) : 0;
      poseArm(rig.arms[0], -1, {
        raise: 0.5 + 0.75 * reach,
        spread: 0.14 * (1 - reach),
        bend: 0.95 - 0.55 * reach,
        wrist: reach > 0 ? -0.35 * reach : Math.sin(time * 2.7) * 0.12,
      });
      poseArm(rig.arms[1], 1, { raise: 0.5, spread: 0.12, bend: 0.95, wrist: 0.1 });
      if (rig.head) rig.head.rotation.y = Math.sin(time * 0.45) * 0.08;
    },
    []
  );

  const cards = round?.cards ?? [];
  const visibleCards = cards.slice(-MAX_DISPLAY_CARDS);
  const startIndex = Math.max(0, cards.length - visibleCards.length);
  // Cards leave the shoe's mouth (its +z end, sloping down toward the player).
  const shoeWorld = useMemo<[number, number, number]>(() => {
    const lx = SHOE[0] + Math.sin(SHOE_YAW) * 0.12;
    const lz = SHOE[1] + Math.cos(SHOE_YAW) * 0.12;
    const c = Math.cos(faceYaw);
    const s = Math.sin(faceYaw);
    return [x + lx * c + lz * s, feltY + 0.07, z - lx * s + lz * c];
  }, [x, z, faceYaw, feltY]);

  const railTop = feltY + 0.07;

  return (
    <group name="zone:hilo" position={[x, 0, z]} rotation={[0, faceYaw, 0]}>
      {/* Tiered pedestal: onyx plinth, two walnut steps banded in brass. */}
      {/* Kept slim and dark: under the spotlight a broad base read as a huge lit drum. */}
      <mesh geometry={UNIT_CYLINDER} material={MAT.onyx} position={[0, 0.03, 0]} scale={[0.44, 0.06, 0.36]} receiveShadow />
      <mesh geometry={UNIT_CYLINDER} material={trim} position={[0, 0.066, 0]} scale={[0.45, 0.012, 0.37]} />
      <mesh geometry={UNIT_CYLINDER} material={plinth} position={[0, 0.1, 0]} scale={[0.34, 0.06, 0.28]} castShadow receiveShadow />
      <mesh geometry={UNIT_CYLINDER} material={trim} position={[0, 0.136, 0]} scale={[0.35, 0.012, 0.29]} />
      <mesh geometry={UNIT_CYLINDER} material={plinth} position={[0, 0.17, 0]} scale={[0.24, 0.06, 0.2]} castShadow />
      {/* Fluted column with brass collars, flaring into a capital under the top. */}
      <mesh geometry={UNIT_CYLINDER} material={plinth} position={[0, 0.5, 0]} scale={[0.13, 0.62, 0.13]} castShadow />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh
            key={i}
            geometry={UNIT_BOX}
            material={trim}
            position={[Math.cos(a) * 0.132, 0.5, Math.sin(a) * 0.132]}
            rotation={[0, -a, 0]}
            scale={[0.008, 0.5, 0.018]}
          />
        );
      })}
      {[0.22, 0.78].map((cy) => (
        <mesh key={cy} geometry={UNIT_CYLINDER} material={trim} position={[0, cy, 0]} scale={[0.15, 0.025, 0.15]} />
      ))}
      <mesh geometry={UNIT_CYLINDER} material={walnut} position={[0, feltY - 0.1, 0]} scale={[0.34, 0.06, 0.26]} castShadow />
      {/* Oval walnut top, brass band, crimson felt and padded leather rail. */}
      <mesh geometry={UNIT_CYLINDER} material={walnut} position={[0, feltY - 0.045, 0]} scale={[rx + 0.03, 0.08, rz + 0.03]} castShadow receiveShadow />
      <mesh geometry={UNIT_CYLINDER} material={trim} position={[0, feltY - 0.085, 0]} scale={[rx + 0.04, 0.016, rz + 0.04]} />
      <mesh geometry={parts.felt} material={feltMaterial} position={[0, feltY + 0.001, 0]} receiveShadow />
      <mesh geometry={parts.rail} material={leather} position={[0, feltY - 0.025, 0]} castShadow />
      {/* Sloped dealing shoe: walnut body, brass lip, card backs showing at the mouth. */}
      <group position={[SHOE[0], feltY, SHOE[1]]} rotation={[0, SHOE_YAW, 0]}>
        <mesh geometry={UNIT_BOX} material={walnut} position={[0, 0.05, -0.02]} rotation={[0.16, 0, 0]} scale={[0.15, 0.09, 0.24]} castShadow />
        <mesh geometry={UNIT_BOX} material={trim} position={[0, 0.097, -0.03]} rotation={[0.16, 0, 0]} scale={[0.156, 0.008, 0.245]} />
        {[0, 1, 2].map((k) => (
          <mesh
            key={k}
            geometry={UNIT_BOX}
            material={[MAT.ivory, MAT.ivory, backMaterial, MAT.ivory, MAT.ivory, MAT.ivory]}
            position={[0, 0.058 - k * 0.004, 0.105 - k * 0.004]}
            rotation={[0.16, 0, 0]}
            scale={[CARD_W * 0.72, 0.002, CARD_H * 0.42]}
          />
        ))}
        <mesh geometry={UNIT_BOX} material={trim} position={[0, 0.03, 0.105]} rotation={[0.5, 0, 0]} scale={[0.13, 0.05, 0.012]} />
      </group>
      {/* Banker's desk lamp on the back rail: brass foot and stem, emerald half-shade. */}
      <group position={[LAMP[0], railTop, LAMP[1]]} rotation={[0, 0.25, 0]}>
        <mesh geometry={UNIT_CYLINDER} material={trim} position={[0, 0.008, 0]} scale={[0.06, 0.016, 0.06]} />
        <mesh geometry={UNIT_CYLINDER} material={trim} position={[0, 0.12, 0]} scale={[0.009, 0.22, 0.009]} />
        <mesh geometry={UNIT_BOX} material={trim} position={[0, 0.23, 0.02]} scale={[0.012, 0.012, 0.05]} />
        <group position={[0, 0.25, 0.04]}>
          <mesh geometry={SHADE} material={MAT.emerald} scale={[0.3, 0.42, 0.42]} />
          {[-0.15, 0.15].map((end) => (
            <mesh key={end} geometry={SHADE_CAP} material={MAT.emerald} position={[end, 0, 0]} scale={0.42} />
          ))}
          <mesh geometry={UNIT_BOX} material={trim} position={[0, 0.082, 0]} scale={[0.31, 0.01, 0.012]} />
          <mesh geometry={UNIT_BOX} material={glow('#ffdb9c', 2.4)} position={[0, 0.006, 0]} scale={[0.25, 0.018, 0.04]} />
        </group>
      </group>
      {/* Dealer */}
      <group position={[0, 0, -rz - 0.34]} rotation={[0, Math.PI, 0]}>
        <NoirFigure preset="dealer" seed="hilo:dealer" animate={dealerAnimate} />
      </group>
      {/* Live dealt 3D cards: earlier rungs along the printed ladder, the live card in its box. */}
      {visibleCards.map((c, idx) => {
        const globalIdx = startIndex + idx;
        const isTop = idx === visibleCards.length - 1;
        const cardView: CardView = { rank: c.rank as CardView['rank'], suit: c.suit, faceUp: true };
        const px = isTop ? 0 : -0.45 + idx * 0.13;
        const pz = isTop ? 0.12 : -0.18;
        return (
          <Card3D
            key={`hilo:${round?.nonce ?? 0}:${globalIdx}`}
            card={cardView}
            position={[px, feltY + 0.008 + idx * 0.002, pz]}
            scale={isTop ? 1.55 : 1.05}
            tilt={isTop ? 0.16 : 0}
            skin={skin}
            dealFrom={globalIdx === cards.length - 1 ? shoeWorld : undefined}
          />
        );
      })}
      {/* Idle face-down card waiting in the live box. */}
      {!round && (
        <Card3D card={{ rank: 14, suit: 'spades', faceUp: false }} position={[0, feltY + 0.008, 0.12]} scale={1.45} skin={skin} />
      )}
      <Spot
        position={[0, 3.6, 0.4]}
        target={[0, feltY, 0]}
        color={mood.spot}
        intensity={active ? 26 : 16}
        angle={0.62}
        radius={1.4}
        coneOpacity={active ? 0.05 : 0.03}
      />
      <Burst handle={burst} position={[0, feltY + 0.25, 0.05]} spread={0.6} capacity={80} />
      <Plate
        visible={!active}
        lines={[
          { text: 'Crimson Hi-Lo', color: GOLD, size: 32, serif: true },
          {
            text: round && round.status === 'playing' ? `RUNG ${round.rungs} · POT ${round.pot}` : 'Double-or-Nothing Ladder',
            color: '#e6e0d4',
            size: 22,
          },
        ]}
        position={[0, 2.08, -rz - 0.1]}
        width={0.95}
      />
    </group>
  );
}
