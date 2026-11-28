'use client';

import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { useCasinoStore } from '../store/useCasinoStore';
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
import { CRIMSON, GOLD, NoirFigure, Plate, Spot } from './primitives';
import { RoomMood } from './roomMood';
import { amberGlowTexture, marqueeTexture } from './textures';
import { BAR } from './world/layout';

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

function Bartender() {
  const root = useRef<THREE.Group>(null);
  const arm = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (root.current) root.current.position.z = Math.sin(t * 0.35) * 1.8;
    if (arm.current) {
      arm.current.position.y = 1.28 + Math.sin(t * 13) * 0.035;
      arm.current.rotation.z = Math.sin(t * 6) * 0.2;
    }
  });
  return (
    <group ref={root} position={[1.1, 0, 0]}>
      {/* Turned to face the counter, toward -x. */}
      <group rotation={[0, Math.PI / 2, 0]}>
        <NoirFigure preset="broker" />
        <group ref={arm} position={[0.12, 1.28, -0.36]}>
          <mesh geometry={SHAKER} material={MAT.chrome} rotation={[0.5, 0, 0.3]} />
        </group>
      </group>
      <Plate lines={[{ text: 'The Barkeep', color: GOLD, size: 28, serif: true }]} position={[0, 2.12, 0]} width={0.7} />
    </group>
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
  const lastDrink = useCasinoStore((s) => s.barDrinks.at(-1));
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

      {lastDrink && (
        <group position={[-0.2, TOP, 0.6]}>
          <mesh geometry={STEM_GLASS} material={glow(CRIMSON, 0.6)} />
          <Plate
            lines={[
              { text: lastDrink.drinkName, color: GOLD, size: 28, serif: true },
              { text: `for ${lastDrink.displayName}`, color: '#b9b4ab', size: 22 },
            ]}
            position={[0, 0.44, 0]}
            width={0.8}
          />
        </group>
      )}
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
