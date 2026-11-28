/**
 * Module-level geometries and materials shared by every prop in the hall, so the
 * GPU compiles each shader once and nothing is re-created on a React render.
 * Nothing here is disposed: it lives as long as the page.
 */
import * as THREE from 'three';

export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
/** Radius 1, height 1: scale x/z by the radius and y by the height. */
export const UNIT_CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 18);
export const UNIT_SPHERE = new THREE.SphereGeometry(1, 12, 10);
export const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);
export const UNIT_RING = new THREE.TorusGeometry(1, 0.026, 6, 48);
export const UNIT_CRYSTAL = new THREE.OctahedronGeometry(1, 0);

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** One standard material per distinct set of parameters. */
export function standard(
  params: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  const key = JSON.stringify(params);
  let material = cache.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial(params);
    cache.set(key, material);
  }
  return material;
}

export const gold = (color = '#d4af37') =>
  standard({ color, metalness: 0.95, roughness: 0.24 });

export const glow = (color: string, intensity = 2) =>
  standard({ color, emissive: color, emissiveIntensity: intensity, toneMapped: true });

export const MAT = {
  brass: standard({ color: '#8d7432', metalness: 0.95, roughness: 0.32 }),
  onyx: standard({ color: '#14151d', metalness: 0.88, roughness: 0.14 }),
  lacquer: standard({ color: '#0a0a0e', metalness: 0.7, roughness: 0.16 }),
  chrome: standard({ color: '#d9dde6', metalness: 1, roughness: 0.14 }),
  velvet: standard({ color: '#5a0c16', roughness: 0.94, metalness: 0.02 }),
  ivory: standard({ color: '#f1ece0', roughness: 0.4 }),
  wood: standard({ color: '#5b2a12', roughness: 0.28, metalness: 0.25 }),
  emerald: standard({
    color: '#0e6b4e',
    emissive: '#0b5a40',
    emissiveIntensity: 0.65,
    roughness: 0.12,
    metalness: 0.35,
    side: THREE.DoubleSide,
  }),
  glass: standard({
    color: '#dfeaf5',
    transparent: true,
    opacity: 0.34,
    metalness: 0.9,
    roughness: 0.04,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
};

/**
 * A white material whose per-instance colour also feeds a faint self-glow, so one
 * InstancedMesh can hold many colours that still read in a dark room.
 */
function instanceTinted(
  emissive: number,
  params: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial(params);
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * ${emissive.toFixed(3)};`
    );
  };
  material.customProgramCacheKey = () => `instance-tint-${emissive}`;
  return material;
}

export const TINTED = {
  bottle: instanceTinted(0.5, { roughness: 0.08, metalness: 0.45 }),
  chip: instanceTinted(0.18, { roughness: 0.35, metalness: 0.35 }),
  liquid: instanceTinted(0.45, { roughness: 0.15, metalness: 0.1 }),
  matte: instanceTinted(0, { roughness: 0.95, metalness: 0 }),
  keys: instanceTinted(0.04, { roughness: 0.3, metalness: 0.15 }),
};
