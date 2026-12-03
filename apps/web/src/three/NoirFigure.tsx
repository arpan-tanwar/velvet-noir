'use client';

/**
 * The people of Velvet Noir: croupiers, the barkeep, the band, the House Regulars
 * and every guest. Each is a rigged Quaternius model (see `characterModels.ts`)
 * dressed in its look, one skinned draw call with hats, jewellery and props hung
 * from head and hand sockets. Until a model loads, or where none can (SSR, unit
 * tests), the procedural twelve-bone figure stands in, driven by the same rig.
 */
import type { EquippedCosmetics } from '@velvet-noir/shared-events';
import { createPortal, useFrame } from '@react-three/fiber';
import { Component, ReactNode, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import * as THREE from 'three';
import { cosmeticStyle, heldProp } from '../lib/cosmetics';
import { useUiStore } from '../store/uiStore';
import { BONE, BONE_COUNT, FIGURE_DIMS, figureGeometry, Look, MORPH, SKIN_TONES } from './characterGeometry';
import {
  type CharacterTemplate,
  createCharacterInstance,
  createProxyRig,
  type FigureRig,
  hatPiecesFor,
  modelKindForLook,
  poseCharacter,
  useCharacterTemplate,
} from './characterModels';

export { FIGURE_DIMS } from './characterGeometry';

const GOLD = '#d4af37';
const CRIMSON = '#a3182a';

// ---------------------------------------------------------------------------
// Wardrobe
// ---------------------------------------------------------------------------

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const hashSeed = (text: string) => hash(text);

/** A small seeded generator, so a guest looks the same on every screen. */
function seeded(seed: string) {
  let s = hash(seed) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EYES = ['#3a2416', '#55421f', '#3f5262', '#24160e', '#2f3a2a'];
const DARK_HAIR = ['#120c09', '#22150d', '#3a2414', '#191312'];

const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

function gent(rand: () => number, over: Partial<Look>): Look {
  const skin = SKIN_TONES[Math.floor(rand() * SKIN_TONES.length)];
  return {
    female: false,
    outfit: 'suit',
    skin,
    hair: DARK_HAIR[Math.floor(rand() * DARK_HAIR.length)],
    hairStyle: rand() < 0.5 ? 'slick' : 'part',
    hat: 'none',
    hatColor: '#141418',
    coat: '#2a2c34',
    coatRoughness: 0.74,
    coatMetalness: 0.08,
    lapel: '#1a1b21',
    shirt: '#ece6da',
    trousers: '#121318',
    accent: GOLD,
    neckwear: 'tie',
    cuff: '#ece6da',
    lips: mix(skin, '#7a3a34', 0.3),
    eyes: EYES[Math.floor(rand() * EYES.length)],
    mustache: rand() < 0.25,
    stubble: false,
    gloves: null,
    garter: null,
    watch: null,
    ring: null,
    build: 0.96 + rand() * 0.08,
    ...over,
  };
}

function lady(rand: () => number, over: Partial<Look>): Look {
  const skin = SKIN_TONES[Math.floor(rand() * SKIN_TONES.length)];
  return {
    female: true,
    outfit: 'dress',
    skin,
    hair: DARK_HAIR[Math.floor(rand() * DARK_HAIR.length)],
    hairStyle: 'bob',
    hat: 'none',
    hatColor: '#7c1713',
    coat: '#141217',
    coatRoughness: 0.42,
    coatMetalness: 0.18,
    lapel: '#141217',
    shirt: '#ece6da',
    trousers: '#121318',
    accent: '#f3efe6',
    neckwear: 'pearls',
    cuff: '#ece6da',
    lips: '#8e1626',
    eyes: EYES[Math.floor(rand() * EYES.length)],
    mustache: false,
    stubble: false,
    gloves: null,
    garter: null,
    watch: null,
    ring: null,
    build: 1,
    ...over,
  };
}

/** The House Regulars: a rotating cast of evening wear. */
const REGULARS: Array<(r: () => number) => Look> = [
  (r) => gent(r, { outfit: 'tuxedo', coat: '#111116', lapel: '#26262e', neckwear: 'bow', accent: '#0c0c0f', hairStyle: 'slick', coatRoughness: 0.55, coatMetalness: 0.2 }),
  (r) => gent(r, { coat: '#3a3d45', hat: 'fedora', hatColor: '#1d1d22', hairStyle: 'crop', accent: '#8e1420', lapel: '#2c2e35' }),
  (r) => lady(r, { coat: '#0f4a3a', hair: r() < 0.6 ? '#dcc796' : '#6a2a14', hairStyle: 'bob', neckwear: 'pearls' }),
  (r) => lady(r, { coat: '#111114', hairStyle: 'updo', neckwear: 'choker', accent: '#b0102a', lips: '#9c1022' }),
  (r) => gent(r, { outfit: 'dinner', coat: '#e6dcc6', lapel: '#e6dcc6', neckwear: 'bow', accent: '#0d0d10', mustache: true, coatRoughness: 0.7 }),
  (r) => gent(r, { outfit: 'dinner', coat: '#4a0f1c', lapel: '#0d0d10', neckwear: 'bow', accent: '#0d0d10', hairStyle: 'silver', hair: '#a9a59d', mustache: r() < 0.6, coatRoughness: 0.9 }),
  (r) => lady(r, { coat: '#b38c55', coatMetalness: 0.35, coatRoughness: 0.35, hair: '#6a2a14', hairStyle: 'waves', neckwear: 'none' }),
  (r) => gent(r, { coat: '#6f5236', lapel: '#5e452d', hat: 'fedora', hatColor: '#30241a', hairStyle: 'crop', accent: '#1c2a63' }),
];

/** One look per preset, its face and hair seeded by who wears it. */
export function resolveLook(preset: string, bot: boolean, seed: string, cosmetics?: EquippedCosmetics): Look {
  const r = seeded(`${preset}:${seed}`);
  let look: Look;
  switch (bot ? 'regular' : preset) {
    case 'inspector':
      look = gent(r, { coat: '#3a3c46', hat: 'fedora', hatColor: '#14151b', hairStyle: 'crop', accent: GOLD, lapel: '#2b2d35' });
      break;
    case 'widow':
      look = lady(r, { coat: '#4a1020', hat: 'pillbox', hatColor: '#7c1713', hair: '#1a0f0b', hairStyle: 'bob', accent: '#f3efe6' });
      break;
    case 'broker':
      look = gent(r, { coat: '#18283f', lapel: '#121e30', hat: 'fedora', hatColor: '#b0914a', hairStyle: 'crop', accent: '#8e1420' });
      break;
    case 'drifter':
      look = gent(r, { coat: '#4a3a28', lapel: '#3b2e20', hat: 'cap', hatColor: '#2a2118', hairStyle: 'crop', accent: '#6b1a1a', stubble: true, mustache: false });
      break;
    case 'collector':
      // The opening story's loan shark: charcoal pinstripe, black fedora, a blood-red tie.
      look = gent(r, { coat: '#1c1d23', lapel: '#111217', hat: 'fedora', hatColor: '#0b0b0e', hairStyle: 'crop', accent: '#8e1420', neckwear: 'tie', mustache: true, build: 1.06 });
      break;
    case 'enforcer':
      look = gent(r, { coat: '#15161b', lapel: '#0e0f13', hat: 'fedora', hatColor: '#16161a', hairStyle: 'crop', accent: '#2a2a30', neckwear: 'tie', stubble: true, build: 1.1 });
      break;
    case 'dealer':
      look =
        r() < 0.4
          ? lady(r, { outfit: 'vest', coat: '#121216', lapel: '#5a0f18', shirt: '#efe9dd', neckwear: 'bow', accent: CRIMSON, hairStyle: 'updo' })
          : gent(r, { outfit: 'vest', coat: '#121216', lapel: '#5a0f18', neckwear: 'bow', accent: CRIMSON, hairStyle: 'slick', mustache: r() < 0.3 });
      break;
    case 'bartender':
      look = gent(r, { outfit: 'vest', coat: '#3b0d14', lapel: '#1a0a0c', neckwear: 'bow', accent: '#0c0c0f', hairStyle: 'part', mustache: true });
      break;
    case 'pianist':
      look = gent(r, { outfit: 'dinner', coat: '#e9e1cf', lapel: '#e9e1cf', neckwear: 'bow', accent: '#0c0c0f', hairStyle: 'slick', hair: '#120c09' });
      break;
    case 'bassist':
      look = gent(r, { outfit: 'vest', coat: '#26272d', lapel: '#3a0d14', neckwear: 'tie', accent: '#6b1a1a', hat: 'fedora', hatColor: '#1c1c20', hairStyle: 'crop', stubble: true });
      break;
    case 'saxophonist':
      look = gent(r, { coat: '#1b1d26', lapel: '#101118', neckwear: 'tie', accent: GOLD, hat: 'fedora', hatColor: '#0f0f12', hairStyle: 'crop' });
      break;
    case 'singer':
      look = lady(r, {
        outfit: 'gown',
        coat: '#8e1020',
        coatRoughness: 0.3,
        coatMetalness: 0.28,
        hair: '#5a2412',
        hairStyle: 'waves',
        gloves: '#0b0b0e',
        neckwear: 'choker',
        accent: '#e8d9a0',
        lips: '#a3101e',
      });
      break;
    default:
      look = REGULARS[Math.floor(r() * REGULARS.length)](r);
  }
  if (!cosmetics) return look;
  const suit = cosmeticStyle(cosmetics.suit);
  if (suit) {
    look = { ...look, coat: suit.primary, coatRoughness: suit.roughness, coatMetalness: suit.metalness };
    if (!look.female) {
      look.lapel = cosmetics.suit === 'onyx-tuxedo' ? '#2a2a33' : suit.accent;
      if (cosmetics.suit === 'onyx-tuxedo' || cosmetics.suit === 'midnight-velvet-dinner-jacket') {
        look.outfit = cosmetics.suit === 'onyx-tuxedo' ? 'tuxedo' : 'dinner';
        look.neckwear = 'bow';
        look.accent = '#0c0c0f';
      } else if (look.outfit === 'vest' || look.outfit === 'dinner' || look.outfit === 'tuxedo') {
        look.outfit = 'suit';
      }
    } else if (look.outfit === 'vest') {
      look.outfit = 'dress';
    }
  }
  const cuff = cosmeticStyle(cosmetics.cuffs);
  if (cuff) look = { ...look, cuff: cuff.primary };
  const watch = cosmeticStyle(cosmetics.watch);
  if (watch) look = { ...look, watch: { strap: watch.primary, face: watch.accent } };
  const ring = cosmeticStyle(cosmetics.ring);
  if (ring) look = { ...look, ring: { band: ring.primary, stone: ring.accent } };
  return look;
}

// ---------------------------------------------------------------------------
// Material
// ---------------------------------------------------------------------------

const surfaceMaterials = new Map<boolean, THREE.MeshStandardMaterial>();

/**
 * Vertex colour with per-vertex roughness, metalness and warmth, plus a soft rim
 * of light so silhouettes read against the dark room.
 */
function figureSurface(dimmed: boolean): THREE.MeshStandardMaterial {
  let material = surfaceMaterials.get(dimmed);
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 1,
      transparent: dimmed,
      opacity: dimmed ? 0.35 : 1,
    });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 surface;\nvarying vec3 vSurface;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = surface;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSurface;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;')
        .replace(
          '#include <emissivemap_fragment>',
          [
            '#include <emissivemap_fragment>',
            'float vnRim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);',
            'totalEmissiveRadiance += diffuseColor.rgb * vSurface.z + vec3(1.0, 0.82, 0.6) * vnRim * 0.07;',
          ].join('\n')
        );
    };
    material.customProgramCacheKey = () => 'noir-figure-surface';
    surfaceMaterials.set(dimmed, material);
  }
  return material;
}

// ---------------------------------------------------------------------------
// Rig
// ---------------------------------------------------------------------------

export type { ArmJoints, FigureRig, LegJoints } from './characterModels';

/** A win or a loss to react to; `at` is in performance.now() seconds. */
export interface FigureReaction {
  kind: 'win' | 'lose';
  at: number;
}

/**
 * Called every frame after the rest pose is applied, so poses never drift.
 * Positive `x` on a shoulder or hip swings the limb forward (toward -z).
 */
export type FigureAnimator = (rig: FigureRig, time: number, dt: number) => void;

const emptyRig = (): FigureRig => ({
  body: null,
  head: null,
  arms: [
    { shoulder: null, elbow: null, hand: null },
    { shoulder: null, elbow: null, hand: null },
  ],
  legs: [
    { hip: null, knee: null },
    { hip: null, knee: null },
  ],
  seated: false,
  smile: 0,
  blink: 0,
  open: 0,
});

const env = (t: number, len: number, fade = 0.45) =>
  t <= 0 || t >= len ? 0 : smoothstep(Math.min(t / fade, (len - t) / fade, 1));
const smoothstep = (x: number) => x * x * (3 - 2 * x);
const mixInto = (o: THREE.Object3D | null, x: number, y: number, z: number, k: number) => {
  if (!o || k <= 0) return;
  o.rotation.x += (x - o.rotation.x) * k;
  o.rotation.y += (y - o.rotation.y) * k;
  o.rotation.z += (z - o.rotation.z) * k;
};
const slotHash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Life at the table between hands: every few seconds a seated guest glances at a
 * neighbour, leans back, riffles a chip, rests a chin on a hand or leans in to
 * study the felt.
 */
function seatedIdle(rig: FigureRig, time: number, phase: number) {
  const SLOT = 7.5;
  const t = time + phase * 5.3;
  const slot = Math.floor(t / SLOT);
  const local = t - slot * SLOT;
  const pick = Math.floor(slotHash(slot + phase * 17) * 6);
  const len = 3.6 + slotHash(slot * 3 + phase) * 1.6;
  const k = env(local - 0.6, len, 0.7);
  if (k <= 0) return;
  const side = slotHash(slot * 7 + phase) < 0.5 ? -1 : 1;
  const [L, R] = rig.arms;
  switch (pick) {
    case 1: // Glance at the neighbour.
      mixInto(rig.head, 0.02, side * 0.75, side * -0.06, k);
      if (rig.body) rig.body.rotation.y += side * 0.14 * k;
      break;
    case 2: // Lean back and ease the shoulders.
      if (rig.body) rig.body.rotation.x += 0.14 * k;
      mixInto(rig.head, 0.12, rig.head?.rotation.y ?? 0, 0, k);
      for (const [i, arm] of [L, R].entries()) {
        mixInto(arm.shoulder, 0.35, 0, (i ? 1 : -1) * 0.14, k);
        mixInto(arm.elbow, 1.0, 0, 0, k);
      }
      break;
    case 3: { // Riffle a chip between the fingers.
      const arm = side < 0 ? L : R;
      mixInto(arm.shoulder, 0.75, 0, side * 0.05, k);
      mixInto(arm.elbow, 1.15, 0, 0, k);
      if (arm.hand) arm.hand.rotation.z += Math.sin(time * 14) * 0.35 * k;
      mixInto(rig.head, -0.18, side * 0.2, 0, k);
      break;
    }
    case 4: { // Chin on the hand, thinking it over.
      const arm = side < 0 ? L : R;
      mixInto(arm.shoulder, 0.62, side * 0.1, -side * 0.32, k);
      mixInto(arm.elbow, 2.35, 0, 0, k);
      mixInto(arm.hand, -0.2, side * 0.5, 0, k);
      mixInto(rig.head, -0.05, -side * 0.12, side * 0.1, k);
      if (rig.body) rig.body.rotation.x -= 0.08 * k;
      break;
    }
    case 5: // Lean in over the felt.
      if (rig.body) rig.body.rotation.x -= 0.13 * k;
      mixInto(rig.head, -0.22, Math.sin(time * 0.9) * 0.25, 0, k);
      break;
    default:
      break;
  }
}

/** Fists in the air for a win; a slump, a shake of the head and a hand to the brow for a loss. */
function react(rig: FigureRig, reaction: FigureReaction, time: number) {
  const since = performance.now() / 1000 - reaction.at;
  if (reaction.kind === 'win') {
    const k = env(since, 2.8, 0.3);
    if (k <= 0) return;
    const pump = Math.sin(since * 10) * 0.22 * Math.max(0, 1 - since / 2.4);
    rig.arms.forEach((arm, i) => {
      const side = i ? 1 : -1;
      mixInto(arm.shoulder, 2.55 + pump, 0, side * 0.42, k);
      mixInto(arm.elbow, 0.55 - pump, 0, 0, k);
      mixInto(arm.hand, 0.2, side * 0.3, 0, k);
    });
    mixInto(rig.head, 0.22, Math.sin(since * 3) * 0.15, 0, k);
    if (rig.body) {
      rig.body.rotation.x += 0.1 * k;
      rig.body.position.y += Math.abs(Math.sin(since * 10)) * 0.012 * k * (rig.seated ? 1 : 2);
    }
    rig.smile = Math.max(rig.smile, k);
    return;
  }
  const k = env(since, 2.6, 0.4);
  if (k <= 0) return;
  const shake = Math.sin(since * 8) * 0.28 * Math.max(0, 1 - since / 1.3);
  mixInto(rig.head, -0.32, shake, 0.05, k);
  if (rig.body) rig.body.rotation.x -= 0.12 * k;
  const R = rig.arms[1];
  mixInto(R.shoulder, 1.75, 0.1, -0.42, k);
  mixInto(R.elbow, 2.15, 0, 0, k);
  mixInto(R.hand, -0.3, -0.4, 0, k);
  rig.smile = 0;
  rig.blink = Math.max(rig.blink, 0.35 * k);
  void time;
}

/** A natural blink every three to six seconds, now and then a double. */
function blinkAt(time: number, phase: number): number {
  const PERIOD = 4.3 + (phase % 3) * 0.7;
  const t = time + phase * 1.91;
  const cycle = Math.floor(t / PERIOD);
  const local = t - cycle * PERIOD - slotHash(cycle + phase) * 1.4;
  const one = (x: number) => (x > 0 && x < 0.16 ? Math.sin((x / 0.16) * Math.PI) : 0);
  return Math.max(one(local), slotHash(cycle * 5 + phase) < 0.25 ? one(local - 0.28) : 0);
}

/**
 * The rest pose and its idle: breathing, a slow shift of weight from hip to hip,
 * a wandering glance, and seated forearms resting on the rail.
 */
function restPose(rig: FigureRig, seated: boolean, reach: number, time: number, phase: number, female: boolean) {
  const t = time + phase * 3.7;
  const breathe = Math.sin(t * 1.35);
  const shift = Math.sin(t * 0.31) * 0.8 + Math.sin(t * 0.17) * 0.2;
  if (rig.body) {
    rig.body.position.set(
      seated ? 0 : shift * 0.012,
      (seated ? FIGURE_DIMS.hipSeat : FIGURE_DIMS.hipStand) + breathe * 0.004 - (seated ? 0 : Math.abs(shift) * 0.004),
      0
    );
    rig.body.rotation.set(seated ? -0.05 : 0, Math.sin(t * 0.13) * 0.03, seated ? 0 : -shift * 0.025);
  }
  // A glance about the room every few seconds, eased so it never snaps.
  const glance = Math.sin(t * 0.21) * Math.sin(t * 0.077 + 1.3);
  rig.head?.rotation.set(
    (seated ? 0.06 : 0.02) + Math.sin(t * 0.37) * 0.035 + breathe * 0.008,
    glance * 0.42,
    Math.sin(t * 0.19) * 0.03
  );
  rig.legs.forEach((leg, i) => {
    const side = i === 0 ? -1 : 1;
    if (seated) {
      leg.hip?.rotation.set(Math.PI / 2 - 0.05, side * (female ? 0.03 : 0.09), 0);
      leg.knee?.rotation.set(-Math.PI / 2 + (female ? 0.22 : 0.12), 0, 0);
    } else {
      // The leg taking the weight stays straight; the other eases at the knee.
      const relaxed = Math.max(0, shift * side);
      leg.hip?.rotation.set(relaxed * 0.06, side * 0.04, shift * 0.025 + side * (female ? 0.0 : 0.02));
      leg.knee?.rotation.set(-relaxed * 0.12, 0, 0);
    }
  });
  rig.arms.forEach((arm, i) => {
    const side = i === 0 ? -1 : 1;
    if (seated) {
      // Forearms resting on the padded rail in front, palms down.
      arm.shoulder?.rotation.set(0.25 + 0.55 * reach, side * -0.12 * reach, side * 0.12);
      arm.elbow?.rotation.set(0.35 + 0.5 * reach, 0, 0);
      arm.hand?.rotation.set(0.1, side * (0.5 + 0.75 * reach), 0);
    } else {
      arm.shoulder?.rotation.set(0.06 + breathe * 0.012 + Math.sin(t * 0.5 + i) * 0.015, 0, side * (female ? 0.13 : 0.1) + breathe * side * 0.006);
      arm.elbow?.rotation.set(0.22 + Math.sin(t * 0.43 + i * 2) * 0.03, 0, 0);
      arm.hand?.rotation.set(0.12, side * 0.45, 0);
    }
  });
}

const BIND = new THREE.Matrix4();
const LOD_POINT = new THREE.Vector3();
const BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.3);
const ROOT_POINT = new THREE.Vector3();
/**
 * Another guest standing or sitting this close to my eyes is not drawn: a head
 * or hat that near would fill the whole view (two players framing one seat).
 */
export const CAMERA_CLEARANCE = 0.72;

/** A cigar or an ivory holder between the fingers. */
const PROP_GEOMETRY = (() => {
  const g = new THREE.CylinderGeometry(1, 1, 1, 10);
  g.rotateX(Math.PI / 2);
  return g;
})();
const PROP_TIP = new THREE.SphereGeometry(1, 8, 6);
const propMaterials = new Map<string, THREE.MeshStandardMaterial>();
const propMaterial = (color: string, emissive?: string) => {
  const key = `${color}:${emissive}`;
  let m = propMaterials.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.6,
      metalness: 0.05,
      emissive: emissive ?? '#000000',
      emissiveIntensity: emissive ? 2 : 0,
    });
    propMaterials.set(key, m);
  }
  return m;
};

function HandProp({ prop }: { prop: 'havana-cigar' | 'ivory-cigarette-holder' }) {
  const cigar = prop === 'havana-cigar';
  const length = cigar ? 0.12 : 0.15;
  const radius = cigar ? 0.009 : 0.0045;
  return (
    <group name="cosmetic:prop" position={[0, -0.1, -0.03]} rotation={[0.3, 0, 0]}>
      <mesh geometry={PROP_GEOMETRY} material={propMaterial(cigar ? '#6b4226' : '#ece2c6')} scale={[radius, radius, length]} position={[0, 0, -length / 2 + 0.02]} />
      <mesh geometry={PROP_TIP} material={propMaterial('#ff5a1f', '#ff4500')} scale={radius * 0.95} position={[0, 0, -length + 0.02]} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Shared per-frame life: rest pose, idles, the animator, reactions
// ---------------------------------------------------------------------------

interface Performance {
  seated: boolean;
  reach: number;
  phase: number;
  female: boolean;
  detail: number;
  ease: number;
  animate: FigureAnimator | undefined;
  reaction: FigureReaction | null | undefined;
}

/** Poses the rig for this frame: rest, idle, the caller's animator, then any reaction. */
function perform(rig: FigureRig, p: Performance, t: number, dt: number) {
  rig.seated = p.seated;
  restPose(rig, p.seated, p.reach, t, p.phase, p.female);
  rig.smile = p.ease;
  rig.blink = 0;
  rig.open = 0;
  if (p.seated && !p.animate && p.detail > 0) seatedIdle(rig, t, p.phase);
  p.animate?.(rig, t, Math.min(dt, 0.1));
  if (p.reaction) react(rig, p.reaction, t);
}

/** Another guest this close to my eyes is not drawn (two players framing one seat). */
function clearOfCamera(group: THREE.Object3D | null, camera: THREE.Camera) {
  if (!group) return;
  group.getWorldPosition(ROOT_POINT);
  const near =
    Math.hypot(ROOT_POINT.x - camera.position.x, ROOT_POINT.z - camera.position.z) < CAMERA_CLEARANCE &&
    camera.position.y < ROOT_POINT.y + 2.4;
  if (group.visible === near) group.visible = !near;
}

interface FigureProps {
  preset: string;
  bot?: boolean;
  seated?: boolean;
  dimmed?: boolean;
  phase?: number;
  /** How far seated arms reach onto the table, 0..1. */
  reach?: number;
  /** Who this is: the same seed always gives the same face. */
  seed?: string;
  /** Wardrobe pieces worn. */
  cosmetics?: EquippedCosmetics;
  animate?: FigureAnimator;
  /** The latest win or loss, played as a short reaction. */
  reaction?: FigureReaction | null;
  /** Props carried in each hand: a shaker, a bow, a glass. */
  leftHand?: ReactNode;
  rightHand?: ReactNode;
}

interface ResolvedProps extends FigureProps {
  look: Look;
  detail: number;
}

function useFigureLife(props: ResolvedProps) {
  const animator = useRef(props.animate);
  animator.current = props.animate;
  const reacting = useRef(props.reaction);
  reacting.current = props.reaction;
  // A resting expression of its own: some guests wear a faint smile.
  const ease = useMemo(() => (props.seed ? (hashSeed(props.seed) % 100) / 100 : 0.3) * 0.35, [props.seed]);
  return (rig: FigureRig, t: number, dt: number) =>
    perform(
      rig,
      {
        seated: Boolean(props.seated),
        reach: props.reach ?? 1,
        phase: props.phase ?? 0,
        female: props.look.female,
        detail: props.detail,
        ease,
        animate: animator.current,
        reaction: reacting.current,
      },
      t,
      dt
    );
}

function autoPropFor(props: FigureProps): ReactNode {
  const prop = props.cosmetics ? heldProp(props.cosmetics) : null;
  return !props.rightHand && (prop === 'havana-cigar' || prop === 'ivory-cigarette-holder') ? <HandProp prop={prop} /> : null;
}

// ---------------------------------------------------------------------------
// The procedural figure (also the fallback while a model loads, and in tests)
// ---------------------------------------------------------------------------

function ProceduralFigure(props: ResolvedProps) {
  const { look, detail, seated = false, dimmed = false, phase = 0, cosmetics, leftHand, rightHand } = props;
  const figure = figureGeometry(look, seated, detail);
  // Far across the room a lighter cut of the same figure is drawn.
  const distant = figureGeometry(look, seated, 0);
  const lod = useRef({ far: false });
  const rig = useMemo(emptyRig, []);
  const bones = useRef<Array<THREE.Bone | null>>(Array(BONE_COUNT).fill(null));
  const mesh = useRef<THREE.SkinnedMesh>(null);
  const root = useRef<THREE.Group>(null);
  const setters = useMemo(
    () =>
      Array.from({ length: BONE_COUNT }, (_, i) => (b: THREE.Bone | null) => {
        bones.current[i] = b;
        if (i === BONE.body) rig.body = b;
        else if (i === BONE.head) rig.head = b;
        else if (i === BONE.hipL) rig.legs[0].hip = b;
        else if (i === BONE.kneeL) rig.legs[0].knee = b;
        else if (i === BONE.hipR) rig.legs[1].hip = b;
        else if (i === BONE.kneeR) rig.legs[1].knee = b;
        else if (i === BONE.shoulderL) rig.arms[0].shoulder = b;
        else if (i === BONE.elbowL) rig.arms[0].elbow = b;
        else if (i === BONE.handL) rig.arms[0].hand = b;
        else if (i === BONE.shoulderR) rig.arms[1].shoulder = b;
        else if (i === BONE.elbowR) rig.arms[1].elbow = b;
        else if (i === BONE.handR) rig.arms[1].hand = b;
      }),
    [rig]
  );
  const live = useFigureLife(props);

  useLayoutEffect(() => {
    const m = mesh.current;
    const list = bones.current;
    if (!m || list.some((b) => !b)) return;
    const skeleton = new THREE.Skeleton(
      list as THREE.Bone[],
      figure.inverses.map((inv) => inv.clone())
    );
    m.bind(skeleton, BIND);
    m.updateMorphTargets();
    m.boundingSphere = BOUNDS.clone();
    return () => skeleton.dispose();
  }, [figure]);

  useFrame(({ clock, camera }, dt) => {
    const t = clock.elapsedTime;
    const m = mesh.current;
    clearOfCamera(root.current, camera);
    if (m && detail > 0) {
      const d = m.getWorldPosition(LOD_POINT).distanceTo(camera.position);
      const far = lod.current.far ? d > 6.2 : d > 7.2;
      if (far !== lod.current.far || m.geometry !== (far ? distant.geometry : figure.geometry)) {
        lod.current.far = far;
        m.geometry = far ? distant.geometry : figure.geometry;
      }
    }
    live(rig, t, dt);
    const influences = m?.morphTargetInfluences;
    if (influences && influences.length >= 3) {
      influences[MORPH.blink] = Math.min(1, Math.max(rig.blink, blinkAt(t, phase)));
      influences[MORPH.smile] = Math.min(1, Math.max(0, rig.smile));
      influences[MORPH.open] = Math.min(1, Math.max(0, rig.open));
    }
  });

  const autoProp = autoPropFor(props);
  const o = figure.offsets;
  const at = (i: number) => [o[i].x, o[i].y, o[i].z] as const;
  const suitWorn = Boolean(cosmeticStyle(cosmetics?.suit));

  return (
    <group name="figure" ref={root}>
      <bone ref={setters[BONE.body]} position={at(BONE.body)}>
        <bone ref={setters[BONE.hipL]} position={at(BONE.hipL)}>
          <bone ref={setters[BONE.kneeL]} position={at(BONE.kneeL)} />
        </bone>
        <bone ref={setters[BONE.hipR]} position={at(BONE.hipR)}>
          <bone ref={setters[BONE.kneeR]} position={at(BONE.kneeR)} />
        </bone>
        <bone ref={setters[BONE.shoulderL]} position={at(BONE.shoulderL)}>
          <bone ref={setters[BONE.elbowL]} position={at(BONE.elbowL)}>
            <bone ref={setters[BONE.handL]} position={at(BONE.handL)}>
              {leftHand}
            </bone>
          </bone>
        </bone>
        <bone ref={setters[BONE.shoulderR]} position={at(BONE.shoulderR)}>
          <bone ref={setters[BONE.elbowR]} position={at(BONE.elbowR)}>
            <bone ref={setters[BONE.handR]} position={at(BONE.handR)}>
              {rightHand ?? autoProp}
            </bone>
          </bone>
        </bone>
        <bone ref={setters[BONE.head]} position={at(BONE.head)} />
      </bone>
      <skinnedMesh
        ref={mesh}
        name={suitWorn ? 'cosmetic:suit' : 'figure:body'}
        geometry={figure.geometry}
        material={figureSurface(dimmed)}
        castShadow={detail > 0}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// The rigged model figure
// ---------------------------------------------------------------------------

/** The model's hands are longer than the procedural ones: props sit this far further down. */
const MODEL_GRIP = 0.025;

const trimMaterials = new Map<string, THREE.MeshStandardMaterial>();
function trim(color: string, roughness: number, metalness: number, glow = 0) {
  const key = `${color}:${roughness}:${metalness}:${glow}`;
  let m = trimMaterials.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive: glow ? color : '#000000',
      emissiveIntensity: glow,
    });
    trimMaterials.set(key, m);
  }
  return m;
}

const WRIST_BAND = new THREE.TorusGeometry(1, 0.13, 6, 20).rotateX(Math.PI / 2);
const WATCH_FACE = new THREE.CylinderGeometry(1, 1, 0.3, 16).rotateZ(Math.PI / 2);
const GEM = new THREE.OctahedronGeometry(1, 0);

/** A hat from the look, sized to the model's head. */
function ModelHat({ look, scale, shadow }: { look: Look; scale: number; shadow: boolean }) {
  const pieces = hatPiecesFor(look.hat);
  if (!pieces.length) return null;
  const felt = look.hat === 'cap' ? 0.85 : look.hat === 'pillbox' ? 0.5 : 0.68;
  return (
    <group name="figure:hat" scale={scale}>
      {pieces.map((piece, i) => (
        <mesh
          key={i}
          geometry={piece.geometry}
          material={piece.paint === 'hat' ? trim(look.hatColor, felt, 0.06) : trim(look.accent, 0.3, 0.6)}
          position={piece.position}
          rotation={piece.rotation}
          scale={piece.scale}
          castShadow={shadow}
        />
      ))}
    </group>
  );
}

/**
 * Cuffs, a watch on the left wrist and a ring on the right hand, in the rig hand's
 * frame: wrist at the origin, fingers toward -y, palm to the body.
 */
function WristWear({ look, side, cuffs, female }: { look: Look; side: -1 | 1; cuffs: boolean; female: boolean }) {
  const r = female ? 0.03 : 0.036;
  return (
    <>
      {cuffs && (
        <group name="cosmetic:cuffs" position={[0, 0.03, 0]}>
          <mesh geometry={WRIST_BAND} material={trim(look.cuff, 0.4, 0.35)} scale={[r + 0.006, r + 0.006, r + 0.006]} />
          <mesh geometry={GEM} material={trim(look.accent, 0.2, 0.85)} position={[side * (r + 0.008), 0, 0]} scale={0.006} />
        </group>
      )}
      {side < 0 && look.watch && (
        <group name="cosmetic:watch" position={[0, 0.012, 0]}>
          <mesh geometry={WRIST_BAND} material={trim(look.watch.strap, 0.25, 0.8)} scale={[r + 0.002, r * 2.2, r + 0.002]} />
          <mesh geometry={WATCH_FACE} material={trim(look.watch.face, 0.15, 0.6, 0.08)} position={[side * (r + 0.003), 0, 0]} scale={[0.014, 0.014, 0.014]} />
        </group>
      )}
      {side > 0 && look.ring && (
        <group name="cosmetic:ring" position={[0, -0.12, 0.012]}>
          <mesh geometry={WRIST_BAND} material={trim(look.ring.band, 0.2, 0.9)} scale={[0.012, 0.03, 0.012]} />
          <mesh geometry={GEM} material={trim(look.ring.stone, 0.08, 0.3, 0.6)} position={[side * 0.014, 0, 0]} scale={0.006} />
        </group>
      )}
    </>
  );
}

function ModelFigure(props: ResolvedProps & { template: CharacterTemplate }) {
  const { template, look, detail, seated = false, dimmed = false, cosmetics, leftHand, rightHand, phase = 0 } = props;
  const lookKey = JSON.stringify(look);
  // Strict mode unmounts effects once: a disposed instance is rebuilt, never reused.
  const [generation, rebuild] = useReducer((n: number) => n + 1, 0);
  const instance = useMemo(
    () => createCharacterInstance(template, look, figureSurface(dimmed)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [template, lookKey, generation]
  );
  useEffect(() => {
    if (instance.disposed) {
      rebuild();
      return;
    }
    return () => instance.dispose();
  }, [instance]);
  const suitWorn = Boolean(cosmeticStyle(cosmetics?.suit));
  useLayoutEffect(() => {
    instance.mesh.material = figureSurface(dimmed);
    instance.mesh.castShadow = detail > 0;
    instance.mesh.name = suitWorn ? 'cosmetic:suit' : 'figure:body';
  }, [instance, dimmed, detail, suitWorn]);

  const rig = useMemo(createProxyRig, []);
  const root = useRef<THREE.Group>(null);
  const live = useFigureLife(props);

  useFrame(({ clock, camera }, dt) => {
    const t = clock.elapsedTime;
    clearOfCamera(root.current, camera);
    live(rig, t, dt);
    poseCharacter(instance, rig, seated);
    const influences = instance.mesh.morphTargetInfluences;
    if (influences && influences.length >= 3) {
      influences[MORPH.blink] = Math.min(1, Math.max(rig.blink, blinkAt(t, phase)));
      influences[MORPH.smile] = Math.min(1, Math.max(0, rig.smile));
      influences[MORPH.open] = Math.min(1, Math.max(0, rig.open));
    }
  });

  const autoProp = autoPropFor(props);
  const female = template.kind !== 'men_suit';
  const cuffs = Boolean(cosmeticStyle(cosmetics?.cuffs));
  return (
    <group name="figure" ref={root}>
      <primitive object={instance.object} />
      {createPortal(
        <>
          <group position={[0, -MODEL_GRIP, 0]}>{leftHand}</group>
          <WristWear look={look} side={-1} cuffs={cuffs} female={female} />
        </>,
        instance.sockets.handL
      )}
      {createPortal(
        <>
          <group position={[0, -MODEL_GRIP, 0]}>{rightHand ?? autoProp}</group>
          <WristWear look={look} side={1} cuffs={cuffs} female={female} />
        </>,
        instance.sockets.handR
      )}
      {createPortal(<ModelHat look={look} scale={template.hatScale} shadow={detail > 0} />, instance.sockets.head)}
    </group>
  );
}

/** Any failure building or drawing a model falls back to the procedural figure. */
class FigureBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('[velvet-noir] character model failed, drawing the procedural figure', error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * A noir person, about 1.75 tall, facing its local -z: a rigged Quaternius model
 * (suit, trouser suit or evening gown) dressed in the look's colours, or the
 * procedural figure until the model has loaded (and wherever it cannot, such as
 * SSR and unit tests). Seated figures bend at hip and knee and sit at stool
 * height. `animate` poses the joints each frame, and `seed` picks a face, skin
 * and hair that stay the same everywhere.
 */
export function NoirFigure(props: FigureProps) {
  const { preset, bot = false, seed, phase = 0, cosmetics } = props;
  const quality = useUiStore((s) => s.quality);
  const detail = quality === 'low' ? 0 : quality === 'ultra' ? 2 : 1;
  const wornKey = cosmetics ? JSON.stringify(cosmetics) : '';
  const look = useMemo(
    () => resolveLook(preset, bot, seed ?? `${preset}:${phase}`, cosmetics),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preset, bot, seed, phase, wornKey]
  );
  const template = useCharacterTemplate(modelKindForLook(look));
  const resolved: ResolvedProps = { ...props, look, detail };
  const fallback = <ProceduralFigure {...resolved} />;
  if (!template) return fallback;
  return (
    <FigureBoundary fallback={fallback}>
      <ModelFigure {...resolved} template={template} />
    </FigureBoundary>
  );
}
