#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, '..');
const modelsDir = path.join(webDir, 'public', 'models');
const manifestJsonPath = path.join(modelsDir, 'manifest.json');
const manifestTsPath = path.join(webDir, 'src', 'three', 'assetManifest.ts');

// ---------------------------------------------------------------------------
// Minimal Spec-Compliant glTF 2.0 Binary (.glb) Builder
// ---------------------------------------------------------------------------

class GlbBuilder {
  constructor(assetName) {
    this.assetName = assetName;
    this.materials = [];
    this.meshes = [];
    this.nodes = [];
    this.binChunks = [];
    this.binByteLength = 0;
  }

  addMaterial({ name, baseColorFactor, metallicFactor = 0.2, roughnessFactor = 0.5, emissiveFactor = [0, 0, 0] }) {
    const idx = this.materials.length;
    this.materials.push({
      name,
      pbrMetallicRoughness: {
        baseColorFactor,
        metallicFactor,
        roughnessFactor,
      },
      emissiveFactor,
      doubleSided: false,
    });
    return idx;
  }

  addPart({ name, geometry, materialIndex, translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] }) {
    const { positions, normals, indices } = geometry;
    const posBuf = Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength);
    const normBuf = Buffer.from(normals.buffer, normals.byteOffset, normals.byteLength);
    const idxBuf = Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength);

    const posOffset = this._appendBin(posBuf);
    const normOffset = this._appendBin(normBuf);
    const idxOffset = this._appendBin(idxBuf);

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], y = positions[i + 1], z = positions[i + 2];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }

    const bufferViews = (this._bufferViews ??= []);
    const accessors = (this._accessors ??= []);

    const posViewIdx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: posOffset, byteLength: posBuf.byteLength, target: 34962 });
    const normViewIdx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: normOffset, byteLength: normBuf.byteLength, target: 34962 });
    const idxViewIdx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: idxOffset, byteLength: idxBuf.byteLength, target: 34963 });

    const posAccIdx = accessors.length;
    accessors.push({
      bufferView: posViewIdx,
      componentType: 5126, // FLOAT
      count: positions.length / 3,
      type: 'VEC3',
      min: [minX, minY, minZ],
      max: [maxX, maxY, maxZ],
    });

    const normAccIdx = accessors.length;
    accessors.push({
      bufferView: normViewIdx,
      componentType: 5126, // FLOAT
      count: normals.length / 3,
      type: 'VEC3',
    });

    const idxAccIdx = accessors.length;
    accessors.push({
      bufferView: idxViewIdx,
      componentType: 5123, // UNSIGNED_SHORT
      count: indices.length,
      type: 'SCALAR',
    });

    const meshIdx = this.meshes.length;
    this.meshes.push({
      name,
      primitives: [
        {
          attributes: { POSITION: posAccIdx, NORMAL: normAccIdx },
          indices: idxAccIdx,
          material: materialIndex,
        },
      ],
    });

    const nodeIdx = this.nodes.length;
    this.nodes.push({
      name,
      mesh: meshIdx,
      translation,
      rotation,
      scale,
    });
    return nodeIdx;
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
    const binPad = (4 - (this.binByteLength % 4)) % 4;
    if (binPad > 0) {
      this.binChunks.push(Buffer.alloc(binPad, 0));
      this.binByteLength += binPad;
    }
    const binBuffer = Buffer.concat(this.binChunks);

    const gltf = {
      asset: { version: '2.0', generator: 'velvet-noir-asset-pipeline' },
      scene: 0,
      scenes: [{ name: this.assetName, nodes: this.nodes.map((_, i) => i) }],
      nodes: this.nodes,
      meshes: this.meshes,
      materials: this.materials,
      buffers: [{ byteLength: binBuffer.byteLength }],
      bufferViews: this._bufferViews ?? [],
      accessors: this._accessors ?? [],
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
// Geometry Primitives
// ---------------------------------------------------------------------------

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

  const pos = [];
  const norm = [];
  const idx = [];
  faces.forEach((f, fi) => {
    const base = fi * 4;
    for (const vert of f.v) {
      pos.push(vert[0], vert[1], vert[2]);
      norm.push(f.n[0], f.n[1], f.n[2]);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    indices: new Uint16Array(idx),
  };
}

function createCylinderGeometry(radiusTop, radiusBottom, height, radialSegments = 16, scaleX = 1, scaleZ = 1) {
  const pos = [];
  const norm = [];
  const idx = [];
  const hh = height / 2;

  // Side ring
  const sideStart = 0;
  for (let i = 0; i <= radialSegments; i++) {
    const theta = (i / radialSegments) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const nx = cos / scaleX;
    const nz = sin / scaleZ;
    const nLen = Math.hypot(nx, nz) || 1;

    pos.push(cos * radiusTop * scaleX, hh, sin * radiusTop * scaleZ);
    norm.push(nx / nLen, 0, nz / nLen);

    pos.push(cos * radiusBottom * scaleX, -hh, sin * radiusBottom * scaleZ);
    norm.push(nx / nLen, 0, nz / nLen);
  }
  for (let i = 0; i < radialSegments; i++) {
    const a = sideStart + i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    idx.push(a, b, c, c, b, d);
  }

  // Top cap
  const topCenter = pos.length / 3;
  pos.push(0, hh, 0);
  norm.push(0, 1, 0);
  for (let i = 0; i <= radialSegments; i++) {
    const theta = (i / radialSegments) * Math.PI * 2;
    pos.push(Math.cos(theta) * radiusTop * scaleX, hh, Math.sin(theta) * radiusTop * scaleZ);
    norm.push(0, 1, 0);
  }
  for (let i = 0; i < radialSegments; i++) {
    idx.push(topCenter, topCenter + 1 + i + 1, topCenter + 1 + i);
  }

  // Bottom cap
  const botCenter = pos.length / 3;
  pos.push(0, -hh, 0);
  norm.push(0, -1, 0);
  for (let i = 0; i <= radialSegments; i++) {
    const theta = (i / radialSegments) * Math.PI * 2;
    pos.push(Math.cos(theta) * radiusBottom * scaleX, -hh, Math.sin(theta) * radiusBottom * scaleZ);
    norm.push(0, -1, 0);
  }
  for (let i = 0; i < radialSegments; i++) {
    idx.push(botCenter, botCenter + 1 + i, botCenter + 1 + i + 1);
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    indices: new Uint16Array(idx),
  };
}

// ---------------------------------------------------------------------------
// Midnight Onyx & Gold Asset Builders
// ---------------------------------------------------------------------------

function paletteMaterials(b) {
  return {
    onyxMarble: b.addMaterial({
      name: 'MidnightOnyxMarble',
      baseColorFactor: [0.03, 0.032, 0.04, 1],
      metallicFactor: 0.82,
      roughnessFactor: 0.14,
    }),
    darkWood: b.addMaterial({
      name: 'ObsidianLacquer',
      baseColorFactor: [0.06, 0.055, 0.065, 1],
      metallicFactor: 0.35,
      roughnessFactor: 0.38,
    }),
    goldTrim: b.addMaterial({
      name: 'BrushedImperialGold',
      baseColorFactor: [0.83, 0.68, 0.24, 1],
      metallicFactor: 0.94,
      roughnessFactor: 0.18,
    }),
    emeraldFelt: b.addMaterial({
      name: 'MonteCarloEmeraldFelt',
      baseColorFactor: [0.04, 0.3, 0.23, 1],
      metallicFactor: 0.04,
      roughnessFactor: 0.88,
    }),
    burgundyFelt: b.addMaterial({
      name: 'VelvetBurgundyFelt',
      baseColorFactor: [0.36, 0.07, 0.11, 1],
      metallicFactor: 0.04,
      roughnessFactor: 0.88,
    }),
    crimsonAccent: b.addMaterial({
      name: 'CrimsonVoidGlow',
      baseColorFactor: [0.9, 0.18, 0.15, 1],
      metallicFactor: 0.25,
      roughnessFactor: 0.32,
      emissiveFactor: [0.28, 0.04, 0.04],
    }),
    ivoryChip: b.addMaterial({
      name: 'BoneIvory',
      baseColorFactor: [0.95, 0.94, 0.91, 1],
      metallicFactor: 0.08,
      roughnessFactor: 0.4,
    }),
  };
}

function buildCasinoHall() {
  const b = new GlbBuilder('casino-hall');
  const m = paletteMaterials(b);

  // Polished black marble floor slab (40m x 0.2m x 32m)
  b.addPart({
    name: 'MarbleFloor',
    geometry: createBoxGeometry(40, 0.2, 32),
    materialIndex: m.onyxMarble,
    translation: [0, -0.1, 0],
  });

  // Perimeter gold inlay strip
  b.addPart({
    name: 'FloorGoldBorderNorth',
    geometry: createBoxGeometry(36, 0.03, 0.22),
    materialIndex: m.goldTrim,
    translation: [0, 0.015, -14],
  });
  b.addPart({
    name: 'FloorGoldBorderSouth',
    geometry: createBoxGeometry(36, 0.03, 0.22),
    materialIndex: m.goldTrim,
    translation: [0, 0.015, 14],
  });

  // Four corner onyx structural pillars with gold capitals
  const pillarCoords = [
    [-16, -12],
    [16, -12],
    [-16, 12],
    [16, 12],
    [0, -12],
  ];
  pillarCoords.forEach(([x, z], idx) => {
    b.addPart({
      name: `OnyxPillar_${idx}`,
      geometry: createCylinderGeometry(0.55, 0.62, 6.2, 12),
      materialIndex: m.onyxMarble,
      translation: [x, 3.1, z],
    });
    b.addPart({
      name: `GoldCapital_${idx}`,
      geometry: createCylinderGeometry(0.75, 0.58, 0.35, 12),
      materialIndex: m.goldTrim,
      translation: [x, 6.1, z],
    });
    b.addPart({
      name: `GoldPlinth_${idx}`,
      geometry: createCylinderGeometry(0.66, 0.78, 0.35, 12),
      materialIndex: m.goldTrim,
      translation: [x, 0.18, z],
    });
  });

  // VIP Penthouse / Onyx Lounge archway frame on North wall
  b.addPart({
    name: 'VipArchLeft',
    geometry: createBoxGeometry(0.45, 4.2, 0.45),
    materialIndex: m.goldTrim,
    translation: [-2.4, 2.1, -14.8],
  });
  b.addPart({
    name: 'VipArchRight',
    geometry: createBoxGeometry(0.45, 4.2, 0.45),
    materialIndex: m.goldTrim,
    translation: [2.4, 2.1, -14.8],
  });
  b.addPart({
    name: 'VipArchHeader',
    geometry: createBoxGeometry(5.6, 0.5, 0.55),
    materialIndex: m.goldTrim,
    translation: [0, 4.35, -14.8],
  });

  return b.toGlbBuffer();
}

function buildTeenPattiTable() {
  const b = new GlbBuilder('teen-patti-table');
  const m = paletteMaterials(b);

  b.addPart({
    name: 'PedestalBase',
    geometry: createCylinderGeometry(0.5, 0.85, 0.12, 12),
    materialIndex: m.goldTrim,
    translation: [0, 0.06, 0],
  });
  b.addPart({
    name: 'PedestalColumn',
    geometry: createCylinderGeometry(0.28, 0.34, 0.72, 12),
    materialIndex: m.onyxMarble,
    translation: [0, 0.48, 0],
  });
  b.addPart({
    name: 'GoldRim',
    geometry: createCylinderGeometry(1.58, 1.54, 0.14, 8),
    materialIndex: m.goldTrim,
    translation: [0, 0.88, 0],
  });
  b.addPart({
    name: 'BolsterRing',
    geometry: createCylinderGeometry(1.48, 1.5, 0.16, 8),
    materialIndex: m.darkWood,
    translation: [0, 0.9, 0],
  });
  b.addPart({
    name: 'EmeraldFelt',
    geometry: createCylinderGeometry(1.32, 1.32, 0.06, 8),
    materialIndex: m.emeraldFelt,
    translation: [0, 0.96, 0],
  });
  return b.toGlbBuffer();
}

function buildPokerTable() {
  const b = new GlbBuilder('poker-table');
  const m = paletteMaterials(b);

  b.addPart({
    name: 'LeftPedestal',
    geometry: createCylinderGeometry(0.26, 0.45, 0.78, 12),
    materialIndex: m.onyxMarble,
    translation: [-0.85, 0.39, 0],
  });
  b.addPart({
    name: 'RightPedestal',
    geometry: createCylinderGeometry(0.26, 0.45, 0.78, 12),
    materialIndex: m.onyxMarble,
    translation: [0.85, 0.39, 0],
  });
  b.addPart({
    name: 'OvalGoldRim',
    geometry: createCylinderGeometry(1.25, 1.22, 0.14, 24, 1.65, 1.0),
    materialIndex: m.goldTrim,
    translation: [0, 0.86, 0],
  });
  b.addPart({
    name: 'OvalLeatherRail',
    geometry: createCylinderGeometry(1.18, 1.2, 0.16, 24, 1.63, 0.98),
    materialIndex: m.darkWood,
    translation: [0, 0.88, 0],
  });
  b.addPart({
    name: 'PokerFelt',
    geometry: createCylinderGeometry(1.02, 1.02, 0.06, 24, 1.6, 0.95),
    materialIndex: m.burgundyFelt,
    translation: [0, 0.94, 0],
  });
  return b.toGlbBuffer();
}

function buildBlackjackTable() {
  const b = new GlbBuilder('blackjack-table');
  const m = paletteMaterials(b);

  b.addPart({
    name: 'DealerPedestal',
    geometry: createBoxGeometry(1.6, 0.82, 0.8),
    materialIndex: m.onyxMarble,
    translation: [0, 0.41, -0.25],
  });
  b.addPart({
    name: 'GoldTrimRim',
    geometry: createCylinderGeometry(1.48, 1.44, 0.12, 18, 1.25, 0.92),
    materialIndex: m.goldTrim,
    translation: [0, 0.87, 0],
  });
  b.addPart({
    name: 'BlackjackFelt',
    geometry: createCylinderGeometry(1.3, 1.3, 0.06, 18, 1.2, 0.88),
    materialIndex: m.emeraldFelt,
    translation: [0, 0.91, 0],
  });
  b.addPart({
    name: 'ChipRack',
    geometry: createBoxGeometry(0.95, 0.08, 0.24),
    materialIndex: m.goldTrim,
    translation: [0, 0.96, -0.68],
  });
  return b.toGlbBuffer();
}

function buildSlotMachine() {
  const b = new GlbBuilder('slot-machine');
  const m = paletteMaterials(b);

  b.addPart({
    name: 'CabinetBase',
    geometry: createBoxGeometry(0.95, 0.9, 0.78),
    materialIndex: m.onyxMarble,
    translation: [0, 0.45, 0],
  });
  b.addPart({
    name: 'CabinetUpper',
    geometry: createBoxGeometry(0.9, 1.05, 0.62),
    materialIndex: m.darkWood,
    translation: [0, 1.42, -0.06],
  });
  b.addPart({
    name: 'ReelBezelGold',
    geometry: createBoxGeometry(0.76, 0.52, 0.08),
    materialIndex: m.goldTrim,
    translation: [0, 1.4, 0.25],
  });
  b.addPart({
    name: 'MarqueeTopper',
    geometry: createBoxGeometry(0.84, 0.26, 0.46),
    materialIndex: m.crimsonAccent,
    translation: [0, 2.08, -0.06],
  });
  b.addPart({
    name: 'PullArmShaft',
    geometry: createCylinderGeometry(0.03, 0.03, 0.55, 8),
    materialIndex: m.goldTrim,
    translation: [0.54, 1.42, 0.02],
  });
  b.addPart({
    name: 'PullArmKnob',
    geometry: createCylinderGeometry(0.075, 0.075, 0.12, 10),
    materialIndex: m.crimsonAccent,
    translation: [0.54, 1.72, 0.02],
  });
  return b.toGlbBuffer();
}

function buildCasinoStool() {
  const b = new GlbBuilder('casino-stool');
  const m = paletteMaterials(b);

  b.addPart({
    name: 'FootRingBase',
    geometry: createCylinderGeometry(0.28, 0.34, 0.05, 16),
    materialIndex: m.goldTrim,
    translation: [0, 0.025, 0],
  });
  b.addPart({
    name: 'Stem',
    geometry: createCylinderGeometry(0.05, 0.06, 0.56, 12),
    materialIndex: m.goldTrim,
    translation: [0, 0.33, 0],
  });
  b.addPart({
    name: 'VelvetCushion',
    geometry: createCylinderGeometry(0.27, 0.25, 0.12, 16),
    materialIndex: m.burgundyFelt,
    translation: [0, 0.66, 0],
  });
  return b.toGlbBuffer();
}

function buildChipStack() {
  const b = new GlbBuilder('chip-stack');
  const m = paletteMaterials(b);
  const stackMaterials = [m.ivoryChip, m.crimsonAccent, m.onyxMarble, m.goldTrim, m.emeraldFelt];
  for (let i = 0; i < 5; i++) {
    b.addPart({
      name: `Chip_${i}`,
      geometry: createCylinderGeometry(0.065, 0.065, 0.018, 16),
      materialIndex: stackMaterials[i % stackMaterials.length],
      translation: [0, 0.009 + i * 0.019, 0],
    });
  }
  return b.toGlbBuffer();
}

function buildRouletteTable() {
  const b = new GlbBuilder('roulette-table');
  const m = paletteMaterials(b);

  b.addPart({
    name: 'LeftPedestal',
    geometry: createCylinderGeometry(0.28, 0.48, 0.78, 12),
    materialIndex: m.onyxMarble,
    translation: [-1.05, 0.39, 0],
  });
  b.addPart({
    name: 'RightPedestal',
    geometry: createCylinderGeometry(0.28, 0.48, 0.78, 12),
    materialIndex: m.onyxMarble,
    translation: [1.05, 0.39, 0],
  });
  b.addPart({
    name: 'RouletteGoldRim',
    geometry: createBoxGeometry(3.45, 0.14, 1.85),
    materialIndex: m.goldTrim,
    translation: [0, 0.86, 0],
  });
  b.addPart({
    name: 'RouletteBolster',
    geometry: createBoxGeometry(3.32, 0.16, 1.72),
    materialIndex: m.darkWood,
    translation: [0, 0.88, 0],
  });
  b.addPart({
    name: 'RouletteFelt',
    geometry: createBoxGeometry(3.08, 0.06, 1.48),
    materialIndex: m.emeraldFelt,
    translation: [0, 0.94, 0],
  });
  b.addPart({
    name: 'WheelBowlRim',
    geometry: createCylinderGeometry(0.58, 0.62, 0.14, 24),
    materialIndex: m.darkWood,
    translation: [-0.9, 1.03, 0],
  });
  b.addPart({
    name: 'WheelGoldTurret',
    geometry: createCylinderGeometry(0.06, 0.14, 0.18, 16),
    materialIndex: m.goldTrim,
    translation: [-0.9, 1.12, 0],
  });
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
  return {
    bytes: buf.byteLength,
    meshes: Array.isArray(gltf.meshes) ? gltf.meshes.length : 0,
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
