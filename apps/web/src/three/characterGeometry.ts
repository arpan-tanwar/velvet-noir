/**
 * Procedural noir characters: one smooth, vertex-painted, skinned mesh per look.
 *
 * Every figure is a single draw call. Its parts (sculpted head and face, tailored
 * torso, sleeves, hands with fingers, trousers or skirt, shoes, hair and hat) are
 * modelled in their bone's space, painted with colour and finish, bound to a
 * twelve-bone skeleton with soft weights across the joints, and merged.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Standing and seated pelvis heights, and offsets up the body from the pelvis. */
export const FIGURE_DIMS = {
  hipStand: 0.9,
  hipSeat: 0.7,
  shoulder: 0.47,
  head: 0.66,
  thigh: 0.43,
  shin: 0.43,
  upperArm: 0.28,
  forearm: 0.29,
} as const;

export const BONE = {
  body: 0,
  hipL: 1,
  kneeL: 2,
  hipR: 3,
  kneeR: 4,
  shoulderL: 5,
  elbowL: 6,
  handL: 7,
  shoulderR: 8,
  elbowR: 9,
  handR: 10,
  head: 11,
} as const;
export const BONE_COUNT = 12;
const PARENT = [-1, 0, 1, 0, 3, 0, 5, 6, 0, 8, 9, 0];

// ---------------------------------------------------------------------------
// Looks
// ---------------------------------------------------------------------------

export type HairStyle = 'slick' | 'part' | 'crop' | 'silver' | 'bob' | 'updo' | 'waves';
export type HatStyle = 'none' | 'fedora' | 'pillbox' | 'cap';
export type Outfit = 'suit' | 'tuxedo' | 'dinner' | 'vest' | 'dress' | 'gown';
export type Neckwear = 'tie' | 'bow' | 'open' | 'pearls' | 'choker' | 'none';

export interface Look {
  female: boolean;
  outfit: Outfit;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  hat: HatStyle;
  hatColor: string;
  /** Jacket, waistcoat or dress. */
  coat: string;
  coatRoughness: number;
  coatMetalness: number;
  /** Lapels, waistcoat back, skirt lining. */
  lapel: string;
  shirt: string;
  trousers: string;
  /** Tie, bow tie, hat band, pocket square, necklace stones. */
  accent: string;
  neckwear: Neckwear;
  cuff: string;
  lips: string;
  eyes: string;
  mustache: boolean;
  stubble: boolean;
  gloves: string | null;
  /** Sleeve garters for the croupiers and the barkeep. */
  garter: string | null;
  watch: { strap: string; face: string } | null;
  ring: { band: string; stone: string } | null;
  /** Build: 1 is average; broader shoulders above, slimmer below. */
  build: number;
}

export const SKIN_TONES = ['#f2cbb0', '#e3b08f', '#cf9873', '#b17652', '#8d5a3b', '#62402b'] as const;

// ---------------------------------------------------------------------------
// Small maths helpers
// ---------------------------------------------------------------------------

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const gauss = (dx: number, dy: number, sx: number, sy: number) =>
  Math.exp(-((dx * dx) / (2 * sx * sx) + (dy * dy) / (2 * sy * sy)));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Centripetal-ish Catmull-Rom sample of a key list at fractional index. */
function spline(keys: readonly number[], t: number): number {
  const i = Math.min(keys.length - 2, Math.max(0, Math.floor(t)));
  const f = t - i;
  const p0 = keys[Math.max(0, i - 1)];
  const p1 = keys[i];
  const p2 = keys[i + 1];
  const p3 = keys[Math.min(keys.length - 1, i + 2)];
  const f2 = f * f;
  const f3 = f2 * f;
  return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3);
}

// ---------------------------------------------------------------------------
// Surfaces of revolution with superelliptic rings
// ---------------------------------------------------------------------------

/** One cross-section: half-widths, front and back depths, squareness and centre offset. */
export interface Ring {
  y: number;
  rx: number;
  rzf: number;
  rzb?: number;
  n?: number;
  cz?: number;
  cx?: number;
}

interface RingFrame {
  y: number;
  rx: number;
  rzf: number;
  rzb: number;
  n: number;
  cz: number;
  cx: number;
}

function sampleRings(keys: readonly Ring[], sub: number): RingFrame[] {
  const k = keys.map((r) => ({
    y: r.y,
    rx: r.rx,
    rzf: r.rzf,
    rzb: r.rzb ?? r.rzf,
    n: r.n ?? 2,
    cz: r.cz ?? 0,
    cx: r.cx ?? 0,
  }));
  const out: RingFrame[] = [];
  const total = (k.length - 1) * sub;
  for (let s = 0; s <= total; s++) {
    const t = s / sub;
    const pick = (f: keyof RingFrame) => spline(k.map((r) => r[f]), t);
    out.push({ y: pick('y'), rx: Math.max(0, pick('rx')), rzf: Math.max(0, pick('rzf')), rzb: Math.max(0, pick('rzb')), n: pick('n'), cz: pick('cz'), cx: pick('cx') });
  }
  return out;
}

/** A point on a ring; a = 0 at the back (+z), a = PI at the front (-z). */
function ringPoint(r: RingFrame, a: number, out: THREE.Vector3): THREE.Vector3 {
  const s = Math.sin(a);
  const c = Math.cos(a);
  const e = 2 / r.n;
  const sx = Math.sign(s) * Math.pow(Math.abs(s), e);
  const cz = Math.sign(c) * Math.pow(Math.abs(c), e);
  return out.set(r.cx + r.rx * sx, r.y, r.cz + (c >= 0 ? r.rzb : r.rzf) * cz);
}

/**
 * A closed tube through the rings, optionally capped. Indexed with a shared seam,
 * so the normals come out smooth all the way round.
 */
function tube(
  keys: readonly Ring[],
  {
    segments = 32,
    sub = 2,
    capTop = false,
    capBottom = false,
    inside = false,
  }: { segments?: number; sub?: number; capTop?: boolean; capBottom?: boolean; inside?: boolean } = {}
): THREE.BufferGeometry {
  const rings = sampleRings(keys, sub);
  const positions: number[] = [];
  const index: number[] = [];
  const v = new THREE.Vector3();
  for (const r of rings) {
    for (let j = 0; j < segments; j++) {
      ringPoint(r, (j / segments) * Math.PI * 2, v);
      positions.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * segments + j;
      const b = i * segments + ((j + 1) % segments);
      const c = (i + 1) * segments + j;
      const d = (i + 1) * segments + ((j + 1) % segments);
      // Rings run upward and angles run anticlockwise seen from above: outward winding.
      if (inside) index.push(a, c, b, b, c, d);
      else index.push(a, b, c, b, d, c);
    }
  }
  const cap = (ring: number, up: boolean) => {
    const r = rings[ring];
    const centre = positions.length / 3;
    positions.push(r.cx, r.y, r.cz);
    for (let j = 0; j < segments; j++) {
      const a = ring * segments + j;
      const b = ring * segments + ((j + 1) % segments);
      if (up) index.push(a, b, centre);
      else index.push(b, a, centre);
    }
  };
  if (capTop) cap(rings.length - 1, true);
  if (capBottom) cap(0, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Height-indexed lookup of the front surface of a ring stack, for trims laid on it. */
class FrontSurface {
  private rings: RingFrame[];
  constructor(keys: readonly Ring[]) {
    this.rings = sampleRings(keys, 6);
  }
  private at(y: number): RingFrame {
    const rs = this.rings;
    let i = 0;
    while (i < rs.length - 2 && rs[i + 1].y < y) i++;
    const a = rs[i];
    const b = rs[i + 1];
    const t = clamp01((y - a.y) / (b.y - a.y || 1));
    return {
      y,
      rx: lerp(a.rx, b.rx, t),
      rzf: lerp(a.rzf, b.rzf, t),
      rzb: lerp(a.rzb, b.rzb, t),
      n: lerp(a.n, b.n, t),
      cz: lerp(a.cz, b.cz, t),
      cx: lerp(a.cx, b.cx, t),
    };
  }
  /** The front point at (x, y), pushed `lift` out along the surface normal. */
  point(x: number, y: number, lift: number, out = new THREE.Vector3()): THREE.Vector3 {
    const r = this.at(y);
    // x(a) falls monotonically from +rx to -rx as a runs PI/2 .. 3PI/2.
    let lo = Math.PI / 2;
    let hi = (3 * Math.PI) / 2;
    const p = new THREE.Vector3();
    for (let k = 0; k < 28; k++) {
      const mid = (lo + hi) / 2;
      ringPoint(r, mid, p);
      if (p.x > x) lo = mid;
      else hi = mid;
    }
    const a = (lo + hi) / 2;
    ringPoint(r, a, out);
    const q = ringPoint(r, a + 0.01, new THREE.Vector3());
    // Tangent round the ring; the outward normal is perpendicular to it in the ring's plane.
    const tx = q.x - out.x;
    const tz = q.z - out.z;
    const len = Math.hypot(tx, tz) || 1;
    out.x += (-tz / len) * lift;
    out.z += (tx / len) * lift;
    return out;
  }
}

/**
 * A ribbon laid over a front surface between two edges, following its curve:
 * shirt fronts, lapels, ties. `edges(t)` gives [y, xLeft, xRight] for t in 0..1.
 */
function ribbon(
  surface: FrontSurface,
  edges: (t: number) => [number, number, number],
  lift: number,
  rows = 14,
  cols = 4
): THREE.BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) {
    const [y, x0, x1] = edges(i / rows);
    for (let j = 0; j <= cols; j++) {
      surface.point(lerp(x0, x1, j / cols), y, lift, p);
      positions.push(p.x, p.y, p.z);
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j;
      const b = a + 1;
      const c = a + cols + 1;
      const d = c + 1;
      // Facing -z: x grows to the figure's left on screen, y up.
      index.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A sphere whose every vertex is moved by `shape`, then re-smoothed across its seams. */
function sculpt(
  ws: number,
  hs: number,
  shape: (n: THREE.Vector3, out: THREE.Vector3) => void
): THREE.BufferGeometry {
  const base = new THREE.SphereGeometry(1, ws, hs);
  base.deleteAttribute('uv');
  base.deleteAttribute('normal');
  const g = mergeVertices(base, 1e-6);
  base.dispose();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i).normalize();
    shape(n, out);
    pos.setXYZ(i, out.x, out.y, out.z);
  }
  g.computeVertexNormals();
  return g;
}

function capsule(radius: number, length: number, cap = 3, radial = 8) {
  const g = new THREE.CapsuleGeometry(radius, length, cap, radial);
  g.deleteAttribute('uv');
  return g;
}

function ellipsoid(rx: number, ry: number, rz: number, ws = 12, hs = 9) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  g.deleteAttribute('uv');
  g.scale(rx, ry, rz);
  return g;
}

function arc(radius: number, tubeR: number, angle: number, segs = 10) {
  const g = new THREE.TorusGeometry(radius, tubeR, 4, segs, angle);
  g.deleteAttribute('uv');
  // Centre the arc on +y.
  g.rotateZ(Math.PI / 2 - angle / 2);
  return g;
}

// ---------------------------------------------------------------------------
// Painting and skinning
// ---------------------------------------------------------------------------

/** Colour, roughness, metalness and self-light (a little warmth for skin). */
export type Finish = readonly [color: string, roughness: number, metalness: number, glow?: number];

/** Returns [boneA, boneB, weightOfB] for a point in the part's own bone space. */
type Weighting = (p: THREE.Vector3) => readonly [number, number, number];

interface PieceOptions {
  p?: readonly [number, number, number];
  r?: readonly [number, number, number];
  s?: readonly [number, number, number] | number;
  weights?: Weighting;
  /** Paint per vertex instead of one flat finish. */
  paint?: (p: THREE.Vector3, n: THREE.Vector3) => Finish;
  /** Offsets for the blink and smile shape keys, in the part's own space. */
  blink?: (p: THREE.Vector3, out: THREE.Vector3) => void;
  smile?: (p: THREE.Vector3, out: THREE.Vector3) => void;
  /** Jaw dropped, as in song or surprise. */
  open?: (p: THREE.Vector3, out: THREE.Vector3) => void;
}

/** Shape keys every figure carries: eyelids closed, and a smile. */
export const MORPH = { blink: 0, smile: 1, open: 2 } as const;
const MORPH_NAMES = ['blink', 'smile', 'open'] as const;

const tmpColor = new THREE.Color();

class Builder {
  readonly pieces: THREE.BufferGeometry[] = [];
  constructor(private rest: readonly THREE.Vector3[]) {}

  add(source: THREE.BufferGeometry, finish: Finish, bone: number, o: PieceOptions = {}) {
    let g = source;
    if (!g.index) {
      const idx: number[] = [];
      for (let i = 0; i < g.getAttribute('position').count; i++) idx.push(i);
      g.setIndex(idx);
    }
    if (g.getAttribute('uv')) g.deleteAttribute('uv');
    if (o.s !== undefined) {
      const s = typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s;
      g.scale(s[0], s[1], s[2]);
    }
    if (o.r) {
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.r[0], o.r[1], o.r[2])));
    }
    if (o.p) g.translate(o.p[0], o.p[1], o.p[2]);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const nor = g.getAttribute('normal') as THREE.BufferAttribute;
    const n = pos.count;
    const colors = new Float32Array(n * 3);
    const surface = new Float32Array(n * 3);
    const skinIndex = new Uint16Array(n * 4);
    const skinWeight = new Float32Array(n * 4);
    const blink = new Float32Array(n * 3);
    const smile = new Float32Array(n * 3);
    const open = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    const nv = new THREE.Vector3();
    const d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i);
      nv.fromBufferAttribute(nor, i);
      const f = o.paint ? o.paint(v, nv) : finish;
      tmpColor.set(f[0]);
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
      surface[i * 3] = f[1];
      surface[i * 3 + 1] = f[2];
      surface[i * 3 + 2] = f[3] ?? 0;
      const [a, b, w] = o.weights ? o.weights(v) : [bone, bone, 0];
      skinIndex[i * 4] = a;
      skinIndex[i * 4 + 1] = b;
      skinWeight[i * 4] = 1 - w;
      skinWeight[i * 4 + 1] = w;
      if (o.blink) {
        o.blink(v, d.set(0, 0, 0));
        blink.set([d.x, d.y, d.z], i * 3);
      }
      if (o.smile) {
        o.smile(v, d.set(0, 0, 0));
        smile.set([d.x, d.y, d.z], i * 3);
      }
      if (o.open) {
        o.open(v, d.set(0, 0, 0));
        open.set([d.x, d.y, d.z], i * 3);
      }
    }
    g.setAttribute('blink', new THREE.BufferAttribute(blink, 3));
    g.setAttribute('smile', new THREE.BufferAttribute(smile, 3));
    g.setAttribute('open', new THREE.BufferAttribute(open, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('surface', new THREE.BufferAttribute(surface, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
    const r = this.rest[bone];
    g.translate(r.x, r.y, r.z);
    this.pieces.push(g);
  }

  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.pieces, false) ?? new THREE.BufferGeometry();
    for (const p of this.pieces) p.dispose();
    const keys = MORPH_NAMES.map((name) => {
      const a = merged.getAttribute(name) as THREE.BufferAttribute | undefined;
      merged.deleteAttribute(name);
      return a ?? new THREE.BufferAttribute(new Float32Array(merged.getAttribute('position').count * 3), 3);
    });
    merged.morphAttributes.position = keys;
    merged.morphTargetsRelative = true;
    return merged;
  }
}

/** Soft weights across a joint at local y = 0 of a child bone. */
const intoParent = (child: number, parent: number, width: number): Weighting => (p) =>
  [child, parent, clamp01((p.y + width) / (2 * width))] as const;
/** Soft weights across a joint at local y = -length of a parent bone. */
const intoChild = (parent: number, child: number, length: number, width: number): Weighting => (p) =>
  [parent, child, clamp01((-(p.y + length) + width) / (2 * width))] as const;

// ---------------------------------------------------------------------------
// Head
// ---------------------------------------------------------------------------

interface HeadShape {
  a: number;
  b: number;
  c: number;
  female: boolean;
}

/** The sculpted skull and face for a direction from the skull's centre. */
function headPoint(h: HeadShape, n: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  let x = h.a * n.x;
  let y = h.b * n.y;
  let z = h.c * n.z;
  const front = smooth(0.1, -0.6, n.z);
  // Jaw narrows to the chin; the chin comes down and forward; the skull tucks in under the back.
  const low = smooth(-0.05, -1, n.y);
  x *= 1 - (h.female ? 0.3 : 0.17) * low * low;
  // A defined jaw angle below the ears for the gents.
  if (!h.female) x *= 1 + 0.06 * gauss(n.y + 0.55, Math.max(0, n.z + 0.2), 0.18, 0.5);
  y -= (h.female ? 0.014 : 0.022) * low * front;
  if (n.z > 0) z *= 1 - 0.34 * low;
  // A fuller crown at the back.
  if (n.z > 0 && n.y > -0.3) z *= 1 + 0.07 * smooth(-0.3, 0.4, n.y);
  // Flatter face plane.
  z *= 1 - 0.07 * smooth(-0.55, -1, n.z);
  if (front > 0) {
    const fx = h.a * n.x;
    const fy = h.b * n.y;
    let dz = 0;
    // Eye sockets.
    dz += 0.0075 * (gauss(fx - 0.031, fy - 0.012, 0.014, 0.01) + gauss(fx + 0.031, fy - 0.012, 0.014, 0.01));
    // Brow ridge and nose bridge.
    dz -= (h.female ? 0.002 : 0.0045) * gauss(fx, fy - 0.034, 0.045, 0.008);
    dz -= 0.005 * gauss(fx, fy - 0.006, 0.008, 0.02);
    // Cheekbones, muzzle and chin.
    dz -= 0.004 * (gauss(fx - 0.046, fy + 0.018, 0.016, 0.014) + gauss(fx + 0.046, fy + 0.018, 0.016, 0.014));
    dz -= 0.005 * gauss(fx, fy + 0.058, 0.024, 0.016);
    dz -= (h.female ? 0.003 : 0.005) * gauss(fx, fy + 0.094, 0.016, 0.01);
    // Temples.
    x -= Math.sign(n.x) * 0.004 * gauss(Math.abs(fx) - 0.062, fy - 0.03, 0.01, 0.02);
    z += dz * front;
  }
  return out.set(x, y, z);
}

/** The face's front depth at (x, y), by search over the sculpted surface. */
class FaceLookup {
  private pts: THREE.Vector3[] = [];
  constructor(h: HeadShape) {
    const n = new THREE.Vector3();
    for (let i = 0; i <= 90; i++) {
      for (let j = 0; j <= 90; j++) {
        const theta = (i / 90) * Math.PI; // from +y down
        const phi = Math.PI / 2 + (j / 90) * Math.PI; // front half
        n.set(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi));
        if (n.z > 0) n.z = -n.z;
        this.pts.push(headPoint(h, n, new THREE.Vector3()));
      }
    }
  }
  z(x: number, y: number): number {
    let best = Infinity;
    let bz = 0;
    for (const p of this.pts) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < best) {
        best = d;
        bz = p.z;
      }
    }
    return bz;
  }
}

const faceCache = new Map<string, FaceLookup>();
const headShape = (female: boolean): HeadShape =>
  female ? { a: 0.073, b: 0.097, c: 0.092, female } : { a: 0.078, b: 0.101, c: 0.097, female };

function faceLookup(female: boolean): FaceLookup {
  const key = String(female);
  let f = faceCache.get(key);
  if (!f) {
    f = new FaceLookup(headShape(female));
    faceCache.set(key, f);
  }
  return f;
}

function shade(color: string, k: number, toward = '#000000'): string {
  return '#' + new THREE.Color(color).lerp(new THREE.Color(toward), k).getHexString();
}

// ---------------------------------------------------------------------------
// Hair and hats
// ---------------------------------------------------------------------------

/** How far the hair stands off the skull, 0 where there is none, for a direction. */
function hairField(style: HairStyle, n: THREE.Vector3): { m: number; t: number } {
  const female = style === 'bob' || style === 'updo' || style === 'waves';
  const back = smooth(-0.75, 0.65, n.z);
  let line = lerp(female ? 0.5 : 0.45, female ? -0.72 : -0.5, back);
  if (style === 'silver') line = lerp(0.62, -0.45, back);
  if (style === 'updo') line = lerp(0.5, -0.45, back);
  // Sideburns for the gents; hair over the ears for the ladies.
  const side = smooth(0.7, 0.95, Math.abs(n.x)) * smooth(-0.55, -0.1, -Math.abs(n.z + 0.05));
  line -= side * (female ? 0.5 : 0.22);
  // Keep the face itself clear.
  const face = smooth(-0.3, -0.62, n.z) * smooth(0.82, 0.55, Math.abs(n.x));
  let m = smooth(line - 0.09, line + 0.1, n.y) * (1 - face * smooth(0.55, 0.3, n.y));
  if (style === 'silver') m *= 1 - 0.55 * smooth(0.7, 0.95, n.y) * smooth(0.2, -0.6, n.z);
  let t: number;
  switch (style) {
    case 'slick':
      t = 0.055 + 0.07 * smooth(0.2, 0.8, n.y) * smooth(0.1, -0.7, n.z) + 0.004 * Math.sin(n.x * 60);
      break;
    case 'part': {
      const parted = Math.exp(-(((n.x - 0.32) / 0.06) ** 2)) * smooth(0.25, 0.6, n.y) * smooth(0.4, -0.2, n.z);
      t = 0.06 + 0.045 * smooth(0.3, 0.8, n.y) * smooth(0.2, -0.6, n.z) * (n.x < 0.32 ? 1 : 0.4) - 0.04 * parted;
      break;
    }
    case 'crop':
      t = 0.035 + 0.012 * smooth(0.4, 0.9, n.y);
      break;
    case 'silver':
      t = 0.04 + 0.02 * smooth(-0.3, 0.3, n.y);
      break;
    case 'bob': {
      const edge = 1 - smooth(line + 0.05, line + 0.3, n.y);
      t = 0.1 + 0.018 * Math.sin(n.y * 16 + Math.atan2(n.x, n.z) * 2) + 0.09 * edge + 0.04 * smooth(0.3, 0.9, n.y) * smooth(0, -0.6, n.z);
      break;
    }
    case 'updo':
      t = 0.07 + 0.012 * Math.sin(n.y * 18 + n.x * 6) + 0.05 * smooth(0.4, 0.9, n.y);
      break;
    case 'waves': {
      const edge = 1 - smooth(line + 0.05, line + 0.35, n.y);
      t = 0.12 + 0.025 * Math.sin(n.y * 13 - Math.atan2(n.x, n.z) * 3) + 0.06 * edge + 0.05 * smooth(0.3, 0.9, n.y);
      break;
    }
  }
  m = clamp01(m);
  return { m, t };
}

function hairShell(style: HairStyle, h: HeadShape, detail: number): THREE.BufferGeometry {
  const p = new THREE.Vector3();
  return sculpt(detail ? 58 : 24, detail ? 44 : 18, (n, out) => {
    const { m, t } = hairField(style, n);
    headPoint(h, n, p);
    out.copy(p).multiplyScalar(lerp(0.982, 1 + t, m * m * (3 - 2 * m)));
  });
}

/** Long waves falling over the shoulders, behind and beside the neck. */
function hairCurtain(detail: number): THREE.BufferGeometry {
  const segs = detail ? 28 : 16;
  const keys: Ring[] = [
    { y: 0.0, rx: 0.088, rzf: 0.05, rzb: 0.11, cz: 0.01 },
    { y: -0.07, rx: 0.1, rzf: 0.045, rzb: 0.115, cz: 0.02 },
    { y: -0.15, rx: 0.13, rzf: 0.04, rzb: 0.12, cz: 0.03, n: 2.4 },
    { y: -0.23, rx: 0.14, rzf: 0.03, rzb: 0.11, cz: 0.04, n: 2.6 },
  ];
  const g = tube(keys, { segments: segs, sub: detail ? 3 : 2 });
  // Waves, and tuck the front out of sight behind the jaw and neck.
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const a = Math.atan2(x, z);
    const wave = 1 + 0.06 * Math.sin(y * 55 + a * 3);
    const front = smooth(1.5, 2.4, Math.abs(a));
    pos.setXYZ(i, x * wave * (1 - 0.6 * front), y, z * wave * (1 - 0.7 * front) + 0.03 * front);
  }
  g.computeVertexNormals();
  return g;
}

function fedora(detail: number): THREE.BufferGeometry {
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
  const g = new THREE.LatheGeometry(pts, detail ? 36 : 20);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const m = mergeVertices(g, 1e-6);
  g.dispose();
  const pos = m.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const a = Math.atan2(x, z);
    // Snap brim: down at the front and back, up at the sides.
    if (r > 0.09) y += (r - 0.09) * 0.22 * -Math.cos(2 * a) - (r - 0.09) * 0.16 * smooth(0.5, -1, Math.cos(a));
    // Front pinch on the crown.
    if (y > 0.09 && r < 0.09) {
      const front = smooth(0, -1, Math.cos(a));
      x *= 1 - 0.18 * front * smooth(0.09, 0.16, y);
    }
    // Narrow side to side, long front to back.
    x *= 0.9;
    z *= 1.08;
    pos.setXYZ(i, x, y, z);
  }
  m.computeVertexNormals();
  return m;
}

// ---------------------------------------------------------------------------
// The figure
// ---------------------------------------------------------------------------

export interface FigureGeometry {
  geometry: THREE.BufferGeometry;
  /** Each bone's offset from its parent at rest. */
  offsets: THREE.Vector3[];
  /** Inverse bind matrices, in the figure's own space. */
  inverses: THREE.Matrix4[];
}

const geometryCache = new Map<string, FigureGeometry>();

/** Detail: 0 low, 1 balanced, 2 ultra. */
export function figureGeometry(look: Look, seated: boolean, detail: number): FigureGeometry {
  const key = `${JSON.stringify(look)}|${seated && (look.outfit === 'dress' || look.outfit === 'gown')}|${detail}`;
  const hit = geometryCache.get(key);
  if (hit) return hit;
  const built = buildFigure(look, seated, detail);
  geometryCache.set(key, built);
  return built;
}

function buildFigure(L: Look, seated: boolean, detail: number): FigureGeometry {
  const D = FIGURE_DIMS;
  const female = L.female;
  const shoulderX = (female ? 0.165 : 0.186) * (0.94 + 0.06 * L.build);
  const hipX = female ? 0.088 : 0.095;
  const offsets = [
    new THREE.Vector3(0, D.hipStand, 0),
    new THREE.Vector3(-hipX, 0, 0),
    new THREE.Vector3(0, -D.thigh, 0),
    new THREE.Vector3(hipX, 0, 0),
    new THREE.Vector3(0, -D.thigh, 0),
    new THREE.Vector3(-shoulderX, 0.455, 0),
    new THREE.Vector3(0, -D.upperArm, 0),
    new THREE.Vector3(0, -D.forearm, 0),
    new THREE.Vector3(shoulderX, 0.455, 0),
    new THREE.Vector3(0, -D.upperArm, 0),
    new THREE.Vector3(0, -D.forearm, 0),
    new THREE.Vector3(0, D.head, 0),
  ];
  const rest = offsets.map((o, i) => {
    const v = o.clone();
    for (let p = PARENT[i]; p >= 0; p = PARENT[p]) v.add(offsets[p]);
    return v;
  });
  const inverses = rest.map((r) => new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z));
  const B = new Builder(rest);
  const seg = detail === 0 ? 14 : detail === 1 ? 26 : 34;
  const limbSeg = detail === 0 ? 8 : detail === 1 ? 14 : 18;

  const coat: Finish = [L.coat, Math.max(0.65, L.coatRoughness), Math.min(0.12, L.coatMetalness)];
  const silk: Finish = [L.lapel, 0.3, Math.max(0.35, L.coatMetalness)];
  const shirt: Finish = [L.shirt, 0.62, 0.02];
  const trousers: Finish = [L.trousers, 0.72, 0.04];
  const skin: Finish = [L.skin, 0.5, 0.0, 0.07];
  const stocking: Finish = [shade(L.skin, 0.45, '#1a1210'), 0.38, 0.05, 0.03];
  const shoe: Finish = female ? [L.accent === '#f3efe6' ? '#0b0b0e' : shade(L.coat, 0.3), 0.22, 0.4] : ['#060607', 0.18, 0.55];
  const accent: Finish = [L.accent, 0.3, 0.6];
  // Matte, never glowing: glossy faceted hair threw coloured square speculars.
  const hair: Finish = [L.hair, 0.78, 0, 0];
  const lining: Finish = [shade(L.coat, 0.55), 0.8, 0.0];
  const dressy = L.outfit === 'dress' || L.outfit === 'gown';
  const jacketed = L.outfit === 'suit' || L.outfit === 'tuxedo' || L.outfit === 'dinner';
  const build = L.build;

  // ---- torso ----
  const torsoKeys: Ring[] = female
    ? [
        { y: -0.12, rx: 0.172, rzf: 0.118, rzb: 0.13, n: 2.2 },
        { y: -0.02, rx: 0.168, rzf: 0.112, rzb: 0.125, n: 2.2 },
        { y: 0.09, rx: 0.142, rzf: 0.095, rzb: 0.1, n: 2.2 },
        { y: 0.17, rx: 0.126, rzf: 0.088, rzb: 0.09, n: 2.3 },
        { y: 0.26, rx: 0.138, rzf: 0.106, rzb: 0.092, n: 2.4 },
        { y: 0.33, rx: 0.152, rzf: 0.13, rzb: 0.092, n: 2.4 },
        { y: 0.39, rx: 0.158, rzf: 0.106, rzb: 0.088, n: 2.6 },
        { y: 0.435, rx: 0.17, rzf: 0.082, rzb: 0.078, n: 2.8 },
        { y: 0.47, rx: 0.135, rzf: 0.062, rzb: 0.066, n: 2.5 },
        { y: 0.5, rx: 0.07, rzf: 0.048, rzb: 0.052, n: 2.1 },
        { y: 0.52, rx: 0.046, rzf: 0.044, rzb: 0.046 },
      ]
    : [
        { y: -0.17, rx: 0.171, rzf: 0.12, rzb: 0.114, n: 2.2 },
        { y: -0.06, rx: 0.168, rzf: 0.116, rzb: 0.113, n: 2.2 },
        { y: 0.05, rx: 0.16, rzf: 0.108, rzb: 0.108, n: 2.3 },
        { y: 0.15, rx: 0.156 * build, rzf: 0.106, rzb: 0.104, n: 2.4 },
        { y: 0.25, rx: 0.17 * build, rzf: 0.117, rzb: 0.108, n: 2.5 },
        { y: 0.34, rx: 0.188 * build, rzf: 0.122, rzb: 0.11, n: 2.7 },
        { y: 0.405, rx: 0.196 * build, rzf: 0.108, rzb: 0.104, n: 2.8 },
        { y: 0.448, rx: 0.198 * build, rzf: 0.09, rzb: 0.09, n: 2.9 },
        { y: 0.482, rx: 0.155, rzf: 0.068, rzb: 0.074, n: 2.5 },
        { y: 0.508, rx: 0.085, rzf: 0.056, rzb: 0.062, n: 2.1 },
        { y: 0.528, rx: 0.052, rzf: 0.05, rzb: 0.05 },
      ];
  const front = new FrontSurface(torsoKeys);
  // Bodice line, waistcoat top, shirt.
  const neckline = 0.385;
  const vestTop = 0.428;
  B.add(tube(torsoKeys, { segments: seg + 6, sub: detail ? 3 : 2 }), coat, BONE.body, {
    paint: (p) => {
      if (dressy && p.y > neckline) return skin;
      if (L.outfit === 'vest') {
        // A waistcoat: deep V at the front, cut away under the arms, satin back.
        const sideways = Math.abs(p.x) / (Math.abs(p.x) + Math.abs(p.z) + 1e-6);
        const top = p.z > 0 ? vestTop + 0.01 : lerp(vestTop, 0.36, smooth(0.45, 0.8, sideways));
        if (p.y > top) return shirt;
        if (p.z < 0 && p.y > 0.3 && Math.abs(p.x) < 0.004 + (p.y - 0.3) * 0.42) return shirt;
        if (p.z > 0.02 && p.y > 0.0) return silk;
      }
      return coat;
    },
  });

  // ---- shirt front, lapels, tie (gents and the vest wearers) ----
  if (!dressy) {
    const vTop = 0.505;
    const vBottom = L.outfit === 'vest' ? 0.3 : L.outfit === 'tuxedo' || L.outfit === 'dinner' ? 0.13 : 0.19;
    const vHalf = (y: number) => 0.004 + (y - vBottom) * (L.outfit === 'vest' ? 0.42 : 0.29);
    B.add(
      ribbon(front, (t) => {
        const y = lerp(vBottom - 0.01, vTop, t);
        const w = Math.min(0.06, vHalf(y) + 0.008);
        return [y, -w, w];
      }, 0.0012, 12, 6),
      shirt,
      BONE.body
    );
    // Studs or buttons down the shirt.
    for (const y of [0.33, 0.27, 0.21].filter((y) => y > vBottom + 0.02)) {
      const pt = front.point(0, y, 0.0025);
      B.add(ellipsoid(0.0035, 0.0035, 0.002, 6, 4), L.outfit === 'tuxedo' ? ['#0a0a0c', 0.2, 0.6] : shirt, BONE.body, {
        p: [pt.x, pt.y, pt.z],
      });
    }
    if (L.outfit !== 'vest') {
      // Notched (or shawl, for evening) lapels lying over the jacket either side of the V.
      const shawl = L.outfit === 'tuxedo' || L.outfit === 'dinner';
      for (const side of [-1, 1]) {
        B.add(
          ribbon(front, (t) => {
            const y = lerp(vBottom - 0.005, vTop - 0.006, t);
            const inner = vHalf(y) - 0.002;
            const notch = shawl ? 1 : 1 - 0.55 * gauss(0, y - 0.43, 1, 0.012);
            const width = (0.016 + 0.05 * smooth(vBottom, 0.4, y) * (1 - smooth(0.44, 0.505, y) * 0.55)) * notch;
            return side > 0 ? [y, inner, inner + width] : [y, -inner - width, -inner];
          }, 0.0045, 14, 3),
          silk,
          BONE.body
        );
      }
      // Pocket square and a buttoned waist.
      const sq = front.point(0.105, 0.335, 0.004);
      B.add(new THREE.ConeGeometry(0.014, 0.022, 3), accent, BONE.body, { p: [sq.x, sq.y + 0.008, sq.z], r: [0.15, 0, 0] });
      const btn = front.point(0, vBottom - 0.025, 0.003);
      B.add(ellipsoid(0.0065, 0.0065, 0.003, 8, 6), ['#0b0b0d', 0.3, 0.5], BONE.body, { p: [btn.x, btn.y, btn.z] });
    } else {
      for (const y of [0.24, 0.18, 0.12, 0.06]) {
        const pt = front.point(0, y, 0.0025);
        B.add(ellipsoid(0.0055, 0.0055, 0.0025, 8, 6), accent, BONE.body, { p: [pt.x, pt.y, pt.z] });
      }
    }
    // Neckwear.
    if (L.neckwear === 'tie') {
      B.add(
        ribbon(front, (t) => {
          const y = lerp(vBottom + 0.005, 0.478, t);
          const w = 0.012 + 0.011 * smooth(0.48, vBottom, y) - 0.004 * smooth(0.46, 0.478, y);
          return [y, -w, w];
        }, 0.0028, 12, 3),
        accent,
        BONE.body
      );
      const knot = front.point(0, 0.488, 0.006);
      B.add(ellipsoid(0.013, 0.012, 0.008, 8, 6), accent, BONE.body, { p: [knot.x, knot.y, knot.z] });
    } else if (L.neckwear === 'bow') {
      const knot = front.point(0, 0.49, 0.008);
      for (const side of [-1, 1]) {
        B.add(new THREE.ConeGeometry(0.017, 0.038, 4), accent, BONE.body, {
          p: [knot.x + side * 0.019, knot.y, knot.z],
          r: [0, 0, (side * Math.PI) / 2],
          s: [1, 1, 0.45],
        });
      }
      B.add(ellipsoid(0.007, 0.008, 0.006, 8, 6), accent, BONE.body, { p: [knot.x, knot.y, knot.z - 0.001] });
    }
    // Shirt collar round the neck.
    B.add(
      tube(
        [
          { y: 0.49, rx: 0.064, rzf: 0.062, rzb: 0.064, cz: 0.004 },
          { y: 0.53, rx: 0.059, rzf: 0.057, rzb: 0.06, cz: 0.006 },
          { y: 0.552, rx: 0.057, rzf: 0.055, rzb: 0.059, cz: 0.007 },
        ],
        { segments: seg, sub: 1 }
      ),
      shirt,
      BONE.body,
      { weights: (p) => [BONE.body, BONE.head, smooth(0.5, 0.62, p.y) * 0.35] }
    );
    // Its inner face, so the open top reads as a folded collar.
    B.add(
      tube(
        [
          { y: 0.5, rx: 0.061, rzf: 0.059, rzb: 0.061, cz: 0.004 },
          { y: 0.551, rx: 0.055, rzf: 0.053, rzb: 0.057, cz: 0.007 },
        ],
        { segments: seg, sub: 1, inside: true }
      ),
      shirt,
      BONE.body,
      { weights: (p) => [BONE.body, BONE.head, smooth(0.5, 0.62, p.y) * 0.35] }
    );
  }

  // ---- hips: trousers, or a skirt ----
  if (!dressy) {
    B.add(
      tube(
        [
          { y: -0.135, rx: 0.06, rzf: 0.05 },
          { y: -0.12, rx: 0.135, rzf: 0.085, rzb: 0.09 },
          { y: -0.06, rx: 0.162, rzf: 0.106, rzb: 0.112 },
          { y: 0.04, rx: 0.158, rzf: 0.104, rzb: 0.108 },
        ],
        { segments: seg, sub: 2, capBottom: true }
      ),
      trousers,
      BONE.body
    );
  } else {
    const gown = L.outfit === 'gown';
    const shortSkirt = seated;
    const skirtKeys: Ring[] = shortSkirt
      ? [
          { y: -0.16, rx: 0.19, rzf: 0.15, rzb: 0.15 },
          { y: -0.1, rx: 0.182, rzf: 0.13, rzb: 0.138 },
          { y: -0.02, rx: 0.171, rzf: 0.114, rzb: 0.126 },
        ]
      : gown
        ? [
            { y: -0.9, rx: 0.3, rzf: 0.3, rzb: 0.36, cz: 0.04 },
            { y: -0.75, rx: 0.2, rzf: 0.19, rzb: 0.22, cz: 0.02 },
            { y: -0.5, rx: 0.155, rzf: 0.13, rzb: 0.14 },
            { y: -0.25, rx: 0.17, rzf: 0.125, rzb: 0.142 },
            { y: -0.1, rx: 0.178, rzf: 0.12, rzb: 0.134 },
            { y: -0.02, rx: 0.171, rzf: 0.114, rzb: 0.126 },
          ]
        : [
            { y: -0.52, rx: 0.205, rzf: 0.17, rzb: 0.17 },
            { y: -0.36, rx: 0.192, rzf: 0.152, rzb: 0.158 },
            { y: -0.2, rx: 0.183, rzf: 0.134, rzb: 0.145 },
            { y: -0.08, rx: 0.177, rzf: 0.12, rzb: 0.132 },
            { y: -0.02, rx: 0.171, rzf: 0.114, rzb: 0.126 },
          ];
    B.add(tube(skirtKeys, { segments: seg + 6, sub: detail ? 3 : 2 }), coat, BONE.body);
    B.add(
      tube(
        skirtKeys.map((r) => ({ ...r, rx: r.rx * 0.985, rzf: r.rzf * 0.985, rzb: (r.rzb ?? r.rzf) * 0.985 })),
        { segments: seg, sub: 1, inside: true }
      ),
      lining,
      BONE.body
    );
    if (seated) {
      // Something to sit on under the short skirt.
      B.add(ellipsoid(0.16, 0.07, 0.12, 14, 8), coat, BONE.body, { p: [0, -0.1, 0] });
    }
  }

  // ---- neck ----
  B.add(
    tube(
      [
        { y: 0.46, rx: 0.05, rzf: 0.048, rzb: 0.05, cz: 0.004 },
        { y: 0.54, rx: female ? 0.042 : 0.049, rzf: female ? 0.042 : 0.047, rzb: 0.048, cz: 0.006 },
        { y: 0.6, rx: female ? 0.04 : 0.047, rzf: 0.044, rzb: 0.046, cz: 0.01 },
        { y: 0.64, rx: 0.045, rzf: 0.04, rzb: 0.05, cz: 0.016 },
      ],
      { segments: limbSeg + 4, sub: 2 }
    ),
    skin,
    BONE.body,
    { weights: (p) => [BONE.body, BONE.head, smooth(0.52, 0.63, p.y)] }
  );
  if (L.neckwear === 'pearls' || L.neckwear === 'choker') {
    const choker = L.neckwear === 'choker';
    const beads = choker ? 0 : 22;
    if (choker) {
      B.add(new THREE.TorusGeometry(0.045, 0.006, 6, 24), ['#0b0b0e', 0.4, 0.2], BONE.body, {
        p: [0, 0.535, 0.006],
        r: [Math.PI / 2, 0, 0],
      });
      const gem = front.point(0, 0.505, 0.008);
      B.add(new THREE.OctahedronGeometry(0.01, 0), [L.accent, 0.1, 0.5, 0.25], BONE.body, { p: [0, 0.52, gem.z + 0.004] });
    }
    for (let i = 0; i < beads; i++) {
      const a = (i / beads) * Math.PI * 2;
      const r = 0.062;
      const y = 0.49 - 0.04 * Math.max(0, -Math.cos(a));
      B.add(ellipsoid(0.0062, 0.0062, 0.0062, 6, 4), ['#f3efe6', 0.18, 0.25, 0.08], BONE.body, {
        p: [Math.sin(a) * r * 1.12, y, Math.cos(a) * r * (Math.cos(a) < 0 ? 1.3 : 1) + 0.004],
      });
    }
  }

  // ---- head ----
  const H = headShape(female);
  const face = faceLookup(female);
  const hs = detail === 0 ? [26, 20] : detail === 1 ? [44, 34] : [56, 42];
  const headGeo = sculpt(hs[0], hs[1], (n, out) => headPoint(H, n, out));
  const stubble = L.stubble ? shade(L.skin, 0.28, '#3a3a44') : null;
  // Painted modelling of the face: warm cheeks and nose, shadowed sockets and
  // under the brow, a darker jaw line and a cooler shaved chin for the gents.
  const skinCol = new THREE.Color(L.skin);
  const warmCol = new THREE.Color(female ? '#d8665e' : '#c8685a');
  const shadowCol = new THREE.Color(shade(L.skin, 0.55, '#2a1410'));
  const faceCol = new THREE.Color();
  const shaveCol = new THREE.Color(shade(L.skin, 0.12, '#5a6070'));
  B.add(headGeo, skin, BONE.head, {
    paint: (p) => {
      if (stubble && p.y < -0.035 && p.z < 0.03) {
        const k = smooth(-0.035, -0.06, p.y);
        if (k > 0.5) return [stubble, 0.55, 0, 0.06];
      }
      const fr = smooth(0.0, -0.06, p.z);
      const ax = Math.abs(p.x);
      const cheek = gauss(ax - 0.043, p.y + 0.028, 0.016, 0.014) * fr;
      const nose = gauss(p.x, p.y + 0.035, 0.008, 0.01) * fr;
      const socket = gauss(ax - 0.031, p.y - 0.012, 0.017, 0.011) * fr;
      const brow = gauss(ax - 0.03, p.y - 0.026, 0.02, 0.005) * fr * 0.5;
      const under = smooth(-0.06, -0.1, p.y) * 0.5 + smooth(0.02, 0.08, p.z) * 0.12;
      faceCol.copy(skinCol);
      faceCol.lerp(warmCol, Math.min(0.4, (female ? 0.32 : 0.2) * cheek + 0.18 * nose));
      if (!female && !stubble) faceCol.lerp(shaveCol, 0.22 * gauss(p.x, p.y + 0.075, 0.03, 0.018) * fr);
      faceCol.lerp(shadowCol, Math.min(0.5, 0.42 * socket + 0.25 * brow + 0.3 * under));
      return ['#' + faceCol.getHexString(), 0.5 - 0.12 * nose - 0.06 * cheek, 0, 0.07];
    },
  });
  // Nose: one smooth wedge from the bridge to a softly rounded tip, with small wings.
  const nz = (x: number, y: number) => face.z(x, y);
  const noseScale = female ? 0.84 : 1;
  {
    const nose = sculpt(detail ? 16 : 10, detail ? 14 : 8, (n, out) => {
      // u: 0 at the bridge, 1 at the tip.
      const u = (1 - n.y) / 2;
      const width = 0.0066 + 0.0072 * u * u;
      const depth = n.z < 0 ? 0.0035 + 0.0082 * Math.pow(u, 1.3) * (1 - 0.35 * smooth(0.85, 1, u)) : 0.003;
      out.set(n.x * (width + 0.0012) * noseScale, n.y * 0.024 * noseScale - 0.002 * u * u, n.z * depth * noseScale);
    });
    B.add(nose, skin, BONE.head, { p: [0, -0.02, nz(0, -0.02) + 0.003] });
    for (const s of [-1, 1]) {
      B.add(ellipsoid(0.0052 * noseScale, 0.0042 * noseScale, 0.0048, 8, 6), skin, BONE.head, {
        p: [s * 0.0098 * noseScale, -0.0415, nz(s * 0.01, -0.0415) - 0.0006],
      });
    }
  }
  // Mouth: lips laid almost flush with the face, parted by a thin shadow.
  {
    const lipColor = L.lips;
    const mz = nz(0, -0.062);
    // Smiling lifts and widens the corners and parts the lips a little.
    const smileAt = (cy: number) => (p: THREE.Vector3, out: THREE.Vector3) => {
      const u = Math.min(1, Math.abs(p.x) / 0.018);
      out.set(p.x * 0.18, 0.0055 * u * u + (cy > -0.0625 ? 0.0006 : -0.0014) * (1 - u), 0.0012 * u);
    };
    // Upper lip: thin, with a cupid's bow and tapering into the corners.
    const upper = sculpt(16, 8, (n, out) => {
      const ax = Math.abs(n.x);
      const bow = 0.0012 * gauss(ax - 0.35, 0, 0.18, 1) * Math.max(0, n.y);
      out.set(n.x * (female ? 0.0165 : 0.0168), n.y * (female ? 0.0042 : 0.0034) * (1 - 0.55 * ax * ax) + bow, n.z * 0.0022 * (1 - 0.6 * ax * ax));
    });
    B.add(upper, [lipColor, 0.38, 0.05, 0.03], BONE.head, {
      p: [0, -0.0592, nz(0, -0.0592) + 0.0008],
      smile: smileAt(-0.0585),
    });
    // Lower lip: fuller in the middle, shorter than the upper.
    const lower = sculpt(16, 8, (n, out) => {
      const ax = Math.abs(n.x);
      out.set(n.x * (female ? 0.0142 : 0.0136), n.y * (female ? 0.0055 : 0.0044) * (1 - 0.5 * ax * ax), n.z * 0.0026 * (1 - 0.55 * ax * ax));
    });
    B.add(lower, [lipColor, 0.34, 0.05, 0.03], BONE.head, {
      p: [0, -0.0668, nz(0, -0.0668) + 0.001],
      smile: smileAt(-0.0668),
      open: (_, out) => out.set(0, -0.0085, 0.0012),
    });
    // The open mouth: a dark interior that shows as the lower lip drops.
    B.add(ellipsoid(female ? 0.012 : 0.0125, 0.0038, 0.0015, 10, 6), ['#2a0e0c', 0.7, 0, 0], BONE.head, {
      p: [0, -0.064, mz + 0.0035],
      open: (_, out) => out.set(0, -0.0015, -0.0034),
    });
    B.add(capsule(0.0008, female ? 0.026 : 0.027, 2, 4), ['#4a1814', 0.6, 0], BONE.head, {
      p: [0, -0.0625, mz - 0.0018],
      r: [0, 0, Math.PI / 2],
      smile: (p, out) => {
        const u = Math.min(1, Math.abs(p.x) / 0.015);
        out.set(p.x * 0.18, 0.005 * u * u, 0.001 * u);
      },
    });
    if (L.mustache) {
      B.add(capsule(0.0024, 0.028, 2, 6), hair, BONE.head, {
        p: [0, -0.0508, nz(0, -0.05) - 0.002],
        r: [0, 0, Math.PI / 2],
        s: [1, 1, 0.8],
      });
    }
  }
  // Eyes, lids, lashes and brows.
  for (const s of [-1, 1]) {
    const ex = s * 0.0305;
    const ey = 0.012;
    const ez = nz(ex, ey) + 0.0045;
    B.add(ellipsoid(0.0118, 0.0074, 0.0062, 12, 8), ['#d9d0c3', 0.25, 0, 0.03], BONE.head, { p: [ex, ey, ez] });
    B.add(ellipsoid(0.0061, 0.0061, 0.0026, 10, 6), [L.eyes, 0.12, 0.1, 0.02], BONE.head, { p: [ex, ey - 0.0004, ez - 0.0052] });
    B.add(ellipsoid(0.0028, 0.0028, 0.0012, 8, 4), ['#050404', 0.08, 0, 0], BONE.head, { p: [ex, ey - 0.0004, ez - 0.0074] });
    // A catchlight, so the eyes read as wet and alive.
    B.add(ellipsoid(0.0012, 0.0012, 0.0006, 6, 4), ['#ffffff', 0.05, 0, 0.9], BONE.head, {
      p: [ex + 0.0018, ey + 0.0016, ez - 0.0086],
    });
    // Hooded upper lid: skin over the top of the eye, and a dark lash line along its
    // edge. Blinking pulls the lid's lower edge down over the eye.
    const lidTop = ey + 0.0054 + 0.0068;
    const close = (p: THREE.Vector3, out: THREE.Vector3) => {
      const w = clamp01((lidTop - p.y) / 0.0136);
      out.set(0, -0.0112 * w, -0.0034 * w);
    };
    B.add(ellipsoid(0.0128, 0.0068, 0.0068, 12, 6), skin, BONE.head, { p: [ex, ey + 0.0054, ez - 0.0012], blink: close });
    B.add(arc(0.0122, female ? 0.0017 : 0.0011, Math.PI * 0.78), ['#120c0a', 0.5, 0], BONE.head, {
      p: [ex, ey - 0.0016, ez - 0.0068],
      s: [1, 0.55, 1],
      blink: (_, out) => out.set(0, -0.0068, 0.0006),
    });
    // Lower lid, for an almond-shaped eye rather than a round stare.
    B.add(ellipsoid(0.0122, 0.0036, 0.0058, 12, 6), skin, BONE.head, {
      p: [ex, ey - 0.0068, ez - 0.0002],
      blink: (_, out) => out.set(0, 0.0012, 0),
    });
    if (female) {
      B.add(capsule(0.0012, 0.006, 2, 4), ['#120c0a', 0.5, 0], BONE.head, {
        p: [ex + s * 0.0135, ey + 0.002, ez - 0.0035],
        r: [0, 0, s * 1.0],
      });
    }
    B.add(arc(female ? 0.022 : 0.021, female ? 0.0018 : 0.0029, female ? 1.15 : 1.0, 8), [shade(L.hair, 0.15), 0.6, 0], BONE.head, {
      p: [ex + s * 0.002, female ? 0.026 : 0.027, nz(ex, 0.035) - 0.001],
      r: [0, s * 0.28, s * (female ? -0.12 : -0.06)],
      s: [1, female ? 0.55 : 0.4, 1],
    });
  }
  // Ears.
  for (const s of [-1, 1]) {
    B.add(ellipsoid(0.0105, 0.028, 0.018, 10, 8), skin, BONE.head, {
      p: [s * H.a * 0.97, -0.012, 0.006],
      r: [0.1, s * 0.25, 0],
    });
  }
  // Hair.
  B.add(hairShell(L.hairStyle, H, detail), hair, BONE.head);
  if (L.hairStyle === 'waves') B.add(hairCurtain(detail), hair, BONE.head, { weights: (p) => [BONE.head, BONE.body, smooth(-0.08, -0.22, p.y) * 0.7] });
  if (L.hairStyle === 'updo') {
    B.add(ellipsoid(0.047, 0.04, 0.042, 14, 10), hair, BONE.head, { p: [0, 0.03, H.c + 0.02] });
    B.add(new THREE.TorusGeometry(0.03, 0.006, 6, 16), accent, BONE.head, { p: [0, 0.03, H.c + 0.032], r: [0.2, 0, 0] });
  }
  // Hats.
  if (L.hat === 'fedora') {
    const hatFinish: Finish = [L.hatColor, 0.68, 0.06];
    B.add(fedora(detail), hatFinish, BONE.head, { p: [0, 0.012, 0.004], r: [-0.07, 0, 0.04] });
    const band = new THREE.CylinderGeometry(0.0845, 0.0865, 0.018, detail ? 30 : 18, 1, true);
    band.scale(0.9, 1, 1.08);
    B.add(band, accent, BONE.head, { p: [0, 0.012 + 0.062, 0.004], r: [-0.07, 0, 0.04] });
  } else if (L.hat === 'pillbox') {
    B.add(new THREE.CylinderGeometry(0.05, 0.053, 0.036, 20), [L.hatColor, 0.5, 0.1], BONE.head, {
      p: [0.036, 0.118, -0.004],
      r: [0.12, 0, -0.32],
    });
    B.add(ellipsoid(0.016, 0.022, 0.006, 8, 6), accent, BONE.head, { p: [0.072, 0.118, -0.03], r: [0, 0.5, -0.5] });
  } else if (L.hat === 'cap') {
    B.add(ellipsoid(0.098, 0.05, 0.108, 22, 12), [L.hatColor, 0.85, 0.02], BONE.head, { p: [0, 0.07, 0.004], r: [-0.12, 0, 0] });
    const bill = new THREE.CylinderGeometry(0.06, 0.06, 0.008, 18, 1, false, Math.PI / 2, Math.PI);
    B.add(bill, [L.hatColor, 0.85, 0.02], BONE.head, { p: [0, 0.052, -0.072], r: [-0.18, 0, 0], s: [1.15, 1, 0.75] });
  }

  // ---- arms ----
  for (const side of [-1, 1] as const) {
    const shoulder = side < 0 ? BONE.shoulderL : BONE.shoulderR;
    const elbow = side < 0 ? BONE.elbowL : BONE.elbowR;
    const hand = side < 0 ? BONE.handL : BONE.handR;
    const bareArm = dressy;
    const sleeve: Finish = bareArm ? skin : L.outfit === 'vest' ? shirt : coat;
    const r0 = female ? 0.044 : 0.056 * build;
    const glove = L.gloves && bareArm;
    const fr = female ? 0.034 : r0 * 0.8;
    const forearmFinish: Finish = glove ? [L.gloves!, 0.32, 0.25] : sleeve;
    // One continuous sleeve from the shoulder to the wrist, in the shoulder's
    // space: it bends at the elbow instead of parting into two tubes.
    const E = -D.upperArm;
    const armKeys: Ring[] = [
      { y: 0.03, rx: r0 * 0.45, rzf: r0 * 0.5 },
      { y: 0.02, rx: r0 * 0.85, rzf: r0 * 0.9 },
      { y: -0.01, rx: r0 * (jacketed ? 1.04 : 0.98), rzf: r0 * 0.96 },
      { y: -0.07, rx: r0 * 1.02, rzf: r0 * 0.95 },
      { y: -0.18, rx: r0 * 0.9, rzf: r0 * 0.88 },
      { y: E + 0.02, rx: lerp(r0 * 0.83, fr, 0.4), rzf: lerp(r0 * 0.84, fr, 0.4) },
      ...(bareArm
        ? [
            { y: E - 0.06, rx: fr * 1.02, rzf: fr * 0.96 },
            { y: E - 0.2, rx: fr * 0.78, rzf: fr * 0.72 },
            { y: E - 0.275, rx: fr * 0.64, rzf: fr * 0.56 },
            { y: E - 0.3, rx: fr * 0.62, rzf: fr * 0.55 },
          ]
        : [
            { y: E - 0.07, rx: fr * 1.02, rzf: fr * 1.0 },
            { y: E - 0.2, rx: fr * 0.92, rzf: fr * 0.9 },
            { y: E - 0.245, rx: fr * 0.9, rzf: fr * 0.88 },
            { y: E - 0.252, rx: fr * 0.5, rzf: fr * 0.5 },
          ]),
    ];
    B.add(tube(armKeys, { segments: limbSeg + 2, sub: 3, capTop: true }), sleeve, shoulder, {
      paint: glove ? (p) => (p.y < E - 0.04 ? forearmFinish : sleeve) : undefined,
      weights: (p) => {
        if (p.y > -0.15) return [shoulder, BONE.body, smooth(-0.15, 0.03, p.y) * 0.5] as const;
        if (p.y > E - 0.12) return [shoulder, elbow, smooth(E + 0.055, E - 0.055, p.y)] as const;
        return [elbow, hand, smooth(E - 0.27, E - 0.31, p.y) * 0.5] as const;
      },
    });
    if (L.garter) {
      B.add(new THREE.TorusGeometry(r0 * 0.93, 0.0045, 5, limbSeg + 2), [L.garter, 0.4, 0.4], shoulder, {
        p: [0, -0.13, 0],
        r: [Math.PI / 2, 0, 0],
      });
    }
    if (!bareArm) {
      // Shirt cuff showing past the sleeve, a cufflink, and the wrist.
      const cuffR = fr * 0.8;
      B.add(
        tube(
          [
            { y: -0.226, rx: cuffR, rzf: cuffR * 0.95 },
            { y: -0.272, rx: cuffR, rzf: cuffR * 0.95 },
            { y: -0.276, rx: cuffR * 0.6, rzf: cuffR * 0.6 },
          ],
          { segments: limbSeg, sub: 1 }
        ),
        [L.cuff, 0.5, L.cuff === '#ece6da' ? 0.02 : 0.35],
        elbow
      );
      B.add(ellipsoid(0.0055, 0.0055, 0.0055, 6, 4), [L.accent, 0.2, 0.85], elbow, { p: [side * cuffR, -0.258, 0.004] });
      B.add(
        tube(
          [
            { y: -0.26, rx: 0.027, rzf: 0.022 },
            { y: -0.3, rx: 0.026, rzf: 0.021 },
          ],
          { segments: limbSeg, sub: 1 }
        ),
        skin,
        elbow,
        { weights: (p) => [elbow, hand, smooth(-0.27, -0.3, p.y) * 0.6] }
      );
    }
    if (side < 0 && L.watch) {
      B.add(new THREE.TorusGeometry(0.026, 0.0045, 5, 16), [L.watch.strap, 0.25, 0.8], elbow, {
        p: [0, -0.27, 0],
        r: [Math.PI / 2, 0, 0],
        s: [1, 1, 0.85],
      });
      B.add(new THREE.CylinderGeometry(0.012, 0.012, 0.005, 14), [L.watch.face, 0.15, 0.6, 0.08], elbow, {
        p: [side * -0.028, -0.27, 0],
        r: [0, 0, Math.PI / 2],
      });
    }
    // Hand: palm, four jointed fingers and a thumb. The palm faces the body.
    const hs2 = female ? 0.88 : 1;
    const handFinish: Finish = glove ? forearmFinish : skin;
    B.add(
      sculpt(detail ? 14 : 10, detail ? 10 : 8, (n, out) => {
        // Rounded slab, thicker at the knuckles' far edge.
        out.set(n.x * 0.016 * hs2 * (n.x * side < 0 ? 0.85 : 1), n.y * 0.047 * hs2, n.z * 0.039 * hs2 * (1 - 0.12 * Math.max(0, n.y)));
      }),
      handFinish,
      hand,
      { p: [0, -0.048 * hs2, 0], weights: (p) => [hand, elbow, smooth(-0.02, 0.012, p.y) * 0.5] }
    );
    const fingerR = (female ? 0.0068 : 0.0083) * hs2;
    const lengths = [0.074, 0.082, 0.077, 0.061];
    const curl = detail === 0 ? 0.25 : 0.35;
    if (detail === 0) {
      // One mitten for the fingers on Low.
      B.add(capsule(fingerR * 2.1, 0.05 * hs2, 3, 8), handFinish, hand, {
        p: [side * -0.004, -0.11 * hs2, 0],
        r: [0, 0, side * -curl],
        s: [0.55, 1, 1.85],
      });
    } else {
      lengths.forEach((len, i) => {
        const z = (-0.026 + i * 0.0175) * hs2;
        const baseY = (-0.088 + (i === 3 ? 0.006 : 0)) * hs2;
        const l1 = len * 0.52 * hs2;
        const l2 = len * 0.48 * hs2;
        const c1 = side * -(curl + 0.06 * i);
        // Proximal phalanx.
        const dx1 = Math.sin(c1) * l1;
        const dy1 = -Math.cos(c1) * l1;
        B.add(capsule(fingerR, l1, 2, 6), handFinish, hand, {
          p: [dx1 / 2, baseY + dy1 / 2, z],
          r: [0, 0, c1],
        });
        // Distal: bent further toward the palm.
        const c2 = c1 + side * -(curl * 0.9);
        B.add(capsule(fingerR * 0.92, l2, 2, 6), handFinish, hand, {
          p: [dx1 + (Math.sin(c2) * l2) / 2, baseY + dy1 - (Math.cos(c2) * l2) / 2, z],
          r: [0, 0, c2],
        });
        if (side > 0 && i === 2 && L.ring) {
          B.add(new THREE.TorusGeometry(fingerR * 1.25, fingerR * 0.35, 5, 12), [L.ring.band, 0.2, 0.9], hand, {
            p: [dx1 * 0.35, baseY + dy1 * 0.35, z],
            r: [Math.PI / 2, 0, c1],
          });
          B.add(new THREE.OctahedronGeometry(fingerR * 0.8, 0), [L.ring.stone, 0.08, 0.3, 0.6], hand, {
            p: [dx1 * 0.35 + side * fingerR * 1.4, baseY + dy1 * 0.35, z],
          });
        }
      });
    }
    // Thumb, from the heel of the palm toward the front.
    const tl = 0.052 * hs2;
    const td = new THREE.Vector3(side * -0.35, -0.72, -0.6).normalize();
    const tq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), td);
    const te = new THREE.Euler().setFromQuaternion(tq);
    B.add(capsule(fingerR * 1.15, tl, 2, 6), handFinish, hand, {
      p: [side * -0.006 + (td.x * tl) / 2, -0.03 * hs2 + (td.y * tl) / 2, -0.028 * hs2 + (td.z * tl) / 2],
      r: [te.x, te.y, te.z],
    });
  }

  // ---- legs ----
  for (const side of [-1, 1] as const) {
    const hip = side < 0 ? BONE.hipL : BONE.hipR;
    const knee = side < 0 ? BONE.kneeL : BONE.kneeR;
    const legFinish: Finish = dressy ? coat : trousers;
    const tr = female ? 0.078 : 0.083;
    B.add(
      tube(
        [
          { y: 0.06, rx: tr * 0.85, rzf: tr * 0.9 },
          { y: 0.0, rx: tr, rzf: tr * 1.02 },
          { y: -0.2, rx: tr * 0.9, rzf: tr * 0.92 },
          { y: -0.38, rx: tr * 0.72, rzf: tr * 0.74 },
          { y: -0.45, rx: tr * 0.68, rzf: tr * 0.7 },
        ],
        { segments: limbSeg, sub: 2, capTop: true }
      ),
      legFinish,
      hip,
      {
        paint: dressy ? (p) => (p.y < -0.36 ? stocking : coat) : undefined,
        weights: (p) =>
          p.y > -0.2 ? ([hip, BONE.body, clamp01(p.y / 0.08) * 0.35] as const) : intoChild(hip, knee, D.thigh, 0.05)(p),
      }
    );
    const shinFinish: Finish = female ? stocking : trousers;
    const sr = female ? 0.044 : 0.06;
    const shinKeys: Ring[] = female
      ? [
          { y: 0.03, rx: sr * 1.05, rzf: sr * 1.05 },
          { y: -0.1, rx: sr * 1.12, rzf: sr * 1.15, cz: 0.006 },
          { y: -0.3, rx: sr * 0.7, rzf: sr * 0.72 },
          { y: -0.405, rx: sr * 0.55, rzf: sr * 0.6 },
        ]
      : [
          { y: 0.03, rx: sr * 1.02, rzf: sr },
          { y: -0.15, rx: sr * 0.92, rzf: sr * 0.9 },
          { y: -0.36, rx: sr * 0.86, rzf: sr * 0.88 },
          { y: -0.405, rx: sr * 0.9, rzf: sr * 0.95, cz: -0.006 },
        ];
    B.add(tube(shinKeys, { segments: limbSeg, sub: 2 }), shinFinish, knee, {
      weights: (p) => intoParent(knee, hip, 0.05)(p),
    });
    // Shoes: a cap-toe oxford, or a pointed pump on a heel.
    if (female) {
      const pump = sculpt(14, 10, (n, out) => {
        const toe = smooth(0.1, -1, n.z);
        out.set(n.x * 0.032 * (1 - 0.55 * toe * toe), n.y * 0.028 * (1 - 0.3 * toe), n.z * (n.z < 0 ? 0.1 : 0.045));
        out.y = Math.max(out.y, -0.022);
      });
      B.add(pump, shoe, knee, { p: [0, -0.418, -0.055], r: [-0.32, 0, 0] });
      B.add(new THREE.CylinderGeometry(0.006, 0.004, 0.07, 6), shoe, knee, { p: [0, -0.43, -0.01], r: [0.1, 0, 0] });
      B.add(ellipsoid(0.03, 0.022, 0.03, 8, 6), stocking, knee, { p: [0, -0.4, -0.006] });
    } else {
      const oxford = sculpt(16, 12, (n, out) => {
        const toe = smooth(0.2, -1, n.z);
        out.set(n.x * 0.047 * (1 - 0.28 * toe * toe), n.y * 0.042 * (1 - 0.35 * toe), n.z * (n.z < 0 ? 0.168 : 0.062));
        out.y = Math.max(out.y, -0.03);
      });
      B.add(oxford, shoe, knee, { p: [0, -0.433, -0.07] });
    }
  }

  const geometry = B.build();
  geometry.computeBoundingSphere();
  return { geometry, offsets, inverses };
}
