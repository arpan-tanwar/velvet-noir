'use client';

/**
 * The jazz stage: a quartet that plays in time with the house band's beat, lights
 * that follow the show's phase and soloist, a marquee with the song and artist,
 * and petals or sparkles whenever somebody tips or applauds.
 */
import type { StageShowStateEvent } from '@velvet-noir/shared-events';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { noirAudio } from '../audio/noirAudio';
import { useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { Burst, BurstHandle } from './effects';
import { Instances, matrixOf, Placement } from './instancing';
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
import { CRIMSON, FigureAnimator, GOLD, NoirFigure } from './primitives';
import { RoomMood } from './roomMood';
import { showMarqueeTexture } from './textures';
import { STAGE } from './world/layout';

const MOTES = 240;

/** The band's beat this frame; the 3D players never run ahead of the music. */
function beat() {
  return noirAudio.getBeatPhase();
}

const showState = (): StageShowStateEvent | null => casinoStore.getState().stageShow;
const soloing = (instrument: StageShowStateEvent['soloInstrument']) => {
  const show = showState();
  return show?.phase === 'SOLO' && show.soloInstrument === instrument;
};
/** How hard the band is swinging: quiet in the interval, loudest in the encore. */
const energy = () => {
  const phase = showState()?.phase;
  return phase === 'INTERMISSION' ? 0.15 : phase === 'ENCORE' ? 1.25 : 1;
};

function DustMotes() {
  const points = useRef<THREE.Points>(null);
  const geometry = useMemo(() => {
    const positions = new Float32Array(MOTES * 3);
    // A deterministic scatter keeps renders stable.
    for (let i = 0; i < MOTES; i++) {
      positions[i * 3] = (((i * 0.618034) % 1) - 0.5) * STAGE.width;
      positions[i * 3 + 1] = 0.5 + ((i * 0.754877) % 1) * 3.4;
      positions[i * 3 + 2] = (((i * 0.56984) % 1) - 0.5) * STAGE.depth;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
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

/** Which keys are down on the `step`-th eighth note: a walking left hand and a right-hand melody. */
export function pressedKeys(step: number, count = PIANO_KEYS.length): number[] {
  const hash = (n: number) => ((n * 2654435761) >>> 0) % 1000;
  const bass = (step % 8) + 2;
  const melody = Math.floor(count * 0.55) + (hash(step) % Math.floor(count * 0.4));
  const chord = step % 2 === 0 ? [melody, Math.min(count - 1, melody + 4)] : [melody];
  return [bass, ...chord];
}

/** The keyboard, its keys dipping in time with the music. */
function PianoKeys() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const last = useRef(-1);
  const scratch = useMemo(() => new THREE.Matrix4(), []);
  const colour = useMemo(() => new THREE.Color(), []);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    PIANO_KEYS.forEach((key, i) => {
      m.setMatrixAt(i, matrixOf(key, scratch));
      m.setColorAt(i, colour.set(key.color!));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [scratch, colour]);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const { beat: beats } = beat();
    const step = Math.floor(beats * 2);
    if (step === last.current) return;
    last.current = step;
    const down = energy() > 0.2 ? new Set(pressedKeys(step)) : new Set<number>();
    PIANO_KEYS.forEach((key, i) => {
      const [x, y, z] = key.position as [number, number, number];
      m.setMatrixAt(i, matrixOf({ ...key, position: [x, down.has(i) ? y - 0.012 : y, z] }, scratch));
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[UNIT_BOX, TINTED.keys, PIANO_KEYS.length]} />;
}

const PIANO_LEGS: Placement[] = [[-0.62, -0.1], [0.62, -0.1], [-0.35, -1.45]].map(([x, z]) => ({
  position: [x, 0.48, z],
  scale: [0.045, 0.96, 0.045],
}));
const BENCH_LEGS: Placement[] = [-0.28, 0.28].flatMap((x) =>
  [-0.12, 0.12].map((z): Placement => ({ position: [x, 0.27, 0.72 + z], scale: [0.022, 0.54, 0.022] }))
);

/** Hands over the keys: left hand on the beat, right hand on the off-beats, roaming the keyboard. */
const pianistAnimate: FigureAnimator = (rig, time) => {
  const { phase, beat: beats } = beat();
  const e = energy();
  const solo = soloing('piano') ? 1.5 : 1;
  const strike = (offset: number) => Math.max(0, Math.cos((phase + offset) * Math.PI * 2)) ** 4 * e * solo;
  rig.arms.forEach((arm, i) => {
    const side = i === 0 ? -1 : 1;
    const roam = Math.sin(beats * 0.5 + i * 2) * 0.12 * solo;
    arm.shoulder?.rotation.set(1.18 - strike(i * 0.5) * 0.08, 0, side * (0.05 + roam) - side * 0.15);
    arm.elbow?.rotation.set(0.42, 0, 0);
    if (arm.hand) arm.hand.rotation.x = -0.25 + strike(i * 0.5) * 0.35;
  });
  if (rig.body) {
    rig.body.rotation.x = -0.06 - Math.sin(beats * Math.PI) * 0.025 * e * solo;
    // Rocking along the keyboard with the phrase.
    rig.body.rotation.z = Math.sin(beats * Math.PI * 0.25) * 0.05 * e * solo;
  }
  if (rig.head) {
    rig.head.rotation.x = 0.1 - Math.max(0, Math.cos(phase * Math.PI * 2)) ** 3 * 0.12 * e;
    rig.head.rotation.z = Math.sin(beats * Math.PI * 0.25) * 0.09 * e;
    rig.head.rotation.y = Math.sin(time * 0.3) * 0.25;
  }
  rig.smile = 0.35 + 0.4 * solo - 0.4;
  rig.blink = solo > 1 ? 0.6 : 0;
};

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
      <PianoKeys />
      {/* Music stand with an open chart. */}
      <mesh geometry={UNIT_BOX} material={MAT.ivory} position={[0, 1.36, -0.1]} rotation={[-0.25, 0, 0]} scale={[0.5, 0.22, 0.012]} />
      <Instances geometry={UNIT_CYLINDER} material={trim} items={PIANO_LEGS} />
      <mesh geometry={UNIT_BOX} material={MAT.velvet} position={[0, 0.58, 0.72]} scale={[0.68, 0.1, 0.34]} castShadow />
      <mesh geometry={UNIT_BOX} material={trim} position={[0, 0.52, 0.72]} scale={[0.7, 0.025, 0.36]} />
      <Instances geometry={UNIT_CYLINDER} material={trim} items={BENCH_LEGS} />
      <group position={[0, -0.05, 0.72]}>
        <NoirFigure preset="pianist" seed="pianist" seated animate={pianistAnimate} phase={0.3} />
      </group>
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

/** Left hand up on the neck, right hand plucking on every beat. */
const bassistAnimate: FigureAnimator = (rig) => {
  const { phase, beat: beats } = beat();
  const e = energy();
  const solo = soloing('bass') ? 1.6 : 1;
  const pluck = Math.max(0, Math.cos(phase * Math.PI * 2)) ** 6 * e * solo;
  const [left, right] = rig.arms;
  left.shoulder?.rotation.set(1.9, 0.1, -0.35);
  left.elbow?.rotation.set(0.75 + Math.sin(beats * 0.5) * 0.12 * solo, 0, 0);
  right.shoulder?.rotation.set(0.75 + pluck * 0.18, 0, 0.32);
  right.elbow?.rotation.set(0.85 + pluck * 0.35, 0, 0);
  if (right.hand) right.hand.rotation.z = -pluck * 0.5;
  if (rig.head) {
    rig.head.rotation.y = 0.35 + Math.sin(beats * 0.25) * 0.1;
    // A nod on every beat.
    rig.head.rotation.x = -pluck * 0.16 + 0.04;
  }
  if (rig.body) rig.body.position.y -= Math.max(0, Math.cos(phase * Math.PI * 2)) ** 2 * 0.014 * e;
  rig.legs.forEach((leg, i) => {
    if (leg.knee) leg.knee.rotation.x = -Math.max(0, Math.cos((phase + i * 0.5) * Math.PI * 2)) * 0.14 * e;
  });
  rig.smile = 0.55;
};

function Bassist() {
  const sway = useRef<THREE.Group>(null);
  const strings = useRef<THREE.Group>(null);
  useFrame(() => {
    const { phase, beat: beats } = beat();
    const e = energy() * (soloing('bass') ? 1.6 : 1);
    if (sway.current) sway.current.rotation.z = Math.sin(beats * Math.PI * 0.5) * 0.03 * e;
    // The strings shiver after each pluck.
    if (strings.current) strings.current.scale.x = 1 + Math.max(0, 1 - phase * 3) * 0.5 * e;
  });
  return (
    <group position={[3.05, STAGE.height, -0.45]} rotation={[0, -0.45, 0]}>
      <group ref={sway}>
        <group position={[-0.16, 0, -0.3]} rotation={[0, Math.PI, 0]}>
          <NoirFigure preset="bassist" seed="bassist" phase={2.6} animate={bassistAnimate} />
        </group>
        <mesh geometry={BASS_BODY} material={MAT.wood} position={[0, 0.17, 0]} castShadow />
        <mesh geometry={UNIT_BOX} material={MAT.lacquer} position={[0, 1.45, 0.075]} scale={[0.065, 0.72, 0.05]} />
        <mesh geometry={UNIT_SPHERE} material={MAT.wood} position={[0, 1.84, 0.075]} scale={0.062} />
        <mesh geometry={UNIT_BOX} material={MAT.lacquer} position={[0, 0.48, 0.115]} scale={[0.085, 0.3, 0.018]} />
        <mesh geometry={UNIT_BOX} material={MAT.ivory} position={[0, 0.66, 0.12]} scale={[0.14, 0.035, 0.012]} />
        <group ref={strings}>
          <Instances geometry={UNIT_BOX} material={MAT.chrome} items={BASS_STRINGS} />
        </group>
        <mesh geometry={UNIT_CYLINDER} material={MAT.chrome} position={[0, 0.09, 0]} scale={[0.012, 0.18, 0.012]} />
      </group>
    </group>
  );
}

/** Mouthpiece, in the saxophonist's frame: the horn pivots about the lips. */
const SAX_LIPS = new THREE.Vector3(0, 1.5, -0.14);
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
    ].map(([x, y, z]) => new THREE.Vector3(x - SAX_LIPS.x, y - SAX_LIPS.y, z - SAX_LIPS.z))
  ),
  40,
  0.032,
  10
);
const SAX_BELL = new THREE.CylinderGeometry(0.1, 0.035, 0.16, 18, 1, true);
const SAX_KEYS: Placement[] = Array.from({ length: 7 }, (_, i) => ({
  position: [0.034, 1.3 - i * 0.055 - SAX_LIPS.y, -0.31 - i * 0.005 - SAX_LIPS.z],
  scale: 0.014,
}));

/** Fingers on the keys; on a sax solo the whole horn swings up toward the room. */
const saxAnimate: FigureAnimator = (rig) => {
  const { phase, beat: beats } = beat();
  const solo = soloing('sax');
  const lift = solo ? 0.35 : 0;
  rig.arms.forEach((arm, i) => {
    const finger = Math.max(0, Math.sin((phase + i * 0.25) * Math.PI * 4)) * 0.08 * energy();
    arm.shoulder?.rotation.set(0.55 + lift + (i ? 0.15 : 0.35), 0, (i ? 1 : -1) * -0.18);
    arm.elbow?.rotation.set(1.1 + finger - lift * 0.4, 0, 0);
  });
  const e = energy();
  const dip = Math.max(0, Math.cos(phase * Math.PI * 2)) ** 2 * e;
  if (rig.body) {
    rig.body.rotation.x = (solo ? 0.12 : 0) + Math.sin(beats * Math.PI * 0.5) * 0.04 * e;
    rig.body.position.y -= dip * 0.02;
  }
  rig.legs.forEach((leg) => {
    if (leg.hip) leg.hip.rotation.x = dip * 0.12;
    if (leg.knee) leg.knee.rotation.x = -dip * 0.24;
  });
  if (rig.head) rig.head.rotation.x = (solo ? -0.2 : 0.05) - dip * 0.05;
  // Eyes shut, lost in it, while the horn sings.
  rig.blink = solo ? 0.8 : 0.25;
};

function Saxophonist({ brassAccent }: { brassAccent: string }) {
  const sway = useRef<THREE.Group>(null);
  const horn = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const { beat: beats } = beat();
    const e = energy();
    if (sway.current) {
      sway.current.rotation.x = Math.sin(beats * Math.PI * 0.5) * 0.05 * e;
      sway.current.rotation.z = Math.sin(beats * Math.PI * 0.25 + 1) * 0.03 * e;
    }
    if (horn.current) {
      // Bell up and out for the solo, back down when the band takes over.
      const goal = soloing('sax') ? -0.42 : 0;
      horn.current.rotation.x += (goal - horn.current.rotation.x) * (1 - Math.exp(-4 * Math.min(dt, 0.1)));
    }
  });
  const brass = standard({
    color: brassAccent,
    metalness: 1,
    roughness: 0.2,
    emissive: '#3a2808',
    side: THREE.DoubleSide,
  });
  return (
    <group position={[0.35, STAGE.height, -0.85]} rotation={[0, Math.PI - 0.35, 0]}>
      <group ref={sway}>
        <NoirFigure preset="saxophonist" seed="sax" phase={0.8} animate={saxAnimate} />
        <group ref={horn} position={SAX_LIPS.toArray()}>
          <mesh geometry={SAX_PIPE} material={brass} castShadow />
          <mesh geometry={SAX_BELL} material={brass} position={[0, 1.13 - SAX_LIPS.y, -0.575 - SAX_LIPS.z]} rotation={[-0.35, 0, 0]} />
          <Instances geometry={UNIT_SPHERE} material={MAT.ivory} items={SAX_KEYS} />
        </group>
      </group>
    </group>
  );
}

/**
 * The singer: one hand on the microphone, the other telling the story (thrown
 * wide, laid on the heart, raised high in the encore), hips and knees in the
 * groove, lips moving with each phrase and a breath at the end of the bar.
 */
const singerAnimate: FigureAnimator = (rig, time) => {
  const { beat: beats, phase } = beat();
  const show = showState()?.phase;
  const encore = show === 'ENCORE';
  const resting = show === 'INTERMISSION';
  const e = energy();
  const [left, right] = rig.arms;
  // Mic hand, bobbing with the line.
  right.shoulder?.rotation.set(1.25 + Math.sin(beats * Math.PI) * 0.03, 0, 0.12);
  right.elbow?.rotation.set(1.25, 0, 0);
  // Free hand: a slow blend between a wide sweep and a hand on the heart.
  const story = (Math.sin((beats * Math.PI) / 8) + 1) / 2;
  if (encore) {
    left.shoulder?.rotation.set(2.5 + Math.sin(beats * Math.PI) * 0.25, 0, -0.35);
    left.elbow?.rotation.set(0.3, 0, 0);
  } else {
    left.shoulder?.rotation.set(0.6 + story * 0.75, 0, -0.85 * story + 0.3 * (1 - story));
    left.elbow?.rotation.set(1.85 - story * 1.45, 0, 0);
    if (left.hand) left.hand.rotation.set(0, -0.6 * story, 0);
  }
  // Hips and knees on the beat.
  const sway = Math.sin(beats * Math.PI);
  if (rig.body) {
    rig.body.rotation.y = Math.sin(beats * Math.PI * 0.5) * 0.12 * e;
    rig.body.rotation.z = -sway * 0.045 * e;
    rig.body.position.x += sway * 0.03 * e;
    rig.body.position.y -= Math.abs(Math.cos(beats * Math.PI)) * 0.012 * e;
  }
  rig.legs.forEach((leg, i) => {
    const bend = Math.max(0, i ? sway : -sway) * e;
    if (leg.hip) leg.hip.rotation.x = bend * 0.12;
    if (leg.knee) leg.knee.rotation.x = -bend * 0.26;
  });
  // Singing: syllables within the first three beats, a breath on the fourth.
  const inBar = beats % 4;
  const voice = resting ? 0 : inBar < 3.3 ? 0.35 + 0.55 * Math.abs(Math.sin(beats * Math.PI * 2 + Math.sin(time * 3))) : 0.08;
  rig.open = voice * Math.min(1, e);
  // Head lifts on the long notes, eyes closing as she leans into them.
  const held = inBar > 1.8 && inBar < 3 ? 1 : 0;
  if (rig.head) {
    rig.head.rotation.x = 0.05 + held * 0.18 * e;
    rig.head.rotation.z = Math.sin(beats * Math.PI * 0.5) * 0.08 * e;
    rig.head.rotation.y = Math.sin(time * 0.4) * 0.3;
  }
  rig.blink = held * 0.75 * e;
  rig.smile = resting ? 0.6 : 0.25;
  void phase;
};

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
const footlightMaterial = new THREE.MeshStandardMaterial({ color: '#ffc46b', emissive: '#ffc46b', emissiveIntensity: 2.4 });

/** Where each player stands, in the stage's frame, for the follow-spot. */
const SOLO_SPOT: Record<StageShowStateEvent['soloInstrument'] | 'centre', THREE.Vector3> = {
  piano: new THREE.Vector3(-1.55, STAGE.height + 1.1, 0.85),
  sax: new THREE.Vector3(0.35, STAGE.height + 1.2, -0.85),
  bass: new THREE.Vector3(2.85, STAGE.height + 1.1, -0.65),
  centre: new THREE.Vector3(0.6, STAGE.height + 0.9, 0),
};

/** One look per phase of the show: colour and strength of the follow-spot and the wash. */
export function lightingCue(show: Pick<StageShowStateEvent, 'phase' | 'soloInstrument'> | null) {
  switch (show?.phase) {
    case 'SOLO':
      return { follow: '#fff1c9', followPower: 85, angle: 0.3, wash: '#5a0a18', washPower: 12, target: show.soloInstrument, beam: 0.2 };
    case 'ENCORE':
      return { follow: '#ffd36b', followPower: 60, angle: 0.62, wash: CRIMSON, washPower: 46, target: 'centre' as const, beam: 0.18 };
    case 'INTERMISSION':
      return { follow: '#7d8fd6', followPower: 12, angle: 0.75, wash: '#2a1030', washPower: 6, target: 'centre' as const, beam: 0.04 };
    default:
      return { follow: '#ffbe6b', followPower: 42, angle: 0.68, wash: CRIMSON, washPower: 30, target: 'centre' as const, beam: 0.12 };
  }
}

const FOLLOW_FROM = new THREE.Vector3(0, 5.4, 2.6);
const coneGeometry = new THREE.ConeGeometry(1, 1, 32, 1, true);

const shaftVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const shaftFragment = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float fade = pow(vUv.y, 1.6) * smoothstep(0.0, 0.25, vUv.y);
    gl_FragColor = vec4(uColor, uOpacity * fade);
  }
`;

function StageLights() {
  const follow = useRef<THREE.SpotLight>(null);
  const wash = useRef<THREE.SpotLight>(null);
  const beam = useRef<THREE.Mesh>(null);
  const aim = useMemo(() => new THREE.Object3D(), []);
  const washAim = useMemo(() => new THREE.Object3D(), []);
  const shaft = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color('#ffbe6b') }, uOpacity: { value: 0.12 } },
        vertexShader: shaftVertex,
        fragmentShader: shaftFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    []
  );
  useEffect(() => () => shaft.dispose(), [shaft]);
  const tmp = useMemo(() => ({ dir: new THREE.Vector3(), up: new THREE.Vector3(0, -1, 0), c: new THREE.Color() }), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const k = 1 - Math.exp(-3 * dt);
    const { phase } = beat();
    const show = showState();
    const cue = lightingCue(show);
    const pulse = show?.phase === 'ENCORE' ? Math.max(0, Math.cos(phase * Math.PI * 2)) ** 3 : 0;
    // The follow-spot glides to whoever has the solo.
    aim.position.lerp(SOLO_SPOT[cue.target], k);
    const f = follow.current;
    if (f) {
      f.color.lerp(tmp.c.set(cue.follow), k);
      f.intensity += (cue.followPower * (1 + pulse * 0.5) - f.intensity) * k;
      f.angle += (cue.angle - f.angle) * k;
    }
    const w = wash.current;
    if (w) {
      w.color.lerp(tmp.c.set(cue.wash), k);
      w.intensity += (cue.washPower * (1 + pulse) - w.intensity) * k;
    }
    // Footlights swell with the encore and fade for the interval.
    footlightMaterial.emissiveIntensity += (2.4 * (show?.phase === 'INTERMISSION' ? 0.35 : 1 + pulse * 0.6) - footlightMaterial.emissiveIntensity) * k;
    const b = beam.current;
    if (b) {
      tmp.dir.copy(aim.position).sub(FOLLOW_FROM);
      const length = tmp.dir.length();
      const radius = Math.tan((f?.angle ?? cue.angle) * 0.6) * length;
      b.position.copy(FOLLOW_FROM).addScaledVector(tmp.dir, 0.5);
      b.quaternion.setFromUnitVectors(tmp.up, tmp.dir.normalize());
      b.scale.set(radius, length, radius);
      shaft.uniforms.uColor.value.lerp(tmp.c.set(cue.follow), k);
      shaft.uniforms.uOpacity.value += (cue.beam * (1 + pulse * 0.6) - shaft.uniforms.uOpacity.value) * k;
    }
  });
  return (
    <group>
      <primitive object={aim} position={[0.6, 0.9, 0]} />
      <primitive object={washAim} position={[0, 0.9, -0.4]} />
      <spotLight ref={follow} position={FOLLOW_FROM.toArray()} target={aim} color="#ffbe6b" intensity={42} angle={0.68} penumbra={0.65} decay={1.7} />
      <spotLight ref={wash} position={[2.9, 4.9, 2.6]} target={washAim} color={CRIMSON} intensity={30} angle={0.8} penumbra={0.85} decay={1.7} />
      {/* The follow-spot's visible beam, re-aimed every frame. */}
      <mesh ref={beam} geometry={coneGeometry} material={shaft} />
      <mesh geometry={UNIT_CYLINDER} material={MAT.lacquer} position={FOLLOW_FROM.toArray()} scale={[0.17, 0.26, 0.17]} />
      <mesh geometry={UNIT_CYLINDER} material={MAT.lacquer} position={[2.9, 4.9, 1.4]} scale={[0.15, 0.22, 0.15]} />
      <mesh geometry={UNIT_CYLINDER} material={MAT.lacquer} position={[-2.9, 4.9, 1.4]} scale={[0.15, 0.22, 0.15]} />
    </group>
  );
}

const PHASE_STATUS: Record<StageShowStateEvent['phase'], (show: StageShowStateEvent) => string> = {
  OPENING: () => 'Opening set',
  SOLO: (show) => `${show.soloInstrument === 'sax' ? 'Saxophone' : show.soloInstrument === 'bass' ? 'Double bass' : 'Piano'} solo`,
  ENCORE: () => 'Encore!',
  INTERMISSION: () => 'Intermission · back shortly',
};

/** The gilt marquee over the stage, repainted whenever the song or the moment changes. */
function ShowMarquee({ accent }: { accent: string }) {
  const show = useCasinoStore((s) => s.stageShow);
  const muted = useUiStore((s) => s.soundMuted || s.musicMuted);
  const title = show?.title ?? 'Velvet Noir Quartet';
  const artist = show ? `${show.artist} · ${show.genre}` : 'The House Band';
  const tips = show && show.totalTips > 0 ? ` · Tips ${show.totalTips.toLocaleString('en-US')}` : '';
  const status = muted ? 'music off' : show ? `${PHASE_STATUS[show.phase](show)}${tips}` : 'now playing';
  const map = useMemo(() => showMarqueeTexture(title, artist, status, accent), [title, artist, status, accent]);
  useEffect(() => () => map.dispose(), [map]);
  const frame = gold(accent);
  return (
    <group name="stage:marquee" position={[0, 3.62, 0.4]}>
      <mesh geometry={UNIT_BOX} material={frame} scale={[3.24, 0.98, 0.05]} position={[0, 0, -0.03]} />
      <mesh geometry={UNIT_PLANE} scale={[3.12, 0.91, 1]}>
        {/* A touch past 1.0 so the gilt title blooms without blurring the words. */}
        <meshBasicMaterial map={map} color={[1.08, 1.08, 1.08]} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Rose petals for each tip and gold sparkles for each round of applause. */
function Celebrations() {
  const burst = useRef<BurstHandle>(null);
  const seen = useRef(new Set(casinoStore.getState().recentStageEffects.map((e) => e.id)));
  useFrame(() => {
    const effects = casinoStore.getState().recentStageEffects;
    for (const effect of effects) {
      if (seen.current.has(effect.id)) continue;
      seen.current.add(effect.id);
      if (effect.kind === 'tip') {
        burst.current?.fire('petals', [CRIMSON, '#9c0f2b', '#ff5a6e'], 50 + Math.min(70, Math.round((effect.amount ?? 0) / 50)));
        burst.current?.fire('sparkle', [GOLD], 24);
      } else {
        burst.current?.fire('sparkle', [GOLD, '#fff3c4'], 60);
      }
    }
    if (seen.current.size > 200) seen.current = new Set(effects.map((e) => e.id));
  });
  return <Burst handle={burst} position={[0.4, STAGE.height + 1.6, 0.6]} spread={2.2} capacity={240} size={0.07} />;
}

export function JazzStage({ mood }: { mood: RoomMood }) {
  const trim = gold(mood.accent);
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
      <Instances geometry={UNIT_SPHERE} material={footlightMaterial} items={FOOTLIGHTS} />

      {/* Velvet backdrop, swags and the gold sunburst. */}
      <Instances geometry={UNIT_CYLINDER} material={TINTED.matte} items={CURTAIN} />
      <Instances geometry={UNIT_SPHERE} material={TINTED.matte} items={SWAGS} />
      <mesh geometry={UNIT_BOX} material={trim} position={[0, 4.46, -STAGE.depth / 2 + 0.14]} scale={[STAGE.width, 0.08, 0.06]} />
      <Instances geometry={UNIT_BOX} material={trim} items={SUNBURST} />
      <mesh geometry={SUN_ARC} material={trim} position={[0, 1.65, -STAGE.depth / 2 + 0.11]} />

      <group position={[-1.9, STAGE.height, 0.2]} rotation={[0, 0.5, 0]}>
        <GrandPiano accent={mood.accent} />
      </group>
      <Saxophonist brassAccent="#e0b04a" />
      <Bassist />

      {/* Singer and microphone. */}
      <group position={[1.6, STAGE.height, 0.15]}>
        <group rotation={[0, Math.PI, 0]}>
          <NoirFigure preset="singer" seed="singer" phase={1.5} animate={singerAnimate} />
        </group>
        <mesh geometry={UNIT_CYLINDER} material={trim} position={[0, 0.72, 0.42]} scale={[0.016, 1.44, 0.016]} />
        <mesh geometry={UNIT_SPHERE} material={MAT.chrome} position={[0, 1.49, 0.42]} scale={0.065} />
        <mesh geometry={UNIT_CYLINDER} material={MAT.lacquer} position={[0, 0.02, 0.42]} scale={[0.21, 0.04, 0.21]} />
      </group>

      <StageLights />
      <DustMotes />
      <Celebrations />
      <ShowMarquee accent={mood.accent} />
      <mesh geometry={UNIT_BOX} material={glow(mood.neon, 1.6)} position={[0, STAGE.height + 0.01, STAGE.depth / 2 - 0.02]} scale={[STAGE.width - 0.2, 0.012, 0.02]} />
    </group>
  );
}
