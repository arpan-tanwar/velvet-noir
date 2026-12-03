'use client';

/** Celebration particles: gold sparkles that burst upward and rose petals that drift down. */
import { useFrame } from '@react-three/fiber';
import { Ref, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';

export type BurstStyle = 'sparkle' | 'petals';

export interface BurstHandle {
  /** Throws `count` particles from the emitter's origin, mixing the given colours. */
  fire: (style: BurstStyle, colors: readonly string[], count?: number) => void;
}

interface Particle {
  life: number;
  ttl: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  style: BurstStyle;
  r: number;
  g: number;
  b: number;
}

/** A fixed pool of additive points; firing reuses the oldest slots. */
export function Burst({
  capacity = 160,
  spread = 1,
  size = 0.06,
  handle,
  position,
}: {
  capacity?: number;
  /** Horizontal reach of a burst, in metres. */
  spread?: number;
  size?: number;
  handle: Ref<BurstHandle>;
  position?: [number, number, number];
}) {
  const points = useRef<THREE.Points>(null);
  const state = useMemo(() => {
    const positions = new Float32Array(capacity * 3);
    const colors = new Float32Array(capacity * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const particles: Particle[] = Array.from({ length: capacity }, () => ({
      life: 1,
      ttl: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      style: 'sparkle',
      r: 0,
      g: 0,
      b: 0,
    }));
    return { positions, colors, geometry, particles, next: 0, live: 0, seed: 1 };
  }, [capacity]);
  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        size,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [size]
  );
  useEffect(
    () => () => {
      state.geometry.dispose();
      material.dispose();
    },
    [state, material]
  );

  useImperativeHandle(
    handle,
    () => ({
      fire(style, colors, count = 60) {
        const random = () => {
          // Deterministic hash noise: no Math.random in render paths.
          state.seed = (state.seed * 16807) % 2147483647;
          return state.seed / 2147483647;
        };
        const tint = new THREE.Color();
        for (let n = 0; n < count; n++) {
          const i = state.next;
          state.next = (state.next + 1) % capacity;
          const p = state.particles[i];
          const angle = random() * Math.PI * 2;
          const out = (0.3 + random() * 0.9) * spread;
          p.style = style;
          p.life = 0;
          p.ttl = style === 'petals' ? 2.6 + random() * 1.4 : 1.1 + random() * 0.8;
          if (style === 'petals') {
            p.vx = Math.cos(angle) * out * 0.35;
            p.vz = Math.sin(angle) * out * 0.35;
            p.vy = -0.25 - random() * 0.2;
            state.positions[i * 3] = Math.cos(angle) * out * 0.8;
            state.positions[i * 3 + 1] = 1.4 + random() * 0.6;
            state.positions[i * 3 + 2] = Math.sin(angle) * out * 0.8;
          } else {
            p.vx = Math.cos(angle) * out * 1.4;
            p.vz = Math.sin(angle) * out * 1.4;
            p.vy = 1.6 + random() * 1.8;
            state.positions[i * 3] = 0;
            state.positions[i * 3 + 1] = 0;
            state.positions[i * 3 + 2] = 0;
          }
          p.spin = random() * 6;
          tint.set(colors[n % colors.length] ?? '#ffd873');
          p.r = tint.r;
          p.g = tint.g;
          p.b = tint.b;
        }
        state.live = capacity;
      },
    }),
    [state, capacity, spread]
  );

  useFrame((_, rawDt) => {
    if (state.live === 0) return;
    const dt = Math.min(rawDt, 0.05);
    let alive = 0;
    const { positions, colors, particles } = state;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.life >= p.ttl) {
        colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
        continue;
      }
      alive++;
      p.life += dt;
      if (p.style === 'petals') {
        // Fluttering down, side to side.
        p.spin += dt * 3;
        positions[i * 3] += (p.vx + Math.sin(p.spin) * 0.25) * dt;
        positions[i * 3 + 1] += p.vy * dt;
        positions[i * 3 + 2] += (p.vz + Math.cos(p.spin * 0.8) * 0.2) * dt;
      } else {
        p.vy -= 3.2 * dt;
        positions[i * 3] += p.vx * dt;
        positions[i * 3 + 1] += p.vy * dt;
        positions[i * 3 + 2] += p.vz * dt;
      }
      const fade = Math.max(0, 1 - p.life / p.ttl);
      const twinkle = p.style === 'sparkle' ? 0.7 + Math.sin(p.life * 30 + p.spin) * 0.3 : 1;
      const k = fade * twinkle * 1.6;
      colors[i * 3] = p.r * k;
      colors[i * 3 + 1] = p.g * k;
      colors[i * 3 + 2] = p.b * k;
    }
    state.live = alive;
    state.geometry.getAttribute('position').needsUpdate = true;
    state.geometry.getAttribute('color').needsUpdate = true;
  });

  return (
    <points ref={points} geometry={state.geometry} material={material} position={position} frustumCulled={false} />
  );
}
