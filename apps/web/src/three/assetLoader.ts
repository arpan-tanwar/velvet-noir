'use client';

import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  CASINO_ASSET_MANIFEST,
  type CasinoAssetEntry,
  type CasinoAssetId,
} from './assetManifest';

export { CASINO_ASSET_MANIFEST, type CasinoAssetEntry, type CasinoAssetId };

export function getCasinoAssetUrl(assetId: CasinoAssetId): string {
  return CASINO_ASSET_MANIFEST[assetId].url;
}

export function preloadCasinoAssets(): void {
  for (const entry of Object.values(CASINO_ASSET_MANIFEST)) {
    useGLTF.preload(entry.url, false, false);
  }
}

export function prepareShadowScene(source: THREE.Object3D): THREE.Object3D {
  const clone = source.clone(true);
  clone.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  return clone;
}

/**
 * Loads and clones a .glb/.gltf model from `public/models/` via @react-three/drei's
 * cached `useGLTF` hook so multiple instances (tables, stools, slots) render independently.
 */
export function useCasinoModel(assetId: CasinoAssetId): THREE.Object3D {
  const { url } = CASINO_ASSET_MANIFEST[assetId];
  const gltf = useGLTF(url, false, false);
  return useMemo(() => prepareShadowScene(gltf.scene), [gltf.scene]);
}

/**
 * Parses a raw `.glb` binary buffer via Three.js `GLTFLoader` (useful for tests &
 * runtime validation of external `.glb` assets).
 */
export function parseGlbBuffer(bytes: Uint8Array | ArrayBuffer): Promise<GLTF> {
  if (typeof self === 'undefined') (globalThis as Record<string, unknown>).self = globalThis;
  const loader = new GLTFLoader();
  const arrayBuffer =
    bytes instanceof Uint8Array
      ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
      : bytes;
  return new Promise((resolve, reject) => {
    loader.parse(arrayBuffer as ArrayBuffer, '', resolve, reject);
  });
}
