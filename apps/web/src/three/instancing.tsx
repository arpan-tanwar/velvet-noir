'use client';

/** Small helpers that turn lists of placements into single InstancedMesh draw calls. */
import { useGLTF } from '@react-three/drei';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CASINO_ASSET_MANIFEST, type CasinoAssetId } from './assetManifest';

export type Vec3 = readonly [number, number, number];

export interface Placement {
  position?: Vec3;
  rotation?: Vec3;
  scale?: Vec3 | number;
  /** Per-instance colour; only meaningful with one of the tinted materials. */
  color?: string;
  /** A ready-made transform, used instead of position, rotation and scale. */
  matrix?: THREE.Matrix4;
}

const position = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const scale = new THREE.Vector3();
const euler = new THREE.Euler();
const colour = new THREE.Color();

export function matrixOf(p: Placement, out = new THREE.Matrix4()): THREE.Matrix4 {
  if (p.matrix) return out.copy(p.matrix);
  position.set(...((p.position ?? [0, 0, 0]) as [number, number, number]));
  quaternion.setFromEuler(euler.set(...((p.rotation ?? [0, 0, 0]) as [number, number, number])));
  if (typeof p.scale === 'number') scale.setScalar(p.scale);
  else scale.set(...((p.scale ?? [1, 1, 1]) as [number, number, number]));
  return out.compose(position, quaternion, scale);
}

const scratch = new THREE.Matrix4();

export function Instances({
  geometry,
  material,
  items,
  capacity,
  castShadow = false,
  receiveShadow = false,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** Keep this referentially stable: matrices are rewritten whenever it changes. */
  items: readonly Placement[];
  /** Fixed buffer size for lists that grow and shrink during play. */
  capacity?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const size = capacity ?? items.length;

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const count = Math.min(items.length, size);
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, matrixOf(items[i], scratch));
      const tint = items[i].color;
      if (tint) mesh.setColorAt(i, colour.set(tint));
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // Culling uses this sphere, so it must follow the matrices.
    mesh.computeBoundingSphere();
  }, [items, size, geometry, material]);

  if (size === 0) return null;
  return (
    <instancedMesh
      // A new buffer, shape or finish gets a fresh mesh, so the effect refills it.
      key={`${size}:${geometry.uuid}:${material.uuid}`}
      ref={ref}
      args={[geometry, material, size]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  );
}

/** Every mesh of a loaded model, instanced once per entry in `positions`. */
export function InstancedModel({
  assetId,
  positions,
  rotationsY,
}: {
  assetId: CasinoAssetId;
  positions: readonly Vec3[];
  /** Turn of each instance about y, matched to `positions` by index. */
  rotationsY?: readonly number[];
}) {
  const { scene } = useGLTF(CASINO_ASSET_MANIFEST[assetId].url, false, false);
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true);
    const found: THREE.Mesh[] = [];
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) found.push(node);
    });
    return found;
  }, [scene]);
  const items = useMemo(() => {
    const turn = new THREE.Matrix4();
    return parts.map((part) =>
      positions.map((p, i) => ({
        matrix: new THREE.Matrix4()
          .makeTranslation(p[0], p[1], p[2])
          .multiply(turn.makeRotationY(rotationsY?.[i] ?? 0))
          .multiply(part.matrixWorld),
      }))
    );
  }, [parts, positions, rotationsY]);
  return (
    <group>
      {parts.map((part, i) => (
        <Instances
          key={part.uuid}
          geometry={part.geometry}
          material={part.material as THREE.Material}
          items={items[i]}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}
