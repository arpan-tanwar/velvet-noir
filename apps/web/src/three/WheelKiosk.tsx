'use client';

/**
 * The Daily Lucky Wheel: an onyx plinth and brass frame by the grand entrance,
 * twelve painted segments, chasing bulbs and a flapper that ticks over the pegs.
 * A spin whirls the wheel and eases it to a stop on the house's landing angle.
 */
import { WHEEL_SEGMENTS } from '@velvet-noir/game-engines/web';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { noirAudio } from '../audio/noirAudio';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { Burst, BurstHandle } from './effects';
import { Instances, Placement } from './instancing';
import { gold, MAT, standard, UNIT_BOX, UNIT_CYLINDER, UNIT_SPHERE } from './materials';
import { CRIMSON, GOLD, Plate } from './primitives';
import { RoomMood } from './roomMood';
import { luckyWheelTexture } from './textures';
import { WHEEL_KIOSK } from './world/layout';

const RADIUS = 0.62;
const HUB_Y = 1.78;
const SEGMENTS = WHEEL_SEGMENTS.length;
const SEGMENT = (Math.PI * 2) / SEGMENTS;
const SPIN_SECONDS = 4.6;
const FREE_SPIN = 7;

/**
 * Wheel rotation (about its face normal, counter-clockwise seen from the front)
 * that puts the segment centred at `landingAngleDeg` (clockwise from the top)
 * under the pointer, at least `turns` full turns past `from`.
 */
export function wheelStopAngle(from: number, landingAngleDeg: number, turns = 4): number {
  const target = (landingAngleDeg * Math.PI) / 180;
  const tau = Math.PI * 2;
  const base = Math.ceil((from - target) / tau) * tau + target;
  return base + turns * tau;
}

/** Index of the segment under the pointer for a wheel turned by `angle`. */
export function segmentAt(angle: number): number {
  const tau = Math.PI * 2;
  const a = ((angle % tau) + tau) % tau;
  return Math.floor(a / SEGMENT) % SEGMENTS;
}

const PEGS: Placement[] = Array.from({ length: SEGMENTS }, (_, i) => {
  const a = i * SEGMENT;
  return {
    position: [Math.sin(a) * (RADIUS - 0.03), Math.cos(a) * (RADIUS - 0.03), 0.03],
    rotation: [Math.PI / 2, 0, 0],
    scale: [0.012, 0.05, 0.012],
  };
});
const BULBS: Placement[] = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2;
  return { position: [Math.sin(a) * (RADIUS + 0.09), Math.cos(a) * (RADIUS + 0.09), 0.02], scale: 0.022 };
});

const bulbMaterials = [0, 1].map(
  () => new THREE.MeshStandardMaterial({ color: '#ffe2a8', emissive: '#ffb347', emissiveIntensity: 2 })
);

export function WheelKiosk({ mood }: { mood: RoomMood }) {
  const face = useMemo(() => {
    const map = luckyWheelTexture(WHEEL_SEGMENTS);
    return new THREE.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: '#ffffff',
      emissiveIntensity: 0.42,
      roughness: 0.38,
      metalness: 0.18,
    });
  }, []);
  useEffect(
    () => () => {
      face.map?.dispose();
      face.dispose();
    },
    [face]
  );
  const result = useCasinoStore((s) => s.dailyWheel.result);
  const wheel = useRef<THREE.Group>(null);
  const flapper = useRef<THREE.Group>(null);
  const burst = useRef<BurstHandle>(null);
  const initial = result ? wheelStopAngle(0, result.landingAngleDeg, 0) : SEGMENT / 2;
  const motion = useRef({
    angle: initial,
    speed: 0,
    resultTs: result?.ts ?? 0,
    from: initial,
    to: initial,
    t: SPIN_SECONDS,
    segment: segmentAt(initial),
    flap: 0,
  });

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const m = motion.current;
    const { dailyWheel } = casinoStore.getState();
    const landed = dailyWheel.result;
    if (landed && landed.ts !== m.resultTs) {
      m.resultTs = landed.ts;
      m.from = m.angle;
      m.to = wheelStopAngle(m.angle, landed.landingAngleDeg, 4);
      m.t = 0;
    }
    if (m.t < SPIN_SECONDS) {
      m.t += dt;
      const k = Math.min(1, m.t / SPIN_SECONDS);
      // Starts at full whirl if it was already spinning, and eases out to the stop.
      m.angle = m.from + (m.to - m.from) * (1 - (1 - k) ** 3);
      if (k >= 1) {
        m.angle = m.to;
        burst.current?.fire('sparkle', [GOLD, CRIMSON, '#fff3c4'], 90);
        noirAudio.play('win');
      }
    } else if (dailyWheel.spinning) {
      m.speed = Math.min(FREE_SPIN, m.speed + dt * 9);
      m.angle += m.speed * dt;
    } else {
      m.speed = 0;
    }
    if (wheel.current) wheel.current.rotation.z = m.angle;
    // The flapper kicks each time a peg passes under it, then falls back.
    const segment = segmentAt(m.angle);
    if (segment !== m.segment) {
      m.segment = segment;
      m.flap = 1;
      if (m.t < SPIN_SECONDS || dailyWheel.spinning) noirAudio.play('wheel');
    }
    m.flap = Math.max(0, m.flap - dt * 9);
    if (flapper.current) flapper.current.rotation.z = -m.flap * 0.5;
    const chase = Math.floor(clock.elapsedTime * (m.t < SPIN_SECONDS || dailyWheel.spinning ? 10 : 2.5)) % 2;
    bulbMaterials[0].emissiveIntensity = chase ? 3 : 0.8;
    bulbMaterials[1].emissiveIntensity = chase ? 0.8 : 3;
  });

  const trim = gold(mood.accent);
  const pointer = standard({ color: CRIMSON, emissive: '#5a0808', roughness: 0.35, metalness: 0.3 });
  return (
    <group name="zone:wheel" position={[WHEEL_KIOSK.x, 0, WHEEL_KIOSK.z]} rotation={[0, WHEEL_KIOSK.faceYaw, 0]}>
      {/* Stepped onyx plinth with gold banding. */}
      <mesh geometry={UNIT_BOX} material={MAT.onyx} position={[0, 0.06, 0]} scale={[1.3, 0.12, 0.8]} receiveShadow />
      <mesh geometry={UNIT_BOX} material={MAT.lacquer} position={[0, 0.5, 0]} scale={[0.9, 0.78, 0.5]} castShadow />
      {[0.13, 0.88].map((y) => (
        <mesh key={y} geometry={UNIT_BOX} material={trim} position={[0, y, 0]} scale={[0.94, 0.03, 0.54]} />
      ))}
      {/* Brass uprights cradling the wheel. */}
      {[-1, 1].map((side) => (
        <mesh key={side} geometry={UNIT_CYLINDER} material={trim} position={[side * 0.56, 1.32, -0.05]} rotation={[0, 0, side * 0.16]} scale={[0.035, 0.95, 0.035]} />
      ))}
      <group position={[0, HUB_Y, 0.02]}>
        <mesh geometry={UNIT_CYLINDER} material={MAT.onyx} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.06]} scale={[RADIUS + 0.16, 0.06, RADIUS + 0.16]} castShadow />
        <mesh material={trim} position={[0, 0, -0.02]}>
          <torusGeometry args={[RADIUS + 0.05, 0.035, 10, 64]} />
        </mesh>
        <Instances geometry={UNIT_SPHERE} material={bulbMaterials[0]} items={BULBS.filter((_, i) => i % 2 === 0)} />
        <Instances geometry={UNIT_SPHERE} material={bulbMaterials[1]} items={BULBS.filter((_, i) => i % 2 === 1)} />
        <group ref={wheel} name="wheel:disc">
          <mesh material={face}>
            <circleGeometry args={[RADIUS, 96]} />
          </mesh>
          <Instances geometry={UNIT_CYLINDER} material={trim} items={PEGS} />
          <mesh geometry={UNIT_CYLINDER} material={trim} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.03]} scale={[0.09, 0.06, 0.09]} />
          <mesh geometry={UNIT_SPHERE} material={MAT.ivory} position={[0, 0, 0.07]} scale={0.035} />
        </group>
        {/* The pointer flapper at twelve o'clock, hinged above the rim. */}
        <group ref={flapper} position={[0, RADIUS + 0.12, 0.07]}>
          <mesh material={pointer} position={[0, -0.08, 0]} rotation={[0, 0, Math.PI]}>
            <coneGeometry args={[0.05, 0.16, 3]} />
          </mesh>
          <mesh geometry={UNIT_SPHERE} material={trim} scale={0.03} />
        </group>
        {/* Crest. */}
        <mesh geometry={UNIT_BOX} material={trim} position={[0, RADIUS + 0.3, -0.04]} scale={[0.5, 0.06, 0.04]} />
      </group>
      <Burst handle={burst} position={[0, HUB_Y + 0.2, 0.2]} spread={0.9} capacity={120} />
      <Plate
        lines={[
          { text: 'Daily Lucky Wheel', color: GOLD, size: 34, serif: true },
          { text: result ? `Last: ${result.label}` : 'One free spin a day', color: '#e9e2d2', size: 22 },
        ]}
        position={[0, 3.25, 0]}
        width={1.5}
      />
    </group>
  );
}
