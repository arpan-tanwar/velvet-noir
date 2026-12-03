'use client';

/** Dressing for a card table: pendant lamp, printed felt, shoe, chip tray and drinks. */
import { useMemo } from 'react';
import * as THREE from 'three';
import { CHIP_COLOR } from './chipAnimation';
import { Instances, Placement } from './instancing';
import { glow, gold, MAT, standard, TINTED, UNIT_BOX, UNIT_CYLINDER, UNIT_PLANE } from './materials';
import { CHIP_STEP, chipGeometry, withChipSpots } from './primitives';

/** Instanced chips, spots and all. */
const CHIP_TINT = withChipSpots(TINTED.chip, 'tinted');
import { feltTexture, FeltGame } from './textures';
import { TablePlacement } from './world/layout';

/** Height of the banker lamp that hangs over every table. */
export const LAMP_Y = 3.12;
const CEILING_Y = 6.4;

/** Upper half of a tube lying along x: the classic green glass shade. */
export const SHADE = (() => {
  const g = new THREE.CylinderGeometry(0.19, 0.19, 1, 24, 1, true, 0, Math.PI);
  g.rotateZ(Math.PI / 2);
  return g;
})();
export const SHADE_CAP = (() => {
  const g = new THREE.CircleGeometry(0.19, 20, 0, Math.PI);
  g.rotateY(Math.PI / 2);
  return g;
})();

export function BankerLamp({ x, z, length, accent }: { x: number; z: number; length: number; accent: string }) {
  const trim = gold(accent);
  const half = length / 2;
  return (
    <group position={[x, LAMP_Y, z]}>
      <mesh geometry={SHADE} material={MAT.emerald} scale={[length, 1, 1]} />
      {[-half, half].map((end) => (
        <group key={end} position={[end, 0, 0]}>
          <mesh geometry={SHADE_CAP} material={MAT.emerald} />
          <mesh geometry={UNIT_BOX} material={trim} scale={[0.05, 0.05, 0.42]} />
        </group>
      ))}
      <mesh geometry={UNIT_BOX} material={trim} position={[0, 0.195, 0]} scale={[length + 0.08, 0.035, 0.05]} />
      {[-0.19, 0.19].map((side) => (
        <mesh key={side} geometry={UNIT_BOX} material={trim} position={[0, 0, side]} scale={[length, 0.028, 0.022]} />
      ))}
      <mesh
        geometry={UNIT_BOX}
        material={glow('#ffdb9c', 2.6)}
        position={[0, 0.02, 0]}
        scale={[length * 0.86, 0.045, 0.1]}
      />
      {[-half * 0.62, half * 0.62].map((rod) => (
        <mesh
          key={rod}
          geometry={UNIT_CYLINDER}
          material={trim}
          position={[rod, (CEILING_Y - LAMP_Y) / 2 + 0.1, 0]}
          scale={[0.012, CEILING_Y - LAMP_Y - 0.2, 0.012]}
        />
      ))}
    </group>
  );
}

const feltMaterials = new Map<FeltGame, THREE.MeshStandardMaterial>();

function feltPrint(game: FeltGame, aspect: number): THREE.MeshStandardMaterial {
  let material = feltMaterials.get(game);
  if (!material) {
    const map = feltTexture(game, aspect);
    material = new THREE.MeshStandardMaterial({
      map,
      emissive: '#3a3018',
      emissiveMap: map,
      transparent: true,
      depthWrite: false,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    feltMaterials.set(game, material);
  }
  return material;
}

/** Half extents of the felt inside each table model's rail. */
const FELT: Record<FeltGame, readonly [number, number]> = {
  'teen-patti': [1.3, 1.3],
  poker: [1.61, 0.95],
  blackjack: [1.54, 1.11],
};

export function FeltMarkings({ table }: { table: TablePlacement }) {
  const game = table.gameType as FeltGame;
  const [rx, rz] = FELT[game];
  return (
    <mesh
      geometry={UNIT_PLANE}
      material={feltPrint(game, rz / rx)}
      position={[table.x, table.feltY - 0.0032, table.z]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[rx * 2, rz * 2, 1]}
      receiveShadow
    />
  );
}

/** Where the dealer's tray and shoe sit, relative to the table centre. */
const DEALER_KIT: Record<FeltGame, { trayZ: number; trayY: number; shoeX: number; shoeZ: number }> = {
  'teen-patti': { trayZ: -1.02, trayY: 0, shoeX: 0.52, shoeZ: -0.92 },
  poker: { trayZ: -0.74, trayY: 0, shoeX: 0.62, shoeZ: -0.66 },
  // The blackjack model already carries a raised rack.
  blackjack: { trayZ: -0.68, trayY: 0.05, shoeX: -0.78, shoeZ: -0.62 },
};

const TRAY_COLUMNS = [10, 10, 25, 25, 100, 100, 500, 500, 1000, 1000] as const;
const TRAY_CHIPS = 9;

/** Chips standing on edge in the dealer's rack. */
const TRAY_STOCK: Placement[] = TRAY_COLUMNS.flatMap((value, column) =>
  Array.from({ length: TRAY_CHIPS }, (_, i): Placement => ({
    position: [(column - (TRAY_COLUMNS.length - 1) / 2) * 0.062, 0.03, (i - (TRAY_CHIPS - 1) / 2) * 0.0145],
    rotation: [Math.PI / 2, 0, 0],
    scale: [0.64, 1.5, 0.64],
    color: CHIP_COLOR[value],
  }))
);

/** Where cards leave the shoe, in world space. */
export function shoePosition(table: TablePlacement): [number, number, number] {
  const kit = DEALER_KIT[table.gameType as FeltGame] ?? DEALER_KIT.poker;
  return [table.x + kit.shoeX, table.feltY + 0.12, table.z + kit.shoeZ + 0.12];
}

export function DealerKit({ table, accent }: { table: TablePlacement; accent: string }) {
  const kit = DEALER_KIT[table.gameType as FeltGame];
  const trim = gold(accent);
  return (
    <group position={[table.x, table.feltY - 0.003, table.z]}>
      <group position={[0, kit.trayY, kit.trayZ]}>
        <mesh geometry={UNIT_BOX} material={MAT.lacquer} position={[0, 0.006, 0]} scale={[0.66, 0.012, 0.17]} />
        {[-0.09, 0.09].map((side) => (
          <mesh key={side} geometry={UNIT_BOX} material={trim} position={[0, 0.014, side]} scale={[0.68, 0.028, 0.012]} />
        ))}
        <Instances geometry={chipGeometry} material={CHIP_TINT} items={TRAY_STOCK} />
      </group>
      {/* The card shoe, tipped toward the dealer's hand. */}
      <group position={[kit.shoeX, 0, kit.shoeZ]} rotation={[0, kit.shoeX > 0 ? -0.5 : 0.5, 0]}>
        <mesh geometry={UNIT_BOX} material={MAT.lacquer} position={[0, 0.055, 0]} scale={[0.17, 0.11, 0.23]} castShadow />
        <mesh geometry={UNIT_BOX} material={trim} position={[0, 0.114, 0]} scale={[0.18, 0.012, 0.24]} />
        <mesh geometry={UNIT_BOX} material={MAT.ivory} position={[0, 0.03, 0.128]} scale={[0.12, 0.045, 0.03]} />
        <mesh
          geometry={UNIT_BOX}
          material={standard({ color: '#7c1020', roughness: 0.5 })}
          position={[0, 0.056, 0.13]}
          rotation={[0.35, 0, 0]}
          scale={[0.1, 0.004, 0.06]}
        />
      </group>
    </group>
  );
}

const DRINK_COLORS = ['#b8651b', '#8e1226', '#e8c66a', '#3a241a'];

/** A tumbler on a coaster at each occupied place, beside the player's left hand. */
export function SeatDrinks({ table, seats }: { table: TablePlacement; seats: readonly number[] }) {
  const key = seats.join(',');
  const parts = useMemo(() => {
    const coasters: Placement[] = [];
    const liquid: Placement[] = [];
    const glasses: Placement[] = [];
    for (const index of key ? key.split(',').map(Number) : []) {
      const spot = table.seats[index];
      if (!spot) continue;
      const angle = spot.angle - 0.36;
      const x = table.x + Math.sin(angle) * table.rx * 0.77;
      const z = table.z + Math.cos(angle) * table.rz * 0.77;
      const y = table.feltY;
      coasters.push({ position: [x, y + 0.003, z], scale: [0.055, 0.006, 0.055] });
      liquid.push({
        position: [x, y + 0.033, z],
        scale: [0.033, 0.05, 0.033],
        color: DRINK_COLORS[index % DRINK_COLORS.length],
      });
      glasses.push({ position: [x, y + 0.052, z], scale: [0.04, 0.092, 0.04] });
    }
    return { coasters, liquid, glasses };
  }, [key, table]);

  return (
    <group>
      <Instances geometry={UNIT_CYLINDER} material={MAT.brass} items={parts.coasters} capacity={8} />
      <Instances geometry={UNIT_CYLINDER} material={TINTED.liquid} items={parts.liquid} capacity={8} />
      <Instances geometry={UNIT_CYLINDER} material={MAT.glass} items={parts.glasses} capacity={8} />
    </group>
  );
}

export interface ChipPile {
  x: number;
  y: number;
  z: number;
  chips: readonly number[];
}

/** Every resting stack on one table, drawn in a single call. */
export function TableChips({ piles }: { piles: readonly ChipPile[] }) {
  const key = piles.map((p) => `${p.x.toFixed(3)},${p.z.toFixed(3)}:${p.chips.join('.')}`).join('|');
  const items = useMemo(
    () =>
      piles.flatMap((pile) =>
        pile.chips.map((value, i): Placement => ({
          position: [pile.x, pile.y + 0.005 + i * CHIP_STEP, pile.z],
          // A slight twist keeps the stack from looking machined.
          rotation: [0, (i * 1.7) % Math.PI, 0],
          color: CHIP_COLOR[value] ?? '#d4af37',
        }))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  );
  return <Instances geometry={chipGeometry} material={CHIP_TINT} items={items} capacity={200} />;
}
