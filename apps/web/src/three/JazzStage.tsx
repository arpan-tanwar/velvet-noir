'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useUiStore } from '../store/uiStore';
import { Instances, Placement } from './instancing';
import {
  glow,
  gold,
  MAT,
  standard,
  TINTED,
  UNIT_BOX,
  UNIT_CYLINDER,
  UNIT_SPHERE,
} from './materials';
import { CRIMSON, GOLD, LightShaft, NoirFigure, Plate } from './primitives';
import { RoomMood } from './roomMood';
import { STAGE } from './world/layout';

const MOTES = 240;

function DustMotes() {
  const points = useRef<THREE.Points>(null);
  const geometry = useMemo(() => {
    const positions = new Float32Array(MOTES * 3);
    // A deterministic scatter keeps renders stable.
    for (let i = 0; i < MOTES; i++) {
      positions[i * 3] = (((i * 0.618034) % 1) - 0.5) * STAGE.width;
      positions[i * 3 + 1] = 0.5 + ((i * 0.754877) % 1) * 3.4;
      positions[i * 3 + 2] = (((i * 0.569840) % 1) - 0.5) * STAGE.depth;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, []);
  useFrame((_, dt) => {
    const attribute = points.current?.geometry.getAttribute('position');
    if (!attribute) return;
    const array = attribute.array as Float32Array;
    for (let i = 0; i < MOTES; i++) {
      array[i * 3 + 1] += dt * (0.04 + (i % 5) * 0.012);
      if (array[i * 3 + 1] > 3.9) array[i * 3 + 1] = 0.5;
    }
    attribute.needsUpdate = true;
  });
  return (
    <points ref={points} geometry={geometry}>
      <pointsMaterial color="#ffd873" size={0.028} transparent opacity={0.75} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

// ---------------- piano ----------------

const PIANO_OUTLINE = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.75, 0);
  s.lineTo(0.75, 0);
  s.lineTo(0.75, 0.55);
  s.bezierCurveTo(0.75, 1.15, 0.15, 0.95, -0.05, 1.35);
  s.bezierCurveTo(-0.25, 1.85, -0.75, 1.75, -0.75, 1.2);
  s.closePath();
  return s;
})();

const flatExtrude = (shape: THREE.Shape, depth: number) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
};
const PIANO_BODY = flatExtrude(PIANO_OUTLINE, 0.26);
const PIANO_LID = (() => {
  const g = flatExtrude(PIANO_OUTLINE, 0.03);
  // Hinge along the long left side.
  g.translate(0.75, 0, 0);
  return g;
})();

const WHITE_KEYS = 22;
const KEY_PITCH = 1.36 / WHITE_KEYS;
const PIANO_KEYS: Placement[] = (() => {
  const keys: Placement[] = [];
  for (let i = 0; i < WHITE_KEYS; i++) {
    const x = -0.68 + (i + 0.5) * KEY_PITCH;
    keys.push({ position: [x, 1.02, 0.14], scale: [KEY_PITCH * 0.9, 0.03, 0.2], color: '#f1ece0' });
    // No black key between E and F, or between B and C.
    if (![2, 6].includes(i % 7) && i < WHITE_KEYS - 1) {
      keys.push({
        position: [x + KEY_PITCH / 2, 1.048, 0.1],
        scale: [KEY_PITCH * 0.55, 0.03, 0.12],
        color: '#0a0a0e',
      });
    }
  }
  return keys;
})();

const PIANO_LEGS: Placement[] = [[-0.62, -0.1], [0.62, -0.1], [-0.35, -1.45]].map(([x, z]) => ({
  position: [x, 0.48, z],
  scale: [0.045, 0.96, 0.045],
}));
const BENCH_LEGS: Placement[] = [-0.28, 0.28].flatMap((x) =>
  [-0.12, 0.12].map((z): Placement => ({ position: [x, 0.27, 0.72 + z], scale: [0.022, 0.54, 0.022] }))
);

function GrandPiano({ accent }: { accent: string }) {
  const trim = gold(accent);
  return (
    <group>
      <mesh geometry={PIANO_BODY} material={MAT.lacquer} position={[0, 0.95, 0]} castShadow />
      {/* Open lid and its prop stick. */}
      <group position={[-0.75, 1.225, 0]} rotation={[0, 0, 0.56]}>
        <mesh geometry={PIANO_LID} material={MAT.lacquer} />
      </group>
      <mesh geometry={UNIT_CYLINDER} material={trim} position={[0.34, 1.54, -0.5]} rotation={[0, 0, -0.42]} scale={[0.012, 0.74, 0.012]} />
      <mesh geometry={UNIT_BOX} material={trim} position={[0, 1.215, -0.005]} scale={[1.5, 0.022, 0.012]} />
      <mesh geometry={UNIT_BOX} material={MAT.lacquer} position={[0, 0.975, 0.13]} scale={[1.46, 0.06, 0.26]} />
      <Instances geometry={UNIT_BOX} material={TINTED.keys} items={PIANO_KEYS} />
      {/* Music stand with an open chart. */}
      <mesh geometry={UNIT_BOX} material={MAT.ivory} position={[0, 1.36, -0.1]} rotation={[-0.25, 0, 0]} scale={[0.5, 0.22, 0.012]} />
      <Instances geometry={UNIT_CYLINDER} material={trim} items={PIANO_LEGS} />
      <mesh geometry={UNIT_BOX} material={MAT.velvet} position={[0, 0.58, 0.72]} scale={[0.68, 0.1, 0.34]} castShadow />
      <mesh geometry={UNIT_BOX} material={trim} position={[0, 0.52, 0.72]} scale={[0.7, 0.025, 0.36]} />
      <Instances geometry={UNIT_CYLINDER} material={trim} items={BENCH_LEGS} />
    </group>
  );
}

// ---------------- double bass and saxophone ----------------

const BASS_BODY = (() => {
  const s = new THREE.Shape();
  // Right half from the bottom up, then mirrored.
  s.moveTo(0, 0);
  s.bezierCurveTo(0.34, 0, 0.42, 0.2, 0.34, 0.42);
  s.bezierCurveTo(0.28, 0.54, 0.16, 0.52, 0.18, 0.64);
  s.bezierCurveTo(0.2, 0.74, 0.3, 0.76, 0.25, 0.9);
  s.bezierCurveTo(0.2, 1.06, 0.07, 1.08, 0, 1.08);
  s.bezierCurveTo(-0.07, 1.08, -0.2, 1.06, -0.25, 0.9);
  s.bezierCurveTo(-0.3, 0.76, -0.2, 0.74, -0.18, 0.64);
  s.bezierCurveTo(-0.16, 0.52, -0.28, 0.54, -0.34, 0.42);
  s.bezierCurveTo(-0.42, 0.2, -0.34, 0, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.17,
    bevelEnabled: true,
    bevelSize: 0.018,
    bevelThickness: 0.018,
    bevelSegments: 2,
    curveSegments: 14,
  });
  g.translate(0, 0, -0.085);
  return g;
})();
const BASS_STRINGS: Placement[] = [-0.024, -0.008, 0.008, 0.024].map((x) => ({
  position: [x, 1.03, 0.122],
  scale: [0.0035, 1.42, 0.0035],
}));

function Bassist() {
  const sway = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (sway.current) sway.current.rotation.z = Math.sin(clock.elapsedTime * 1.94) * 0.025;
  });
  return (
    <group position={[3.05, STAGE.height, -0.45]} rotation={[0, -0.45, 0]}>
      <group ref={sway}>
        <group position={[-0.16, 0, -0.3]} rotation={[0, Math.PI, 0]}>
          <NoirFigure preset="drifter" phase={2.6} />
        </group>
        <mesh geometry={BASS_BODY} material={MAT.wood} position={[0, 0.17, 0]} castShadow />
        <mesh geometry={UNIT_BOX} material={MAT.lacquer} position={[0, 1.45, 0.075]} scale={[0.065, 0.72, 0.05]} />
        <mesh geometry={UNIT_SPHERE} material={MAT.wood} position={[0, 1.84, 0.075]} scale={0.062} />
        <mesh geometry={UNIT_BOX} material={MAT.lacquer} position={[0, 0.48, 0.115]} scale={[0.085, 0.3, 0.018]} />
        <mesh geometry={UNIT_BOX} material={MAT.ivory} position={[0, 0.66, 0.12]} scale={[0.14, 0.035, 0.012]} />
        <Instances geometry={UNIT_BOX} material={MAT.chrome} items={BASS_STRINGS} />
        <mesh geometry={UNIT_CYLINDER} material={MAT.chrome} position={[0, 0.09, 0]} scale={[0.012, 0.18, 0.012]} />
      </group>
    </group>
  );
}

const SAX_PIPE = new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(
    [
      [0, 1.5, -0.14],
      [0, 1.5, -0.24],
      [0, 1.36, -0.3],
      [0, 1.0, -0.34],
      [0, 0.86, -0.4],
      [0, 0.9, -0.5],
      [0, 1.06, -0.55],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z))
  ),
  40,
  0.032,
  10
);
const SAX_BELL = new THREE.CylinderGeometry(0.1, 0.035, 0.16, 18, 1, true);
const SAX_KEYS: Placement[] = Array.from({ length: 7 }, (_, i) => ({
  position: [0.034, 1.3 - i * 0.055, -0.31 - i * 0.005],
  scale: 0.014,
}));

function Saxophonist() {
  const sway = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!sway.current) return;
    sway.current.rotation.x = Math.sin(t * 0.97) * 0.05;
    sway.current.rotation.z = Math.sin(t * 0.61 + 1) * 0.03;
  });
  const brass = standard({
    color: '#e0b04a',
    metalness: 1,
    roughness: 0.2,
    emissive: '#3a2808',
    side: THREE.DoubleSide,
  });
  return (
    <group position={[0.35, STAGE.height, -0.85]} rotation={[0, Math.PI - 0.35, 0]}>
      <group ref={sway}>
        <NoirFigure preset="broker" phase={0.8} />
        <mesh geometry={SAX_PIPE} material={brass} castShadow />
        <mesh geometry={SAX_BELL} material={brass} position={[0, 1.13, -0.575]} rotation={[-0.35, 0, 0]} />
        <Instances geometry={UNIT_SPHERE} material={MAT.ivory} items={SAX_KEYS} />
      </group>
    </group>
  );
}

// ---------------- set dressing ----------------

const CURTAIN_FOLDS = 20;
const CURTAIN: Placement[] = Array.from({ length: CURTAIN_FOLDS }, (_, i) => ({
  position: [-STAGE.width / 2 + (i + 0.5) * (STAGE.width / CURTAIN_FOLDS), 2.4, -STAGE.depth / 2 - 0.15],
  scale: [0.23, 4, 0.23],
  color: i % 2 ? '#5c0b15' : '#39060d',
}));
const SWAGS: Placement[] = Array.from({ length: 8 }, (_, i) => ({
  position: [-STAGE.width / 2 + 0.5 + i, 4.35, -STAGE.depth / 2 + 0.02],
  scale: [0.55, 0.34, 0.16],
  color: i % 2 ? '#6e0e19' : '#520a13',
}));

/** Gold sunburst on the curtain behind the band. */
const SUNBURST: Placement[] = Array.from({ length: 15 }, (_, i) => {
  const angle = ((i - 7) / 7) * (Math.PI * 0.46);
  const length = i % 2 ? 1.1 : 1.7;
  return {
    position: [
      -Math.sin(angle) * (0.55 + length / 2),
      1.65 + Math.cos(angle) * (0.55 + length / 2),
      -STAGE.depth / 2 + 0.11,
    ],
    rotation: [0, 0, angle],
    scale: [0.035, length, 0.02],
  };
});
const SUN_ARC = new THREE.TorusGeometry(0.55, 0.028, 8, 40, Math.PI);

const FOOTLIGHTS: Placement[] = Array.from({ length: 16 }, (_, i) => ({
  position: [-STAGE.width / 2 + 0.25 + i * 0.5, STAGE.height + 0.015, STAGE.depth / 2 - 0.1],
  scale: [0.06, 0.045, 0.06],
}));

/** Visible beams as [from, to, colour, base strength]. */
const BEAMS: ReadonlyArray<
  readonly [[number, number, number], [number, number, number], string, number]
> = [
  [[-2.9, 4.9, 1.4], [-1.6, STAGE.height, 0], '#ffbe6b', 0.12],
  [[2.9, 4.9, 1.4], [1.6, STAGE.height, 0.1], CRIMSON, 0.17],
  [[0, 5.2, -1.2], [0.35, STAGE.height, -0.6], '#ffd9a0', 0.07],
];

function StageLights() {
  const warm = useRef<THREE.SpotLight>(null);
  const red = useRef<THREE.SpotLight>(null);
  const shafts = useRef<Array<THREE.ShaderMaterial | null>>([]);
  const aim = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (warm.current) warm.current.intensity = 40 + Math.sin(t * 1.7) * 7;
    if (red.current) red.current.intensity = 32 + Math.sin(t * 1.1 + 2) * 10;
    for (let i = 0; i < shafts.current.length; i++) {
      const material = shafts.current[i];
      if (material) {
        material.uniforms.uOpacity.value = BEAMS[i][3] * (1 + Math.sin(t * 1.3 + i * 2.1) * 0.25);
      }
    }
  });
  return (
    <group>
      <primitive object={aim} position={[0, 0.9, 0]} />
      <spotLight ref={warm} position={[-2.9, 4.9, 2.6]} target={aim} color="#ffbe6b" angle={0.7} penumbra={0.8} decay={1.7} />
      <spotLight ref={red} position={[2.9, 4.9, 2.6]} target={aim} color={CRIMSON} angle={0.7} penumbra={0.8} decay={1.7} />
      {BEAMS.map(([from, to, color, opacity], i) => (
        <group key={i}>
          <LightShaft
            from={from}
            to={to}
            radius={0.9}
            color={color}
            opacity={opacity}
            materialRef={(material) => {
              shafts.current[i] = material;
            }}
          />
          <mesh geometry={UNIT_CYLINDER} material={MAT.lacquer} position={from} scale={[0.15, 0.22, 0.15]} />
        </group>
      ))}
    </group>
  );
}

export function JazzStage({ mood }: { mood: RoomMood }) {
  const muted = useUiStore((s) => s.soundMuted);
  const trim = gold(mood.accent);
  const singer = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (singer.current) singer.current.rotation.z = Math.sin(clock.elapsedTime * 0.97 + 2) * 0.045;
  });
  return (
    <group position={[STAGE.x, 0, STAGE.z]}>
      <mesh
        geometry={UNIT_BOX}
        material={MAT.onyx}
        position={[0, STAGE.height / 2, 0]}
        scale={[STAGE.width, STAGE.height, STAGE.depth]}
        castShadow
        receiveShadow
      />
      {[STAGE.height - 0.04, 0.08].map((y) => (
        <mesh key={y} geometry={UNIT_BOX} material={trim} position={[0, y, STAGE.depth / 2 + 0.01]} scale={[STAGE.width, 0.06, 0.03]} />
      ))}
      <Instances geometry={UNIT_SPHERE} material={glow('#ffc46b', 2.4)} items={FOOTLIGHTS} />

      {/* Velvet backdrop, swags and the gold sunburst. */}
      <Instances geometry={UNIT_CYLINDER} material={TINTED.matte} items={CURTAIN} />
      <Instances geometry={UNIT_SPHERE} material={TINTED.matte} items={SWAGS} />
      <mesh geometry={UNIT_BOX} material={trim} position={[0, 4.46, -STAGE.depth / 2 + 0.14]} scale={[STAGE.width, 0.08, 0.06]} />
      <Instances geometry={UNIT_BOX} material={trim} items={SUNBURST} />
      <mesh geometry={SUN_ARC} material={trim} position={[0, 1.65, -STAGE.depth / 2 + 0.11]} />

      <group position={[-1.9, STAGE.height, 0.2]} rotation={[0, 0.5, 0]}>
        <GrandPiano accent={mood.accent} />
        <group position={[0, -0.05, 0.7]}>
          <NoirFigure preset="inspector" seated />
        </group>
      </group>
      <Saxophonist />
      <Bassist />

      {/* Singer and microphone. */}
      <group position={[1.6, STAGE.height, 0.15]}>
        <group ref={singer} rotation={[0, 0, 0]}>
          <group rotation={[0, Math.PI, 0]}>
            <NoirFigure preset="widow" phase={1.5} />
          </group>
        </group>
        <mesh geometry={UNIT_CYLINDER} material={trim} position={[0, 0.72, 0.42]} scale={[0.016, 1.44, 0.016]} />
        <mesh geometry={UNIT_SPHERE} material={MAT.chrome} position={[0, 1.49, 0.42]} scale={0.065} />
        <mesh geometry={UNIT_CYLINDER} material={MAT.lacquer} position={[0, 0.02, 0.42]} scale={[0.21, 0.04, 0.21]} />
      </group>

      <StageLights />
      <DustMotes />
      <Plate
        lines={[
          { text: 'Jazz Lounge', color: GOLD, size: 38, serif: true },
          { text: muted ? 'music off' : 'now playing', color: '#b9b4ab', size: 22 },
        ]}
        position={[0, 3.55, 0.4]}
        width={1.6}
      />
    </group>
  );
}
