#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, '..');
const modelsDir = path.join(webDir, 'public', 'models');
const manifestJsonPath = path.join(modelsDir, 'manifest.json');
const manifestTsPath = path.join(webDir, 'src', 'three', 'assetManifest.ts');

// ---------------------------------------------------------------------------
// Procedural PNG PBR Texture Synthesis (zero external deps, pure Node zlib)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePngRgba(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function hash2d(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function smoothNoise(u, v, freq, seed) {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const w = freq;
  const a = hash2d(((ix % w) + w) % w, ((iy % w) + w) % w, seed);
  const b = hash2d((((ix + 1) % w) + w) % w, ((iy % w) + w) % w, seed);
  const c = hash2d(((ix % w) + w) % w, (((iy + 1) % w) + w) % w, seed);
  const d = hash2d((((ix + 1) % w) + w) % w, (((iy + 1) % w) + w) % w, seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

function fbm(u, v, baseFreq, seed, octaves = 3) {
  let sum = 0;
  let amp = 0.55;
  let norm = 0;
  let f = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += smoothNoise(u, v, f, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

function buildNormalFromHeight(heightMap, size, strength = 2.0) {
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (heightMap[y * size + xp] - heightMap[y * size + xm]) * strength;
      const dy = (heightMap[yp * size + x] - heightMap[ym * size + x]) * strength;
      const len = Math.hypot(-dx, -dy, 1);
      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      rgba[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      rgba[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      rgba[idx + 3] = 255;
    }
  }
  return encodePngRgba(size, size, rgba);
}

const PBR_CACHE = new Map();

function getPbrTextures(key) {
  if (PBR_CACHE.has(key)) return PBR_CACHE.get(key);
  const spec = PALETTE[key];
  if (!spec || spec.emissiveFactor) return null;
  const size = 128;
  const base = Buffer.alloc(size * size * 4);
  const mr = Buffer.alloc(size * size * 4); // G = roughness, B = metallic
  const heights = new Float32Array(size * size);
  const [br, bg, bb] = spec.baseColorFactor;
  const rough = spec.roughnessFactor ?? 0.5;
  const metal = spec.metallicFactor ?? 0.2;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0.5;
      let shade = 1.0;
      let rMod = 0;
      if (key === 'mahogany' || key === 'darkWood') {
        const grain = Math.sin((v * 14 + fbm(u, v, 6, 17, 3) * 2.4) * Math.PI * 2) * 0.5 + 0.5;
        const streak = fbm(u * 2, v * 0.5, 12, 53, 2);
        h = grain * 0.65 + streak * 0.35;
        shade = 0.84 + h * 0.32;
        rMod = (0.5 - h) * 0.14;
      } else if (key === 'onyxMarble') {
        const n = fbm(u, v, 4, 71, 3);
        const vein = Math.pow(Math.max(0, 1 - Math.abs(Math.sin((u * 2.5 + v * 1.5 + n * 2.2) * Math.PI)) * 6.5), 2);
        h = n * 0.5 + vein * 0.4;
        shade = 0.85 + n * 0.25 + vein * 0.75;
        rMod = vein * 0.18;
      } else if (key === 'goldTrim' || key === 'chrome') {
        const brush = fbm(u * 0.25, v * 6.0, 16, 89, 2);
        h = brush;
        shade = 0.92 + brush * 0.16;
        rMod = (brush - 0.5) * 0.12;
      } else if (key === 'leather') {
        const pebble = fbm(u, v, 24, 131, 2);
        h = pebble;
        shade = 0.88 + pebble * 0.24;
        rMod = (0.5 - pebble) * 0.18;
      } else if (key === 'emeraldFelt' || key === 'burgundyFelt') {
        const weave = ((x + y) % 2 === 0 ? 0.06 : -0.06) + (fbm(u, v, 32, 193, 2) - 0.5) * 0.18;
        h = 0.5 + weave;
        shade = 0.9 + h * 0.2;
      } else {
        const grit = fbm(u, v, 18, 211, 2);
        h = grit;
        shade = 0.93 + grit * 0.14;
        rMod = (grit - 0.5) * 0.1;
      }

      const i = (y * size + x) * 4;
      heights[y * size + x] = h;
      base[i] = Math.min(255, Math.max(0, Math.round(br * shade * 255)));
      base[i + 1] = Math.min(255, Math.max(0, Math.round(bg * shade * 255)));
      base[i + 2] = Math.min(255, Math.max(0, Math.round(bb * shade * 255)));
      base[i + 3] = 255;

      const rVal = Math.min(1, Math.max(0.05, rough + rMod));
      mr[i] = 255;
      mr[i + 1] = Math.round(rVal * 255);
      mr[i + 2] = Math.round(Math.min(1, Math.max(0, metal)) * 255);
      mr[i + 3] = 255;
    }
  }

  const normalStrength = key === 'leather' || key === 'mahogany' ? 1.8 : 0.9;
  const out = {
    baseColorPng: encodePngRgba(size, size, base),
    metallicRoughnessPng: encodePngRgba(size, size, mr),
    normalPng: buildNormalFromHeight(heights, size, normalStrength),
  };
  PBR_CACHE.set(key, out);
  return out;
}

// ---------------------------------------------------------------------------
// Minimal Spec-Compliant glTF 2.0 Binary (.glb) Builder
// ---------------------------------------------------------------------------

class GlbBuilder {
  /** `uvs: false` omits TEXCOORD_0 so the runtime can project its own. */
  constructor(assetName, { uvs = true } = {}) {
    this.assetName = assetName;
    this.writeUvs = uvs;
    this.materials = [];
    this.materialIndex = new Map();
    this.images = [];
    this.textures = [];
    this.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
    this.meshes = [];
    this.nodes = [];
    this.roots = [];
    this.pending = new Map();
    this.bufferViews = [];
    this.accessors = [];
    this.binChunks = [];
    this.binByteLength = 0;
  }

  _embedTexture(name, pngBuffer) {
    const byteOffset = this._appendBin(pngBuffer);
    const bufferView = this.bufferViews.length;
    this.bufferViews.push({ buffer: 0, byteOffset, byteLength: pngBuffer.byteLength });
    const imageIndex = this.images.length;
    this.images.push({ name, bufferView, mimeType: 'image/png' });
    const texIndex = this.textures.length;
    this.textures.push({ sampler: 0, source: imageIndex });
    return texIndex;
  }

  /** Index of a palette material, registering it on first use (with embedded PBR textures when UVs exist). */
  material(key) {
    let idx = this.materialIndex.get(key);
    if (idx === undefined) {
      const {
        name,
        baseColorFactor,
        metallicFactor = 0.2,
        roughnessFactor = 0.5,
        emissiveFactor = [0, 0, 0],
      } = PALETTE[key];
      const pbr = this.writeUvs ? getPbrTextures(key) : null;
      const pbrMetallicRoughness = pbr
        ? {
            baseColorTexture: { index: this._embedTexture(`${name}_albedo`, pbr.baseColorPng) },
            metallicRoughnessTexture: {
              index: this._embedTexture(`${name}_mr`, pbr.metallicRoughnessPng),
            },
            baseColorFactor: [1, 1, 1, 1],
            metallicFactor: 1,
            roughnessFactor: 1,
          }
        : { baseColorFactor, metallicFactor, roughnessFactor };
      const matDef = {
        name,
        pbrMetallicRoughness,
        emissiveFactor,
        doubleSided: false,
      };
      if (pbr) {
        matDef.normalTexture = {
          index: this._embedTexture(`${name}_normal`, pbr.normalPng),
          scale: key === 'leather' || key === 'mahogany' ? 0.65 : 0.4,
        };
      }
      idx = this.materials.length;
      this.materials.push(matDef);
      this.materialIndex.set(key, idx);
    }
    return idx;
  }

  /**
   * Queues geometry under a node name. Everything sharing a name is merged into one
   * mesh, so detail costs triangles rather than draw calls.
   */
  add(name, materialKey, ...geometries) {
    let part = this.pending.get(name);
    if (!part) {
      part = { materialKey, geometries: [] };
      this.pending.set(name, part);
    } else if (part.materialKey !== materialKey) {
      throw new Error(`${this.assetName}: "${name}" mixes ${part.materialKey} and ${materialKey}`);
    }
    part.geometries.push(...geometries.flat(Infinity));
  }

  /** Emits one mesh node straight away; `parent` is a node index returned earlier. */
  node(name, materialKey, geometry, { translation = [0, 0, 0], parent } = {}) {
    const { positions, normals, uvs, indices } = geometry;
    const count = positions.length / 3;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i++) {
      const v = Math.fround(positions[i]);
      min[i % 3] = Math.min(min[i % 3], v);
      max[i % 3] = Math.max(max[i % 3], v);
    }

    const attributes = {
      POSITION: this._accessor(new Float32Array(positions), 'VEC3', 34962, { min, max }),
      NORMAL: this._accessor(new Float32Array(normals), 'VEC3', 34962),
    };
    if (this.writeUvs) {
      attributes.TEXCOORD_0 = this._accessor(new Float32Array(uvs), 'VEC2', 34962);
    }
    const IndexArray = count > 65535 ? Uint32Array : Uint16Array;
    const indexAccessor = this._accessor(new IndexArray(indices), 'SCALAR', 34963);

    const meshIdx = this.meshes.length;
    this.meshes.push({
      name,
      primitives: [{ attributes, indices: indexAccessor, material: this.material(materialKey) }],
    });
    const nodeIdx = this.nodes.length;
    this.nodes.push({ name, mesh: meshIdx, translation });
    if (parent === undefined) this.roots.push(nodeIdx);
    else (this.nodes[parent].children ??= []).push(nodeIdx);
    return nodeIdx;
  }

  _accessor(array, type, target, extra = {}) {
    const buf = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const byteOffset = this._appendBin(buf);
    const bufferView = this.bufferViews.length;
    this.bufferViews.push({ buffer: 0, byteOffset, byteLength: buf.byteLength, target });
    const componentType =
      array instanceof Float32Array ? 5126 : array instanceof Uint32Array ? 5125 : 5123;
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type];
    this.accessors.push({ bufferView, componentType, count: array.length / size, type, ...extra });
    return this.accessors.length - 1;
  }

  _appendBin(buf) {
    const pad = (4 - (this.binByteLength % 4)) % 4;
    if (pad > 0) {
      this.binChunks.push(Buffer.alloc(pad, 0));
      this.binByteLength += pad;
    }
    const offset = this.binByteLength;
    this.binChunks.push(buf);
    this.binByteLength += buf.byteLength;
    return offset;
  }

  toGlbBuffer() {
    for (const [name, part] of this.pending) {
      this.node(name, part.materialKey, merge(part.geometries));
    }
    this.pending.clear();

    const binPad = (4 - (this.binByteLength % 4)) % 4;
    if (binPad > 0) {
      this.binChunks.push(Buffer.alloc(binPad, 0));
      this.binByteLength += binPad;
    }
    const binBuffer = Buffer.concat(this.binChunks);

    const gltf = {
      asset: { version: '2.0', generator: 'velvet-noir-asset-pipeline' },
      scene: 0,
      scenes: [{ name: this.assetName, nodes: this.roots }],
      nodes: this.nodes,
      meshes: this.meshes,
      materials: this.materials,
      ...(this.images.length > 0
        ? { images: this.images, textures: this.textures, samplers: this.samplers }
        : {}),
      buffers: [{ byteLength: binBuffer.byteLength }],
      bufferViews: this.bufferViews,
      accessors: this.accessors,
    };

    const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8');
    const jsonPad = (4 - (jsonRaw.byteLength % 4)) % 4;
    const jsonBuffer =
      jsonPad > 0 ? Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]) : jsonRaw;

    const totalLength = 12 + 8 + jsonBuffer.byteLength + 8 + binBuffer.byteLength;
    const out = Buffer.alloc(totalLength);

    // GLB Header
    out.writeUInt32LE(0x46546c67, 0); // 'glTF'
    out.writeUInt32LE(2, 4);
    out.writeUInt32LE(totalLength, 8);

    // Chunk 0: JSON
    let cursor = 12;
    out.writeUInt32LE(jsonBuffer.byteLength, cursor);
    out.writeUInt32LE(0x4e4f534a, cursor + 4);
    jsonBuffer.copy(out, cursor + 8);
    cursor += 8 + jsonBuffer.byteLength;

    // Chunk 1: BIN
    out.writeUInt32LE(binBuffer.byteLength, cursor);
    out.writeUInt32LE(0x004e4942, cursor + 4);
    binBuffer.copy(out, cursor + 8);

    return out;
  }
}

// ---------------------------------------------------------------------------
// Vector helpers
// ---------------------------------------------------------------------------

const TAU = Math.PI * 2;
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-12 ? mul3(a, 1 / l) : [0, 1, 0];
};

// ---------------------------------------------------------------------------
// Geometry primitives (positions, smooth normals, UVs)
// ---------------------------------------------------------------------------

const emptyGeo = () => ({ positions: [], normals: [], uvs: [], indices: [] });

function vertex(g, p, n, uv) {
  g.positions.push(p[0], p[1], p[2]);
  g.normals.push(n[0], n[1], n[2]);
  g.uvs.push(uv[0], uv[1]);
  return g.positions.length / 3 - 1;
}

/** Adds a triangle wound to agree with its vertex normals; slivers are dropped. */
function tri(g, a, b, c) {
  const at = (arr, i) => [arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]];
  const pa = at(g.positions, a);
  const face = cross3(sub3(at(g.positions, b), pa), sub3(at(g.positions, c), pa));
  if (Math.hypot(...face) < 1e-10) return;
  const shading = add3(add3(at(g.normals, a), at(g.normals, b)), at(g.normals, c));
  if (dot3(face, shading) >= 0) g.indices.push(a, b, c);
  else g.indices.push(a, c, b);
}

/** Stitches two equal-length vertex rows with quads. */
function stitch(g, rowA, rowB) {
  for (let i = 0; i + 1 < rowA.length; i++) {
    tri(g, rowA[i], rowB[i], rowB[i + 1]);
    tri(g, rowA[i], rowB[i + 1], rowA[i + 1]);
  }
}

function merge(geometries) {
  const out = emptyGeo();
  for (const g of geometries) {
    const base = out.positions.length / 3;
    for (const v of g.positions) out.positions.push(v);
    for (const v of g.normals) out.normals.push(v);
    for (const v of g.uvs) out.uvs.push(v);
    for (const i of g.indices) out.indices.push(i + base);
  }
  return out;
}

/** Rotates about X, then Y, then Z, then translates. */
function transform(g, { rotate = [0, 0, 0], translate = [0, 0, 0] } = {}) {
  const spin = (v) => {
    let [x, y, z] = v;
    const [rx, ry, rz] = rotate;
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
    return [x, y, z];
  };
  const out = { positions: [], normals: [], uvs: [...g.uvs], indices: [...g.indices] };
  for (let i = 0; i < g.positions.length; i += 3) {
    out.positions.push(...add3(spin(g.positions.slice(i, i + 3)), translate));
    out.normals.push(...spin(g.normals.slice(i, i + 3)));
  }
  return out;
}

const at = (x, y, z, g) => transform(g, { translate: [x, y, z] });

/**
 * Turns a 2D profile of [u, v] points into strips with normals (dv, -du). Corners
 * sharper than `crease` split into two vertices so bevels stay crisp and curves smooth.
 */
function profileStrips(points, crease = 0.7) {
  const normals = [];
  const lengths = [0];
  for (let i = 0; i + 1 < points.length; i++) {
    const du = points[i + 1][0] - points[i][0];
    const dv = points[i + 1][1] - points[i][1];
    const l = Math.hypot(du, dv) || 1;
    normals.push([dv / l, -du / l]);
    lengths.push(lengths[i] + l);
  }
  const total = lengths[lengths.length - 1] || 1;
  const blend = (a, b) => {
    if (!a || !b) return null;
    if (a[0] * b[0] + a[1] * b[1] < Math.cos(crease)) return null;
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  return normals.map((n, i) =>
    [0, 1].map((end) => ({
      p: points[i + end],
      n: blend(normals[i + end - 1], normals[i + end]) ?? n,
      v: lengths[i + end] / total,
    }))
  );
}

/** Quarter or half ellipse in profile space, from angle a0 to a1. */
function arc(cu, cv, ru, rv, a0, a1, steps = 6) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / steps;
    return [cu + Math.cos(a) * ru, cv + Math.sin(a) * rv];
  });
}

/**
 * Surface of revolution of an [radius, y] profile, listed outer-bottom first. Optional
 * flutes ripple the radius with analytically correct normals.
 */
function revolve(profile, { segments = 32, flutes = 0, depth = 0, crease } = {}) {
  const g = emptyGeo();
  for (const strip of profileStrips(profile, crease)) {
    const rows = strip.map(({ p: [r, y], n: [nr, ny], v }) =>
      Array.from({ length: segments + 1 }, (_, i) => {
        const t = (i / segments) * TAU;
        const f = flutes ? 1 - (depth / 2) * (1 - Math.cos(flutes * t)) : 1;
        const df = flutes ? -(depth / 2) * flutes * Math.sin(flutes * t) : 0;
        const c = Math.cos(t);
        const s = Math.sin(t);
        const normal = norm3([nr * (f * c + df * s), ny * f * f, nr * (f * s - df * c)]);
        return vertex(g, [r * f * c, y, r * f * s], normal, [i / segments, v]);
      })
    );
    stitch(g, rows[0], rows[1]);
  }
  return g;
}

/** Closes a list of points into a path with outward normals and arc-length U. */
function toPath(points, closed) {
  const list = closed ? [...points, points[0]] : points;
  const s = [0];
  for (let i = 1; i < list.length; i++) {
    s.push(s[i - 1] + Math.hypot(list[i].x - list[i - 1].x, list[i].z - list[i - 1].z));
  }
  const total = s[s.length - 1] || 1;
  return { closed, points: list.map((p, i) => ({ ...p, u: s[i] / total })) };
}

/** Elliptical path in the layout's convention: angle 0 faces +z, positive turns to +x. */
function ellipsePath(a, b, segments = 64, from = 0, to = TAU) {
  const closed = to - from >= TAU - 1e-6;
  const points = Array.from({ length: closed ? segments : segments + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / segments;
    const nx = Math.sin(t) / a;
    const nz = Math.cos(t) / b;
    const l = Math.hypot(nx, nz);
    return { x: Math.sin(t) * a, z: Math.cos(t) * b, nx: nx / l, nz: nz / l };
  });
  return toPath(points, closed);
}

function roundRectPath(hw, hd, radius, cornerSegments = 8) {
  const points = [];
  const corners = [
    [1, 1, 0],
    [-1, 1, 1],
    [-1, -1, 2],
    [1, -1, 3],
  ];
  for (const [sx, sz, quadrant] of corners) {
    for (let i = 0; i <= cornerSegments; i++) {
      const t = ((quadrant + i / cornerSegments) * Math.PI) / 2;
      const nx = Math.cos(t);
      const nz = Math.sin(t);
      points.push({
        x: sx * (hw - radius) + nx * radius,
        z: sz * (hd - radius) + nz * radius,
        nx,
        nz,
      });
    }
  }
  return toPath(points, true);
}

/**
 * Sweeps an [offset, y] profile along a path. Offsets run along the path normal, so
 * rails and bumpers keep a constant width round ovals and rounded rectangles.
 */
function sweep(path, profile, { crease } = {}) {
  const g = emptyGeo();
  const place = (q, o, y) => [q.x + q.nx * o, y, q.z + q.nz * o];
  for (const strip of profileStrips(profile, crease)) {
    const rows = strip.map(({ p: [o, y], n: [no, ny], v }) =>
      path.points.map((q) =>
        vertex(g, place(q, o, y), norm3([q.nx * no, ny, q.nz * no]), [q.u, v])
      )
    );
    stitch(g, rows[0], rows[1]);
  }
  if (!path.closed) {
    // End caps; the profile must be convex.
    for (const end of [0, path.points.length - 1]) {
      const q = path.points[end];
      const sign = end === 0 ? -1 : 1;
      const normal = [q.nz * -sign, 0, q.nx * sign];
      const next = path.points[end === 0 ? 1 : end - 1];
      if (dot3(normal, [q.x - next.x, 0, q.z - next.z]) < 0) {
        normal[0] *= -1;
        normal[2] *= -1;
      }
      const ring = profile.map(([o, y]) => vertex(g, place(q, o, y), normal, [o, y]));
      for (let i = 1; i + 1 < ring.length; i++) tri(g, ring[0], ring[i], ring[i + 1]);
    }
  }
  return g;
}

/** Flat polygon filling a closed path (shifted by `offset`) at height y. */
function cap(path, y, { offset = 0, up = true } = {}) {
  const g = emptyGeo();
  const points = path.points.map((q) => [q.x + q.nx * offset, y, q.z + q.nz * offset]);
  const spanX = Math.max(...points.map((p) => Math.abs(p[0]))) * 2 || 1;
  const spanZ = Math.max(...points.map((p) => Math.abs(p[2]))) * 2 || 1;
  const normal = [0, up ? 1 : -1, 0];
  const planar = (p) => [p[0] / spanX + 0.5, p[2] / spanZ + 0.5];
  const centre = vertex(g, [0, y, 0], normal, [0.5, 0.5]);
  const ring = points.map((p) => vertex(g, p, normal, planar(p)));
  for (let i = 0; i + 1 < ring.length; i++) tri(g, centre, ring[i], ring[i + 1]);
  return g;
}

/** Upright prism with a rounded footprint and bevelled top and bottom edges. */
function roundedPrism(hw, hd, radius, y0, y1, bevel = 0.015, cornerSegments = 8) {
  const path = roundRectPath(hw, hd, Math.max(radius, bevel * 1.1), cornerSegments);
  const b = Math.min(bevel, (y1 - y0) / 2);
  return merge([
    sweep(path, [
      ...arc(-b, y0 + b, b, b, -Math.PI / 2, 0, 3),
      ...arc(-b, y1 - b, b, b, 0, Math.PI / 2, 3),
    ]),
    cap(path, y1, { offset: -b }),
    cap(path, y0, { offset: -b, up: false }),
  ]);
}

/** Tube through 3D points with a varying radius, closed at both ends. */
function tube(points, radius, radial = 10) {
  const g = emptyGeo();
  const radiusAt = typeof radius === 'function' ? radius : () => radius;
  const last = points.length - 1;
  const tangents = points.map((_, i) =>
    norm3(sub3(points[Math.min(last, i + 1)], points[Math.max(0, i - 1)]))
  );
  let side = norm3(cross3(tangents[0], Math.abs(tangents[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const rows = points.map((p, i) => {
    const t = tangents[i];
    side = norm3(sub3(side, mul3(t, dot3(side, t))));
    const other = cross3(t, side);
    const r = radiusAt(i / last);
    return Array.from({ length: radial + 1 }, (_, k) => {
      const a = (k / radial) * TAU;
      const n = add3(mul3(side, Math.cos(a)), mul3(other, Math.sin(a)));
      return vertex(g, add3(p, mul3(n, r)), n, [k / radial, i / last]);
    });
  });
  for (let i = 0; i < last; i++) stitch(g, rows[i], rows[i + 1]);
  for (const [i, sign] of [[0, -1], [last, 1]]) {
    const normal = mul3(tangents[i], sign);
    const centre = vertex(g, points[i], normal, [0.5, 0.5]);
    const r = radiusAt(i / last);
    const ring = rows[i].map((index) => {
      const n = [g.normals[index * 3], g.normals[index * 3 + 1], g.normals[index * 3 + 2]];
      return vertex(g, add3(points[i], mul3(n, r)), normal, [0.5 + n[0] / 2, 0.5 + n[2] / 2]);
    });
    for (let k = 0; k < radial; k++) tri(g, centre, ring[k], ring[k + 1]);
  }
  return g;
}

function bezier(p0, p1, p2, p3, steps = 12) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const k = 1 - t;
    return [0, 1, 2].map(
      (a) =>
        k * k * k * p0[a] + 3 * k * k * t * p1[a] + 3 * k * t * t * p2[a] + t * t * t * p3[a]
    );
  });
}

/** A torus lying flat (or following an ellipse) at height y. */
function ring(a, b, y, thickness, segments = 48, radial = 8) {
  return sweep(
    ellipsePath(a, b, segments),
    arc(0, y, thickness, thickness, -Math.PI / 2, (Math.PI * 3) / 2, radial)
  );
}

const sphere = (r, segments = 12, stacks = 8) =>
  revolve(arc(0, 0, r, r, -Math.PI / 2, Math.PI / 2, stacks), { segments });

/** Extrudes a convex outline of [x, y] points along z, smoothing gentle curves. */
function extrudeZ(shape, z0, z1) {
  const area = shape.reduce((sum, [x, y], i) => {
    const [nx, ny] = shape[(i + 1) % shape.length];
    return sum + x * ny - nx * y;
  }, 0);
  const outline = area > 0 ? shape : [...shape].reverse();
  const g = emptyGeo();
  for (const strip of profileStrips([...outline, outline[0]])) {
    const rows = strip.map(({ p: [x, y], n: [nx, ny], v }) => [
      vertex(g, [x, y, z0], [nx, ny, 0], [v, 0]),
      vertex(g, [x, y, z1], [nx, ny, 0], [v, 1]),
    ]);
    stitch(g, rows[0], rows[1]);
  }
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  const spanX = Math.max(...xs) - minX || 1;
  const spanY = Math.max(...ys) - minY || 1;
  for (const [z, nz] of [[z0, -1], [z1, 1]]) {
    const face = outline.map(([x, y]) =>
      vertex(g, [x, y, z], [0, 0, nz], [(x - minX) / spanX, (y - minY) / spanY])
    );
    for (let i = 1; i + 1 < face.length; i++) tri(g, face[0], face[i], face[i + 1]);
  }
  return g;
}

/** Extrudes a convex side outline of [z, y] points across x. */
const extrudeX = (shape, x0, x1) =>
  transform(extrudeZ(shape, -x1, -x0), { rotate: [0, -Math.PI / 2, 0] });

function createBoxGeometry(w, h, d) {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  // 24 vertices (4 per face for crisp flat normals)
  const faces = [
    { n: [0, 0, 1], v: [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]] },
    { n: [0, 0, -1], v: [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]] },
    { n: [0, 1, 0], v: [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]] },
    { n: [0, -1, 0], v: [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]] },
    { n: [1, 0, 0], v: [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]] },
    { n: [-1, 0, 0], v: [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]] },
  ];
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const g = emptyGeo();
  for (const face of faces) {
    const [a, b, c, d2] = face.v.map((v, i) => vertex(g, v, face.n, corners[i]));
    tri(g, a, b, c);
    tri(g, a, c, d2);
  }
  return g;
}

/** Capped, optionally tapered cylinder with smooth side normals, centred on the origin. */
function createCylinderGeometry(radiusTop, radiusBottom, height, radialSegments = 32) {
  const hh = height / 2;
  return revolve(
    [[0, -hh], [radiusBottom, -hh], [radiusTop, hh], [0, hh]],
    { segments: radialSegments, crease: 0.5 }
  );
}

// ---------------------------------------------------------------------------
// Midnight Onyx & Gold Asset Builders
// ---------------------------------------------------------------------------

const PALETTE = {
  onyxMarble: {
    name: 'MidnightOnyxMarble',
    baseColorFactor: [0.03, 0.032, 0.04, 1],
    metallicFactor: 0.82,
    roughnessFactor: 0.14,
  },
  darkWood: {
    name: 'ObsidianLacquer',
    baseColorFactor: [0.06, 0.055, 0.065, 1],
    metallicFactor: 0.35,
    roughnessFactor: 0.38,
  },
  mahogany: {
    name: 'RoyalMahogany',
    baseColorFactor: [0.13, 0.038, 0.016, 1],
    metallicFactor: 0.12,
    roughnessFactor: 0.28,
  },
  leather: {
    name: 'NoirOxbloodLeather',
    baseColorFactor: [0.055, 0.014, 0.014, 1],
    metallicFactor: 0.05,
    roughnessFactor: 0.46,
  },
  goldTrim: {
    name: 'BrushedImperialGold',
    baseColorFactor: [0.83, 0.68, 0.24, 1],
    metallicFactor: 0.94,
    roughnessFactor: 0.18,
  },
  chrome: {
    name: 'PolishedChrome',
    baseColorFactor: [0.72, 0.74, 0.78, 1],
    metallicFactor: 1,
    roughnessFactor: 0.12,
  },
  recess: {
    name: 'ShadowRecess',
    baseColorFactor: [0.012, 0.01, 0.01, 1],
    metallicFactor: 0.1,
    roughnessFactor: 0.75,
  },
  emeraldFelt: {
    name: 'MonteCarloEmeraldFelt',
    baseColorFactor: [0.04, 0.3, 0.23, 1],
    metallicFactor: 0.04,
    roughnessFactor: 0.88,
  },
  burgundyFelt: {
    name: 'VelvetBurgundyFelt',
    baseColorFactor: [0.36, 0.07, 0.11, 1],
    metallicFactor: 0.04,
    roughnessFactor: 0.88,
  },
  crimsonAccent: {
    name: 'CrimsonVoidGlow',
    baseColorFactor: [0.9, 0.18, 0.15, 1],
    metallicFactor: 0.25,
    roughnessFactor: 0.32,
    emissiveFactor: [0.28, 0.04, 0.04],
  },
  amberGlow: {
    name: 'AmberLampGlow',
    baseColorFactor: [1, 0.68, 0.25, 1],
    metallicFactor: 0.1,
    roughnessFactor: 0.25,
    emissiveFactor: [0.75, 0.42, 0.1],
  },
  ivoryChip: {
    name: 'BoneIvory',
    baseColorFactor: [0.95, 0.94, 0.91, 1],
    metallicFactor: 0.08,
    roughnessFactor: 0.4,
  },
};

function buildCasinoHall() {
  // No UVs: Architecture.tsx box-projects the marble tiling only when none exist.
  const b = new GlbBuilder('casino-hall', { uvs: false });
  const part = (name, materialKey, geometry, translation) =>
    b.node(name, materialKey, geometry, { translation });

  // Polished black marble floor slab (40m x 0.2m x 32m)
  part('MarbleFloor', 'onyxMarble', createBoxGeometry(40, 0.2, 32), [0, -0.1, 0]);

  // Perimeter gold inlay strip
  part('FloorGoldBorderNorth', 'goldTrim', createBoxGeometry(36, 0.03, 0.22), [0, 0.015, -14]);
  part('FloorGoldBorderSouth', 'goldTrim', createBoxGeometry(36, 0.03, 0.22), [0, 0.015, 14]);

  // Four corner onyx structural pillars with gold capitals
  const pillarCoords = [
    [-16, -12],
    [16, -12],
    [-16, 12],
    [16, 12],
    [0, -12],
  ];
  pillarCoords.forEach(([x, z], idx) => {
    part(`OnyxPillar_${idx}`, 'onyxMarble', createCylinderGeometry(0.55, 0.62, 6.2, 32), [x, 3.1, z]);
    part(`GoldCapital_${idx}`, 'goldTrim', createCylinderGeometry(0.75, 0.58, 0.35, 32), [x, 6.1, z]);
    part(`GoldPlinth_${idx}`, 'goldTrim', createCylinderGeometry(0.66, 0.78, 0.35, 32), [x, 0.18, z]);
  });

  // VIP Penthouse / Onyx Lounge archway frame on North wall
  part('VipArchLeft', 'goldTrim', createBoxGeometry(0.45, 4.2, 0.45), [-2.4, 2.1, -14.8]);
  part('VipArchRight', 'goldTrim', createBoxGeometry(0.45, 4.2, 0.45), [2.4, 2.1, -14.8]);
  part('VipArchHeader', 'goldTrim', createBoxGeometry(5.6, 0.5, 0.55), [0, 4.35, -14.8]);

  return b.toGlbBuffer();
}

// ---------------- shared table furniture ----------------

/** Stepped plinth, fluted Art Deco column and flared brass capital, `top` metres high. */
function pedestalColumn(radius, top) {
  return {
    plinth: revolve(
      [
        [0, 0],
        [radius * 1.75, 0],
        [radius * 1.75, 0.04],
        [radius * 1.5, 0.055],
        [radius * 1.5, 0.08],
        ...arc(radius * 1.12, 0.08, radius * 0.38, 0.05, 0, Math.PI / 2, 5),
        [0, 0.13],
      ],
      { segments: 40 }
    ),
    shaft: revolve(
      [
        [radius * 1.05, 0.13],
        [radius * 0.88, 0.24],
        [radius * 0.8, top * 0.62],
        [radius, top - 0.07],
      ],
      { segments: 96, flutes: 16, depth: 0.13 }
    ),
    brass: merge([
      ring(radius * 1.08, radius * 1.08, 0.14, 0.018, 40),
      ring(radius * 1.02, radius * 1.02, top - 0.085, 0.016, 40),
      ring(radius * 1.7, radius * 1.7, 0.022, 0.012, 40),
      revolve(
        [
          [radius * 1.0, top - 0.07],
          [radius * 1.05, top - 0.05],
          [radius * 1.45, top - 0.015],
          [radius * 1.45, top],
          [0, top],
        ],
        { segments: 40 }
      ),
    ]),
  };
}

/** Brass foot rail with struts running back to the pedestals. */
function footRail(a, b, anchors) {
  const y = 0.17;
  return merge([
    ring(a, b, y, 0.022, 72, 10),
    ...anchors.map(([from, angle]) => {
      const end = [Math.sin(angle) * a, y, Math.cos(angle) * b];
      return merge([tube([from, end], 0.014, 8), at(...end, sphere(0.034))]);
    }),
  ]);
}

/**
 * The common card-table top. The outer brass edge lands exactly on (rx, rz) and the
 * felt on `felt` / `top`, which the runtime's cards, chips and chairs depend on.
 */
function tableTop(b, { rx, rz, felt, top, padWidth, edgeWidth, grooveWidth, names, feltMaterial }) {
  const outer = ellipsePath(rx, rz, 96);
  const feltPath = ellipsePath(felt[0], felt[1], 96);
  const railWidth = padWidth + edgeWidth;

  b.add(
    names.felt,
    feltMaterial,
    cap(feltPath, top),
    sweep(feltPath, [[0, top - 0.012], [0, top]])
  );
  b.add('WoodDeck', 'mahogany', cap(outer, top - 0.006, { offset: -railWidth }));

  // Padded, rolled leather armrest.
  const half = padWidth / 2;
  b.add(
    names.pad,
    'leather',
    sweep(outer, [
      [-edgeWidth, top - 0.03],
      ...arc(-edgeWidth - half, top + 0.012, half, 0.042, 0, Math.PI, 12),
      [-railWidth, top - 0.03],
    ])
  );
  b.add(
    'RailPipingGold',
    'goldTrim',
    sweep(outer, arc(-railWidth, top + 0.008, 0.006, 0.006, -Math.PI / 2, (Math.PI * 3) / 2, 8))
  );

  b.add(
    names.rim,
    'goldTrim',
    sweep(outer, [
      [-0.016, top - 0.06],
      [0, top - 0.045],
      ...arc(-0.012, top + 0.004, 0.012, 0.012, 0, Math.PI / 2, 4),
      [-edgeWidth - 0.002, top + 0.016],
      [-edgeWidth - 0.002, top - 0.03],
    ])
  );

  b.add(
    'TableApron',
    'mahogany',
    sweep(outer, [
      [-0.15, top - 0.19],
      [-0.075, top - 0.175],
      ...arc(-0.075, top - 0.135, 0.04, 0.04, -Math.PI / 2, 0, 5),
      [-0.03, top - 0.055],
      [-0.016, top - 0.05],
      [-0.016, top - 0.03],
    ]),
    cap(outer, top - 0.19, { offset: -0.15, up: false })
  );
  b.add(
    'ApronGoldInlay',
    'goldTrim',
    sweep(outer, arc(-0.033, top - 0.115, 0.007, 0.007, -Math.PI / 2, (Math.PI * 3) / 2, 8))
  );

  // Players' chip-rack grooves, set into the wooden racetrack in front of the rail.
  const inner = -railWidth - 0.006;
  const outerLip = inner;
  const innerLip = inner - grooveWidth;
  const ridge = (offset, path) =>
    sweep(path, [
      [offset + 0.004, top - 0.006],
      ...arc(offset, top - 0.001, 0.004, 0.007, 0, Math.PI, 4),
      [offset - 0.004, top - 0.006],
    ]);
  for (let k = 0; k < 8; k++) {
    const mid = ((k + 0.5) * TAU) / 8;
    const path = ellipsePath(rx, rz, 14, mid - 0.17, mid + 0.17);
    b.add(
      'ChipGrooves',
      'recess',
      sweep(path, [[outerLip, top - 0.0045], [innerLip, top - 0.0045]])
    );
    b.add('ChipGrooveLips', 'darkWood', ridge(outerLip, path), ridge(innerLip, path));
    for (const q of path.points.filter((_, i) => i % 2 === 1)) {
      b.add(
        'ChipGrooveLips',
        'darkWood',
        tube(
          [outerLip, innerLip].map((o) => [q.x + q.nx * o, top - 0.0035, q.z + q.nz * o]),
          0.0022,
          6
        )
      );
    }
  }
}

/** Dark inlay and brass lip framing the tray the runtime draws in front of the dealer. */
function dealerTrayRecess(b, z, top) {
  b.add('DealerTrayInlay', 'recess', at(0, 0, z, roundedPrism(0.365, 0.112, 0.025, top - 0.006, top + 0.001, 0.001)));
  const lip = roundRectPath(0.372, 0.119, 0.032, 6);
  b.add(
    'DealerTrayGoldLip',
    'goldTrim',
    at(0, 0, z, sweep(lip, arc(0, top + 0.002, 0.008, 0.008, -Math.PI / 2, (Math.PI * 3) / 2, 8)))
  );
}

function buildTeenPattiTable() {
  const b = new GlbBuilder('teen-patti-table');
  const top = 0.99; // runtime feltY 0.995
  tableTop(b, {
    rx: 1.55,
    rz: 1.55,
    felt: [1.32, 1.32],
    top,
    padWidth: 0.13,
    edgeWidth: 0.028,
    grooveWidth: 0.048,
    names: { felt: 'EmeraldFelt', pad: 'BolsterRing', rim: 'GoldRim' },
    feltMaterial: 'emeraldFelt',
  });
  dealerTrayRecess(b, -1.02, top);

  // Brass corner brackets on the eight octagonal points of the apron.
  const outer = (from, to) => ellipsePath(1.55, 1.55, 8, from, to);
  for (let k = 0; k < 8; k++) {
    const mid = (k * TAU) / 8;
    b.add(
      'CornerGoldBrackets',
      'goldTrim',
      sweep(outer(mid - 0.055, mid + 0.055), [
        [-0.045, top - 0.165],
        [-0.02, top - 0.155],
        [-0.012, top - 0.06],
        [-0.045, top - 0.05],
      ])
    );
    for (const y of [top - 0.14, top - 0.08]) {
      b.add(
        'CornerGoldBrackets',
        'goldTrim',
        at(Math.sin(mid) * 1.535, y, Math.cos(mid) * 1.535, sphere(0.011, 10, 6))
      );
    }
  }

  const column = pedestalColumn(0.24, top - 0.19);
  b.add('PedestalBase', 'onyxMarble', column.plinth);
  b.add('PedestalColumn', 'mahogany', column.shaft);
  b.add('PedestalGoldCollars', 'goldTrim', column.brass);

  // Four sculpted sabre legs.
  for (let k = 0; k < 4; k++) {
    const angle = Math.PI / 4 + (k * Math.PI) / 2;
    const point = (r, y) => [Math.sin(angle) * r, y, Math.cos(angle) * r];
    b.add(
      'PedestalLegs',
      'mahogany',
      tube(
        bezier(point(0.18, 0.52), point(0.55, 0.46), point(0.4, 0.07), point(0.8, 0.055), 18),
        (t) => 0.082 - 0.042 * t,
        14
      )
    );
    b.add(
      'PedestalGoldFeet',
      'goldTrim',
      at(...point(0.8, 0), revolve([[0, 0], [0.058, 0], ...arc(0.03, 0.05, 0.032, 0.036, 0, Math.PI / 2, 5), [0, 0.09]], { segments: 20 }))
    );
  }
  b.add(
    'FootRailGold',
    'goldTrim',
    footRail(0.98, 0.98, [0, 1, 2, 3].map((k) => {
      const angle = (k * Math.PI) / 2;
      return [[Math.sin(angle) * 0.22, 0.17, Math.cos(angle) * 0.22], angle];
    }))
  );
  return b.toGlbBuffer();
}

function buildPokerTable() {
  const b = new GlbBuilder('poker-table');
  const top = 0.97; // runtime feltY 0.975
  tableTop(b, {
    rx: 2.05,
    rz: 1.24,
    felt: [1.632, 0.969],
    top,
    padWidth: 0.17,
    edgeWidth: 0.03,
    grooveWidth: 0.045,
    names: { felt: 'PokerFelt', pad: 'OvalLeatherRail', rim: 'OvalGoldRim' },
    feltMaterial: 'burgundyFelt',
  });
  dealerTrayRecess(b, -0.74, top);

  for (const [name, x] of [['LeftPedestal', -0.85], ['RightPedestal', 0.85]]) {
    const column = pedestalColumn(0.2, top - 0.19);
    b.add(name, 'onyxMarble', at(x, 0, 0, column.plinth));
    b.add('PedestalFlutes', 'mahogany', at(x, 0, 0, column.shaft));
    b.add('PedestalGoldCollars', 'goldTrim', at(x, 0, 0, column.brass));
  }
  b.add('PedestalStretcher', 'mahogany', roundedPrism(0.62, 0.07, 0.03, 0.14, 0.24));
  b.add(
    'FootRailGold',
    'goldTrim',
    footRail(1.5, 0.78, [
      [[-0.85, 0.17, 0], -Math.PI / 2],
      [[0.85, 0.17, 0], Math.PI / 2],
      [[-0.85, 0.17, 0], -0.55],
      [[0.85, 0.17, 0], 0.55],
      [[-0.85, 0.17, 0], Math.PI + 0.55],
      [[0.85, 0.17, 0], Math.PI - 0.55],
    ])
  );
  return b.toGlbBuffer();
}

function buildBlackjackTable() {
  const b = new GlbBuilder('blackjack-table');
  const top = 0.94; // runtime feltY 0.945
  tableTop(b, {
    rx: 1.8,
    rz: 1.34,
    felt: [1.56, 1.144],
    top,
    padWidth: 0.128,
    edgeWidth: 0.025,
    grooveWidth: 0.03,
    names: { felt: 'BlackjackFelt', pad: 'PaddedRail', rim: 'GoldTrimRim' },
    feltMaterial: 'emeraldFelt',
  });

  // Dealer chip tray: a sunk plinth ringed by brass, under the runtime's chips.
  const trayZ = -0.68;
  b.add('DealerTrayPlinth', 'darkWood', at(0, 0, trayZ, roundedPrism(0.45, 0.128, 0.04, top - 0.006, 0.991, 0.008)));
  b.add(
    'ChipRack',
    'goldTrim',
    at(0, 0, trayZ, sweep(roundRectPath(0.43, 0.115, 0.032, 6), arc(0, 0.992, 0.009, 0.009, -Math.PI / 2, (Math.PI * 3) / 2, 8)))
  );

  // Card shoe cradle under the runtime shoe at (-0.78, -0.62).
  const cradle = (g) => transform(g, { rotate: [0, 0.5, 0], translate: [-0.78, 0, -0.62] });
  b.add('CardShoeCradle', 'darkWood', cradle(roundedPrism(0.12, 0.17, 0.03, top - 0.006, top + 0.0015, 0.002)));
  b.add(
    'CardShoeGoldLip',
    'goldTrim',
    cradle(sweep(roundRectPath(0.12, 0.17, 0.03, 6), arc(0, top + 0.003, 0.007, 0.007, -Math.PI / 2, (Math.PI * 3) / 2, 8)))
  );

  // Matching discard holder on the dealer's other hand.
  const discard = (g) => transform(g, { rotate: [0, -0.5, 0], translate: [0.78, 0, -0.62] });
  b.add('DiscardHolder', 'darkWood', discard(roundedPrism(0.09, 0.125, 0.02, top - 0.006, top + 0.006, 0.003)));
  b.add('DiscardCards', 'ivoryChip', discard(roundedPrism(0.058, 0.086, 0.008, top + 0.006, top + 0.04, 0.002, 4)));
  for (const x of [-0.074, 0.074]) {
    b.add('DiscardGoldWalls', 'goldTrim', discard(at(x, 0, 0, roundedPrism(0.007, 0.115, 0.006, top + 0.006, top + 0.07, 0.003, 4))));
  }
  b.add('DiscardGoldWalls', 'goldTrim', discard(at(0, 0, -0.108, roundedPrism(0.08, 0.007, 0.006, top + 0.006, top + 0.07, 0.003, 4))));

  for (const x of [-0.62, 0.62]) {
    const column = pedestalColumn(0.17, top - 0.19);
    b.add('DealerPedestal', 'onyxMarble', at(x, 0, -0.2, column.plinth));
    b.add('PedestalFlutes', 'mahogany', at(x, 0, -0.2, column.shaft));
    b.add('PedestalGoldCollars', 'goldTrim', at(x, 0, -0.2, column.brass));
  }
  b.add('DealerPedestal', 'onyxMarble', at(0, 0, -0.2, roundedPrism(0.5, 0.08, 0.04, 0.1, 0.22)));
  b.add(
    'FootRailGold',
    'goldTrim',
    footRail(1.28, 0.8, [
      [[-0.62, 0.17, -0.2], -Math.PI / 2],
      [[0.62, 0.17, -0.2], Math.PI / 2],
      [[-0.62, 0.17, -0.2], -0.6],
      [[0.62, 0.17, -0.2], 0.6],
      [[-0.62, 0.17, -0.2], Math.PI + 0.6],
      [[0.62, 0.17, -0.2], Math.PI - 0.6],
    ])
  );
  return b.toGlbBuffer();
}

// ---------------- roulette ----------------

/** A fan of tapered brass blades, drawn in the XY plane and facing +z. */
function sunburst(radius, blades, depth, spread = Math.PI * 0.86) {
  const start = (Math.PI - spread) / 2;
  const step = spread / blades;
  return merge(
    Array.from({ length: blades }, (_, i) => {
      const a0 = start + i * step + step * 0.18;
      const a1 = start + (i + 1) * step - step * 0.18;
      const mid = (a0 + a1) / 2;
      const length = radius * (1 - 0.32 * Math.abs(mid - Math.PI / 2) / (Math.PI / 2));
      const point = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
      return extrudeZ(
        [point(a0, radius * 0.2), point(a0, length), point(mid, length * 1.07), point(a1, length), point(a1, radius * 0.2)],
        0,
        depth
      );
    })
  );
}

function buildRouletteTable() {
  const b = new GlbBuilder('roulette-table');
  const top = 0.97; // runtime feltY 0.972
  const outer = roundRectPath(1.73, 0.93, 0.24, 14);
  const feltPath = roundRectPath(1.54, 0.74, 0.05, 6);

  b.add('RouletteFelt', 'emeraldFelt', cap(feltPath, top), sweep(feltPath, [[0, top - 0.012], [0, top]]));
  b.add('WoodDeck', 'mahogany', cap(outer, top - 0.006, { offset: -0.17 }));
  b.add(
    'RouletteBolster',
    'leather',
    sweep(outer, [
      [-0.03, top - 0.03],
      ...arc(-0.108, top + 0.012, 0.078, 0.044, 0, Math.PI, 12),
      [-0.186, top - 0.03],
    ])
  );
  b.add(
    'RouletteGoldRim',
    'goldTrim',
    sweep(outer, [
      [-0.016, top - 0.06],
      [0, top - 0.045],
      ...arc(-0.012, top + 0.004, 0.012, 0.012, 0, Math.PI / 2, 4),
      [-0.032, top + 0.016],
      [-0.032, top - 0.03],
    ])
  );

  // Sculpted Art Deco mahogany apron with a stepped lower moulding.
  b.add(
    'RouletteApron',
    'mahogany',
    sweep(outer, [
      [-0.14, 0.71],
      [-0.085, 0.72],
      [-0.085, 0.745],
      [-0.06, 0.745],
      ...arc(-0.06, 0.765, 0.02, 0.02, -Math.PI / 2, 0, 4),
      [-0.04, top - 0.07],
      [-0.016, top - 0.05],
      [-0.016, top - 0.03],
    ]),
    cap(outer, 0.71, { offset: -0.14, up: false })
  );
  const piping = (offset, y) =>
    sweep(outer, arc(offset, y, 0.007, 0.007, -Math.PI / 2, (Math.PI * 3) / 2, 8));
  b.add('ApronGoldBands', 'goldTrim', piping(-0.08, 0.744), piping(-0.038, top - 0.075));
  const fan = sunburst(0.105, 7, 0.012);
  for (const side of [1, -1]) {
    const yaw = side > 0 ? 0 : Math.PI;
    for (const x of [-0.9, 0, 0.9]) {
      b.add('ApronGoldSunbursts', 'goldTrim', transform(fan, { rotate: [0, yaw, 0], translate: [x, 0.773, side * 0.887] }));
    }
    b.add('ApronGoldSunbursts', 'goldTrim', transform(fan, { rotate: [0, (side * Math.PI) / 2, 0], translate: [side * 1.687, 0.773, 0] }));
  }

  // Marble plinths carrying fluted brass legs.
  for (const [name, x] of [['LeftPedestal', -1.05], ['RightPedestal', 1.05]]) {
    const column = pedestalColumn(0.2, 0.71);
    b.add(name, 'onyxMarble', at(x, 0, 0, column.plinth));
    b.add('PedestalGoldFlutes', 'goldTrim', at(x, 0, 0, column.shaft), at(x, 0, 0, column.brass));
  }
  b.add('PedestalStretcher', 'mahogany', roundedPrism(0.82, 0.08, 0.035, 0.14, 0.24));
  b.add(
    'FootRailGold',
    'goldTrim',
    footRail(1.45, 0.7, [
      [[-1.05, 0.17, 0], -Math.PI / 2],
      [[1.05, 0.17, 0], Math.PI / 2],
      [[-1.05, 0.17, 0], -0.8],
      [[1.05, 0.17, 0], 0.8],
      [[-1.05, 0.17, 0], Math.PI + 0.8],
      [[1.05, 0.17, 0], Math.PI - 0.8],
    ])
  );

  // The bowl. Its floor sits under the runtime rotor (y 1.108) and only the lip rises.
  const wheel = (g) => at(-0.9, 0, 0, g);
  b.add(
    'WheelBowlRim',
    'mahogany',
    wheel(
      revolve(
        [
          [0.6, top - 0.006],
          [0.632, 0.995],
          [0.636, 1.045],
          [0.628, 1.085],
          [0.62, 1.106],
          [0.598, 1.122],
          [0.58, 1.126],
          [0.564, 1.12],
          [0.556, 1.1],
          [0, 1.1],
        ],
        { segments: 72, crease: 1.1 }
      )
    )
  );
  b.add('WheelGoldBands', 'goldTrim', wheel(ring(0.636, 0.636, 1.005, 0.008, 72)), wheel(ring(0.636, 0.636, 1.06, 0.006, 72)));
  for (let k = 0; k < 8; k++) {
    const angle = ((k + 0.5) * TAU) / 8;
    const cone = revolve([[0.013, 0], [0.011, 0.006], [0.002, 0.03], [0, 0.031]], { segments: 14 });
    b.add('WheelGoldDeflectors', 'goldTrim', wheel(at(Math.cos(angle) * 0.612, 1.108, Math.sin(angle) * 0.612, cone)));
  }
  // Static stand-in; RouletteZone hides it behind the spinning turret.
  b.add(
    'WheelGoldTurret',
    'goldTrim',
    wheel(
      revolve(
        [
          [0.14, 1.1],
          [0.13, 1.12],
          [0.06, 1.16],
          [0.03, 1.2],
          ...arc(0, 1.22, 0.032, 0.032, -0.6, Math.PI / 2, 6),
        ],
        { segments: 32 }
      )
    )
  );
  return b.toGlbBuffer();
}

// ---------------- slot machine ----------------

function buildSlotMachine() {
  const b = new GlbBuilder('slot-machine');
  const block = (hw, y0, y1, zBack, zFront, radius, bevel = 0.018) =>
    at(0, 0, (zBack + zFront) / 2, roundedPrism(hw, (zFront - zBack) / 2, radius, y0, y1, bevel, 10));
  const beads = (points, r = 0.009) => points.map((p) => at(...p, sphere(r, 10, 6)));

  b.add('PlinthGold', 'goldTrim', block(0.49, 0, 0.07, -0.39, 0.4, 0.14));
  b.add('CabinetBase', 'onyxMarble', block(0.465, 0.07, 0.86, -0.375, 0.37, 0.15));
  b.add('WaistGoldBands', 'goldTrim', block(0.475, 0.84, 0.875, -0.38, 0.38, 0.155, 0.01));

  // Upper body: hollow around the reel window (|x| < 0.36, y 1.16..1.64).
  b.add('CabinetUpper', 'darkWood', block(0.45, 0.875, 1.158, -0.37, 0.245, 0.07));
  b.add('CabinetUpper', 'darkWood', block(0.45, 1.642, 1.965, -0.37, 0.255, 0.09));
  for (const side of [-1, 1]) {
    b.add('CabinetUpper', 'darkWood', at(side * 0.408, 0, -0.06, roundedPrism(0.044, 0.31, 0.04, 1.14, 1.66, 0.012)));
  }
  b.add('CabinetUpper', 'darkWood', block(0.37, 1.14, 1.66, -0.37, -0.19, 0.03));
  b.add('ReelWell', 'recess', block(0.362, 1.15, 1.65, -0.19, -0.172, 0.008, 0.004));

  // Curved bezel: swept in XZ, then stood upright so the profile faces the player.
  const upright = (path, profile) =>
    transform(sweep(path, profile), { rotate: [Math.PI / 2, 0, 0], translate: [0, 1.4, 0] });
  const opening = roundRectPath(0.355, 0.19, 0.04, 10);
  b.add(
    'ReelBezelChrome',
    'chrome',
    // [outward offset, depth toward the player]
    upright(opening, [
      [0.045, 0.25],
      ...arc(0.0225, 0.27, 0.0225, 0.036, 0, Math.PI, 10),
      [0, 0.25],
    ])
  );
  b.add(
    'ReelBezelGold',
    'goldTrim',
    upright(opening, arc(0.052, 0.27, 0.01, 0.014, 0, TAU, 10))
  );

  // Fluted brass pilasters flanking the window.
  for (const side of [-1, 1]) {
    b.add(
      'PilasterGold',
      'goldTrim',
      at(side * 0.424, 0, 0.252, revolve([[0, 0.9], [0.028, 0.9], [0.028, 1.9], [0, 1.9]], { segments: 48, flutes: 8, depth: 0.2 })),
      at(side * 0.424, 0.9, 0.252, sphere(0.033)),
      at(side * 0.424, 1.9, 0.252, sphere(0.033))
    );
  }

  // Sloped button deck.
  const deckSide = [[0.2, 0.875], [0.4, 0.875], [0.43, 0.9], [0.425, 0.93], [0.25, 1.035], [0.2, 1.035]];
  b.add('ButtonDeck', 'darkWood', extrudeX(deckSide, -0.44, 0.44));
  b.add('DeckGoldRail', 'goldTrim', tube([[-0.45, 0.915, 0.432], [0.45, 0.915, 0.432]], 0.017, 12), beads([[-0.45, 0.915, 0.432], [0.45, 0.915, 0.432]], 0.024));
  const slope = Math.atan2(0.105, 0.175);
  const onDeck = (x, g) => transform(g, { rotate: [slope, 0, 0], translate: [x, 0.9825, 0.3375] });
  const button = (r) => revolve([[r, 0], [r, 0.014], ...arc(r * 0.7, 0.014, r * 0.3, 0.01, 0, Math.PI / 2, 4), [0, 0.027]], { segments: 24 });
  const collar = (r) => ring(r + 0.008, r + 0.008, 0.004, 0.006, 24);
  for (const x of [-0.28, -0.17, -0.06, 0.05]) {
    b.add('DeckButtonsGlow', 'amberGlow', onDeck(x, button(0.034)));
    b.add('DeckGoldCollars', 'goldTrim', onDeck(x, collar(0.034)));
  }
  b.add('SpinButtonGlow', 'crimsonAccent', onDeck(0.24, button(0.062)));
  b.add('DeckGoldCollars', 'goldTrim', onDeck(0.24, collar(0.062)));

  // Belly glass with a sunburst, and the coin return tray beneath it.
  b.add('BellyPanel', 'recess', at(0, 0, 0.368, roundedPrism(0.27, 0.012, 0.01, 0.45, 0.78, 0.005)));
  b.add('BellyGoldSunburst', 'goldTrim', at(0, 0.49, 0.378, sunburst(0.23, 9, 0.008)), at(0, 0.49, 0.378, sunburst(0.045, 1, 0.012, Math.PI)));
  b.add('CoinChute', 'recess', at(0, 0, 0.372, roundedPrism(0.13, 0.012, 0.01, 0.27, 0.37, 0.005)));
  b.add('CoinTrayGold', 'goldTrim', at(0, 0, 0.4, roundedPrism(0.22, 0.04, 0.03, 0.19, 0.215, 0.008)));
  b.add('CoinTrayGold', 'goldTrim', tube(bezier([-0.21, 0.215, 0.37], [-0.2, 0.25, 0.452], [0.2, 0.25, 0.452], [0.21, 0.215, 0.37], 20), 0.014, 10));
  for (const [x, y] of [[-0.05, 0.222], [0.03, 0.221], [0.09, 0.223]]) {
    b.add('CoinTrayGold', 'goldTrim', at(x, y, 0.4, createCylinderGeometry(0.026, 0.026, 0.008, 18)));
  }

  // Crown marquee. SlotRow draws its glow bar at y 2.08, z 0.17..0.19, over this face.
  const arch = (hw, spring, rise, base) => [
    [-hw, base],
    [hw, base],
    ...arc(0, spring, hw, rise, 0, Math.PI, 28),
  ];
  b.add('CrownPlinthGold', 'goldTrim', block(0.465, 1.955, 1.99, -0.375, 0.27, 0.095, 0.01));
  b.add('MarqueeTopper', 'crimsonAccent', extrudeZ(arch(0.42, 2.13, 0.07, 1.985), -0.29, 0.165));
  const trimArc = (hw, spring, rise, z) =>
    tube(arc(0, spring, hw, rise, 0, Math.PI, 36).map(([x, y]) => [x, y, z]), 0.014, 10);
  for (const z of [0.165, -0.29]) {
    b.add(
      'CrownGoldArch',
      'goldTrim',
      trimArc(0.42, 2.13, 0.07, z),
      [-0.42, 0.42].map((x) => tube([[x, 1.985, z], [x, 2.13, z]], 0.014, 10))
    );
  }
  b.add('CrownFinsGold', 'goldTrim', at(0, 2.168, 0.115, sunburst(0.13, 9, 0.03, Math.PI * 0.8)));
  b.add(
    'CrownBulbsGlow',
    'amberGlow',
    beads(arc(0, 2.13, 0.385, 0.052, 0.12, Math.PI - 0.12, 12).map(([x, y]) => [x, y + 0.008, 0.178]), 0.013)
  );

  // Side lever: the hub is fixed; `LeverArm` pivots on its own origin (rotate about x).
  b.add(
    'LeverHubGold',
    'goldTrim',
    transform(revolve([[0, 0], [0.075, 0], [0.075, 0.03], [0.05, 0.065], [0, 0.065]], { segments: 28 }), {
      rotate: [0, 0, -Math.PI / 2],
      translate: [0.45, 1.18, 0.04],
    })
  );
  const pivot = [0.54, 1.18, 0.04];
  const arm = b.node(
    'LeverArm',
    'chrome',
    merge([
      tube([[-0.04, 0, 0], [0.02, 0, 0]], 0.034, 16),
      sphere(0.04, 16, 10),
      tube(bezier([0, 0, 0], [0.07, 0.12, 0], [0.05, 0.3, 0], [0.05, 0.5, 0], 18), (t) => 0.026 - 0.008 * t, 14),
    ]),
    { translation: pivot }
  );
  b.node(
    'PullArmKnob',
    'crimsonAccent',
    at(0.05, 0.545, 0, sphere(0.068, 24, 16)),
    { parent: arm }
  );
  return b.toGlbBuffer();
}

// ---------------- stool ----------------

/** Domed velvet seat with button dimples, as a height field over a disc. */
function tuftedCushion(radius, base, crown, buttons) {
  const height = (x, z) => {
    const d = Math.min(1, Math.hypot(x, z) / radius);
    let y = base + crown * Math.sqrt(Math.max(0, 1 - d ** 4));
    for (const [bx, bz] of buttons) {
      y -= 0.014 * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / 0.0011);
    }
    return y;
  };
  const rings = 14;
  const segments = 36;
  const g = emptyGeo();
  const rows = Array.from({ length: rings + 1 }, (_, j) => {
    // Rings crowd toward the rim, where the cushion curves hardest.
    const r = radius * Math.sin((j / rings) * (Math.PI / 2));
    return Array.from({ length: segments + 1 }, (_, i) => {
      const t = (i / segments) * TAU;
      const x = Math.cos(t) * r;
      const z = Math.sin(t) * r;
      const e = 0.002;
      const n =
        j === rings
          ? [Math.cos(t), 0, Math.sin(t)]
          : norm3([
              -(height(x + e, z) - height(x - e, z)) / (2 * e),
              1,
              -(height(x, z + e) - height(x, z - e)) / (2 * e),
            ]);
      return vertex(g, [x, height(x, z), z], n, [x / (2 * radius) + 0.5, z / (2 * radius) + 0.5]);
    });
  });
  for (let j = 0; j < rings; j++) stitch(g, rows[j], rows[j + 1]);
  return { geometry: g, height };
}

function buildCasinoStool() {
  const b = new GlbBuilder('casino-stool');
  const buttons = [
    [0, 0],
    ...Array.from({ length: 6 }, (_, i) => [Math.cos((i * TAU) / 6) * 0.125, Math.sin((i * TAU) / 6) * 0.125]),
  ];
  const cushion = tuftedCushion(0.255, 0.65, 0.07, buttons);
  b.add(
    'VelvetCushion',
    'burgundyFelt',
    cushion.geometry,
    revolve([[0.225, 0.585], ...arc(0.235, 0.62, 0.03, 0.03, -Math.PI / 2, Math.PI / 2, 6), [0.255, 0.65]], { segments: 36 })
  );
  for (const [x, z] of buttons) {
    b.add('SeatGoldTrim', 'goldTrim', at(x, cushion.height(x, z), z, sphere(0.01, 8, 4)));
  }
  b.add('SeatBase', 'darkWood', revolve([[0, 0.555], [0.2, 0.555], [0.245, 0.575], [0.245, 0.592], [0, 0.592]], { segments: 32 }));
  b.add('SeatGoldTrim', 'goldTrim', ring(0.25, 0.25, 0.59, 0.01, 36, 6));

  // Fluted, splayed and tapered legs with brass ferrules.
  const tilt = Math.atan2(0.09, 0.575);
  for (let k = 0; k < 4; k++) {
    const yaw = Math.PI / 4 + (k * Math.PI) / 2;
    // Built upright, leaned inward from a foot 0.245 m out, then swung into place.
    const leg = (g) =>
      transform(transform(g, { rotate: [0, 0, tilt], translate: [0.245, 0, 0] }), { rotate: [0, yaw, 0] });
    b.add('Stem', 'darkWood', leg(revolve([[0.019, 0.07], [0.033, 0.575]], { segments: 24, flutes: 6, depth: 0.22 })));
    b.add('FootRingBase', 'goldTrim', leg(revolve([[0, 0.002], [0.018, 0.002], [0.022, 0.02], [0.019, 0.07], [0.022, 0.078], [0, 0.078]], { segments: 14 })));
  }
  const ringY = 0.23;
  const ringRadius = 0.245 - Math.tan(tilt) * ringY;
  b.add('FootRingBase', 'goldTrim', ring(ringRadius, ringRadius, ringY, 0.015, 36, 8));

  // Low curved Art Deco back on the +z side, stepping up toward its centre.
  const back = (halfArc) => ellipsePath(0.268, 0.268, 16, -halfArc, halfArc);
  const pad = (y0, y1) => [
    [-0.012, y0],
    [0.018, y0],
    ...arc(0.003, y1 - 0.015, 0.015, 0.015, 0, Math.PI, 6),
  ];
  b.add('Backrest', 'leather', sweep(back(0.95), pad(0.74, 0.845)), sweep(back(0.45), pad(0.835, 0.885)));
  const rail = (halfArc, y) =>
    tube(back(halfArc).points.map((q) => [q.x + q.nx * 0.003, y, q.z + q.nz * 0.003]), 0.007, 6);
  b.add('BackrestGold', 'goldTrim', rail(0.95, 0.74), rail(0.95, 0.846), rail(0.45, 0.886));
  for (const angle of [-0.75, 0, 0.75]) {
    const point = (r, y) => [Math.sin(angle) * r, y, Math.cos(angle) * r];
    b.add('BackrestGold', 'goldTrim', tube(bezier(point(0.23, 0.575), point(0.29, 0.59), point(0.272, 0.65), point(0.271, 0.75), 8), 0.009, 6));
  }
  return b.toGlbBuffer();
}

// ---------------- chips ----------------

function buildChipStack() {
  const b = new GlbBuilder('chip-stack');
  const bodies = ['ivoryChip', 'crimsonAccent', 'onyxMarble', 'goldTrim', 'emeraldFelt'];
  const radius = 0.065;
  const half = 0.009;
  const bevel = 0.0025;
  for (let i = 0; i < 5; i++) {
    const y = half + i * 0.019;
    // Bevelled rim with the centre sunk on both faces.
    const body = revolve(
      [
        [0, -half + 0.0025],
        [0.036, -half + 0.0025],
        [0.039, -half],
        ...arc(radius - bevel, -half + bevel, bevel, bevel, -Math.PI / 2, 0, 3),
        ...arc(radius - bevel, half - bevel, bevel, bevel, 0, Math.PI / 2, 3),
        [0.039, half],
        [0.036, half - 0.0025],
        [0, half - 0.0025],
      ],
      { segments: 32 }
    );
    b.add(`Chip_${i}`, bodies[i], at(0, y, 0, body));

    const accent = i === 0 ? 'crimsonAccent' : 'ivoryChip';
    const inlay = [
      at(0, y, 0, ring(0.032, 0.032, half - 0.0024, 0.0013, 28, 4)),
      at(0, y, 0, ring(0.0475, 0.0475, half - 0.0002, 0.0009, 32, 4)),
    ];
    // Six edge spots wrapping from the rim onto the top face.
    for (let k = 0; k < 6; k++) {
      const mid = (k * TAU) / 6 + i * 0.31;
      inlay.push(
        sweep(ellipsePath(radius, radius, 4, mid - 0.17, mid + 0.17), [
          [0.0004, y - half + bevel],
          ...arc(-bevel, y + half - bevel, bevel + 0.0004, bevel + 0.0004, 0, Math.PI / 2, 3),
          [-0.0135, y + half + 0.0004],
        ])
      );
    }
    b.add(`ChipInlay_${i}`, accent, inlay);
  }
  return b.toGlbBuffer();
}

// ---------------------------------------------------------------------------
// Asset Catalog + GLB Validator / Manifest Emitter
// ---------------------------------------------------------------------------

const BUILTIN_ASSETS = [
  { id: 'casino-hall', category: 'architecture', relPath: 'architecture/casino-hall.glb', build: buildCasinoHall },
  { id: 'teen-patti-table', category: 'tables', relPath: 'tables/teen-patti-table.glb', build: buildTeenPattiTable },
  { id: 'poker-table', category: 'tables', relPath: 'tables/poker-table.glb', build: buildPokerTable },
  { id: 'blackjack-table', category: 'tables', relPath: 'tables/blackjack-table.glb', build: buildBlackjackTable },
  { id: 'roulette-table', category: 'tables', relPath: 'tables/roulette-table.glb', build: buildRouletteTable },
  { id: 'slot-machine', category: 'slots', relPath: 'slots/slot-machine.glb', build: buildSlotMachine },
  { id: 'casino-stool', category: 'props', relPath: 'props/casino-stool.glb', build: buildCasinoStool },
  { id: 'chip-stack', category: 'props', relPath: 'props/chip-stack.glb', build: buildChipStack },
];

function inspectGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.byteLength < 20) throw new Error(`GLB too small: ${filePath}`);
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  const declaredLen = buf.readUInt32LE(8);
  if (magic !== 0x46546c67 || version !== 2) {
    throw new Error(`Invalid GLB header in ${filePath}`);
  }
  if (declaredLen !== buf.byteLength) {
    throw new Error(`GLB byteLength mismatch in ${filePath}: ${declaredLen} vs ${buf.byteLength}`);
  }
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  if (jsonType !== 0x4e4f534a) {
    throw new Error(`Missing JSON chunk in ${filePath}`);
  }
  const jsonText = buf.subarray(20, 20 + jsonLen).toString('utf8').trim();
  const gltf = JSON.parse(jsonText);
  const meshPrimitives = Array.isArray(gltf.meshes)
    ? gltf.meshes.reduce(
        (sum, m) => sum + (Array.isArray(m.primitives) ? m.primitives.length : 1),
        0
      )
    : 0;
  return {
    bytes: buf.byteLength,
    meshes: meshPrimitives,
    materials: Array.isArray(gltf.materials) ? gltf.materials.length : 0,
    nodes: Array.isArray(gltf.nodes) ? gltf.nodes.length : 0,
  };
}

function walkModels(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkModels(full));
    } else if (/\.(glb|gltf)$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out.sort();
}

function main() {
  fs.mkdirSync(modelsDir, { recursive: true });

  // 1. Emit procedural Midnight Onyx & Gold .glb assets unless overridden by --validate-only
  const validateOnly = process.argv.includes('--validate-only');
  if (!validateOnly) {
    for (const spec of BUILTIN_ASSETS) {
      const target = path.join(modelsDir, spec.relPath);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const glb = spec.build();
      fs.writeFileSync(target, glb);
    }
  }

  // 2. Scan and validate every .glb/.gltf in public/models/
  const discovered = walkModels(modelsDir);
  const assets = {};
  for (const filePath of discovered) {
    const rel = path.relative(modelsDir, filePath).replace(/\\/g, '/');
    const parts = rel.split('/');
    const category = parts.length > 1 ? parts[0] : 'misc';
    const id = path.basename(rel, path.extname(rel));
    const ext = path.extname(rel).toLowerCase();
    const stats =
      ext === '.glb'
        ? inspectGlb(filePath)
        : {
            bytes: fs.statSync(filePath).size,
            meshes: -1,
            materials: -1,
            nodes: -1,
          };

    assets[id] = {
      id,
      category,
      url: `/models/${rel}`,
      format: ext === '.glb' ? 'glb' : 'gltf',
      ...stats,
    };
  }

  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    assets,
  };

  fs.writeFileSync(manifestJsonPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  const tsLines = [
    '// Auto-generated by scripts/build-3d-assets.mjs. Do not edit manually.',
    'export interface CasinoAssetEntry {',
    '  id: string;',
    '  category: string;',
    '  url: string;',
    "  format: 'glb' | 'gltf';",
    '  bytes: number;',
    '  meshes: number;',
    '  materials: number;',
    '  nodes: number;',
    '}',
    '',
    `export const CASINO_ASSET_MANIFEST = ${JSON.stringify(assets, null, 2)} as const satisfies Record<string, CasinoAssetEntry>;`,
    '',
    'export type CasinoAssetId = keyof typeof CASINO_ASSET_MANIFEST;',
    '',
  ];
  fs.mkdirSync(path.dirname(manifestTsPath), { recursive: true });
  fs.writeFileSync(manifestTsPath, tsLines.join('\n'), 'utf8');

  console.log(
    `[3D Asset Pipeline] Verified ${Object.keys(assets).length} models -> ${path.relative(webDir, manifestJsonPath)}`
  );
}

main();
