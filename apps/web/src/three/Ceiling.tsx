'use client';

/** Coffered onyx ceiling with brushed-gold moulding and three tiered chandeliers. */
import { WALL_HEIGHT } from './Architecture';
import { Instances, Placement } from './instancing';
import {
  gold,
  glow,
  standard,
  UNIT_BOX,
  UNIT_CRYSTAL,
  UNIT_CYLINDER,
  UNIT_PLANE,
  UNIT_RING,
  UNIT_SPHERE,
} from './materials';
import { RoomMood } from './roomMood';

const HALF_X = 19.2;
const HALF_Z = 15.6;
const COLUMNS = 8;
const ROWS = 6;
const CELL_X = (HALF_X * 2) / COLUMNS;
const CELL_Z = (HALF_Z * 2) / ROWS;
const BEAM = 0.36;

const COFFERS = (() => {
  const beams: Placement[] = [];
  const moulding: Placement[] = [];
  const cove: Placement[] = [];
  const bosses: Placement[] = [];

  for (let i = 0; i <= COLUMNS; i++) {
    beams.push({ position: [-HALF_X + i * CELL_X, WALL_HEIGHT + 0.01, 0], scale: [BEAM, 0.28, HALF_Z * 2] });
  }
  for (let j = 0; j <= ROWS; j++) {
    beams.push({ position: [0, WALL_HEIGHT, -HALF_Z + j * CELL_Z], scale: [HALF_X * 2, 0.28, BEAM] });
  }

  /** Four bars framing a rectangle around (x, z). */
  const frame = (out: Placement[], x: number, y: number, z: number, w: number, d: number, t: number) => {
    out.push(
      { position: [x, y, z - d / 2], scale: [w + t, t, t] },
      { position: [x, y, z + d / 2], scale: [w + t, t, t] },
      { position: [x - w / 2, y, z], scale: [t, t, d - t] },
      { position: [x + w / 2, y, z], scale: [t, t, d - t] }
    );
  };

  for (let i = 0; i < COLUMNS; i++) {
    for (let j = 0; j < ROWS; j++) {
      const x = -HALF_X + (i + 0.5) * CELL_X;
      const z = -HALF_Z + (j + 0.5) * CELL_Z;
      frame(moulding, x, WALL_HEIGHT - 0.12, z, CELL_X - BEAM - 0.06, CELL_Z - BEAM - 0.06, 0.07);
      frame(moulding, x, WALL_HEIGHT + 0.12, z, CELL_X * 0.52, CELL_Z * 0.52, 0.05);
      frame(cove, x, WALL_HEIGHT + 0.13, z, CELL_X * 0.66, CELL_Z * 0.66, 0.035);
      bosses.push({ position: [x, WALL_HEIGHT + 0.14, z], scale: [0.2, 0.05, 0.2] });
    }
  }
  return { beams, moulding, cove, bosses };
})();

/** [x, z, size] of each chandelier. */
export const CHANDELIERS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 2, 1],
  [-10, 5, 0.78],
  [10, 5, 0.78],
];

/** Tiers as [drop below the ceiling, radius, bulbs, crystals]. */
const TIERS = [
  [0.62, 0.45, 6, 14],
  [1.12, 0.8, 9, 24],
  [1.66, 1.18, 14, 36],
] as const;

const CHANDELIER_PARTS = (() => {
  const rods: Placement[] = [];
  const rings: Placement[] = [];
  const spokes: Placement[] = [];
  const bulbs: Placement[] = [];
  const crystals: Placement[] = [];

  for (const [cx, cz, size] of CHANDELIERS) {
    const top = WALL_HEIGHT - 0.1;
    const reach = TIERS[TIERS.length - 1][0] * size;
    rods.push({ position: [cx, top - reach / 2, cz], scale: [0.035, reach, 0.035] });
    for (const [drop, radius, bulbCount, crystalCount] of TIERS) {
      const y = top - drop * size;
      const r = radius * size;
      rings.push({ position: [cx, y, cz], rotation: [Math.PI / 2, 0, 0], scale: r });
      for (let i = 0; i < 4; i++) {
        spokes.push({
          position: [cx, y, cz],
          rotation: [0, (i * Math.PI) / 4, 0],
          scale: [r * 2, 0.018, 0.018],
        });
      }
      for (let i = 0; i < bulbCount; i++) {
        const a = (i / bulbCount) * Math.PI * 2;
        bulbs.push({
          position: [cx + Math.sin(a) * r, y + 0.09, cz + Math.cos(a) * r],
          scale: [0.038, 0.062, 0.038],
        });
      }
      for (let i = 0; i < crystalCount; i++) {
        const a = ((i + 0.5) / crystalCount) * Math.PI * 2;
        const long = i % 2 ? 0.14 : 0.09;
        crystals.push({
          position: [cx + Math.sin(a) * r, y - long, cz + Math.cos(a) * r],
          rotation: [0, a, 0],
          scale: [0.028, long, 0.028],
        });
      }
    }
    crystals.push({ position: [cx, top - reach - 0.22, cz], scale: [0.11 * size, 0.24 * size, 0.11 * size] });
  }
  return { rods, rings, spokes, bulbs, crystals };
})();

export function Ceiling({ mood }: { mood: RoomMood }) {
  const trim = gold(mood.accent);
  return (
    <group>
      <mesh
        geometry={UNIT_PLANE}
        material={standard({ color: '#14111a', emissive: '#0d0a12', roughness: 0.5, metalness: 0.4 })}
        position={[0, WALL_HEIGHT + 0.17, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[HALF_X * 2, HALF_Z * 2, 1]}
      />
      <Instances
        geometry={UNIT_BOX}
        material={standard({ color: '#1d1924', emissive: '#100d15', roughness: 0.3, metalness: 0.7 })}
        items={COFFERS.beams}
      />
      <Instances geometry={UNIT_BOX} material={trim} items={COFFERS.moulding} />
      <Instances geometry={UNIT_BOX} material={glow('#c98a3a', 0.85)} items={COFFERS.cove} />
      <Instances geometry={UNIT_CYLINDER} material={trim} items={COFFERS.bosses} />

      <Instances geometry={UNIT_CYLINDER} material={trim} items={CHANDELIER_PARTS.rods} />
      <Instances geometry={UNIT_RING} material={trim} items={CHANDELIER_PARTS.rings} />
      <Instances geometry={UNIT_BOX} material={trim} items={CHANDELIER_PARTS.spokes} />
      <Instances geometry={UNIT_SPHERE} material={glow('#ffd59a', 2.8)} items={CHANDELIER_PARTS.bulbs} />
      <Instances
        geometry={UNIT_CRYSTAL}
        material={standard({
          color: '#fff6df',
          emissive: '#e9c27a',
          emissiveIntensity: 0.55,
          metalness: 0.5,
          roughness: 0.04,
          envMapIntensity: 2.2,
        })}
        items={CHANDELIER_PARTS.crystals}
      />
      {/* Two fill lights stand in for every bulb in the room. */}
      {CHANDELIERS.slice(1).map(([x, z]) => (
        <pointLight key={x} position={[x, 4.1, z]} color="#ffc680" intensity={24} distance={17} decay={1.7} />
      ))}
    </group>
  );
}
