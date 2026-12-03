'use client';

/**
 * Noir Dice: a cushioned dice table with a printed layout and two red dice that
 * tumble down the felt while a roll is in flight, then bounce off the back wall and
 * settle showing exactly the faces the house rolled.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { noirAudio, stereoPanTo } from '../audio/noirAudio';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { useUiStore } from '../store/uiStore';
import { Burst, BurstHandle } from './effects';
import { poseArm } from './characterModels';
import { Instances, Placement } from './instancing';
import { gold, MAT, standard, UNIT_BOX, UNIT_CRYSTAL, UNIT_PLANE } from './materials';
import { FigureAnimator, GOLD, NoirFigure, Plate } from './primitives';
import { RoomMood } from './roomMood';
import { dieFaceTextures, diceFeltTexture } from './textures';
import { DICE } from './world/layout';

const DIE = 0.12;
/** Pips on each box face, in three.js material order: +x, -x, +y, -y, +z, -z. */
const FACE_VALUES = [3, 4, 1, 6, 2, 5] as const;

/** The rotation that turns `value` face up. */
export function dieFaceUp(value: number, yaw = 0): THREE.Quaternion {
  const turn: Record<number, [number, number, number]> = {
    1: [0, 0, 0],
    6: [Math.PI, 0, 0],
    2: [-Math.PI / 2, 0, 0],
    5: [Math.PI / 2, 0, 0],
    3: [0, 0, Math.PI / 2],
    4: [0, 0, -Math.PI / 2],
  };
  const [x, y, z] = turn[value] ?? turn[1];
  const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(face);
}

/** Which pip count is facing up for a die at orientation `q`. */
export function topFace(q: THREE.Quaternion): number {
  const normals = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, -1, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 0, -1),
  ];
  let best = 0;
  let bestY = -Infinity;
  normals.forEach((n, i) => {
    const y = n.applyQuaternion(q).y;
    if (y > bestY) {
      bestY = y;
      best = i;
    }
  });
  return FACE_VALUES[best];
}

const SETTLE_SECONDS = 1.25;
/** Resting spots of the two dice, relative to the table centre. */
// Out on the open end of the Field box, clear of every printed title and pay.
const REST: Array<[number, number]> = [
  [1.04, 0.03],
  [1.27, -0.04],
];

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

const STUDS: Placement[] = [-1, 1].flatMap((side) =>
  Array.from({ length: 24 }, (_, i): Placement => ({
    position: [
      side * (DICE.rx - 0.14),
      DICE.feltY + 0.05 + (i % 3) * 0.045,
      -DICE.rz + 0.2 + Math.floor(i / 3) * ((DICE.rz * 2 - 0.4) / 7),
    ],
    scale: 0.02,
  }))
);

interface DieBody {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  ang: THREE.Vector3;
}

const GRAVITY = -15.5;
const RESTITUTION = 0.48;
const WALL_RESTITUTION = 0.62;

function initThrow(bodies: [DieBody, DieBody], rx: number) {
  bodies[0].pos.set(-rx + 0.34, 0.36, -0.14);
  bodies[0].vel.set(2.85, 1.1, 0.55);
  bodies[0].ang.set(14, 9, 11);
  bodies[1].pos.set(-rx + 0.28, 0.42, 0.14);
  bodies[1].vel.set(3.15, 1.35, -0.42);
  bodies[1].ang.set(-12, 13, 10);
}

export function DiceZone({ mood }: { mood: RoomMood }) {
  const { x, z, rx, rz, feltY } = DICE;
  const last = useCasinoStore((s) => s.dice.result);
  // The panel shows the same status; the floating plate would only sit over the felt.
  const panelOpen = useUiStore((s) => s.panel === 'dice');
  const geometry = useMemo(() => new RoundedBoxGeometry(DIE, DIE, DIE, 3, DIE * 0.18), []);
  const faces = useMemo(
    () =>
      FACE_VALUES.map(
        (value) => new THREE.MeshStandardMaterial({ map: dieFaceTextures()[value], roughness: 0.25, metalness: 0.05 })
      ),
    []
  );
  const felt = useMemo(() => {
    const map = diceFeltTexture();
    return new THREE.MeshStandardMaterial({ map, roughness: 0.92, emissive: '#04150f', emissiveMap: map, emissiveIntensity: 0.3 });
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      faces.forEach((m) => m.dispose());
      felt.dispose();
    },
    [geometry, faces, felt]
  );
  const dice = useRef<Array<THREE.Mesh | null>>([]);
  const burst = useRef<BurstHandle>(null);
  const motion = useRef({
    settledRound: last?.roundId ?? null,
    throwing: false,
    settling: SETTLE_SECONDS,
    bodies: [
      { pos: new THREE.Vector3(REST[0][0], DIE / 2, REST[0][1]), vel: new THREE.Vector3(), ang: new THREE.Vector3() },
      { pos: new THREE.Vector3(REST[1][0], DIE / 2, REST[1][1]), vel: new THREE.Vector3(), ang: new THREE.Vector3() },
    ] as [DieBody, DieBody],
    from: [new THREE.Vector3(), new THREE.Vector3()],
    fromQ: [new THREE.Quaternion(), new THREE.Quaternion()],
    toQ: [dieFaceUp(last?.dice[0] ?? 6, 0.3), dieFaceUp(last?.dice[1] ?? 1, -0.5)],
    /** Clock time of each die's last tap, so a skittering die is not a drum roll. */
    lastTap: [-1, -1],
  });

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.04);
    const m = motion.current;
    const now = state.clock.elapsedTime;
    /** A die strikes felt, wall or the other die: a wooden tap panned to where it hit. */
    const tap = (i: number, strength: number) => {
      if (now - m.lastTap[i] < 0.07 || strength < 0.45) return;
      m.lastTap[i] = now;
      const cam = state.camera;
      const p = m.bodies[i].pos;
      noirAudio.play('diceTap', stereoPanTo(cam.position.x, cam.position.z, cam.rotation.y, x + p.x, z + p.z));
    };
    const { dice: round } = casinoStore.getState();
    const result = round.result;
    const meshes = dice.current;
    const wallX = rx - 0.18;
    const wallZ = rz - 0.18;

    const stepPhysics = (subDt: number) => {
      for (let i = 0; i < 2; i++) {
        const b = m.bodies[i];
        b.vel.y += GRAVITY * subDt;
        b.pos.addScaledVector(b.vel, subDt);
        // Felt floor bounce + friction
        if (b.pos.y <= DIE / 2) {
          b.pos.y = DIE / 2;
          tap(i, -b.vel.y);
          b.vel.y = Math.abs(b.vel.y) * RESTITUTION;
          b.vel.x *= 0.82;
          b.vel.z *= 0.82;
          b.ang.multiplyScalar(0.84);
        }
        // Rail wall rebounds
        if (b.pos.x > wallX) {
          b.pos.x = wallX;
          tap(i, Math.abs(b.vel.x));
          b.vel.x = -Math.abs(b.vel.x) * WALL_RESTITUTION;
        } else if (b.pos.x < -wallX) {
          b.pos.x = -wallX;
          b.vel.x = Math.abs(b.vel.x) * WALL_RESTITUTION;
        }
        if (b.pos.z > wallZ) {
          b.pos.z = wallZ;
          b.vel.z = -Math.abs(b.vel.z) * WALL_RESTITUTION;
        } else if (b.pos.z < -wallZ) {
          b.pos.z = -wallZ;
          b.vel.z = Math.abs(b.vel.z) * WALL_RESTITUTION;
        }
      }
      // Die-to-die elastic collision impulse
      const d = m.bodies[1].pos.clone().sub(m.bodies[0].pos);
      const dist = d.length();
      if (dist > 1e-4 && dist < DIE * 1.15) {
        d.divideScalar(dist);
        const relVel = m.bodies[1].vel.clone().sub(m.bodies[0].vel).dot(d);
        if (relVel < 0) {
          const imp = -(1 + 0.65) * relVel * 0.5;
          m.bodies[0].vel.addScaledVector(d, -imp);
          m.bodies[1].vel.addScaledVector(d, imp);
          tap(0, -relVel);
        }
        const push = (DIE * 1.15 - dist) * 0.5;
        m.bodies[0].pos.addScaledVector(d, -push);
        m.bodies[1].pos.addScaledVector(d, push);
      }
    };

    if (round.rolling) {
      if (!m.throwing) {
        m.throwing = true;
        initThrow(m.bodies, rx);
      }
      stepPhysics(dt);
      meshes.forEach((die, i) => {
        if (!die) return;
        const b = m.bodies[i];
        die.position.copy(b.pos);
        die.rotation.x += b.ang.x * dt;
        die.rotation.y += b.ang.y * dt;
        die.rotation.z += b.ang.z * dt;
      });
      return;
    }

    if (result && result.roundId !== m.settledRound) {
      m.settledRound = result.roundId;
      m.settling = 0;
      if (!m.throwing) initThrow(m.bodies, rx);
      m.throwing = false;
      meshes.forEach((die, i) => {
        if (!die) return;
        m.from[i].copy(m.bodies[i].pos);
        m.fromQ[i].copy(die.quaternion);
        m.toQ[i] = dieFaceUp(result.dice[i], i ? -0.45 : 0.35);
      });
    }
    if (m.settling < SETTLE_SECONDS) {
      m.settling += dt;
      const k = Math.min(1, m.settling / SETTLE_SECONDS);
      // Glide from wherever the throw left them onto their spots: height only ever
      // falls (no extra hops), and the drop lands before the slide finishes.
      const drop = ease(k * 2.2);
      const slide = ease(k * 1.15);
      if (k * 2.2 >= 1 && m.from.some((f) => f.y > DIE / 2 + 0.02) && m.settling - dt < SETTLE_SECONDS / 2.2) {
        meshes.forEach((_, i) => tap(i, 1));
      }
      meshes.forEach((die, i) => {
        if (!die) return;
        const [rxp, rzp] = REST[i];
        die.position.set(
          m.from[i].x + (rxp - m.from[i].x) * slide,
          DIE / 2 + Math.max(0, m.from[i].y - DIE / 2) * (1 - drop),
          m.from[i].z + (rzp - m.from[i].z) * slide
        );
        die.quaternion.slerpQuaternions(m.fromQ[i], m.toQ[i], ease(k * 1.1));
      });
      if (m.settling >= SETTLE_SECONDS && result) {
        if (result.netChipDelta > 0) burst.current?.fire('sparkle', [GOLD, '#fff3c4'], 50);
      }
    } else {
      meshes.forEach((die, i) => {
        if (!die) return;
        die.position.set(REST[i][0], DIE / 2, REST[i][1]);
        die.quaternion.copy(m.toQ[i]);
      });
    }
  });

  const trim = gold(mood.accent);
  const cushion = standard({ color: '#14090b', roughness: 0.5, metalness: 0.08, emissive: '#060203' });
  const wood = MAT.wood;

  const stickman = useMemo<FigureAnimator>(
    () => (rig, time) => {
      const rolling = casinoStore.getState().dice.rolling;
      const [left, right] = rig.arms;
      // The right hand works the stick over the layout; the left rests on the rail.
      poseArm(right, 1, { raise: 0.9 + (rolling ? Math.sin(time * 6) * 0.25 : 0), spread: 0.15, bend: 0.6, wrist: 0.15 });
      poseArm(left, -1, { raise: 0.55, spread: 0.12, bend: 0.9 });
    },
    []
  );

  const status = last
    ? `${last.dice[0]} + ${last.dice[1]} = ${last.sum}${last.sum === 7 ? ' · SEVEN' : last.isDoubles ? ' · DOUBLES' : ''}`
    : 'Under · Seven · Over';

  return (
    <group name="zone:dice">
      <group position={[x, 0, z]}>
        {/* Cabinet, sunken bed and the cushioned rail. */}
        <mesh geometry={UNIT_BOX} material={wood} position={[0, (feltY - 0.06) / 2, 0]} scale={[rx * 2 - 0.1, feltY - 0.06, rz * 2 - 0.1]} castShadow />
        <mesh geometry={UNIT_BOX} material={MAT.onyx} position={[0, 0.04, 0]} scale={[rx * 2 + 0.05, 0.08, rz * 2 + 0.05]} receiveShadow />
        <mesh geometry={UNIT_PLANE} material={felt} position={[0, feltY, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[rx * 2 - 0.24, rz * 2 - 0.24, 1]} receiveShadow />
        {[-1, 1].map((side) => (
          <group key={`l${side}`}>
            <mesh geometry={UNIT_BOX} material={cushion} position={[0, feltY + 0.08, side * (rz - 0.06)]} scale={[rx * 2, 0.16, 0.14]} castShadow />
            <mesh geometry={UNIT_BOX} material={trim} position={[0, feltY + 0.165, side * (rz - 0.06)]} scale={[rx * 2 + 0.02, 0.012, 0.15]} />
            <mesh geometry={UNIT_BOX} material={cushion} position={[side * (rx - 0.06), feltY + 0.11, 0]} scale={[0.14, 0.22, rz * 2]} castShadow />
            <mesh geometry={UNIT_BOX} material={trim} position={[side * (rx - 0.06), feltY + 0.225, 0]} scale={[0.15, 0.012, rz * 2 + 0.02]} />
          </group>
        ))}
        {/* Diamond studs on the back walls the dice must strike. */}
        <Instances geometry={UNIT_CRYSTAL} material={trim} items={STUDS} />
        <group position={[0, feltY, 0]}>
          {[0, 1].map((i) => (
            <mesh
              key={i}
              ref={(mesh) => {
                dice.current[i] = mesh;
              }}
              name={`dice:${i}`}
              geometry={geometry}
              material={faces}
              castShadow
            />
          ))}
        </group>
        <Burst handle={burst} position={[0, feltY + 0.1, 0]} spread={0.8} capacity={80} />
      </group>
      <group position={[x, 0, z - rz - 0.45]} rotation={[0, Math.PI, 0]}>
        <NoirFigure preset="dealer" seed="dice" animate={stickman} />
      </group>
      <Plate
        visible={!panelOpen}
        lines={[
          { text: 'Noir Dice', color: GOLD, size: 36, serif: true },
          { text: status, color: '#e9e2d2', size: 24 },
        ]}
        position={[x, 2.4, z]}
        width={1.6}
      />
    </group>
  );
}
