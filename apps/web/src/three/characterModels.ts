/**
 * Rigged Quaternius (CC0) people for Velvet Noir: `men_suit`, `women_suit` and
 * `women_formal` from `public/models/characters/`.
 *
 * Every model is folded into one skinned mesh at load: each vertex keeps its
 * skin weights and gets a wardrobe "part" (coat, sleeve, shirt, skin, hair...),
 * so a look is painted as vertex colour and finish, one draw call per figure,
 * on the same rim-lit surface the procedural figures use. Looks never touch the
 * loaded file's own materials.
 *
 * Animation keeps the `FigureRig` contract: animators turn plain proxy joints
 * (body, head, shoulder/elbow/hand, hip/knee) whose zero pose is "standing, arms
 * at the sides, facing -z". `poseCharacter` retargets them onto the Quaternius
 * bones each frame. Quaternius bones carry non-identity rest rotations (armature
 * roll), so a joint is never set with `bone.rotation`; instead each bone's
 * orientation in character space is solved as `driver * aligned rest` and turned
 * into a local quaternion against its parent.
 */
import { useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FIGURE_DIMS, type HatStyle, type Look } from './characterGeometry';

// ---------------------------------------------------------------------------
// Rig contract (shared with the procedural figure)
// ---------------------------------------------------------------------------

export interface ArmJoints {
  shoulder: THREE.Object3D | null;
  elbow: THREE.Object3D | null;
  hand: THREE.Object3D | null;
}

export interface LegJoints {
  hip: THREE.Object3D | null;
  knee: THREE.Object3D | null;
}

/** Joints of one figure; arms and legs are [left (-x), right (+x)] as it faces -z. */
export interface FigureRig {
  body: THREE.Object3D | null;
  head: THREE.Object3D | null;
  arms: [ArmJoints, ArmJoints];
  legs: [LegJoints, LegJoints];
  seated: boolean;
  /** Shape keys, reset every frame: 0..1 smile, and extra eyelid closing. */
  smile: number;
  blink: number;
  /** 0..1 jaw open, for singing. */
  open: number;
}

// ---------------------------------------------------------------------------
// Anatomical arm posing
// ---------------------------------------------------------------------------

/**
 * One arm described the way an animator thinks about it, in radians, for either side.
 * Applied in anatomical order to the arm hanging straight down: first `turn` spins the
 * arm about its own long axis, then `spread` lifts it out to the side, then `raise`
 * swings the whole arm forward. That order is what keeps a bent elbow honest: with the
 * arm turned in, the elbow folds the forearm across the body (hand on hip, hand on
 * chest) instead of poking it forward, and no amount of twist ever lifts the arm sideways.
 *  - `raise`  shoulder flexion: + swings the arm forward and up, - back behind the hip.
 *  - `spread` shoulder abduction: + out to the side, - in across the coat.
 *  - `turn`   internal rotation about the upper arm: + folds a bent forearm in toward the belly.
 *  - `bend`   elbow flexion, never past straight (no hyperextension).
 *  - `wrist`  wrist flexion: + curls the palm toward the forearm.
 *  - `palm`   forearm roll: - turns the palm up toward the sky (supination), + turns it down.
 */
export interface ArmPose {
  raise: number;
  spread?: number;
  turn?: number;
  bend: number;
  wrist?: number;
  palm?: number;
}

/**
 * Comfortable human ranges for each control. Spread is capped well short of a T-pose
 * (pi/2) so no gesture ever reads as an arm stuck out sideways.
 */
export const ARM_LIMITS = {
  raise: [-0.6, 2.7],
  spread: [-0.35, 0.85],
  turn: [-0.6, 1.6],
  bend: [0.04, 2.45],
  wrist: [-0.8, 0.8],
  palm: [-1.2, 1.4],
} as const satisfies Record<keyof ArmPose, readonly [number, number]>;

const within = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));

/** An arm pose with every control held inside `ARM_LIMITS`. */
export function clampArmPose(pose: ArmPose): Required<ArmPose> {
  return {
    raise: within(pose.raise, ARM_LIMITS.raise),
    spread: within(pose.spread ?? 0, ARM_LIMITS.spread),
    turn: within(pose.turn ?? 0, ARM_LIMITS.turn),
    bend: within(pose.bend, ARM_LIMITS.bend),
    wrist: within(pose.wrist ?? 0, ARM_LIMITS.wrist),
    palm: within(pose.palm ?? 0, ARM_LIMITS.palm),
  };
}

/** Blends two arm poses (k = 0 gives `a`, 1 gives `b`). */
export function mixArmPose(a: ArmPose, b: ArmPose, k: number): ArmPose {
  const m = (x = 0, y = 0) => x + (y - x) * k;
  return {
    raise: m(a.raise, b.raise),
    spread: m(a.spread, b.spread),
    turn: m(a.turn, b.turn),
    bend: m(a.bend, b.bend),
    wrist: m(a.wrist, b.wrist),
    palm: m(a.palm, b.palm),
  };
}

const ARM_EULER = new THREE.Euler();
const ARM_Q = new THREE.Quaternion();

/**
 * The shoulder's rotation for a pose: turn about the arm, then spread, then raise
 * (Euler order XZY, so the matrix is Rx * Rz * Ry). `side` is -1 left, +1 right.
 */
export function shoulderQuaternion(pose: ArmPose, side: -1 | 1, out = new THREE.Quaternion()): THREE.Quaternion {
  const p = clampArmPose(pose);
  ARM_EULER.set(p.raise, side * p.turn, side * p.spread, 'XZY');
  return out.setFromEuler(ARM_EULER);
}

/**
 * Poses one arm of a rig. `side` is -1 for the left arm (arms[0]) and +1 for the right;
 * `k` (0..1) eases from whatever the joints already hold toward the pose.
 */
export function poseArm(arm: ArmJoints, side: -1 | 1, pose: ArmPose, k = 1) {
  if (k <= 0) return;
  const p = clampArmPose(pose);
  if (arm.shoulder) arm.shoulder.quaternion.slerp(shoulderQuaternion(p, side, ARM_Q), Math.min(1, k));
  const to = (o: THREE.Object3D | null, x: number, y: number, z: number) => {
    if (!o) return;
    o.rotation.x += (x - o.rotation.x) * k;
    o.rotation.y += (y - o.rotation.y) * k;
    o.rotation.z += (z - o.rotation.z) * k;
  };
  to(arm.elbow, p.bend, 0, 0);
  to(arm.hand, p.wrist, side * p.palm, 0);
}

const ARM_DOWN = new THREE.Vector3();

/**
 * Where the upper arm points (unit vector, figure space, facing -z) for a shoulder
 * orientation: (0, -1, 0) hangs straight down.
 */
export function upperArmDirection(shoulder: THREE.Quaternion, out = new THREE.Vector3()): THREE.Vector3 {
  return out.copy(ARM_DOWN.set(0, -1, 0)).applyQuaternion(shoulder);
}

/** Where the forearm points (unit vector, figure space) for a shoulder orientation and elbow bend. */
export function forearmDirection(shoulder: THREE.Quaternion, bend: number, out = new THREE.Vector3()): THREE.Vector3 {
  ARM_Q.setFromAxisAngle(ARM_DOWN.set(1, 0, 0), bend);
  return out.set(0, -1, 0).applyQuaternion(ARM_Q).applyQuaternion(shoulder);
}

/**
 * A rig of plain joints for a model figure: the same hierarchy and zero pose as
 * the procedural skeleton, so every animator drives both alike.
 */
export function createProxyRig(): FigureRig {
  const joint = (name: string, parent?: THREE.Object3D) => {
    const o = new THREE.Object3D();
    o.name = `rig:${name}`;
    parent?.add(o);
    return o;
  };
  const body = joint('body');
  const arm = (side: string): ArmJoints => {
    const shoulder = joint(`shoulder${side}`, body);
    const elbow = joint(`elbow${side}`, shoulder);
    return { shoulder, elbow, hand: joint(`hand${side}`, elbow) };
  };
  const leg = (side: string): LegJoints => {
    const hip = joint(`hip${side}`, body);
    return { hip, knee: joint(`knee${side}`, hip) };
  };
  return {
    body,
    head: joint('head', body),
    arms: [arm('L'), arm('R')],
    legs: [leg('L'), leg('R')],
    seated: false,
    smile: 0,
    blink: 0,
    open: 0,
  };
}

// ---------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------

export type CharacterModelKind = 'men_suit' | 'women_suit' | 'women_formal';

export const CHARACTER_MODEL_KINDS: readonly CharacterModelKind[] = ['men_suit', 'women_suit', 'women_formal'];

export const CHARACTER_MODEL_URLS: Readonly<Record<CharacterModelKind, string>> = {
  men_suit: '/models/characters/men_suit.glb',
  women_suit: '/models/characters/women_suit.glb',
  women_formal: '/models/characters/women_formal.glb',
};

/** The bones every Quaternius humanoid here carries (names as GLTFLoader gives them). */
export const CHARACTER_CORE_BONES = [
  'Root',
  'Hips',
  'Abdomen',
  'Torso',
  'Chest',
  'Neck',
  'Head',
  'ShoulderL',
  'UpperArmL',
  'LowerArmL',
  'HandL',
  'ShoulderR',
  'UpperArmR',
  'LowerArmR',
  'HandR',
  'UpperLegL',
  'LowerLegL',
  'FootL',
  'UpperLegR',
  'LowerLegR',
  'FootR',
] as const;

/** Standing height, crown (or hair) to sole, in metres. */
const MODEL_HEIGHT: Readonly<Record<CharacterModelKind, number>> = {
  men_suit: 1.76,
  women_suit: 1.7,
  women_formal: 1.7,
};

/** Arms hang this far out from the sides at rest, before the rig's own pose. */
const ARM_SPREAD = 0.16;

/** Which cut a look is worn in. */
export function modelKindForLook(look: Pick<Look, 'female' | 'outfit'>): CharacterModelKind {
  if (!look.female) return 'men_suit';
  return look.outfit === 'dress' || look.outfit === 'gown' ? 'women_formal' : 'women_suit';
}

// ---------------------------------------------------------------------------
// Wardrobe parts
// ---------------------------------------------------------------------------

const PART = {
  coat: 0,
  sleeve: 1,
  trousers: 2,
  shirt: 3,
  tie: 4,
  skin: 5,
  glove: 6,
  shoe: 7,
  hair: 8,
  brow: 9,
  eye: 10,
  accent: 11,
  skirt: 12,
} as const;
const PART_COUNT = 13;
type Part = (typeof PART)[keyof typeof PART];

const ARM_BONE = /^(UpperArm|LowerArm|Hand|Index|Middle|Ring|Pinky|Thumb)/;
const FOREARM_BONE = /^(LowerArm|Hand|Index|Middle|Ring|Pinky|Thumb)/;

/** Which part of the wardrobe a vertex belongs to, from its mesh, material and strongest bone. */
function classify(kind: CharacterModelKind, mesh: string, material: string, bone: string): Part {
  const legs = /Legs/.test(mesh);
  const feet = /Feet/.test(mesh);
  const head = /Head/.test(mesh);
  switch (material) {
    case 'Skin':
      return FOREARM_BONE.test(bone) ? PART.glove : PART.skin;
    case 'Hair':
    case 'Hair_Blond':
      return PART.hair;
    case 'Eyebrows':
    case 'Hair_Brown':
      return PART.brow;
    case 'Eye':
      return PART.eye;
    case 'White':
      return PART.shirt;
    case 'Tie':
      return PART.tie;
    case 'Gold':
      return PART.accent;
    case 'Red':
      // women_formal shares one red between the hair and the heels.
      return feet ? PART.shoe : PART.hair;
    case 'Brown':
      return kind === 'women_formal' && head ? PART.brow : PART.eye;
    case 'LimeGreen':
      return legs ? PART.skirt : PART.coat;
    case 'Suit':
    case 'Black':
      if (feet) return PART.shoe;
      if (legs) return PART.trousers;
      if (kind === 'women_suit' || kind === 'men_suit') return ARM_BONE.test(bone) ? PART.sleeve : PART.coat;
      return PART.coat;
    default:
      return feet ? PART.shoe : legs ? PART.trousers : PART.coat;
  }
}

type Finish = readonly [color: string, roughness: number, metalness: number, glow?: number];

const shade = (color: string, k: number, toward = '#000000') =>
  '#' + new THREE.Color(color).lerp(new THREE.Color(toward), k).getHexString();

/** A finish for every part, in the same terms as the procedural figure. */
function palette(kind: CharacterModelKind, L: Look): Finish[] {
  // Cloth stays matte: a glossy coat on these low-poly panels throws hard, square
  // highlights under the spotlights.
  const coat: Finish = [L.coat, Math.max(0.65, L.coatRoughness), Math.min(0.12, L.coatMetalness)];
  const shirt: Finish = [L.shirt, 0.62, 0.02];
  const skin: Finish = [L.skin, 0.5, 0, 0.07];
  const female = kind !== 'men_suit';
  const shoe: Finish = female
    ? [L.accent === '#f3efe6' ? '#0b0b0e' : shade(L.coat, 0.3), 0.22, 0.4]
    : ['#060607', 0.18, 0.55];
  const neck: Finish =
    L.neckwear === 'tie' || L.neckwear === 'bow' ? [L.accent, 0.3, 0.6] : L.neckwear === 'open' || L.neckwear === 'none' ? shirt : [L.accent, 0.3, 0.6];
  const out: Finish[] = Array(PART_COUNT);
  out[PART.coat] = coat;
  out[PART.sleeve] = L.outfit === 'vest' ? shirt : coat;
  out[PART.trousers] = kind === 'women_suit' && L.outfit !== 'vest' ? coat : [L.trousers, 0.72, 0.04];
  out[PART.skirt] = coat;
  out[PART.shirt] = shirt;
  out[PART.tie] = neck;
  out[PART.skin] = skin;
  out[PART.glove] = L.gloves ? [L.gloves, 0.32, 0.25] : skin;
  out[PART.shoe] = shoe;
  // Hair is matte and never glows: the faceted hair cards caught coloured square
  // speculars (the Enforcer in the intro) at any lower roughness or with metalness.
  out[PART.hair] = [L.hair, 0.78, 0, 0];
  out[PART.brow] = [shade(L.hair, 0.35), 0.6, 0];
  out[PART.eye] = [shade(L.eyes, 0.45), 0.2, 0.1];
  out[PART.accent] = [L.accent, 0.25, 0.75];
  return out;
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

/** Which proxy joint drives a model bone. */
const DRIVER = {
  rest: 0,
  body: 1,
  neck: 2,
  head: 3,
  hipL: 4,
  kneeL: 5,
  hipR: 6,
  kneeR: 7,
  shoulderL: 8,
  elbowL: 9,
  handL: 10,
  shoulderR: 11,
  elbowR: 12,
  handR: 13,
} as const;
const DRIVER_COUNT = 14;

const DRIVEN_BY: Readonly<Record<string, number>> = {
  Hips: DRIVER.body,
  Abdomen: DRIVER.body,
  Torso: DRIVER.body,
  Chest: DRIVER.body,
  Neck: DRIVER.neck,
  Head: DRIVER.head,
  ShoulderL: DRIVER.body,
  UpperArmL: DRIVER.shoulderL,
  LowerArmL: DRIVER.elbowL,
  HandL: DRIVER.handL,
  ShoulderR: DRIVER.body,
  UpperArmR: DRIVER.shoulderR,
  LowerArmR: DRIVER.elbowR,
  HandR: DRIVER.handR,
  UpperLegL: DRIVER.hipL,
  LowerLegL: DRIVER.kneeL,
  FootL: DRIVER.kneeL,
  UpperLegR: DRIVER.hipR,
  LowerLegR: DRIVER.kneeR,
  FootR: DRIVER.kneeR,
};

interface JointSpec {
  name: string;
  driver: number;
  /** Index of the parent in the joint list, or -1 when the parent never moves. */
  parent: number;
  /** The fixed parent's orientation in character space, when `parent` is -1. */
  parentRest: THREE.Quaternion;
  /** Rest orientation in character space with the limbs hanging straight. */
  aligned: THREE.Quaternion;
}

export interface SocketSpec {
  bone: string;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3;
}

export interface FingerCurlSpec {
  name: string;
  localDelta: THREE.Quaternion;
}

export interface CharacterTemplate {
  kind: CharacterModelKind;
  /** The source armature, cloned for each instance (never rendered itself). */
  armature: THREE.Object3D;
  armatureMatrix: THREE.Matrix4;
  boneNames: string[];
  boneInverses: THREE.Matrix4[];
  /** Shared skinned geometry: position, normal, skinIndex, skinWeight and index. */
  geometry: THREE.BufferGeometry;
  /** The wardrobe part of every vertex. */
  parts: Uint8Array;
  /** Places the model in the figure's space: scaled, turned to face -z, feet on y = 0. */
  container: { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number };
  bounds: THREE.Sphere;
  joints: JointSpec[];
  fingerCurls: FingerCurlSpec[];
  rootName: string;
  rootRest: THREE.Vector3;
  /** Character-space offsets into the root bone's parent space. */
  rootDelta: THREE.Matrix3;
  /** Height of the hip joints (top of the thighs) standing. */
  legJointY: number;
  height: number;
  sockets: { handL: SocketSpec; handR: SocketSpec; head: SocketSpec };
  /** Proc-head-to-model-head scale for hats. */
  hatScale: number;
}

const SCRATCH = {
  v: new THREE.Vector3(),
  n: new THREE.Vector3(),
  m: new THREE.Matrix4(),
  acc: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  s: new THREE.Vector3(),
};

function decompose(m: THREE.Matrix4) {
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  m.decompose(position, quaternion, scale);
  return { position, quaternion, scale };
}

/**
 * Folds a loaded Quaternius scene into a template. The scene is only read (its
 * matrices refreshed), so a cached GLTF can be shared.
 */
export function createCharacterTemplate(kind: CharacterModelKind, scene: THREE.Object3D): CharacterTemplate {
  scene.updateMatrixWorld(true);
  const sceneInverse = scene.matrixWorld.clone().invert();
  const rel = (o: THREE.Object3D) => new THREE.Matrix4().multiplyMatrices(sceneInverse, o.matrixWorld);

  const meshes: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
  });
  if (!meshes.length) throw new Error(`${kind}: no skinned meshes`);

  // One bone list across every mesh.
  const boneByName = new Map<string, THREE.Bone>();
  for (const mesh of meshes) for (const bone of mesh.skeleton.bones) if (!boneByName.has(bone.name)) boneByName.set(bone.name, bone);
  for (const name of CHARACTER_CORE_BONES) if (!boneByName.has(name)) throw new Error(`${kind}: missing bone ${name}`);
  const boneNames = [...boneByName.keys()];
  const boneIndex = new Map(boneNames.map((n, i) => [n, i]));
  const boneInverses = boneNames.map((n) => rel(boneByName.get(n)!).invert());
  const rootBone = boneByName.get('Root')!;
  const armature = rootBone.parent ?? rootBone;

  // ---- geometry, in the scene's space at rest ----
  let count = 0;
  let indexCount = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry;
    count += g.getAttribute('position').count;
    indexCount += g.index ? g.index.count : g.getAttribute('position').count;
  }
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const parts = new Uint8Array(count);
  const index = new Uint32Array(indexCount);
  let base = 0;
  let cursor = 0;
  const box = new THREE.Box3();
  for (const mesh of meshes) {
    const g = mesh.geometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    let nor = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
    if (!nor) {
      const copy = g.clone();
      copy.computeVertexNormals();
      nor = copy.getAttribute('normal') as THREE.BufferAttribute;
    }
    const si = g.getAttribute('skinIndex') as THREE.BufferAttribute;
    const sw = g.getAttribute('skinWeight') as THREE.BufferAttribute;
    const world = rel(mesh);
    const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material)?.name ?? '';
    const meshName = `${mesh.parent && mesh.parent !== scene ? mesh.parent.name : ''}/${mesh.name}`;
    const local = mesh.skeleton.bones.map((b) => boneIndex.get(b.name) ?? 0);
    const skinMats = mesh.skeleton.bones.map((b, i) =>
      new THREE.Matrix4().multiplyMatrices(b.matrixWorld, mesh.skeleton.boneInverses[i])
    );
    for (let i = 0; i < pos.count; i++) {
      // Skin the vertex to the rest pose (normally identity), then into scene space.
      SCRATCH.acc.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      let strongest = 0;
      let best = -1;
      for (let k = 0; k < 4; k++) {
        const w = sw.getComponent(i, k);
        const b = si.getComponent(i, k);
        skinIndex[(base + i) * 4 + k] = local[b];
        skinWeight[(base + i) * 4 + k] = w;
        if (w <= 0) continue;
        const e = skinMats[b].elements;
        const a = SCRATCH.acc.elements;
        for (let c = 0; c < 16; c++) a[c] += e[c] * w;
        if (w > best) {
          best = w;
          strongest = b;
        }
      }
      SCRATCH.m.multiplyMatrices(mesh.bindMatrixInverse, SCRATCH.acc).multiply(mesh.bindMatrix).premultiply(world);
      SCRATCH.v.fromBufferAttribute(pos, i).applyMatrix4(SCRATCH.m);
      SCRATCH.n.fromBufferAttribute(nor, i).transformDirection(SCRATCH.m);
      position.set([SCRATCH.v.x, SCRATCH.v.y, SCRATCH.v.z], (base + i) * 3);
      normal.set([SCRATCH.n.x, SCRATCH.n.y, SCRATCH.n.z], (base + i) * 3);
      box.expandByPoint(SCRATCH.v);
      parts[base + i] = classify(kind, meshName, material, mesh.skeleton.bones[strongest]?.name ?? '');
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) index[cursor++] = g.index.getX(i) + base;
    else for (let i = 0; i < pos.count; i++) index[cursor++] = base + i;
    base += pos.count;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));

  // ---- the model in the figure's space ----
  const rawHeight = box.max.y - box.min.y;
  const scale = MODEL_HEIGHT[kind] / rawHeight;
  const hips = decompose(rel(boneByName.get('Hips')!)).position;
  const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const container = {
    position: new THREE.Vector3(scale * hips.x, -scale * box.min.y, scale * hips.z),
    quaternion: flip,
    scale,
  };
  const C = new THREE.Matrix4().compose(container.position, container.quaternion, new THREE.Vector3(scale, scale, scale));
  const charMatrix = (o: THREE.Object3D) => rel(o).premultiply(C);
  const charOf = (name: string) => decompose(charMatrix(boneByName.get(name)!));

  // ---- joints ----
  const DOWN = new THREE.Vector3(0, -1, 0);
  const straighten = (from: string, to: string, target: THREE.Vector3) => {
    const dir = charOf(to).position.sub(charOf(from).position).normalize();
    return new THREE.Quaternion().setFromUnitVectors(dir, target);
  };
  const aligners = new Map<string, THREE.Quaternion>();
  for (const s of ['L', 'R']) {
    const side = Math.sign(charOf(`UpperArm${s}`).position.x) || (s === 'L' ? -1 : 1);
    const hang = new THREE.Vector3(side * Math.sin(ARM_SPREAD), -Math.cos(ARM_SPREAD), 0);
    const upper = straighten(`UpperArm${s}`, `LowerArm${s}`, hang);
    const lower = straighten(`LowerArm${s}`, `Hand${s}`, hang);
    aligners.set(`UpperArm${s}`, upper);
    aligners.set(`LowerArm${s}`, lower);
    aligners.set(`Hand${s}`, lower);
    const thigh = straighten(`UpperLeg${s}`, `LowerLeg${s}`, DOWN);
    const shin = straighten(`LowerLeg${s}`, `Foot${s}`, DOWN);
    aligners.set(`UpperLeg${s}`, thigh);
    aligners.set(`LowerLeg${s}`, shin);
    aligners.set(`Foot${s}`, shin);
  }
  const driven = new Set(Object.keys(DRIVEN_BY));
  const order: string[] = [];
  armature.traverse((o) => {
    if ((o as THREE.Bone).isBone && driven.has(o.name)) order.push(o.name);
  });
  const joints: JointSpec[] = order.map((name) => {
    const bone = boneByName.get(name)!;
    const rest = charOf(name).quaternion;
    const parentName = bone.parent?.name ?? '';
    const parent = bone.parent && driven.has(parentName) ? order.indexOf(parentName) : -1;
    return {
      name,
      driver: DRIVEN_BY[name],
      parent,
      parentRest: bone.parent ? decompose(charMatrix(bone.parent)).quaternion : new THREE.Quaternion(),
      aligned: (aligners.get(name)?.clone() ?? new THREE.Quaternion()).multiply(rest),
    };
  });

  // ---- sockets ----
  const handSocket = (name: string): SocketSpec => {
    const joint = joints.find((j) => j.name === name)!;
    const s = charOf(name).scale;
    return {
      bone: name,
      position: new THREE.Vector3(),
      quaternion: joint.aligned.clone().invert(),
      scale: new THREE.Vector3(1 / s.x, 1 / s.y, 1 / s.z),
    };
  };
  // The head as the hats see it: centred in the hair, sized against the procedural head.
  const headBox = new THREE.Box3();
  const eyeBox = new THREE.Box3();
  const neckY = charOf('Neck').position.y;
  for (let i = 0; i < count; i++) {
    const p = parts[i];
    SCRATCH.v.fromArray(position, i * 3).applyMatrix4(C);
    if (SCRATCH.v.y >= neckY && (p === PART.eye || (kind === 'women_formal' && p === PART.brow))) {
      eyeBox.expandByPoint(SCRATCH.v);
    }
    if (p !== PART.hair && p !== PART.skin) continue;
    if (SCRATCH.v.y < neckY) continue;
    headBox.expandByPoint(SCRATCH.v);
  }

  // Synthesize facial morph targets (0=blink, 1=smile, 2=open) in raw geometry space.
  const invCharRot = container.quaternion.clone().invert();
  const invScale = 1 / scale;
  const toRawDelta = (dx: number, dy: number, dz: number) =>
    SCRATCH.v.set(dx * invScale, dy * invScale, dz * invScale).applyQuaternion(invCharRot);
  const blinkDelta = new Float32Array(count * 3);
  const smileDelta = new Float32Array(count * 3);
  const openDelta = new Float32Array(count * 3);
  const eyeTopY = eyeBox.isEmpty() ? headBox.max.y - 0.1 : eyeBox.max.y;
  const eyeBotY = eyeBox.isEmpty() ? eyeTopY - 0.025 : eyeBox.min.y;
  const eyeMidY = (eyeTopY + eyeBotY) * 0.5;
  const eyeFrontZ = eyeBox.isEmpty() ? headBox.min.z + 0.04 : eyeBox.min.z;
  const mouthY = eyeMidY - 0.075;
  const chinY = neckY + 0.02;

  for (let i = 0; i < count; i++) {
    const p = parts[i];
    if (p !== PART.skin && p !== PART.eye && p !== PART.brow) continue;
    SCRATCH.v.fromArray(position, i * 3).applyMatrix4(C);
    const vx = SCRATCH.v.x;
    const vy = SCRATCH.v.y;
    const vz = SCRATCH.v.z;
    if (vy < chinY) continue;

    // Blink: lower upper eye/brow vertices toward eye midline.
    if ((p === PART.eye || p === PART.brow) && vy >= eyeMidY - 0.004 && vy <= eyeTopY + 0.025 && vz < eyeFrontZ + 0.05) {
      const w = Math.min(1, (vy - eyeMidY + 0.004) / 0.024);
      const d = toRawDelta(0, -0.016 * w, -0.002 * w);
      blinkDelta[i * 3] = d.x;
      blinkDelta[i * 3 + 1] = d.y;
      blinkDelta[i * 3 + 2] = d.z;
    }

    // Smile & Jaw Open on front lower face skin.
    if (p === PART.skin && vz < eyeFrontZ + 0.045) {
      const distMouth = Math.hypot(vx, vy - mouthY);
      if (distMouth < 0.055 && Math.abs(vx) > 0.014) {
        const w = (1 - distMouth / 0.055) * Math.min(1, Math.abs(vx) / 0.032);
        const d = toRawDelta(Math.sign(vx) * 0.005 * w, 0.009 * w, 0.003 * w);
        smileDelta[i * 3] = d.x;
        smileDelta[i * 3 + 1] = d.y;
        smileDelta[i * 3 + 2] = d.z;
      }
      if (vy < mouthY + 0.005 && vy >= chinY && Math.abs(vx) < 0.058) {
        const w = Math.min(1, (mouthY + 0.005 - vy) / 0.045) * (1 - Math.abs(vx) / 0.065);
        const d = toRawDelta(0, -0.024 * w, 0.005 * w);
        openDelta[i * 3] = d.x;
        openDelta[i * 3 + 1] = d.y;
        openDelta[i * 3 + 2] = d.z;
      }
    }
  }
  geometry.morphAttributes.position = [
    new THREE.BufferAttribute(blinkDelta, 3),
    new THREE.BufferAttribute(smileDelta, 3),
    new THREE.BufferAttribute(openDelta, 3),
  ];
  geometry.morphTargetsRelative = true;

  // Natural relaxed finger curls so hands never appear stiffly splayed.
  const fingerCurls: FingerCurlSpec[] = [];
  const FINGER_RE = /^(Index|Middle|Ring|Pinky|Thumb)(\d)(L|R)$/;
  for (const name of boneNames) {
    const m = FINGER_RE.exec(name);
    if (!m) continue;
    const [, finger, segStr, side] = m;
    const seg = Number(segStr);
    const charQ = charOf(name).quaternion;
    const isThumb = finger === 'Thumb';
    const curl = isThumb
      ? 0.24
      : (finger === 'Pinky' ? 0.44 : finger === 'Ring' ? 0.38 : 0.31) * (seg >= 2 ? 1.15 : 0.75);
    const axis = isThumb
      ? new THREE.Vector3(0.4, 0, side === 'L' ? 0.9 : -0.9).normalize()
      : new THREE.Vector3(0, 0, side === 'L' ? 1 : -1);
    const qChar = new THREE.Quaternion().setFromAxisAngle(axis, curl);
    const localDelta = charQ.clone().invert().multiply(qChar).multiply(charQ);
    fingerCurls.push({ name, localDelta });
  }

  const procA = kind === 'men_suit' ? 0.078 : 0.073;
  const procB = kind === 'men_suit' ? 0.101 : 0.097;
  const hatScale = (headBox.max.x - headBox.min.x) / 2 / procA;
  const crown = new THREE.Vector3(0, headBox.max.y - procB * hatScale, (headBox.min.z + headBox.max.z) / 2);
  const headSocket = decompose(
    charMatrix(boneByName.get('Head')!).invert().multiply(new THREE.Matrix4().makeTranslation(crown.x, crown.y, crown.z))
  );

  const legJointY = (charOf('UpperLegL').position.y + charOf('UpperLegR').position.y) / 2;
  const rootParent = rootBone.parent ? charMatrix(rootBone.parent) : C.clone();
  return {
    kind,
    armature,
    armatureMatrix: rel(armature),
    boneNames,
    boneInverses,
    geometry,
    parts,
    container,
    bounds: new THREE.Sphere(new THREE.Vector3(hips.x, (box.min.y + box.max.y) / 2, hips.z), rawHeight * 0.85),
    joints,
    fingerCurls,
    rootName: rootBone.name,
    rootRest: rootBone.position.clone(),
    rootDelta: new THREE.Matrix3().setFromMatrix4(rootParent.invert()),
    legJointY,
    height: MODEL_HEIGHT[kind],
    sockets: { handL: handSocket('HandL'), handR: handSocket('HandR'), head: { bone: 'Head', ...headSocket } },
    hatScale,
  };
}

// ---------------------------------------------------------------------------
// Per-look geometry (colour and finish over the shared skin)
// ---------------------------------------------------------------------------

const lookGeometries = new Map<string, { geometry: THREE.BufferGeometry; refs: number }>();
const templateIds = new WeakMap<CharacterTemplate, number>();
let nextTemplateId = 1;

function lookKey(template: CharacterTemplate, look: Look): string {
  let id = templateIds.get(template);
  if (!id) templateIds.set(template, (id = nextTemplateId++));
  return `${id}|${JSON.stringify(palette(template.kind, look))}`;
}

function acquireLookGeometry(template: CharacterTemplate, look: Look): { key: string; geometry: THREE.BufferGeometry } {
  const key = lookKey(template, look);
  const hit = lookGeometries.get(key);
  if (hit) {
    hit.refs++;
    return { key, geometry: hit.geometry };
  }
  const finishes = palette(template.kind, look);
  const colors = finishes.map(([c]) => new THREE.Color(c));
  const n = template.parts.length;
  const color = new Float32Array(n * 3);
  const surface = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const p = template.parts[i];
    const c = colors[p];
    const f = finishes[p];
    color[i * 3] = c.r;
    color[i * 3 + 1] = c.g;
    color[i * 3 + 2] = c.b;
    surface[i * 3] = f[1];
    surface[i * 3 + 1] = f[2];
    surface[i * 3 + 2] = f[3] ?? 0;
  }
  const shared = template.geometry;
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'skinIndex', 'skinWeight']) geometry.setAttribute(name, shared.getAttribute(name));
  geometry.setIndex(shared.index);
  if (shared.morphAttributes.position) {
    geometry.morphAttributes.position = shared.morphAttributes.position;
    geometry.morphTargetsRelative = shared.morphTargetsRelative;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setAttribute('surface', new THREE.BufferAttribute(surface, 3));
  geometry.boundingSphere = template.bounds.clone();
  lookGeometries.set(key, { geometry, refs: 1 });
  return { key, geometry };
}

function releaseLookGeometry(key: string) {
  const hit = lookGeometries.get(key);
  if (!hit || --hit.refs > 0) return;
  lookGeometries.delete(key);
  hit.geometry.dispose();
}

// ---------------------------------------------------------------------------
// Instances
// ---------------------------------------------------------------------------

export interface CharacterInstance {
  template: CharacterTemplate;
  /** The model, placed in the figure's own space. Add it to the figure group. */
  object: THREE.Group;
  mesh: THREE.SkinnedMesh;
  bones: Map<string, THREE.Bone>;
  /** The bone behind each template joint, in order. */
  jointBones: THREE.Bone[];
  /** Wrist and crown anchors whose frames match the procedural hand and head bones. */
  sockets: { handL: THREE.Object3D; handR: THREE.Object3D; head: THREE.Object3D };
  readonly disposed: boolean;
  dispose(): void;
}

const IDENTITY = new THREE.Matrix4();

/** A posable copy of a template wearing `look`, drawn with `material`. */
export function createCharacterInstance(
  template: CharacterTemplate,
  look: Look,
  material: THREE.Material
): CharacterInstance {
  const object = new THREE.Group();
  object.name = 'figure:model';
  object.position.copy(template.container.position);
  object.quaternion.copy(template.container.quaternion);
  object.scale.setScalar(template.container.scale);

  const armature = template.armature.clone(true);
  template.armatureMatrix.decompose(armature.position, armature.quaternion, armature.scale);
  const strays: THREE.Object3D[] = [];
  armature.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) strays.push(o);
  });
  for (const o of strays) o.removeFromParent();
  object.add(armature);
  const bones = new Map<string, THREE.Bone>();
  armature.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone);
  });
  const skeleton = new THREE.Skeleton(
    template.boneNames.map((n) => bones.get(n)!),
    template.boneInverses
  );
  const { key, geometry } = acquireLookGeometry(template, look);
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'figure:body';
  mesh.bind(skeleton, IDENTITY);
  mesh.updateMorphTargets();
  // Culled against a generous rest sphere rather than re-skinning every vertex.
  mesh.boundingSphere = template.bounds.clone();
  object.add(mesh);

  for (const { name, localDelta } of template.fingerCurls) {
    bones.get(name)?.quaternion.multiply(localDelta);
  }

  const socket = (spec: SocketSpec, name: string) => {
    const o = new THREE.Object3D();
    o.name = name;
    o.position.copy(spec.position);
    o.quaternion.copy(spec.quaternion);
    o.scale.copy(spec.scale);
    bones.get(spec.bone)!.add(o);
    return o;
  };
  const sockets = {
    handL: socket(template.sockets.handL, 'socket:handL'),
    handR: socket(template.sockets.handR, 'socket:handR'),
    head: socket(template.sockets.head, 'socket:head'),
  };
  let disposed = false;
  return {
    template,
    object,
    mesh,
    bones,
    jointBones: template.joints.map((j) => bones.get(j.name)!),
    sockets,
    get disposed() {
      return disposed;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      object.removeFromParent();
      skeleton.dispose();
      releaseLookGeometry(key);
    },
  };
}

// ---------------------------------------------------------------------------
// Posing
// ---------------------------------------------------------------------------

const drivers = Array.from({ length: DRIVER_COUNT }, () => new THREE.Quaternion());
const solved: THREE.Quaternion[] = [];
const inverse = new THREE.Quaternion();
const delta = new THREE.Vector3();
const NO_TURN = new THREE.Quaternion();

const q = (o: THREE.Object3D | null) => (o ? o.quaternion : NO_TURN);

/**
 * Retargets the proxy rig onto the model's bones. `body.position` is read as the
 * procedural pelvis (standing at `hipStand`, seated at `hipSeat`).
 */
export function poseCharacter(instance: CharacterInstance, rig: FigureRig, seated: boolean) {
  const t = instance.template;
  const D = drivers;
  D[DRIVER.rest].identity();
  D[DRIVER.body].copy(q(rig.body));
  D[DRIVER.head].multiplyQuaternions(D[DRIVER.body], q(rig.head));
  D[DRIVER.neck].slerpQuaternions(D[DRIVER.body], D[DRIVER.head], 0.45);
  const [L, R] = rig.arms;
  const [LL, RL] = rig.legs;
  D[DRIVER.hipL].multiplyQuaternions(D[DRIVER.body], q(LL.hip));
  D[DRIVER.kneeL].multiplyQuaternions(D[DRIVER.hipL], q(LL.knee));
  D[DRIVER.hipR].multiplyQuaternions(D[DRIVER.body], q(RL.hip));
  D[DRIVER.kneeR].multiplyQuaternions(D[DRIVER.hipR], q(RL.knee));
  D[DRIVER.shoulderL].multiplyQuaternions(D[DRIVER.body], q(L.shoulder));
  D[DRIVER.elbowL].multiplyQuaternions(D[DRIVER.shoulderL], q(L.elbow));
  D[DRIVER.handL].multiplyQuaternions(D[DRIVER.elbowL], q(L.hand));
  D[DRIVER.shoulderR].multiplyQuaternions(D[DRIVER.body], q(R.shoulder));
  D[DRIVER.elbowR].multiplyQuaternions(D[DRIVER.shoulderR], q(R.elbow));
  D[DRIVER.handR].multiplyQuaternions(D[DRIVER.elbowR], q(R.hand));

  const joints = t.joints;
  while (solved.length < joints.length) solved.push(new THREE.Quaternion());
  for (let i = 0; i < joints.length; i++) {
    const j = joints[i];
    const world = solved[i].multiplyQuaternions(D[j.driver], j.aligned);
    inverse.copy(j.parent >= 0 ? solved[j.parent] : j.parentRest).invert();
    instance.jointBones[i].quaternion.multiplyQuaternions(inverse, world);
  }

  // The pelvis: the rig's offsets from its rest height, and down onto the seat.
  const pelvis = rig.body?.position;
  const rest = seated ? FIGURE_DIMS.hipSeat : FIGURE_DIMS.hipStand;
  delta.set(pelvis?.x ?? 0, (pelvis?.y ?? rest) - rest, pelvis?.z ?? 0);
  if (seated) delta.y += FIGURE_DIMS.hipSeat - t.legJointY;
  const root = instance.bones.get(t.rootName);
  root?.position.copy(t.rootRest).add(delta.applyMatrix3(t.rootDelta));
}

// ---------------------------------------------------------------------------
// Hats, in the procedural head's frame (centre of the head, facing -z)
// ---------------------------------------------------------------------------

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function fedoraGeometry(): THREE.BufferGeometry {
  const pts = [
    [0.078, 0.04],
    [0.13, 0.036],
    [0.146, 0.041],
    [0.145, 0.047],
    [0.122, 0.048],
    [0.087, 0.052],
    [0.084, 0.085],
    [0.079, 0.116],
    [0.074, 0.127],
    [0.058, 0.131],
    [0.03, 0.124],
    [0.0, 0.114],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const lathe = new THREE.LatheGeometry(pts, 32);
  lathe.deleteAttribute('uv');
  lathe.deleteAttribute('normal');
  const g = mergeVertices(lathe, 1e-6);
  lathe.dispose();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const a = Math.atan2(x, z);
    if (r > 0.09) y += (r - 0.09) * 0.22 * -Math.cos(2 * a) - (r - 0.09) * 0.16 * smooth(0.5, -1, Math.cos(a));
    if (y > 0.09 && r < 0.09) x *= 1 - 0.18 * smooth(0, -1, Math.cos(a)) * smooth(0.09, 0.16, y);
    pos.setXYZ(i, x * 0.9, y, z * 1.08);
  }
  g.computeVertexNormals();
  return g;
}

export interface HatPiece {
  geometry: THREE.BufferGeometry;
  /** 'hat' takes the hat colour, 'accent' the look's accent. */
  paint: 'hat' | 'accent';
  position: [number, number, number];
  rotation: [number, number, number];
  scale?: [number, number, number];
}

let hatPieces: Record<Exclude<HatStyle, 'none'>, HatPiece[]> | null = null;

/** The pieces of each hat style, built once. */
export function hatPiecesFor(style: HatStyle): HatPiece[] {
  if (style === 'none') return [];
  if (!hatPieces) {
    const band = new THREE.CylinderGeometry(0.0845, 0.0865, 0.018, 30, 1, true);
    band.scale(0.9, 1, 1.08);
    const bill = new THREE.CylinderGeometry(0.06, 0.06, 0.008, 18, 1, false, Math.PI / 2, Math.PI);
    hatPieces = {
      fedora: [
        { geometry: fedoraGeometry(), paint: 'hat', position: [0, 0.012, 0.004], rotation: [-0.07, 0, 0.04] },
        { geometry: band, paint: 'accent', position: [0, 0.074, 0.004], rotation: [-0.07, 0, 0.04] },
      ],
      pillbox: [
        // Perched low on the model's fuller hair rather than floating above it.
        { geometry: new THREE.CylinderGeometry(0.05, 0.053, 0.036, 20), paint: 'hat', position: [0.036, 0.094, -0.004], rotation: [0.12, 0, -0.32] },
        { geometry: new THREE.SphereGeometry(1, 8, 6), paint: 'accent', position: [0.072, 0.094, -0.03], rotation: [0, 0.5, -0.5], scale: [0.016, 0.022, 0.006] },
      ],
      cap: [
        { geometry: new THREE.SphereGeometry(1, 22, 12), paint: 'hat', position: [0, 0.07, 0.004], rotation: [-0.12, 0, 0], scale: [0.098, 0.05, 0.108] },
        { geometry: bill, paint: 'hat', position: [0, 0.052, -0.072], rotation: [-0.18, 0, 0], scale: [1.15, 1, 0.75] },
      ],
    };
  }
  return hatPieces[style];
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

type Entry = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  template: CharacterTemplate | null;
  listeners: Set<() => void>;
};

const entries = new Map<CharacterModelKind, Entry>();
const entry = (kind: CharacterModelKind): Entry => {
  let e = entries.get(kind);
  if (!e) entries.set(kind, (e = { status: 'idle', template: null, listeners: new Set() }));
  return e;
};

function settle(kind: CharacterModelKind, template: CharacterTemplate | null) {
  const e = entry(kind);
  e.status = template ? 'ready' : 'error';
  e.template = template;
  for (const listener of [...e.listeners]) listener();
}

/** Only a real browser fetches models; SSR and unit tests keep the procedural cast. */
export function canLoadCharacterModels(): boolean {
  if (typeof window === 'undefined' || typeof window.document?.createElement !== 'function' || typeof fetch !== 'function') {
    return false;
  }
  try {
    // Inlined by the bundler; a unit test runs with NODE_ENV=test.
    return process.env.NODE_ENV !== 'test';
  } catch {
    return true;
  }
}

/** Starts loading one model (once); resolves to its template, or null if it cannot load. */
export function loadCharacterTemplate(kind: CharacterModelKind): Promise<CharacterTemplate | null> {
  const e = entry(kind);
  if (e.status === 'ready' || e.status === 'error') return Promise.resolve(e.template);
  return new Promise((resolve) => {
    const done = () => {
      e.listeners.delete(done);
      resolve(e.template);
    };
    e.listeners.add(done);
    if (e.status === 'loading') return;
    if (!canLoadCharacterModels()) {
      settle(kind, null);
      return;
    }
    e.status = 'loading';
    import('three/examples/jsm/loaders/GLTFLoader.js')
      .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(CHARACTER_MODEL_URLS[kind]))
      .then((gltf) => settle(kind, createCharacterTemplate(kind, gltf.scene)))
      .catch((error: unknown) => {
        console.warn(`[velvet-noir] ${kind} model unavailable, keeping procedural figures`, error);
        settle(kind, null);
      });
  });
}

/** Warms every character model so the first guests arrive dressed. */
export function preloadCharacterModels(): void {
  for (const kind of CHARACTER_MODEL_KINDS) void loadCharacterTemplate(kind);
}

/** Hands a parsed scene straight to the cache (tests, or a model loaded elsewhere). */
export function primeCharacterTemplate(kind: CharacterModelKind, scene: THREE.Object3D): CharacterTemplate {
  const template = createCharacterTemplate(kind, scene);
  settle(kind, template);
  return template;
}

/** Forgets a cached model (tests). */
export function resetCharacterTemplates(): void {
  entries.clear();
}

/** The template for a kind once loaded, else null (and loading starts in a browser). */
export function useCharacterTemplate(kind: CharacterModelKind): CharacterTemplate | null {
  return useSyncExternalStore(
    (onChange) => {
      const e = entry(kind);
      e.listeners.add(onChange);
      if (e.status === 'idle') void loadCharacterTemplate(kind);
      return () => e.listeners.delete(onChange);
    },
    () => entry(kind).template,
    () => null
  );
}
