'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { DrinkGlass } from './drinks';
import { Instances, Placement } from './instancing';
import {
  glow,
  gold,
  MAT,
  standard,
  TINTED,
  UNIT_BOX,
  UNIT_CYLINDER,
  UNIT_PLANE,
  UNIT_SPHERE,
} from './materials';
import { FigureAnimator, GOLD, NoirFigure, Plate, Spot } from './primitives';
import { RoomMood } from './roomMood';
import { amberGlowTexture, marqueeTexture } from './textures';
import { BAR, BAR_STOOL_Z } from './world/layout';

const BOTTLE_COLORS = ['#8c1c13', '#c9862b', '#1f5f45', '#d9b86c', '#4b1d4f'];
/** Top surface of the counter. */
const TOP = BAR.height + 0.08;

const lathe = (profile: ReadonlyArray<readonly [number, number]>, segments = 14) =>
  new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segments);

/** Unit-height bottle with shoulders and a slim neck. */
const BOTTLE = lathe([[0.001, 0], [0.062, 0], [0.064, 0.6], [0.05, 0.7], [0.02, 0.82], [0.018, 1]], 10);
const SHAKER = lathe([
  [0.001, 0], [0.058, 0], [0.078, 0.2], [0.072, 0.215], [0.042, 0.28], [0.03, 0.29], [0.03, 0.33], [0.001, 0.345],
]);
const STEM_GLASS = lathe([
  [0.001, 0], [0.042, 0], [0.04, 0.006], [0.007, 0.012], [0.006, 0.085], [0.03, 0.105], [0.052, 0.17], [0.05, 0.19],
]);
const ICE_BUCKET = new THREE.CylinderGeometry(0.17, 0.13, 0.26, 20, 1, true);

const SHELF_Y = [1.05, 1.7, 2.35] as const;

const BACK_BAR = (() => {
  const bottles: Placement[] = [];
  const caps: Placement[] = [];
  SHELF_Y.forEach((y, row) => {
    for (let i = 0; i < 22; i++) {
      const height = 0.36 + ((i * 7 + row * 3) % 4) * 0.045;
      const z = -BAR.length / 2 + 0.5 + i * 0.325;
      const width = (i + row) % 5 === 0 ? 1.25 : 1;
      bottles.push({
        position: [-0.02, y + 0.02, z],
        scale: [width, height, width],
        color: BOTTLE_COLORS[(i * 3 + row) % BOTTLE_COLORS.length],
      });
      caps.push({ position: [-0.02, y + 0.02 + height + 0.018, z], scale: [0.023, 0.045, 0.023] });
    }
  });
  const shelves: Placement[] = SHELF_Y.map((y) => ({ position: [0, y, 0], scale: [0.35, 0.04, BAR.length - 0.5] }));
  const underlights: Placement[] = SHELF_Y.map((y) => ({
    position: [0.1, y - 0.035, 0],
    scale: [0.03, 0.02, BAR.length - 0.6],
  }));
  // Gold uprights between bays of bottles.
  const uprights: Placement[] = [-3.82, -1.27, 1.27, 3.82].map((z) => ({
    position: [0.12, 1.65, z],
    scale: [0.06, 3.1, 0.06],
  }));
  return { bottles, caps, shelves, underlights, uprights };
})();

/** Sign bulbs, split into two chasing sets. */
const BULBS = (() => {
  const sets: [Placement[], Placement[]] = [[], []];
  const half = 2.38;
  let n = 0;
  const add = (y: number, z: number) => sets[n++ % 2].push({ position: [-0.07, y, z], scale: 0.028 });
  for (let i = 0; i <= 28; i++) add(0.55, -half + (i / 28) * half * 2);
  for (let i = 1; i < 6; i++) add(0.55 - (i / 6) * 1.1, half);
  for (let i = 0; i <= 28; i++) add(-0.55, half - (i / 28) * half * 2);
  for (let i = 1; i < 6; i++) add(-0.55 + (i / 6) * 1.1, -half);
  return sets;
})();

const bulbMaterials = [0, 1].map(
  () => new THREE.MeshStandardMaterial({ color: '#ffd8a0', emissive: '#ffb347', emissiveIntensity: 2 })
);

let signCache: { sign: THREE.MeshBasicMaterial; amber: THREE.MeshStandardMaterial } | null = null;

function barMaterials() {
  if (!signCache) {
    signCache = {
      sign: new THREE.MeshBasicMaterial({ map: marqueeTexture(), transparent: true, toneMapped: false }),
      amber: new THREE.MeshStandardMaterial({
        color: '#2a1206',
        emissive: '#ffffff',
        emissiveMap: amberGlowTexture(),
        emissiveIntensity: 0.72,
        roughness: 0.4,
      }),
    };
  }
  return signCache;
}

function Marquee({ accent }: { accent: string }) {
  const trim = gold(accent);
  useFrame(({ clock }) => {
    const beat = Math.floor(clock.elapsedTime * 2.2) % 2;
    bulbMaterials[0].emissiveIntensity = beat ? 3 : 0.9;
    bulbMaterials[1].emissiveIntensity = beat ? 0.9 : 3;
  });
  return (
    <group position={[2.4, 3.78, 0]}>
      <mesh geometry={UNIT_BOX} material={MAT.lacquer} scale={[0.08, 1.2, 4.9]} />
      {[-0.63, 0.63].map((y) => (
        <mesh key={y} geometry={UNIT_BOX} material={trim} position={[0, y, 0]} scale={[0.14, 0.07, 5.02]} />
      ))}
      {[0.73, 0.82].map((y, i) => (
        <mesh key={y} geometry={UNIT_BOX} material={trim} position={[0, y, 0]} scale={[0.1, 0.07, 2.6 - i * 1.4]} />
      ))}
      <mesh
        geometry={UNIT_PLANE}
        material={barMaterials().sign}
        position={[-0.055, 0, 0]}
        rotation={[0, -Math.PI / 2, 0]}
        scale={[4.4, 0.96, 1]}
      />
      {BULBS.map((items, i) => (
        <Instances key={i} geometry={UNIT_SPHERE} material={bulbMaterials[i]} items={items} />
      ))}
    </group>
  );
}

/** Seconds into a served order at which each beat of the routine begins. */
const SERVE = { fetch: 0.9, turn: 1.6, shake: 2.2, pour: 3.6, slide: 4.4, done: 5.4 } as const;
/** Where a glass waits when its guest is not on a bar stool. */
const PICKUP_Z = 0.6;
/** The customer side of the counter top, in the bar's frame. */
const SERVE_X = -0.24;

const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/**
 * Between orders the barkeep runs the house cocktail on a loop: polish a glass,
 * fetch a bottle from the shelf, pour, shake hard over the shoulder, strain into
 * a coupe, then wipe down the counter.
 */
const ROUTINE = [
  ['polish', 4.5],
  ['fetch', 1.4],
  ['pour', 2.4],
  ['shake', 2.8],
  ['strain', 1.8],
  ['wipe', 3.6],
] as const;
type RoutineStep = (typeof ROUTINE)[number][0];
const ROUTINE_LENGTH = ROUTINE.reduce((n, [, d]) => n + d, 0);

export function routineAt(t: number): { step: RoutineStep; k: number; local: number } {
  let x = ((t % ROUTINE_LENGTH) + ROUTINE_LENGTH) % ROUTINE_LENGTH;
  for (const [step, length] of ROUTINE) {
    if (x < length) return { step, k: x / length, local: x };
    x -= length;
  }
  return { step: 'polish', k: 0, local: 0 };
}

/** The serving lane for an order: the guest's own stool, else the pickup spot. */
function serveLane(playerId: string): number {
  const { loungeOccupancy, myLoungeSpotId, lobby } = casinoStore.getState();
  const spot =
    playerId === lobby?.yourPlayerId
      ? myLoungeSpotId
      : Object.values(loungeOccupancy).find((o) => o.playerId === playerId)?.spotId;
  const match = spot?.match(/^bar-stool-(\d)$/);
  return match ? BAR_STOOL_Z[Number(match[1])] ?? PICKUP_Z : PICKUP_Z;
}

/**
 * The barkeep: polishes glasses between orders; on a new order turns to the
 * bottles, shakes, pours and slides the glass down the counter to its guest.
 */
function Bartender() {
  const lastDrink = useCasinoStore((s) => s.barDrinks.at(-1));
  const root = useRef<THREE.Group>(null);
  const facing = useRef<THREE.Group>(null);
  const served = useRef<THREE.Group>(null);
  const shaker = useRef<THREE.Group>(null);
  const glass = useRef<THREE.Group>(null);
  const bottle = useRef<THREE.Group>(null);
  const coupe = useRef<THREE.Group>(null);
  const fill = useRef<THREE.Mesh>(null);
  const order = useRef({ ts: lastDrink?.ts ?? 0, start: -99, fromZ: 0, toZ: PICKUP_Z, bottleZ: 0 });
  const clock = useRef(0);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    clock.current += dt;
    const t = clock.current;
    const o = order.current;
    const drink = casinoStore.getState().barDrinks.at(-1);
    if (drink && drink.ts !== o.ts) {
      o.ts = drink.ts;
      o.start = t;
      o.fromZ = root.current?.position.z ?? 0;
      o.toZ = serveLane(drink.playerId);
      // A bottle on the shelf behind, toward where the guest sits.
      o.bottleZ = Math.max(-2.6, Math.min(2.6, o.toZ * 0.6));
    }
    const since = t - o.start;
    const busy = since >= 0 && since < SERVE.done;
    const r = root.current;
    if (r) {
      // Idle drift along the well; during an order, to the bottles then to the lane.
      const idleZ = Math.sin(t * 0.22) * 1.3;
      const z = !busy
        ? r.position.z + (idleZ - r.position.z) * (1 - Math.exp(-1.5 * dt))
        : since < SERVE.fetch
          ? o.fromZ + (o.bottleZ - o.fromZ) * smooth(since / SERVE.fetch)
          : since < SERVE.shake
            ? o.bottleZ
            : o.bottleZ + (o.toZ - o.bottleZ) * smooth((since - SERVE.shake) / (SERVE.pour - SERVE.shake));
      r.position.z = z;
    }
    const idle = routineAt(t);
    if (facing.current) {
      // π/2 faces the counter (-x); -π/2 faces the bottles behind.
      const toShelf = busy ? since > 0.25 && since < SERVE.turn : idle.step === 'fetch' && idle.k > 0.1 && idle.k < 0.75;
      const goal = toShelf ? -Math.PI / 2 : Math.PI / 2;
      facing.current.rotation.y += (goal - facing.current.rotation.y) * (1 - Math.exp(-7 * dt));
    }
    const mixing = idle.step === 'pour' || idle.step === 'shake' || idle.step === 'strain';
    if (shaker.current) shaker.current.visible = busy ? since > SERVE.turn : mixing;
    if (glass.current) glass.current.visible = !busy && idle.step === 'polish';
    if (bottle.current) bottle.current.visible = !busy && (idle.step === 'pour' || (idle.step === 'fetch' && idle.k > 0.45));
    if (coupe.current) coupe.current.visible = !busy && (idle.step === 'strain' || idle.step === 'wipe' || idle.step === 'pour' || idle.step === 'shake');
    if (fill.current) {
      const level = idle.step === 'strain' ? smooth((idle.k - 0.25) / 0.6) : idle.step === 'wipe' ? 1 : 0;
      fill.current.visible = level > 0.02;
      fill.current.scale.y = Math.max(0.001, level) * 0.05;
      fill.current.position.y = 0.112 + level * 0.025;
    }
    // The served glass: appears on the pour, then slides down the counter.
    const g = served.current;
    if (g) {
      const me = casinoStore.getState().lobby?.yourPlayerId;
      const pickedUp = Boolean(drink && drink.playerId === me && since >= SERVE.done);
      g.visible = Boolean(drink) && !pickedUp && (!busy || since > SERVE.pour);
      const k = busy ? smooth((since - SERVE.slide) / (SERVE.done - SERVE.slide)) : 1;
      const fromZ = o.toZ;
      g.position.set(SERVE_X + (busy && since < SERVE.slide ? 0.12 : 0), TOP, fromZ);
      if (busy && since >= SERVE.slide) {
        // Slid in from a little way up the counter, as if pushed across.
        g.position.z = fromZ + (1 - k) * 0.9;
        g.position.x = SERVE_X + (1 - k) * 0.12;
      }
    }
  });

  const animate = useMemo<FigureAnimator>(
    () => (rig) => {
      const since = clock.current - order.current.start;
      const busy = since >= 0 && since < SERVE.done;
      const [left, right] = rig.arms;
      if (!busy) {
        const t = clock.current;
        const { step, k, local } = routineAt(t);
        rig.smile = 0.3;
        const ease = smooth(local / 0.35);
        if (step === 'polish') {
          // A glass in one hand, the cloth going round it in the other.
          right.shoulder?.rotation.set(1.0 + Math.sin(t * 3.2) * 0.1, 0, 0.12 + Math.cos(t * 3.2) * 0.1);
          right.elbow?.rotation.set(1.3, 0, 0);
          left.shoulder?.rotation.set(0.95, 0, -0.18);
          left.elbow?.rotation.set(1.4, 0, 0);
          if (rig.head) rig.head.rotation.x = -0.25;
        } else if (step === 'fetch') {
          // Up to the shelf for the bottle, and back.
          const reach = Math.sin(Math.PI * Math.min(1, k * 1.15));
          left.shoulder?.rotation.set(0.15 + 2.2 * reach, 0, -0.15);
          left.elbow?.rotation.set(0.25 + 0.3 * reach, 0, 0);
          if (rig.head) rig.head.rotation.x = 0.25 * reach;
        } else if (step === 'pour') {
          // Shaker tin held low in the right; the bottle tipped over it from the left.
          right.shoulder?.rotation.set(0.95, 0, 0.32);
          right.elbow?.rotation.set(1.05, 0, 0);
          const tip = smooth((k - 0.1) / 0.25) * (1 - smooth((k - 0.8) / 0.18));
          left.shoulder?.rotation.set(1.25 + 0.2 * tip, 0, -0.05);
          left.elbow?.rotation.set(1.05, 0, 0);
          if (left.hand) left.hand.rotation.z = 1.9 * tip;
          if (rig.head) rig.head.rotation.x = -0.35;
        } else if (step === 'shake') {
          // Both hands on the tin over the shoulder, working it hard, bouncing with it.
          const shake = Math.sin(local * 26) * 0.26 * ease;
          right.shoulder?.rotation.set(1.85 + shake, 0, 0.2);
          right.elbow?.rotation.set(1.55, 0, 0);
          left.shoulder?.rotation.set(1.7 + shake, 0, -0.32);
          left.elbow?.rotation.set(1.65, 0, 0);
          if (rig.body) {
            rig.body.position.y += Math.abs(shake) * 0.04;
            rig.body.rotation.z = shake * 0.08;
          }
          if (rig.head) rig.head.rotation.set(0.12, -0.35, 0.06);
          rig.smile = 0.8;
        } else if (step === 'strain') {
          // Tin tipped over the coupe.
          right.shoulder?.rotation.set(1.2, 0, 0.12);
          right.elbow?.rotation.set(0.6, 0, 0);
          if (right.hand) right.hand.rotation.z = -1.6 * smooth(k / 0.25);
          left.shoulder?.rotation.set(0.85, 0, -0.1);
          left.elbow?.rotation.set(1.2, 0, 0);
          if (rig.head) rig.head.rotation.x = -0.4;
        } else {
          // Wiping the counter in wide circles, then a nod to the room.
          const a = local * 4.2;
          right.shoulder?.rotation.set(0.85 + Math.sin(a) * 0.15, 0, 0.1 + Math.cos(a) * 0.18);
          right.elbow?.rotation.set(0.75 + Math.cos(a) * 0.1, 0, 0);
          left.shoulder?.rotation.set(0.3, 0, -0.12);
          left.elbow?.rotation.set(0.9, 0, 0);
          if (rig.body) rig.body.rotation.x = -0.1;
          if (rig.head) rig.head.rotation.set(-0.15 + 0.15 * smooth((k - 0.7) / 0.2), 0.4 * smooth((k - 0.7) / 0.2), 0);
          rig.smile = 0.3 + 0.5 * smooth((k - 0.7) / 0.2);
        }
        return;
      }
      if (since < SERVE.turn) {
        // Reaching up for the bottle.
        const k = smooth((since - 0.5) / 0.5) * (1 - smooth((since - 1.35) / 0.25));
        right.shoulder?.rotation.set(0.1 + 2.3 * k, 0, 0.1);
        right.elbow?.rotation.set(0.2 + 0.2 * k, 0, 0);
        return;
      }
      if (since < SERVE.pour) {
        // Both hands on the shaker over the shoulder, working it hard.
        const shake = Math.sin(since * 24) * 0.22;
        right.shoulder?.rotation.set(1.7 + shake, 0, 0.2);
        right.elbow?.rotation.set(1.5, 0, 0);
        left.shoulder?.rotation.set(1.55 + shake, 0, -0.3);
        left.elbow?.rotation.set(1.6, 0, 0);
        if (rig.body) rig.body.position.y += Math.abs(shake) * 0.03;
        return;
      }
      if (since < SERVE.slide) {
        // Pouring: shaker tipped over the glass.
        right.shoulder?.rotation.set(1.15, 0, 0.15);
        right.elbow?.rotation.set(0.55, 0, 0);
        if (right.hand) right.hand.rotation.z = -1.5 * smooth((since - SERVE.pour) / 0.3);
        return;
      }
      // Sending the glass on its way.
      const k = smooth((since - SERVE.slide) / 0.5);
      right.shoulder?.rotation.set(1.0 + 0.4 * k, 0, 0.1);
      right.elbow?.rotation.set(0.9 - 0.7 * k, 0, 0);
    },
    []
  );

  return (
    <>
      <group ref={root} position={[1.1, 0, 0]}>
        {/* Turned to face the counter, toward -x. */}
        <group ref={facing} rotation={[0, Math.PI / 2, 0]}>
          <NoirFigure
            preset="bartender"
            seed="barkeep"
            animate={animate}
            rightHand={
              <>
                <group ref={shaker} position={[0, -0.08, -0.02]} rotation={[Math.PI, 0, 0]}>
                  <mesh geometry={SHAKER} material={MAT.chrome} scale={0.8} position={[0, -0.14, 0]} />
                </group>
                <group ref={glass} position={[0, -0.09, -0.03]} rotation={[Math.PI, 0, 0]}>
                  <mesh geometry={STEM_GLASS} material={MAT.glass} position={[0, -0.12, 0]} />
                </group>
              </>
            }
            leftHand={
              <group ref={bottle} position={[0, -0.09, -0.02]} rotation={[Math.PI, 0, 0]} visible={false}>
                <mesh geometry={BOTTLE} material={MAT.brass} scale={[0.75, 0.34, 0.75]} position={[0, -0.18, 0]} />
              </group>
            }
          />
        </group>
        <Plate lines={[{ text: 'The Barkeep', color: GOLD, size: 28, serif: true }]} position={[0, 2.12, 0]} width={0.7} />
        {/* The house cocktail, built on the counter in front of the barkeep. */}
        <group ref={coupe} position={[-0.78, TOP, 0.1]} visible={false}>
          <mesh geometry={STEM_GLASS} material={MAT.glass} />
          <mesh ref={fill} geometry={UNIT_CYLINDER} material={glow('#c8323f', 0.9)} scale={[0.04, 0.001, 0.04]} position={[0, 0.112, 0]} />
        </group>
      </group>
      {lastDrink && (
        <group ref={served} position={[SERVE_X, TOP, PICKUP_Z]}>
          <mesh geometry={UNIT_CYLINDER} material={MAT.brass} position={[0, 0.003, 0]} scale={[0.055, 0.005, 0.055]} />
          <group scale={1.25}>
            <DrinkGlass drink={lastDrink.drinkId} />
          </group>
          <Plate
            lines={[
              { text: lastDrink.drinkName, color: GOLD, size: 28, serif: true },
              { text: `for ${lastDrink.displayName}`, color: '#b9b4ab', size: 22 },
            ]}
            position={[0, 0.48, 0]}
            width={0.8}
          />
        </group>
      )}
    </>
  );
}

function BackBar() {
  return (
    <group position={[2.45, 0, 0]}>
      <mesh geometry={UNIT_BOX} material={MAT.lacquer} position={[0.26, 1.6, 0]} scale={[0.08, 3.2, BAR.length]} />
      <mesh
        geometry={UNIT_PLANE}
        material={barMaterials().amber}
        position={[0.2, 1.72, 0]}
        rotation={[0, -Math.PI / 2, 0]}
        scale={[BAR.length - 0.4, 2.7, 1]}
      />
      <Instances geometry={UNIT_BOX} material={gold()} items={BACK_BAR.shelves} />
      <Instances geometry={UNIT_BOX} material={gold()} items={BACK_BAR.uprights} />
      <Instances geometry={UNIT_BOX} material={glow('#ff9a2e', 2)} items={BACK_BAR.underlights} />
      <Instances geometry={BOTTLE} material={TINTED.bottle} items={BACK_BAR.bottles} />
      <Instances geometry={UNIT_CYLINDER} material={gold()} items={BACK_BAR.caps} />
    </group>
  );
}

const COUNTER_WARE = (() => {
  const shakers: Placement[] = [-2.65, -2.45, 2.55].map((z, i) => ({
    position: [0.12, TOP, z],
    scale: i === 1 ? 0.84 : 1,
  }));
  const ice: Placement[] = Array.from({ length: 14 }, (_, i) => ({
    position: [
      0.02 + Math.sin(i * 2.4) * 0.09,
      TOP + 0.21 + (i % 3) * 0.022,
      -1.55 + Math.cos(i * 2.4) * 0.09,
    ],
    rotation: [i * 0.7, i * 1.3, 0],
    scale: 0.055,
  }));

  const glasses: Placement[] = [];
  const hangers: Placement[] = [];
  const rods: Placement[] = [];
  const stands: Placement[] = [];
  // Two tiers of stemware at the far end of the counter.
  [[0, 0.3, 6], [0.24, 0.12, 4]].forEach(([lift, depth, count]) => {
    stands.push({ position: [0.08, TOP + lift + 0.008, 3.3], scale: [depth, 0.016, count * 0.13] });
    for (let i = 0; i < count; i++) {
      glasses.push({ position: [0.08, TOP + lift + 0.016, 3.3 + (i - (count - 1) / 2) * 0.125] });
    }
  });
  stands.push({ position: [0.08, TOP + 0.12, 3.3], scale: [0.02, 0.25, 0.02] });
  // The overhead rail, glasses hanging bowl-down.
  for (let i = 0; i < 30; i++) {
    hangers.push({
      position: [-0.05 + (i % 2) * 0.2, 2.78, -2.4 + i * 0.165],
      rotation: [Math.PI, 0, 0],
    });
  }
  for (const z of [-2.6, 2.65]) {
    rods.push({ position: [0.05, 4.6, z], scale: [0.015, 3.6, 0.015] });
  }
  const rails: Placement[] = [-0.05, 0.15].map((x) => ({ position: [x, 2.795, 0.02], scale: [0.04, 0.03, 5.3] }));
  const flutes: Placement[] = Array.from({ length: 39 }, (_, i) => ({
    position: [-0.415, 0.62, -3.8 + i * 0.2],
    scale: [0.024, 0.86, 0.024],
  }));
  return { shakers, ice, glasses, hangers, rods, rails, stands, flutes };
})();

export function VelvetBar({ mood }: { mood: RoomMood }) {
  const trim = gold(mood.accent);
  return (
    <group position={[BAR.x, 0, BAR.z]}>
      {/* Onyx counter with fluted front, gold top rail and foot rail. */}
      <mesh
        geometry={UNIT_BOX}
        material={MAT.onyx}
        position={[0, BAR.height / 2, 0]}
        scale={[BAR.depth * 0.8, BAR.height, BAR.length]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={UNIT_BOX}
        material={standard({ color: '#1b1a1f', metalness: 0.9, roughness: 0.08 })}
        position={[-0.05, BAR.height + 0.04, 0]}
        scale={[BAR.depth + 0.1, 0.08, BAR.length + 0.15]}
      />
      {[BAR.height + 0.04, 0.2].map((y) => (
        <mesh key={y} geometry={UNIT_BOX} material={trim} position={[-0.62, y, 0]} scale={[0.05, 0.05, BAR.length + 0.15]} />
      ))}
      <Instances geometry={UNIT_CYLINDER} material={trim} items={COUNTER_WARE.flutes} />
      <mesh geometry={UNIT_BOX} material={glow(mood.neon, 2.4)} position={[-0.45, 0.12, 0]} scale={[0.02, 0.035, BAR.length - 0.2]} />

      <BackBar />
      <Marquee accent={mood.accent} />
      <Bartender />

      <Instances geometry={SHAKER} material={MAT.chrome} items={COUNTER_WARE.shakers} castShadow />
      <group position={[0.02, 0, -1.55]}>
        <mesh geometry={ICE_BUCKET} material={standard({ color: '#c9ced8', metalness: 1, roughness: 0.18, side: THREE.DoubleSide })} position={[0, TOP + 0.13, 0]} />
        <mesh geometry={BOTTLE} material={standard({ color: '#12402a', metalness: 0.5, roughness: 0.1 })} position={[0.02, TOP + 0.08, 0]} rotation={[0.45, 0, 0.2]} scale={[0.95, 0.46, 0.95]} />
      </group>
      <Instances geometry={UNIT_BOX} material={MAT.glass} items={COUNTER_WARE.ice} />
      <Instances geometry={UNIT_BOX} material={trim} items={COUNTER_WARE.stands} />
      <Instances geometry={STEM_GLASS} material={MAT.glass} items={COUNTER_WARE.glasses} />
      <Instances geometry={STEM_GLASS} material={MAT.glass} items={COUNTER_WARE.hangers} />
      <Instances geometry={UNIT_BOX} material={trim} items={COUNTER_WARE.rails} />
      <Instances geometry={UNIT_CYLINDER} material={trim} items={COUNTER_WARE.rods} />

      <Spot
        position={[-1.6, 4.6, 0]}
        target={[0, 1.1, 0]}
        color="#ffb765"
        intensity={34}
        angle={0.85}
        radius={2.6}
        coneOpacity={0.055}
      />
    </group>
  );
}
