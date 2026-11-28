'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useCasinoModel } from './assetLoader';
import { Instances, matrixOf, Placement, Vec3 } from './instancing';
import {
  gold,
  glow,
  MAT,
  standard,
  UNIT_BOX,
  UNIT_CRYSTAL,
  UNIT_CYLINDER,
  UNIT_PLANE,
  UNIT_SPHERE,
} from './materials';
import { GOLD, Plate } from './primitives';
import { RoomMood } from './roomMood';
import {
  artworkTexture,
  ArtworkVariant,
  citySkylineTexture,
  decoTrimTexture,
  medallionTexture,
  onyxMarble,
  rainTexture,
  signTexture,
} from './textures';
import {
  ELEVATOR,
  HALL,
  MEZZANINE,
  ROPE_RUNS,
  SKYLIGHT,
  TABLE_SHAPES,
  WINDOW_BAY,
} from './world/layout';

/** The imported pillar that would stand in front of the elevator. */
const HIDDEN_PARTS = /^(OnyxPillar|GoldCapital|GoldPlinth)_4$/;

export const WALL_HEIGHT = 6.4;
const MARBLE_TILE = 7;

/** The imported models carry no UVs, so box-project them once for the marble. */
function projectUVs(geometry: THREE.BufferGeometry): void {
  if (geometry.getAttribute('uv')) return;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const up = Math.abs(normal.getY(i)) > 0.7;
    const side = !up && Math.abs(normal.getX(i)) > Math.abs(normal.getZ(i));
    uv[i * 2] = (side ? z : x) / MARBLE_TILE;
    uv[i * 2 + 1] = (up ? z : y) / MARBLE_TILE;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

let marbleCache: THREE.MeshStandardMaterial | null = null;

export function marbleMaterial(): THREE.MeshStandardMaterial {
  if (!marbleCache) {
    const { map, roughnessMap } = onyxMarble();
    marbleCache = new THREE.MeshStandardMaterial({
      map,
      roughnessMap,
      metalness: 0.8,
      roughness: 0.36,
      envMapIntensity: 1.7,
    });
  }
  return marbleCache;
}

/** A plane whose UVs repeat every `tile` metres. */
function tiledPlane(width: number, height: number, tileU: number, tileV = tileU): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(width, height);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * width) / tileU, (uv.getY(i) * height) / tileV);
  }
  return geometry;
}

function Hall({ mood }: { mood: RoomMood }) {
  const hall = useCasinoModel('casino-hall');
  useLayoutEffect(() => {
    const trim = gold(mood.accent);
    hall.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if (HIDDEN_PARTS.test(node.name)) node.visible = false;
      const metal = /Gold|Vip/.test(node.name);
      if (!metal) projectUVs(node.geometry);
      node.material = metal ? trim : marbleMaterial();
      // The floor and walls receive shadows only.
      node.castShadow = !metal && node.name !== 'MarbleFloor';
    });
  }, [hall, mood.accent]);
  return <primitive object={hall} />;
}

// ---------------- floor ----------------

let inlayCache: { trim: THREE.MeshStandardMaterial; medallion: THREE.MeshStandardMaterial } | null =
  null;

function inlayMaterials() {
  if (!inlayCache) {
    const make = (map: THREE.Texture) =>
      new THREE.MeshStandardMaterial({
        map,
        emissive: '#6d5520',
        emissiveMap: map,
        transparent: true,
        depthWrite: false,
        metalness: 0.7,
        roughness: 0.3,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
    inlayCache = { trim: make(decoTrimTexture()), medallion: make(medallionTexture()) };
  }
  return inlayCache;
}

const FLAT: Vec3 = [-Math.PI / 2, 0, 0];

function FloorInlay({ mood }: { mood: RoomMood }) {
  const grid = useMemo(() => {
    const points: number[] = [];
    for (let x = HALL.minX; x <= HALL.maxX; x += 3) points.push(x, 0, HALL.minZ, x, 0, HALL.maxZ);
    for (let z = HALL.minZ; z <= HALL.maxZ; z += 3.5) points.push(HALL.minX, 0, z, HALL.maxX, 0, z);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    return g;
  }, []);
  const strips = useMemo(
    () => ({
      long: tiledPlane(37.4, 0.62, 2.48, 0.62),
      side: tiledPlane(28.4, 0.62, 2.48, 0.62),
      runner: tiledPlane(13, 0.34, 1.36, 0.34),
    }),
    []
  );
  useEffect(
    () => () => {
      grid.dispose();
      Object.values(strips).forEach((g) => g.dispose());
    },
    [grid, strips]
  );
  const { trim, medallion } = inlayMaterials();
  const medallions: Array<[number, number, number]> = [
    ...Object.values(TABLE_SHAPES).map((t): [number, number, number] => [t.anchor.x, t.anchor.z, 6.4]),
    [0, 11.4, 3.4],
  ];
  return (
    <group>
      <lineSegments geometry={grid} position={[0, 0.004, 0]}>
        <lineBasicMaterial color={mood.accent} transparent opacity={0.22} />
      </lineSegments>
      {/* Entrance runner leading to the pits. */}
      <mesh
        geometry={UNIT_PLANE}
        material={standard({ color: '#4a0a12', roughness: 0.92, metalness: 0 })}
        rotation={FLAT as [number, number, number]}
        position={[0, 0.006, 6]}
        scale={[2.7, 13, 1]}
        receiveShadow
      />
      {[-1.18, 1.18].map((x) => (
        <mesh
          key={x}
          geometry={strips.runner}
          material={trim}
          rotation={[-Math.PI / 2, 0, Math.PI / 2]}
          position={[x, 0.011, 6]}
        />
      ))}
      {[-13.4, 13.4].map((z) => (
        <mesh key={z} geometry={strips.long} material={trim} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, z]} />
      ))}
      {[-18.4, 18.4].map((x) => (
        <mesh
          key={x}
          geometry={strips.side}
          material={trim}
          rotation={[-Math.PI / 2, 0, Math.PI / 2]}
          position={[x, 0.012, 0]}
        />
      ))}
      {medallions.map(([x, z, size], i) => (
        <mesh
          key={i}
          geometry={UNIT_PLANE}
          material={medallion}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[x, 0.014 + i * 0.001, z]}
          scale={[size, size, 1]}
        />
      ))}
    </group>
  );
}

// ---------------- walls ----------------

interface Wall {
  position: [number, number, number];
  yaw: number;
  width: number;
}

const WALLS: readonly Wall[] = [
  { position: [0, WALL_HEIGHT / 2, -15.6], yaw: 0, width: 40 },
  { position: [0, WALL_HEIGHT / 2, 15.6], yaw: Math.PI, width: 40 },
  { position: [-19.2, WALL_HEIGHT / 2, 0], yaw: Math.PI / 2, width: 32 },
  { position: [19.2, WALL_HEIGHT / 2, 0], yaw: -Math.PI / 2, width: 32 },
];

/** A transform expressed relative to the middle of one wall, facing into the room. */
function onWall(wall: Wall, local: Placement): Placement {
  const frame = matrixOf({ position: wall.position, rotation: [0, wall.yaw, 0] });
  return { matrix: frame.multiply(matrixOf(local)) };
}

/** Panel centres: [wall, offset along that wall, kind]. Bays sit between the pilasters. */
const PANELS: ReadonlyArray<readonly [number, number, ArtworkVariant]> = [
  [0, 6, 'fan'], [0, 10, 'mirror'], [0, 14, 'skyline'],
  [1, -14, 'fan'], [1, -6, 'skyline'], [1, -2, 'mirror'], [1, 2, 'mirror'], [1, 6, 'fan'], [1, 14, 'skyline'],
  [2, 10, 'skyline'], [2, 6, 'mirror'], [2, -10, 'fan'],
  [3, -10, 'skyline'], [3, -6, 'mirror'], [3, 10, 'fan'],
];

const artMaterials = new Map<ArtworkVariant, THREE.MeshStandardMaterial>();

function artMaterial(variant: ArtworkVariant): THREE.MeshStandardMaterial {
  let material = artMaterials.get(variant);
  if (!material) {
    const map = artworkTexture(variant);
    material =
      variant === 'mirror'
        ? new THREE.MeshStandardMaterial({ map, metalness: 0.96, roughness: 0.05, envMapIntensity: 2.4 })
        : new THREE.MeshStandardMaterial({
            map,
            emissive: '#ffffff',
            emissiveMap: map,
            emissiveIntensity: 0.34,
            roughness: 0.55,
          });
    artMaterials.set(variant, material);
  }
  return material;
}

const WALL_LAYOUT = (() => {
  const pilasters: Placement[] = [];
  const neon: Placement[] = [];
  const rails: Placement[] = [];
  for (const wall of WALLS) {
    for (let n = 0; n <= Math.floor(wall.width / 4); n++) {
      pilasters.push(
        onWall(wall, { position: [-wall.width / 2 + n * 4, 0, 0.07], scale: [0.11, WALL_HEIGHT, 0.08] })
      );
    }
    neon.push(
      onWall(wall, { position: [0, -2.9, 0.13], scale: [wall.width, 0.045, 0.03] }),
      onWall(wall, { position: [0, 2.35, 0.08], scale: [wall.width, 0.035, 0.03] })
    );
    rails.push(onWall(wall, { position: [0, -1.9, 0.12], scale: [wall.width, 0.09, 0.07] }));
  }

  const frames: Placement[] = [];
  const art: Record<ArtworkVariant, Placement[]> = { skyline: [], fan: [], mirror: [] };
  for (const [index, x, kind] of PANELS) {
    const wall = WALLS[index];
    frames.push(
      onWall(wall, { position: [x, -0.5, 0.05], scale: [1.84, 2.64, 0.07] }),
      // Stepped Deco crown above each frame.
      onWall(wall, { position: [x, 0.9, 0.06], scale: [1.2, 0.1, 0.07] }),
      onWall(wall, { position: [x, 1.01, 0.06], scale: [0.6, 0.1, 0.07] })
    );
    art[kind].push(onWall(wall, { position: [x, -0.5, 0.095], scale: [1.62, 2.42, 1] }));
  }
  return { pilasters, neon, rails, frames, art };
})();

function Walls({ mood }: { mood: RoomMood }) {
  const trim = gold(mood.accent);
  const wainscot = useMemo(() => WALLS.map((wall) => tiledPlane(wall.width, 1.26, 4)), []);
  useEffect(() => () => wainscot.forEach((g) => g.dispose()), [wainscot]);
  return (
    <group>
      {WALLS.map((wall, i) => (
        <mesh
          key={i}
          geometry={UNIT_PLANE}
          material={standard({ color: '#221d29', metalness: 0.25, roughness: 0.62 })}
          position={wall.position}
          rotation={[0, wall.yaw, 0]}
          scale={[wall.width, WALL_HEIGHT, 1]}
          receiveShadow
        />
      ))}
      {/* A marble dado round the foot of the room. */}
      {WALLS.map((wall, i) => (
        <group key={i} position={wall.position} rotation={[0, wall.yaw, 0]}>
          <mesh geometry={wainscot[i]} material={marbleMaterial()} position={[0, -2.57, 0.1]} />
        </group>
      ))}
      <Instances geometry={UNIT_BOX} material={trim} items={WALL_LAYOUT.rails} />
      <Instances geometry={UNIT_BOX} material={trim} items={WALL_LAYOUT.pilasters} />
      <Instances geometry={UNIT_BOX} material={glow(mood.neon, 2.2)} items={WALL_LAYOUT.neon} />
      <Instances geometry={UNIT_BOX} material={trim} items={WALL_LAYOUT.frames} />
      {(Object.keys(WALL_LAYOUT.art) as ArtworkVariant[]).map((kind) => (
        <Instances key={kind} geometry={UNIT_PLANE} material={artMaterial(kind)} items={WALL_LAYOUT.art[kind]} />
      ))}
    </group>
  );
}

/** Amber wall lamps on the pilasters. They glow; the chandeliers do the lighting. */
const SCONCE_SPOTS: ReadonlyArray<Vec3> = [
  [19.0, 2.9, -8], [19.0, 2.9, 8], [-19.0, 2.9, -8], [-19.0, 2.9, 8],
  [-8, 2.9, 15.4], [8, 2.9, 15.4], [8, 2.9, -15.4], [12, 2.9, -15.4],
];
const SCONCE_BULBS: Placement[] = SCONCE_SPOTS.map((position) => ({ position, scale: 0.13 }));
const SCONCE_CUPS: Placement[] = SCONCE_SPOTS.map(([x, y, z]) => ({
  position: [x, y - 0.17, z],
  scale: [0.1, 0.16, 0.1],
}));

// ---------------- velvet ropes ----------------

const ROPE_CURVE = new THREE.QuadraticBezierCurve3(
  new THREE.Vector3(0, 0, -0.5),
  new THREE.Vector3(0, -0.34, 0),
  new THREE.Vector3(0, 0, 0.5)
);
const ROPE_GEOMETRY = new THREE.TubeGeometry(ROPE_CURVE, 20, 0.032, 8);

const STANCHIONS = (() => {
  const bases: Placement[] = [];
  const poles: Placement[] = [];
  const caps: Placement[] = [];
  const ropes: Placement[] = [];
  for (const run of ROPE_RUNS) {
    const length = run.z1 - run.z0;
    const spans = Math.max(1, Math.round(length / 1.9));
    const step = length / spans;
    for (let i = 0; i <= spans; i++) {
      const z = run.z0 + i * step;
      bases.push({ position: [run.x, 0.025, z], scale: [0.17, 0.05, 0.17] });
      poles.push({ position: [run.x, 0.5, z], scale: [0.03, 0.96, 0.03] });
      caps.push({ position: [run.x, 1.01, z], scale: 0.062 });
      if (i < spans) ropes.push({ position: [run.x, 0.93, z + step / 2], scale: [1, 1, step] });
    }
  }
  return { bases, poles, caps, ropes };
})();

function Stanchions({ mood }: { mood: RoomMood }) {
  const trim = gold(mood.accent);
  return (
    <group>
      <Instances geometry={UNIT_CYLINDER} material={trim} items={STANCHIONS.bases} />
      <Instances geometry={UNIT_CYLINDER} material={trim} items={STANCHIONS.poles} />
      <Instances geometry={UNIT_SPHERE} material={trim} items={STANCHIONS.caps} />
      <Instances
        geometry={ROPE_GEOMETRY}
        material={standard({ color: '#8c0f1d', emissive: '#4a0710', emissiveIntensity: 0.5, roughness: 0.85 })}
        items={STANCHIONS.ropes}
      />
    </group>
  );
}

// ---------------- elevator ----------------

const DOOR_X = [-1.05, 1.05] as const;
const DOOR_RIBS: Placement[] = DOOR_X.flatMap((door) =>
  // A fan of rays rising from the foot of each door.
  Array.from({ length: 7 }, (_, i): Placement => {
    const angle = ((i - 3) / 3) * 0.32;
    return {
      position: [door - Math.sin(angle) * 1.5, 0.3 + Math.cos(angle) * 1.5, 0.08],
      rotation: [0, 0, angle],
      scale: [0.035, 3, 0.03],
    };
  })
);

function Elevator({ mood }: { mood: RoomMood }) {
  const sign = useMemo(() => signTexture(mood.signage, mood.accent), [mood]);
  useEffect(() => () => sign.dispose(), [sign]);
  const lamp = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (lamp.current) lamp.current.emissiveIntensity = 1.4 + Math.sin(clock.elapsedTime * 2) * 0.6;
  });
  return (
    <group position={[ELEVATOR.x, 0, -15.2]}>
      {DOOR_X.map((x) => (
        <mesh key={x} geometry={UNIT_BOX} material={MAT.brass} position={[x, 2.05, 0]} scale={[2.05, 4.1, 0.12]} />
      ))}
      <Instances geometry={UNIT_BOX} material={gold(mood.accent)} items={DOOR_RIBS} />
      <mesh geometry={UNIT_SPHERE} position={[2.75, 1.4, 0.1]} scale={0.09}>
        <meshStandardMaterial ref={lamp} color={mood.neon} emissive={mood.neon} />
      </mesh>
      <mesh position={[0, 5.25, 0.35]}>
        <planeGeometry args={[8, 1.25]} />
        <meshBasicMaterial map={sign} transparent toneMapped={false} />
      </mesh>
      <Plate lines={[{ text: 'Elevator', color: GOLD, serif: true }]} position={[2.9, 2, 0.3]} width={0.9} />
    </group>
  );
}

// ---------------- the bronze parlour ----------------

/** Velvet drapes hang in the bays that carry no artwork. */
const DRAPE_BAYS: ReadonlyArray<readonly [number, number]> = [
  [0, -18], [0, -10], [0, -6], [0, 18],
  [1, -18], [1, -10], [1, 10], [1, 18],
  [2, 14], [2, 2], [2, -2], [2, -14],
  [3, -14], [3, 14],
];
const DRAPE_FOLDS: Placement[] = DRAPE_BAYS.flatMap(([index, x]) => {
  const wall = WALLS[index];
  return Array.from({ length: 7 }, (_, i) =>
    onWall(wall, { position: [x + (i - 3) * 0.24, -0.35, 0.16], scale: [0.15, 4.6, i % 2 ? 0.08 : 0.13] })
  );
});
const DRAPE_RODS: Placement[] = DRAPE_BAYS.map(([index, x]) =>
  onWall(WALLS[index], { position: [x, 2.0, 0.22], scale: [2.0, 0.07, 0.1] })
);

/** Low amber lanterns that draw the room in around the walkways. */
const LANTERN_SPOTS: ReadonlyArray<Vec3> = [
  [-3.8, 4.2, 3], [3.8, 4.2, 3], [-3.8, 4.2, 9], [3.8, 4.2, 9],
  [-12, 4.2, -5], [12, 4.2, -5], [-12, 4.2, 8], [11, 4.2, 7],
];
const LANTERNS: Placement[] = LANTERN_SPOTS.map((position) => ({ position, scale: [0.17, 0.23, 0.17] }));
const LANTERN_CAPS: Placement[] = LANTERN_SPOTS.flatMap(([x, y, z]) => [
  { position: [x, y + 0.24, z], scale: [0.19, 0.05, 0.19] },
  { position: [x, y - 0.24, z], scale: [0.11, 0.05, 0.11] },
]);
const LANTERN_CHAINS: Placement[] = LANTERN_SPOTS.map(([x, y, z]) => ({
  position: [x, (y + WALL_HEIGHT) / 2 + 0.1, z],
  scale: [0.012, WALL_HEIGHT - y - 0.2, 0.012],
}));

function Parlour({ mood }: { mood: RoomMood }) {
  const trim = gold(mood.accent);
  return (
    <group name="architecture:parlour">
      <Instances
        geometry={UNIT_BOX}
        material={standard({ color: '#5c140f', emissive: '#240604', roughness: 0.95, metalness: 0 })}
        items={DRAPE_FOLDS}
      />
      <Instances geometry={UNIT_BOX} material={trim} items={DRAPE_RODS} />
      <Instances geometry={UNIT_SPHERE} material={glow('#ffab45', 2.1)} items={LANTERNS} />
      <Instances geometry={UNIT_CYLINDER} material={trim} items={LANTERN_CAPS} />
      <Instances geometry={UNIT_CYLINDER} material={trim} items={LANTERN_CHAINS} />
    </group>
  );
}

// ---------------- the onyx mezzanine ----------------

const GALLERY = (() => {
  const decks: Placement[] = [];
  const edges: Placement[] = [];
  const rails: Placement[] = [];
  const balusters: Placement[] = [];
  const brackets: Placement[] = [];
  const coves: Placement[] = [];
  const bulbs: Placement[] = [];
  const crystals: Placement[] = [];
  const rods: Placement[] = [];
  const { wallX, depth, deckY, halfLength, railY } = MEZZANINE;
  const length = halfLength * 2;
  for (const side of [-1, 1]) {
    const inner = side * (wallX - depth);
    decks.push({ position: [side * (wallX - depth / 2), deckY, 0], scale: [depth, 0.18, length] });
    edges.push({ position: [inner, deckY, 0], scale: [0.08, 0.26, length] });
    rails.push(
      { position: [inner, deckY + railY, 0], scale: [0.09, 0.07, length] },
      { position: [inner, deckY + 0.2, 0], scale: [0.04, 0.04, length] }
    );
    coves.push({ position: [inner + side * 0.12, deckY - 0.11, 0], scale: [0.05, 0.03, length - 0.4] });
    for (let z = -halfLength; z <= halfLength + 0.01; z += 0.4) {
      balusters.push({ position: [inner, deckY + railY / 2 + 0.05, z], scale: [0.018, railY - 0.08, 0.018] });
    }
    for (let z = -halfLength + 0.4; z <= halfLength; z += 4) {
      brackets.push({
        position: [side * (wallX - depth * 0.45), deckY - 0.42, z],
        rotation: [0, 0, side * -0.62],
        scale: [0.11, depth * 0.95, 0.14],
      });
    }
    // A run of small chandeliers above each gallery.
    for (const z of [-9, -3, 3, 9]) {
      const x = side * (wallX - depth / 2);
      rods.push({ position: [x, WALL_HEIGHT - 0.2, z], scale: [0.016, 0.42, 0.016] });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        bulbs.push({
          position: [x + Math.sin(a) * 0.34, WALL_HEIGHT - 0.42, z + Math.cos(a) * 0.34],
          scale: [0.032, 0.052, 0.032],
        });
        crystals.push({
          position: [x + Math.sin(a + 0.39) * 0.34, WALL_HEIGHT - 0.52, z + Math.cos(a + 0.39) * 0.34],
          scale: [0.024, 0.085, 0.024],
        });
      }
    }
  }
  return { decks, edges, rails, balusters, brackets, coves, bulbs, crystals, rods };
})();

function Mezzanine() {
  const brass = MAT.brass;
  return (
    <group name="architecture:mezzanine">
      <Instances geometry={UNIT_BOX} material={MAT.lacquer} items={GALLERY.decks} />
      <Instances geometry={UNIT_BOX} material={MAT.onyx} items={GALLERY.edges} />
      <Instances geometry={UNIT_BOX} material={brass} items={GALLERY.rails} />
      <Instances geometry={UNIT_CYLINDER} material={brass} items={GALLERY.balusters} />
      <Instances geometry={UNIT_BOX} material={brass} items={GALLERY.brackets} />
      <Instances geometry={UNIT_BOX} material={glow('#ffc16a', 2)} items={GALLERY.coves} />
      <Instances geometry={UNIT_CYLINDER} material={brass} items={GALLERY.rods} />
      <Instances geometry={UNIT_SPHERE} material={glow('#ffd59a', 3)} items={GALLERY.bulbs} />
      <Instances geometry={UNIT_CRYSTAL} material={glow('#ffe7bf', 1.3)} items={GALLERY.crystals} />
    </group>
  );
}

// ---------------- the apex penthouse ----------------

const CURTAIN_WALL = (() => {
  const mullions: Placement[] = [];
  const transoms: Placement[] = [];
  const sills: Placement[] = [];
  for (const wall of WALLS) {
    const bays = Math.round(wall.width / WINDOW_BAY);
    for (let n = 0; n <= bays; n++) {
      mullions.push(
        onWall(wall, { position: [-wall.width / 2 + (n * wall.width) / bays, 0, 0.12], scale: [0.07, WALL_HEIGHT, 0.09] })
      );
    }
    for (const y of [-2.55, 1.55, 3.12]) {
      transoms.push(onWall(wall, { position: [0, y, 0.12], scale: [wall.width, 0.06, 0.07] }));
    }
    sills.push(onWall(wall, { position: [0, -2.9, 0.2], scale: [wall.width, 0.6, 0.24] }));
  }
  return { mullions, transoms, sills };
})();

const SKY_FRAME = (() => {
  const bars: Placement[] = [];
  const { x, z, width, depth, y } = SKYLIGHT;
  const columns = 6;
  const rows = 4;
  for (let i = 0; i <= columns; i++) {
    const edge = i === 0 || i === columns;
    bars.push({
      position: [x - width / 2 + (i * width) / columns, y - 0.03, z],
      scale: [edge ? 0.22 : 0.07, edge ? 0.16 : 0.07, depth],
    });
  }
  for (let j = 0; j <= rows; j++) {
    const edge = j === 0 || j === rows;
    bars.push({
      position: [x, y - 0.03, z - depth / 2 + (j * depth) / rows],
      scale: [width, edge ? 0.16 : 0.07, edge ? 0.22 : 0.07],
    });
  }
  return bars;
})();

/** Floor-to-ceiling glass over a rainy night city, and a skylight over the pit. */
function Penthouse({ mood }: { mood: RoomMood }) {
  const panes = useMemo(
    () => WALLS.map((wall) => tiledPlane(wall.width, WALL_HEIGHT, 13, WALL_HEIGHT)),
    []
  );
  const rainPanes = useMemo(
    () => WALLS.map((wall) => tiledPlane(wall.width, WALL_HEIGHT, 3.2, 6.4)),
    []
  );
  const materials = useMemo(() => {
    const rain = rainTexture();
    return {
      // Past 1.0, so the lit windows of the towers bloom.
      city: new THREE.MeshBasicMaterial({
        map: citySkylineTexture(),
        color: new THREE.Color(1.25, 1.25, 1.3),
        fog: false,
        toneMapped: false,
      }),
      rain: new THREE.MeshBasicMaterial({
        map: rain,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
      sky: new THREE.MeshBasicMaterial({ color: '#0a0c1c', fog: false }),
    };
  }, []);
  useEffect(
    () => () => {
      panes.forEach((g) => g.dispose());
      rainPanes.forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
    },
    [panes, rainPanes, materials]
  );
  useFrame((_, dt) => {
    const map = materials.rain.map;
    if (map) map.offset.y = (map.offset.y + Math.min(dt, 0.1) * 0.85) % 1;
  });

  return (
    <group name="architecture:penthouse">
      {WALLS.map((wall, i) => (
        <group key={i} position={wall.position} rotation={[0, wall.yaw, 0]}>
          <mesh name="penthouse:window" geometry={panes[i]} material={materials.city} />
          <mesh name="penthouse:rain" geometry={rainPanes[i]} material={materials.rain} position={[0, 0, 0.05]} />
        </group>
      ))}
      <Instances geometry={UNIT_BOX} material={MAT.brass} items={CURTAIN_WALL.mullions} />
      <Instances geometry={UNIT_BOX} material={MAT.brass} items={CURTAIN_WALL.transoms} />
      <Instances geometry={UNIT_BOX} material={MAT.onyx} items={CURTAIN_WALL.sills} />
      <group position={[SKYLIGHT.x, SKYLIGHT.y, SKYLIGHT.z]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh name="penthouse:skylight" geometry={UNIT_PLANE} material={materials.sky} scale={[SKYLIGHT.width, SKYLIGHT.depth, 1]} />
        <mesh geometry={UNIT_PLANE} material={materials.rain} position={[0, 0, -0.01]} scale={[SKYLIGHT.width, SKYLIGHT.depth, 1]} />
      </group>
      <Instances geometry={UNIT_BOX} material={gold(mood.accent)} items={SKY_FRAME} />
    </group>
  );
}

export function Architecture({ mood }: { mood: RoomMood }) {
  const glassWalls = mood.architecture === 'penthouse';
  return (
    <group>
      <Hall mood={mood} />
      <FloorInlay mood={mood} />
      {glassWalls ? (
        <Penthouse mood={mood} />
      ) : (
        <>
          <Walls mood={mood} />
          <Instances geometry={UNIT_SPHERE} material={glow('#ff9f3d', 2.4)} items={SCONCE_BULBS} />
          <Instances geometry={UNIT_CYLINDER} material={gold(mood.accent)} items={SCONCE_CUPS} />
        </>
      )}
      {mood.architecture === 'parlour' && <Parlour mood={mood} />}
      {mood.architecture === 'mezzanine' && <Mezzanine />}
      <Stanchions mood={mood} />
      <Elevator mood={mood} />
    </group>
  );
}
