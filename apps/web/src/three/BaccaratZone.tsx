'use client';

/**
 * Punto Banco: a crimson-and-gold kidney table with Player and Banker arcs, the
 * latest hands dealt face up from the shoe, a banker's lamp and a croupier.
 * Clicking it (through the hall's interaction targets) opens the baccarat panel.
 */
import type { BaccaratCardView, CardRankValue, CardView } from '@velvet-noir/shared-events';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useUiStore } from '../store/uiStore';
import { useCasinoStore } from '../store/useCasinoStore';
import { gold, glow, MAT, standard, UNIT_BOX, UNIT_CYLINDER } from './materials';
import { Card3D, CARD_H, CARD_W, cardTiltLiftY, FigureAnimator, GOLD, NoirFigure, Plate } from './primitives';
import { poseArm } from './characterModels';
import { RoomMood } from './roomMood';
import { BankerLamp } from './TableProps';
import { baccaratFeltTexture } from './textures';
import { BACCARAT } from './world/layout';

const RANKS: Record<BaccaratCardView['rank'], CardRankValue> = {
  A: 14,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
};

export function baccaratCard(card: BaccaratCardView): CardView {
  return {
    rank: RANKS[card.rank],
    suit: card.suit.toLowerCase() as CardView['suit'],
    faceUp: true,
  };
}

const ellipse = (rx: number, rz: number) => {
  const s = new THREE.Shape();
  s.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
  return s;
};

/** Flat felt with UVs spanning the whole ellipse, lying in the xz plane. */
export function feltGeometry(rx: number, rz: number): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(ellipse(rx, rz), 48);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    // Shape +y becomes world -z (the dealer's side), which is the top of the texture.
    uv.setXY(i, p.getX(i) / (2 * rx) + 0.5, p.getY(i) / (2 * rz) + 0.5);
  }
  g.rotateX(-Math.PI / 2);
  return g;
}

export function railGeometry(rx: number, rz: number, width: number): THREE.BufferGeometry {
  const shape = ellipse(rx + width, rz + width);
  shape.holes.push(ellipse(rx, rz));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 4,
    curveSegments: 48,
  });
  g.rotateX(-Math.PI / 2);
  return g;
}

const SHOE = { dx: 0.95, dz: -0.62 } as const;
const CARD_SCALE = 1.7;
const CARD_TILT = 0.25;
/**
 * Half the width of the printed "TIE 8 TO 1" in metres, plus a margin: the hands
 * are dealt either side of it. Bold 44px serif spans about 190px (Bodoni) to 230px
 * (Times) of the 1024px felt, which is 2 * rx wide.
 */
const TIE_CLEAR = (240 / 1024) * BACCARAT.rx + 0.015;

/** Third cards turn sideways, as the house deals them. */
const cardYaw = (i: number) => (i === 2 ? Math.PI / 2 : 0);

/** Where the `i`th card of the Player (-1) or Banker (+1) hand lies. */
export function cardSpot(side: -1 | 1, i: number): [number, number, number] {
  const { x, z, feltY } = BACCARAT;
  const first = TIE_CLEAR + (CARD_W * CARD_SCALE) / 2;
  return [x + side * (first + i * CARD_W * 1.8), feltY + 0.02 + i * 0.002, z - 0.12];
}

/** A thin lit outline just proud of a dealt card's edges. */
const HALO = (() => {
  const rect = (w: number, h: number, r: number) => {
    const p = new THREE.Path();
    p.moveTo(-w / 2 + r, -h / 2);
    p.lineTo(w / 2 - r, -h / 2);
    p.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    p.lineTo(w / 2, h / 2 - r);
    p.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    p.lineTo(-w / 2 + r, h / 2);
    p.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    p.lineTo(-w / 2, -h / 2 + r);
    p.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    return p;
  };
  const w = CARD_W * CARD_SCALE;
  const h = CARD_H * CARD_SCALE * 0.97;
  const outer = new THREE.Shape(rect(w + 0.05, h + 0.05, 0.035).getPoints(6));
  outer.holes.push(rect(w + 0.012, h + 0.012, 0.022));
  return new THREE.ShapeGeometry(outer, 6);
})();

/** A soft halo under each winning card, lit once the cards are down. */
function WinnerGlow({
  spots,
  color,
  delay,
}: {
  spots: ReadonlyArray<[number, number, number]>;
  color: string;
  delay: number;
}) {
  const group = useRef<THREE.Group>(null);
  const born = useRef<number | null>(null);
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    born.current ??= clock.elapsedTime;
    g.visible = clock.elapsedTime - born.current > delay;
  });
  const material = glow(color, 1.1);
  return (
    <group ref={group} visible={false} position={[BACCARAT.x, 0, BACCARAT.z]}>
      {/* Same frame as Card3D: yaw, then the tilt about the lifted centre; the halo
          sits just behind the card so it rims the edges without hiding the face. */}
      {spots.map(([sx, sy, sz], i) => (
        <group key={i} position={[sx - BACCARAT.x, sy, sz - BACCARAT.z]} rotation={[0, cardYaw(i), 0]}>
          <mesh
            geometry={HALO}
            material={material}
            position={[0, cardTiltLiftY(CARD_TILT) * CARD_SCALE - 0.004, 0]}
            rotation={[CARD_TILT - Math.PI / 2, 0, 0]}
          />
        </group>
      ))}
    </group>
  );
}

export function BaccaratZone({ mood }: { mood: RoomMood }) {
  const { x, z, rx, rz, feltY } = BACCARAT;
  const result = useCasinoStore((s) => s.baccarat.result);
  const playing = useCasinoStore((s) => s.baccarat.playing);
  // The panel already shows the totals; the plate would only hang under the top bar.
  const panelOpen = useUiStore((s) => s.panel === 'baccarat');
  const parts = useMemo(
    () => ({
      felt: feltGeometry(rx, rz),
      rail: railGeometry(rx, rz, 0.16),
      apron: new THREE.CylinderGeometry(1, 1, 1, 48, 1, true),
    }),
    [rx, rz]
  );
  const feltMaterial = useMemo(() => {
    const map = baccaratFeltTexture();
    return new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0.02, emissive: '#2a0408', emissiveMap: map, emissiveIntensity: 0.35 });
  }, []);
  useEffect(
    () => () => {
      parts.felt.dispose();
      parts.rail.dispose();
      parts.apron.dispose();
      feltMaterial.dispose();
    },
    [parts, feltMaterial]
  );
  const trim = gold(mood.accent);
  const leather = standard({ color: '#4a0a14', roughness: 0.45, metalness: 0.1, emissive: '#12020a' });

  // The croupier sweeps cards out whenever a round is being played.
  const gesture = useRef({ round: result?.roundId ?? null, at: -10 });
  if (result && result.roundId !== gesture.current.round) {
    gesture.current = { round: result.roundId, at: performance.now() / 1000 };
  }
  const dealer = useMemo<FigureAnimator>(
    () => (rig, time) => {
      const since = performance.now() / 1000 - gesture.current.at;
      const busy = since >= 0 && since < 1.6;
      const swing = busy
        ? Math.abs(Math.sin(since * Math.PI * 2.4))
        : playing
          ? Math.abs(Math.sin(time * 4)) * 0.4
          : 0;
      // Left hand works the shoe and sweeps cards out; the right rests on the float.
      poseArm(rig.arms[0], -1, { raise: 0.55 + 0.8 * swing, spread: 0.12, bend: 0.9 - 0.6 * swing, wrist: -0.25 * swing });
      poseArm(rig.arms[1], 1, { raise: 0.55, spread: 0.12, bend: 0.9, wrist: 0.1 });
    },
    [playing]
  );

  const shoe: [number, number, number] = [x + SHOE.dx, feltY + 0.12, z + SHOE.dz];
  const lane = (cards: readonly BaccaratCardView[], side: -1 | 1, order: number) =>
    cards.map((card, i) => (
      <Card3D
        key={`${result?.roundId}:${side}:${i}`}
        card={baccaratCard(card)}
        position={cardSpot(side, i)}
        tilt={CARD_TILT}
        yaw={cardYaw(i)}
        scale={CARD_SCALE}
        dealFrom={shoe}
        dealDelay={(i * 2 + order) * 0.28}
      />
    ));
  const winner = result?.winner;
  const status = result
    ? `PLAYER ${result.playerTotal} · BANKER ${result.bankerTotal}`
    : playing
      ? 'Cards coming out…'
      : 'Player · Banker · Tie';

  return (
    <group name="zone:baccarat">
      <group position={[x, 0, z]}>
        {/* Onyx pedestal and a gold-banded apron. */}
        <mesh geometry={UNIT_CYLINDER} material={MAT.onyx} position={[0, 0.04, 0]} scale={[0.9, 0.08, 0.55]} receiveShadow />
        <mesh geometry={UNIT_CYLINDER} material={MAT.lacquer} position={[0, 0.45, 0]} scale={[0.36, 0.8, 0.22]} castShadow />
        <mesh geometry={parts.apron} material={MAT.wood} position={[0, feltY - 0.09, 0]} scale={[rx + 0.14, 0.16, rz + 0.14]} castShadow />
        <mesh geometry={parts.apron} material={trim} position={[0, feltY - 0.165, 0]} scale={[rx + 0.15, 0.025, rz + 0.15]} />
        <mesh geometry={parts.felt} material={feltMaterial} position={[0, feltY, 0]} receiveShadow />
        <mesh geometry={parts.rail} material={leather} position={[0, feltY - 0.02, 0]} castShadow />
        {/* The dealer's recessed chip float with denomination wells. */}
        <group position={[0, feltY + 0.012, -rz + 0.22]}>
          <mesh geometry={UNIT_BOX} material={MAT.wood} scale={[0.74, 0.024, 0.18]} castShadow />
          <mesh geometry={UNIT_BOX} material={trim} position={[0, 0.013, 0]} scale={[0.76, 0.005, 0.19]} />
          {[-0.24, -0.12, 0, 0.12, 0.24].map((wx, wi) => (
            <mesh
              key={wx}
              geometry={UNIT_CYLINDER}
              material={standard({
                color: ['#d4af37', '#6d2bb8', '#17181f', '#1f8f5f', '#e5dfd2'][wi],
                roughness: 0.35,
                metalness: wi === 0 ? 0.65 : 0.1,
              })}
              position={[wx, 0.022, 0]}
              scale={[0.042, 0.02, 0.042]}
            />
          ))}
        </group>
        {/* Angled walnut & brass dealing shoe with sloped feed mouth. */}
        <group position={[SHOE.dx, feltY, SHOE.dz]} rotation={[0, -0.5, 0]}>
          <mesh geometry={UNIT_BOX} material={MAT.wood} position={[0, 0.052, 0]} rotation={[0.14, 0, 0]} scale={[0.16, 0.1, 0.28]} castShadow />
          <mesh geometry={UNIT_BOX} material={trim} position={[0, 0.104, -0.01]} rotation={[0.14, 0, 0]} scale={[0.17, 0.01, 0.29]} />
          <mesh geometry={UNIT_BOX} material={MAT.ivory} position={[0, 0.042, 0.13]} rotation={[0.38, 0, 0]} scale={[0.12, 0.06, 0.02]} />
        </group>
      </group>
      {/* The winning hand glows from beneath its own cards, never across the felt lettering. */}
      {result && winner && winner !== 'TIE' && (
        <WinnerGlow
          key={result.roundId}
          color={winner === 'PLAYER' ? '#6fc3ff' : GOLD}
          spots={(winner === 'PLAYER' ? result.playerCards : result.bankerCards).map((_, i) =>
            cardSpot(winner === 'PLAYER' ? -1 : 1, i)
          )}
          delay={((winner === 'PLAYER' ? result.playerCards : result.bankerCards).length * 2 + 1) * 0.28 + 0.5}
        />
      )}
      {result && lane(result.playerCards, -1, 0)}
      {result && lane(result.bankerCards, 1, 1)}
      <BankerLamp x={x} z={z} length={rx * 0.9} accent={mood.accent} />
      <group position={[x, 0, z - rz - 0.42]} rotation={[0, Math.PI, 0]}>
        <NoirFigure preset="dealer" seed="baccarat-croupier" animate={dealer} />
      </group>
      <Plate
        visible={!panelOpen}
        lines={[
          { text: 'Punto Banco', color: GOLD, size: 36, serif: true },
          { text: status, color: winner === 'TIE' ? '#ff6a5e' : '#e9e2d2', size: 24 },
          ...(winner ? [{ text: winner === 'TIE' ? 'TIE' : `${winner} WINS`, color: GOLD, size: 26 }] : []),
        ]}
        position={[x, 2.45, z]}
        width={1.75}
      />
    </group>
  );
}
