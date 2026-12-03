'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { noirAudio } from '../audio/noirAudio';
import { useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { useCasinoModel } from './assetLoader';
import { Burst, BurstHandle } from './effects';
import { UNIT_BOX } from './materials';
import { CRIMSON, GOLD, Plate, Spot } from './primitives';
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

const LEVER_SECONDS = 0.95;
const WIN_SECONDS = 3.2;

/** Lever angle: yanked down toward the player, then sprung back with a wobble. */
export function leverPull(elapsed: number): number {
  if (elapsed >= LEVER_SECONDS || elapsed < 0) return 0;
  const down = 0.22;
  if (elapsed < down) return 1.05 * Math.sin((elapsed / down) * (Math.PI / 2));
  const back = (elapsed - down) / (LEVER_SECONDS - down);
  return 1.05 * Math.exp(-5 * back) * Math.cos(back * Math.PI * 2.5);
}

const SLOT_THEMES = [
  { name: 'Midnight Cherries', color: '#c4281f' },
  { name: 'Velvet Sevens', color: '#d4af37' },
  { name: 'Crimson Champagne', color: '#e8c66a' },
  { name: 'Apex Diamonds', color: '#6fc3ff' },
] as const;

const PAYLINE_IDLE = new THREE.MeshBasicMaterial({ color: '#e62e25', transparent: true, opacity: 0.55 });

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
  const theme = SLOT_THEMES[slot.machineIndex % SLOT_THEMES.length];
  const using = useUiStore((s) => s.slotIndex === slot.machineIndex);
  const playing = useCasinoStore(
    (s) => s.table?.mode === 'slot' && s.table.tableId === slot.tableId
  );
  const active = using && playing;
  const reels = useRef<Array<THREE.Mesh | null>>([]);
  const paylineRef = useRef<THREE.Mesh>(null);
  const paylineMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: GOLD,
        transparent: true,
        opacity: 0,
        toneMapped: false,
      }),
    []
  );
  useEffect(() => () => paylineMat.dispose(), [paylineMat]);
  const motion = useRef<{
    spinId: string | null;
    stops: ReelStop[];
    elapsed: number;
    stopped: [boolean, boolean, boolean];
    nearMissPlayed: boolean;
    nearMiss: boolean;
  }>({
    spinId: null,
    stops: [],
    elapsed: 0,
    stopped: [false, false, false],
    nearMissPlayed: false,
    nearMiss: false,
  });
  const burst = useRef<BurstHandle>(null);
  const show = useRef({ lever: LEVER_SECONDS, serial: casinoStore.getState().slot.spinSerial, win: WIN_SECONDS, jackpot: false });

  // This cabinet's own lever and crown bulbs, so a win lights only this machine.
  const { lever, bulbs, crown } = useMemo(() => {
    const arm = model.getObjectByName('LeverArm') ?? null;
    const lights: THREE.MeshStandardMaterial[] = [];
    model.traverse((node) => {
      if (node instanceof THREE.Mesh && /CrownBulbs/.test(node.name)) {
        const material = (node.material as THREE.MeshStandardMaterial).clone();
        node.material = material;
        lights.push(material);
      }
    });
    const marquee = new THREE.MeshStandardMaterial({
      color: theme.color,
      emissive: theme.color,
      emissiveIntensity: 0.55,
    });
    return { lever: arm, bulbs: lights, crown: marquee };
  }, [model, theme.color]);
  useEffect(
    () => () => {
      bulbs.forEach((m) => m.dispose());
      crown.dispose();
    },
    [bulbs, crown]
  );
  const baseBulbs = useMemo(() => bulbs.map((m) => ({ color: m.emissive.clone(), intensity: m.emissiveIntensity })), [bulbs]);

  useEffect(() => {
    reels.current.forEach((reel, i) => {
      if (reel) {
        reel.rotation.x = reelRestAngle(
          REEL_SYMBOLS[(slot.machineIndex + i * 2) % REEL_SYMBOLS.length]
        );
      }
    });
  }, [slot.machineIndex]);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const fx = show.current;
    const { slot: spin } = casinoStore.getState();
    // A new spin on this machine: pull the lever.
    if (active && spin.spinSerial !== fx.serial) {
      fx.serial = spin.spinSerial;
      fx.lever = 0;
    }
    fx.lever = Math.min(LEVER_SECONDS, fx.lever + dt);
    if (lever) lever.rotation.x = leverPull(fx.lever);
    fx.win = Math.min(WIN_SECONDS * 2, fx.win + dt);
    const showing = fx.win < (fx.jackpot ? WIN_SECONDS * 2 : WIN_SECONDS);
    const t = clock.elapsedTime;
    const pulse = showing ? Math.floor(t * 9) % 2 : 0;
    bulbs.forEach((material, i) => {
      if (showing) {
        material.emissive.set(pulse ? CRIMSON : GOLD);
        material.emissiveIntensity = 3.2 + Math.sin(t * 20) * 1.2;
      } else {
        material.emissive.copy(baseBulbs[i].color);
        material.emissiveIntensity = baseBulbs[i].intensity * (active ? 1.4 : 1);
      }
    });
    crown.emissive.set(showing && pulse ? CRIMSON : theme.color);
    crown.emissiveIntensity = showing ? 2.6 + Math.sin(t * 16) : active ? 1.4 : 0.55;

    if (!active) {
      paylineMat.opacity = 0;
      return;
    }
    const m = motion.current;
    if (spin.spinning && !spin.result) {
      m.spinId = null;
      paylineMat.opacity = 0;
      for (const reel of reels.current) if (reel) reel.rotation.x += REEL_SPIN_SPEED * dt;
      return;
    }
    if (!spin.result) {
      paylineMat.opacity = showing ? 0.65 + Math.sin(t * 22) * 0.35 : 0;
      return;
    }
    if (m.spinId !== spin.result.spinId) {
      m.spinId = spin.result.spinId;
      m.elapsed = 0;
      m.stopped = [false, false, false];
      m.nearMissPlayed = false;
      m.nearMiss =
        spin.result.reels[0] === spin.result.reels[1] ||
        spin.result.reels[0] === 'WILD_NOIR' ||
        spin.result.reels[1] === 'WILD_NOIR';
      m.stops = reels.current.map((reel, i) =>
        planReelStop(reel?.rotation.x ?? 0, spin.result!.reels[i] ?? REEL_SYMBOLS[0], i, m.nearMiss)
      );
    }
    m.elapsed += dt;
    reels.current.forEach((reel, i) => {
      const stop = m.stops[i];
      if (!reel || !stop) return;
      reel.rotation.x = reelStopAngle(stop, m.elapsed);
      if (!m.stopped[i] && m.elapsed >= stop.duration) {
        m.stopped[i] = true;
        noirAudio.play('slotStop');
        if (i === 1 && m.nearMiss && !m.nearMissPlayed) {
          m.nearMissPlayed = true;
          noirAudio.play('slotNearMiss');
        }
      }
    });
    const tension = m.nearMiss && m.stopped[1] && !m.stopped[2];
    paylineMat.opacity = tension
      ? 0.35 + Math.sin(t * 18) * 0.25
      : showing
        ? 0.75 + Math.sin(t * 24) * 0.25
        : 0;
    if (!spin.revealed && m.elapsed >= (m.stops.at(-1)?.duration ?? 0)) {
      casinoStore.getState().revealSpin(spin.result.spinId);
      if (spin.result.payout > 0) {
        noirAudio.play(spin.result.isJackpot ? 'jackpot' : 'win');
        fx.win = 0;
        fx.jackpot = spin.result.isJackpot;
        burst.current?.fire('sparkle', spin.result.isJackpot ? [GOLD, CRIMSON, '#fff3c4'] : [GOLD, '#fff3c4'], spin.result.isJackpot ? 140 : 70);
      }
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
      <mesh geometry={UNIT_BOX} material={PAYLINE_IDLE} position={[0, 1.4, 0.34]} scale={[0.72, 0.008, 0.004]} />
      <mesh ref={paylineRef} geometry={UNIT_BOX} material={paylineMat} position={[0, 1.4, 0.345]} scale={[0.76, 0.022, 0.006]} />
      <mesh geometry={UNIT_BOX} material={crown} position={[0, 2.08, 0.18]} scale={[0.7, 0.14, 0.02]} />
      <Burst handle={burst} position={[0, 2.25, 0.25]} spread={0.7} capacity={140} />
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
