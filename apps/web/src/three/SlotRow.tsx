'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { noirAudio } from '../audio/noirAudio';
import { useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { useCasinoModel } from './assetLoader';
import { glow, UNIT_BOX } from './materials';
import { GOLD, Plate, Spot } from './primitives';
import {
  planReelStop,
  REEL_SPIN_SPEED,
  REEL_SYMBOLS,
  reelRestAngle,
  ReelStop,
  reelStopAngle,
} from './reels';
import { RoomMood } from './roomMood';
import { reelStripTexture } from './textures';
import { SlotPlacement } from './world/layout';

const REEL_RADIUS = 0.24;
const REEL_WIDTH = 0.21;

/** Open drum whose axis runs along x, with v wrapping upward across the front. */
function drumGeometry(): THREE.BufferGeometry {
  const segments = 48;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const phi = (i / segments) * Math.PI * 2;
    for (const side of [0, 1]) {
      positions.push(
        (side - 0.5) * REEL_WIDTH,
        Math.sin(phi) * REEL_RADIUS,
        Math.cos(phi) * REEL_RADIUS
      );
      uvs.push(side, i / segments);
    }
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const PAYLINE = new THREE.MeshBasicMaterial({ color: '#e62e25', transparent: true, opacity: 0.75 });

function Cabinet({
  slot,
  geometry,
  reel,
}: {
  slot: SlotPlacement;
  geometry: THREE.BufferGeometry;
  reel: THREE.Material;
}) {
  const model = useCasinoModel('slot-machine');
  const using = useUiStore((s) => s.slotIndex === slot.machineIndex);
  const playing = useCasinoStore(
    (s) => s.table?.mode === 'slot' && s.table.tableId === slot.tableId
  );
  const active = using && playing;
  const reels = useRef<Array<THREE.Mesh | null>>([]);
  const motion = useRef<{ spinId: string | null; stops: ReelStop[]; elapsed: number }>({
    spinId: null,
    stops: [],
    elapsed: 0,
  });

  useEffect(() => {
    reels.current.forEach((reel, i) => {
      if (reel) {
        reel.rotation.x = reelRestAngle(
          REEL_SYMBOLS[(slot.machineIndex + i * 2) % REEL_SYMBOLS.length]
        );
      }
    });
  }, [slot.machineIndex]);

  useFrame((_, dt) => {
    if (!active) return;
    const { slot: spin } = casinoStore.getState();
    const m = motion.current;
    if (spin.spinning && !spin.result) {
      m.spinId = null;
      for (const reel of reels.current) if (reel) reel.rotation.x += REEL_SPIN_SPEED * dt;
      return;
    }
    if (!spin.result) return;
    if (m.spinId !== spin.result.spinId) {
      m.spinId = spin.result.spinId;
      m.elapsed = 0;
      m.stops = reels.current.map((reel, i) =>
        planReelStop(reel?.rotation.x ?? 0, spin.result!.reels[i] ?? REEL_SYMBOLS[0], i)
      );
    }
    m.elapsed += dt;
    reels.current.forEach((reel, i) => {
      if (reel && m.stops[i]) reel.rotation.x = reelStopAngle(m.stops[i], m.elapsed);
    });
    if (!spin.revealed && m.elapsed >= (m.stops.at(-1)?.duration ?? 0)) {
      casinoStore.getState().revealSpin(spin.result.spinId);
      if (spin.result.payout > 0) noirAudio.play('win');
    }
  });

  return (
    <group position={[slot.x, 0, slot.z]} rotation={[0, slot.rotationY, 0]}>
      <primitive object={model} />
      {[-1, 0, 1].map((column, i) => (
        <mesh
          key={column}
          ref={(mesh) => {
            reels.current[i] = mesh;
          }}
          geometry={geometry}
          material={reel}
          position={[column * (REEL_WIDTH + 0.015), 1.4, 0.09]}
        />
      ))}
      <mesh geometry={UNIT_BOX} material={PAYLINE} position={[0, 1.4, 0.34]} scale={[0.72, 0.008, 0.004]} />
      <mesh
        geometry={UNIT_BOX}
        material={glow(GOLD, active ? 1.4 : 0.55)}
        position={[0, 2.08, 0.18]}
        scale={[0.7, 0.14, 0.02]}
      />
    </group>
  );
}

export function SlotRow({ slots, mood }: { slots: readonly SlotPlacement[]; mood: RoomMood }) {
  const geometry = useMemo(drumGeometry, []);
  const strip = useMemo(reelStripTexture, []);
  const reel = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: strip,
        emissive: '#ffffff',
        emissiveMap: strip,
        emissiveIntensity: 0.45,
        roughness: 0.4,
      }),
    [strip]
  );
  const playing = useCasinoStore((s) => s.table?.mode === 'slot');
  useEffect(
    () => () => {
      geometry.dispose();
      strip.dispose();
      reel.dispose();
    },
    [geometry, strip, reel]
  );
  if (slots.length === 0) return null;
  const middle = (slots[0].z + slots[slots.length - 1].z) / 2;
  return (
    <group>
      {slots.map((slot) => (
        <Cabinet key={slot.machineIndex} slot={slot} geometry={geometry} reel={reel} />
      ))}
      <Spot
        position={[slots[0].x + 2.4, 4.8, middle]}
        target={[slots[0].x, 0.8, middle]}
        color={mood.spot}
        intensity={34}
        angle={0.75}
        radius={2.4}
        coneOpacity={playing ? 0.02 : 0.07}
      />
      {!playing && (
        <Plate
          lines={[{ text: 'Vintage Noir Slots', color: GOLD, size: 32, serif: true }]}
          position={[slots[0].x + 0.2, 2.85, middle]}
          width={1.7}
        />
      )}
    </group>
  );
}
