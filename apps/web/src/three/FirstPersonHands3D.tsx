'use client';

/**
 * My own forearms, cuffs, jewellery and glass. Seated at a card table both hands
 * rest on the padded rail; on my feet, at the bar or in a show seat the right hand
 * carries my drink. The glass lives inside the right hand, so it sips and toasts
 * with it rather than floating on its own.
 */
import type { EquippedCosmetics } from '@velvet-noir/shared-events';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { cosmeticStyle, heldDrink, heldProp } from '../lib/cosmetics';
import { mySeat } from '../store/selectors';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { DrinkGlass } from './drinks';
import { SIP_SECONDS, sipLift, TOAST_SECONDS, toastLift, visibleFloorY } from './handsMotion';
import { gold, MAT, standard, UNIT_BOX, UNIT_CYLINDER, UNIT_SPHERE } from './materials';
import { TablePlacement } from './world/layout';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A tapered sleeve with a soft rolled hem, wrist end at +y. */
const SLEEVE = (() => {
  const pts = [
    [0.053, -0.13],
    [0.05, -0.08],
    [0.044, 0.02],
    [0.039, 0.1],
    [0.038, 0.126],
    [0.034, 0.131],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 24);
  g.scale(1, 1, 0.86);
  return g;
})();
const UPPER_SLEEVE = new THREE.CylinderGeometry(0.056, 0.05, 1, 20, 1, true);
const SHIRT_CUFF = (() => {
  const pts = [
    [0.03, -0.017],
    [0.0345, -0.016],
    [0.036, -0.01],
    [0.036, 0.017],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 22);
  g.scale(1, 1, 0.86);
  return g;
})();

/**
 * One smooth hand, palm down and reaching along -z from the wrist at the origin:
 * a rounded palm, four two-jointed fingers that curl by `curl`, and a thumb on the
 * inside (`side` +1 is the right hand).
 */
function handGeometry(side: 1 | -1, curl: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const segment = (start: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number) => {
    const g = new THREE.CapsuleGeometry(radius, length, 4, 10);
    g.deleteAttribute('uv');
    q.setFromUnitVectors(up, dir);
    g.applyQuaternion(q);
    g.translate(start.x + (dir.x * length) / 2, start.y + (dir.y * length) / 2, start.z + (dir.z * length) / 2);
    parts.push(g);
    return start.clone().addScaledVector(dir, length);
  };
  // Palm: a flattened, slightly domed slab, wider across the knuckles.
  const palm = new THREE.SphereGeometry(1, 20, 14);
  palm.deleteAttribute('uv');
  const pos = palm.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const knuckles = Math.max(0, -z);
    pos.setXYZ(i, x * (0.031 + 0.006 * knuckles), y * (y > 0 ? 0.013 : 0.009), z * 0.044);
  }
  palm.computeVertexNormals();
  palm.translate(0, 0, -0.046);
  parts.push(palm);
  // Wrist, blending the palm into the cuff.
  const wrist = new THREE.CapsuleGeometry(0.022, 0.03, 4, 12);
  wrist.deleteAttribute('uv');
  wrist.rotateX(Math.PI / 2);
  wrist.scale(1.15, 0.72, 1);
  wrist.translate(0, 0.001, -0.006);
  parts.push(wrist);
  const lengths = [0.066, 0.074, 0.07, 0.055];
  lengths.forEach((len, i) => {
    const x = side * (-0.0255 + i * 0.017);
    const start = new THREE.Vector3(x, 0.002, -0.084 + (i === 0 || i === 3 ? 0.005 : 0));
    const c1 = curl * (0.8 + i * 0.08);
    const spread = side * (i - 1.5) * 0.05;
    const d1 = new THREE.Vector3(Math.sin(spread), -Math.sin(c1), -Math.cos(c1)).normalize();
    const mid = segment(start, d1, len * 0.5, i === 3 ? 0.0068 : 0.0078);
    const d2 = new THREE.Vector3(Math.sin(spread), -Math.sin(c1 * 2.1), -Math.cos(c1 * 2.1)).normalize();
    segment(mid, d2, len * 0.42, i === 3 ? 0.0062 : 0.007);
  });
  // Thumb: from the heel of the hand, forward and in.
  const t0 = new THREE.Vector3(side * -0.024, -0.004, -0.03);
  const t1 = segment(t0, new THREE.Vector3(side * -0.45, -0.25, -0.86).normalize(), 0.03, 0.0098);
  segment(t1, new THREE.Vector3(side * -0.2, -0.35 - curl * 0.3, -0.92).normalize(), 0.026, 0.0086);
  const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
  for (const g of parts) g.dispose();
  return merged;
}

const HANDS = new Map<string, THREE.BufferGeometry>();
const handFor = (side: 1 | -1, grip: boolean) => {
  const key = `${side}:${grip}`;
  let g = HANDS.get(key);
  if (!g) {
    g = handGeometry(side, grip ? 0.95 : 0.2);
    HANDS.set(key, g);
  }
  return g;
};
/** Where the ring finger's first joint sits, for the signet. */
const RING_AT = (side: 1 | -1) => new THREE.Vector3(side * 0.0085, 0.004, -0.096);
const BAND = new THREE.TorusGeometry(0.0098, 0.0028, 8, 16);
const GEM = new THREE.OctahedronGeometry(0.0075, 0);
const STRAP = new THREE.CylinderGeometry(0.039, 0.039, 0.016, 20, 1, true);

function suitMaterials(suit: string | undefined) {
  const s = cosmeticStyle(suit);
  if (!s) {
    return {
      cloth: standard({ color: '#2b2d38', roughness: 0.85, metalness: 0.05, emissive: '#0a0a0f' }),
      trim: standard({ color: '#3a3d4a', roughness: 0.7, metalness: 0.1, emissive: '#0d0e13' }),
      hasStripe: false,
    };
  }
  return {
    cloth: standard({
      color: s.primary,
      roughness: s.roughness,
      metalness: s.metalness,
      emissive: s.emissive ?? '#06060b',
    }),
    trim: standard({
      color: s.accent,
      roughness: 0.24,
      metalness: 0.78,
      emissive: '#0b0c12',
    }),
    hasStripe: suit === 'onyx-tuxedo' || suit === 'pinstripe-charcoal-suit' || suit === 'midnight-velvet-dinner-jacket',
  };
}

const SKIN = standard({ color: '#c39276', roughness: 0.55, metalness: 0, emissive: '#24120a' });

function Watch({ watchId }: { watchId: string }) {
  const seconds = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (seconds.current) {
      seconds.current.rotation.y = -Math.floor(clock.elapsedTime) * (Math.PI / 30);
    }
  });
  const style = cosmeticStyle(watchId);
  const caseMat = style
    ? standard({ color: style.primary, metalness: style.metalness, roughness: style.roughness, emissive: style.emissive ?? '#000000' })
    : gold('#d4af37');
  const dialMat =
    watchId === 'obsidian-tourbillon'
      ? standard({ color: '#0d0d14', emissive: '#c9a227', emissiveIntensity: 0.35, metalness: 0.8, roughness: 0.2 })
      : watchId === 'brass-pocket-watch'
        ? standard({ color: '#e2c58a', roughness: 0.35, metalness: 0.5 })
        : MAT.lacquer;
  const handColor = style?.accent ?? '#fbeab0';
  return (
    <group name="cosmetic:watch" position={[0, 0.004, -0.112]}>
      <mesh geometry={STRAP} material={caseMat} rotation={[Math.PI / 2, 0, 0]} />
      <group position={[0, 0.04, 0]}>
        <mesh geometry={UNIT_CYLINDER} material={caseMat} scale={[0.022, 0.009, 0.022]} />
        <mesh geometry={UNIT_CYLINDER} material={dialMat} position={[0, 0.005, 0]} scale={[0.018, 0.002, 0.018]} />
        <mesh geometry={UNIT_BOX} material={standard({ color: handColor, emissive: handColor, emissiveIntensity: 0.2 })} position={[0, 0.0066, -0.004]} scale={[0.0016, 0.001, 0.01]} />
        <mesh geometry={UNIT_BOX} material={MAT.ivory} position={[0.0035, 0.0068, 0]} scale={[0.008, 0.001, 0.0016]} />
        <group ref={seconds} position={[0, 0.0078, 0]}>
          <mesh geometry={UNIT_BOX} material={standard({ color: '#e62e25', emissive: '#e62e25' })} position={[0, 0, -0.007]} scale={[0.001, 0.001, 0.015]} />
        </group>
      </group>
    </group>
  );
}

function HandPropSmoke({ prop }: { prop: 'havana-cigar' | 'ivory-cigarette-holder' }) {
  const wisp = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!wisp.current) return;
    const t = clock.elapsedTime;
    wisp.current.position.y = 0.03 + ((t * 0.06) % 0.08);
    wisp.current.position.x = Math.sin(t * 2.5) * 0.008;
    const mat = wisp.current.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.25 * (1 - ((t * 0.75) % 1));
  });
  const isCigar = prop === 'havana-cigar';
  return (
    <group name="cosmetic:prop" position={[0.012, 0.016, -0.08]} rotation={[0.25, 0.1, -0.15]}>
      <mesh
        geometry={UNIT_CYLINDER}
        material={standard({ color: isCigar ? '#6b4226' : '#ece2c6', roughness: isCigar ? 0.85 : 0.35 })}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[isCigar ? 0.009 : 0.0045, isCigar ? 0.11 : 0.14, isCigar ? 0.009 : 0.0045]}
      />
      <mesh
        geometry={UNIT_CYLINDER}
        material={gold('#c79c2c')}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, isCigar ? 0.025 : 0.04]}
        scale={[isCigar ? 0.0096 : 0.0052, 0.014, isCigar ? 0.0096 : 0.0052]}
      />
      <mesh
        geometry={UNIT_SPHERE}
        material={standard({ color: '#ff511a', emissive: '#ff4500', emissiveIntensity: 2.2 })}
        position={[0, 0, isCigar ? -0.056 : -0.072]}
        scale={isCigar ? 0.0085 : 0.0045}
      />
      <mesh ref={wisp} geometry={UNIT_SPHERE} position={[0, 0.04, isCigar ? -0.056 : -0.072]} scale={[0.012, 0.028, 0.012]}>
        <meshBasicMaterial color="#d8d6d0" transparent opacity={0.22} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** One forearm and hand reaching along local -z from the wrist at the origin. */
function Arm({
  side,
  cosmetics,
  grip = false,
}: {
  side: -1 | 1;
  cosmetics: EquippedCosmetics;
  /** Fingers curled round a glass instead of lying flat. */
  grip?: boolean;
}) {
  const { cloth, trim, hasStripe } = suitMaterials(cosmetics.suit);
  const cuffStyle = cosmeticStyle(cosmetics.cuffs);
  const cuff = cuffStyle
    ? standard({
        color: cuffStyle.primary,
        roughness: cuffStyle.roughness,
        metalness: cuffStyle.metalness * 0.4,
        emissive: cuffStyle.emissive ?? '#15151c',
      })
    : standard({ color: '#e9e4d8', roughness: 0.6, emissive: '#22211e' });
  const link = cuffStyle
    ? standard({
        color: cuffStyle.accent,
        metalness: 0.9,
        roughness: 0.18,
        emissive: cuffStyle.emissive ?? '#000000',
        emissiveIntensity: cuffStyle.emissive ? 1.1 : 0,
      })
    : MAT.chrome;
  const ringStyle = cosmeticStyle(cosmetics.ring);
  const prop = heldProp(cosmetics);
    return (
    <group>
      <mesh geometry={SLEEVE} material={cloth} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.04]} />
      {hasStripe && (
        <mesh name="cosmetic:suit" geometry={UNIT_BOX} material={trim} position={[0, 0.044, 0.05]} scale={[0.008, 0.004, 0.24]} />
      )}
      {/* Buttons on the sleeve. */}
      {[0.06, 0.082, 0.104].map((z) => (
        <mesh key={z} geometry={UNIT_SPHERE} material={trim} position={[side * 0.041, 0.016, z - 0.085]} scale={0.006} />
      ))}
      <mesh
        name={cuffStyle ? 'cosmetic:cuffs' : undefined}
        geometry={SHIRT_CUFF}
        material={cuff}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, -0.095]}
      />
      <mesh geometry={UNIT_SPHERE} material={link} position={[side * 0.036, 0.008, -0.095]} scale={0.0095} />
      {side === -1 && cosmetics.watch && cosmeticStyle(cosmetics.watch) && <Watch watchId={cosmetics.watch} />}
      <group position={[0, -0.004, -0.112]} rotation={[0, 0, grip ? side * -1.2 : 0]}>
        <mesh geometry={handFor(side, grip)} material={SKIN} />
        {side === 1 && ringStyle && (
          <group name="cosmetic:ring" position={RING_AT(side).toArray()} rotation={[Math.PI / 2 - 0.2, 0, 0]}>
            <mesh geometry={BAND} material={standard({ color: ringStyle.primary, metalness: 0.9, roughness: 0.2 })} />
            <mesh
              geometry={GEM}
              material={standard({
                color: ringStyle.accent,
                emissive: ringStyle.emissive ?? ringStyle.accent,
                emissiveIntensity: 1.4,
                metalness: 0.4,
                roughness: 0.1,
              })}
              position={[0, 0, -0.011]}
            />
          </group>
        )}
        {side === -1 && (prop === 'havana-cigar' || prop === 'ivory-cigarette-holder') && (
          <HandPropSmoke prop={prop} />
        )}
      </group>
    </group>
  );
}

export type HandsMode = 'seated' | 'standing' | 'hidden';

/** Where the glass sits in the right hand, in the arm's own frame. */
const GLASS_IN_HAND = new THREE.Vector3(-0.045, -0.055, -0.16);
/** Shoulders, in camera space, that the upper sleeves run back to. */
const SHOULDER = [new THREE.Vector3(-0.23, -0.42, 0.08), new THREE.Vector3(0.23, -0.42, 0.08)];

export function FirstPersonHands3D({
  tables,
  insetBottom = 0,
}: {
  tables: readonly TablePlacement[];
  insetBottom?: number;
}) {
  const table = useCasinoStore((s) => s.table);
  const onFloor = useCasinoStore((s) => s.lobby !== null && !s.table && !s.pendingSit && !s.seatIntent);
  const cosmetics = useCasinoStore((s) => s.equippedCosmetics);
  const prop = heldProp(cosmetics);
  const drink = useCasinoStore((s) =>
    heldDrink(mySeat(s)?.activeDrink ?? s.myDrink, s.equippedCosmetics)
  );
  const fill = useCasinoStore((s) => {
    const own = s.myDrink;
    if (!own) return 1;
    const full = Math.max(own.sipsLeft, 3);
    return own.sipsLeft / full;
  });
  const placement =
    table?.mode === 'seated' ? tables.find((t) => t.tableId === table.tableId) : undefined;
  const seatIndex = table?.seatIndex ?? 0;
  const mode: HandsMode = placement ? 'seated' : onFloor && (drink || prop) ? 'standing' : 'hidden';

  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const glass = useRef<THREE.Group>(null);
  const sleeves = useRef<Array<THREE.Mesh | null>>([]);
  const motion = useRef({
    toastSeq: casinoStore.getState().lastToast?.seq ?? 0,
    toast: TOAST_SECONDS,
    sips: casinoStore.getState().myDrink?.sipsLeft ?? null,
    sip: SIP_SECONDS,
  });
  const tmp = useMemo(
    () => ({
      v: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      q2: new THREE.Quaternion(),
      e: new THREE.Euler(0, 0, 0, 'YXZ'),
      up: new THREE.Vector3(0, 1, 0),
    }),
    []
  );

  useFrame((frame, rawDt) => {
    if (mode === 'hidden') return;
    const dt = Math.min(rawDt, 0.1);
    const m = motion.current;
    const state = casinoStore.getState();
    const me = state.lobby?.yourPlayerId;

    const toast = state.lastToast;
    if (toast && toast.seq !== m.toastSeq) {
      m.toastSeq = toast.seq;
      // My own toast, or one raised at my table.
      if (toast.playerId === me || (placement && toast.tableId === placement.tableId)) m.toast = 0;
    }
    m.toast = Math.min(TOAST_SECONDS, m.toast + dt);
    const sipsLeft = state.myDrink?.sipsLeft ?? null;
    if (sipsLeft !== null && m.sips !== null && sipsLeft < m.sips) m.sip = 0;
    m.sips = sipsLeft;
    m.sip = Math.min(SIP_SECONDS, m.sip + dt);
    const lift = toastLift(m.toast);
    const sip = sipLift(m.sip);
    const breathe = Math.sin(frame.clock.elapsedTime * 1.3) * 0.003;

    camera.updateMatrixWorld();
    const yaw = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').y;
    const R = right.current;
    const L = left.current;

    if (mode === 'seated' && placement) {
      const seat = placement.seats[seatIndex] ?? placement.seats[0];
      // Hands resting on the padded rail in front of my chair, either side of my
      // cards, wrists just on my side of it.
      const railX = placement.x + Math.sin(seat.angle) * (placement.rx + 0.19);
      const railZ = placement.z + Math.cos(seat.angle) * (placement.rz + 0.19);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const y = placement.feltY + 0.04;
      tmp.e.set(-0.12, yaw, 0, 'YXZ');
      // An idle hand that would hang half out of the frame (a stray skin-coloured
      // shape at the screen edge on a tall phone or a low seat) slides in along the
      // rail until wrist and fingertips are both on screen, above the table HUD;
      // failing that it is left out of the shot.
      const floorNdc = -1 + (2 * insetBottom) / Math.max(1, size.height) + 0.04;
      const onScreen = (arm: THREE.Group) => {
        arm.updateMatrixWorld();
        for (const z of [0.06, -0.14]) {
          const p = arm.localToWorld(tmp.v.set(0, 0, z)).project(camera);
          if (p.z > 1 || Math.abs(p.x) > 0.96 || p.y < floorNdc || p.y > 0.96) return false;
        }
        return true;
      };
      const settle = (arm: THREE.Group, side: -1 | 1, dy: number, idle: boolean) => {
        const spans = idle ? [0.25, 0.21, 0.17] : [0.25];
        for (const span of spans) {
          arm.position.set(railX + side * rightX * span, y + dy, railZ + side * rightZ * span);
          arm.quaternion.setFromEuler(tmp.e.set(-0.12, yaw + side * 0.32, 0, 'YXZ'));
          if (!idle || onScreen(arm)) {
            arm.visible = true;
            return span;
          }
        }
        arm.visible = false;
        return spans[0];
      };
      if (L) settle(L, -1, breathe, true);
      if (R) {
        const idle = !drink && lift === 0 && sip === 0;
        const span = settle(R, 1, -breathe, idle);
        const rest = tmp.a.set(railX + rightX * span, y - breathe, railZ + rightZ * span);
        // Toast: raised over the middle of the table. Sip: brought up to my lips.
        const toward = tmp.b.set(
          rest.x + (placement.x - rest.x) * 0.28,
          rest.y + 0.32,
          rest.z + (placement.z - rest.z) * 0.28
        );
        rest.lerp(toward, lift);
        tmp.v.set(0.04, -0.13, -0.26);
        camera.localToWorld(tmp.v);
        rest.lerp(tmp.v, sip);
        R.position.copy(rest);
        R.quaternion.setFromEuler(tmp.e.set(-0.12 + sip * 0.5, yaw + 0.32 - sip * 0.25, 0, 'YXZ'));
      }
    } else {
      const depth = 0.5;
      const floor = visibleFloorY(depth, camera.fov, insetBottom, size.height);
      if (R) {
        R.visible = Boolean(drink);
        if (drink) {
          tmp.v.set(
            0.2 - lift * 0.14 - sip * 0.16,
            Math.max(floor + 0.13, -0.26) + breathe + lift * 0.2 + sip * 0.15,
            -depth + lift * -0.05 + sip * 0.26
          );
          camera.localToWorld(tmp.v);
          R.position.copy(tmp.v);
          tmp.q2.setFromEuler(tmp.e.set(0.28 + sip * 0.35, 0.3 - sip * 0.2, 0, 'YXZ'));
          R.quaternion.copy(camera.quaternion).multiply(tmp.q2);
        }
      }
      if (L) {
        const showLeftProp = prop === 'havana-cigar' || prop === 'ivory-cigarette-holder';
        L.visible = showLeftProp;
        if (showLeftProp) {
          tmp.v.set(-0.2, Math.max(floor + 0.12, -0.26) - breathe, -depth);
          camera.localToWorld(tmp.v);
          L.position.copy(tmp.v);
          tmp.q2.setFromEuler(tmp.e.set(0.25, -0.3, 0, 'YXZ'));
          L.quaternion.copy(camera.quaternion).multiply(tmp.q2);
        }
      }
    }

    // The glass stays upright in my grip, then tips toward me on a sip.
    // While the bartender is still pouring & sliding a freshly ordered drink, keep it on the bar.
    const g = glass.current;
    if (g && R) {
      const latestServe = state.barDrinks.at(-1);
      const pouringMine =
        latestServe &&
        latestServe.playerId === me &&
        Date.now() - latestServe.ts < 5200 &&
        state.myDrink?.drinkId === latestServe.drinkId;
      g.visible = !pouringMine;
      R.updateMatrixWorld();
      g.position.copy(GLASS_IN_HAND);
      tmp.q.setFromEuler(tmp.e.set(0, yaw, 0, 'YXZ'));
      tmp.q2.setFromEuler(tmp.e.set(sip * 1.05, 0, lift * -0.22, 'YXZ'));
      tmp.q.multiply(tmp.q2);
      R.getWorldQuaternion(tmp.q2).invert();
      g.quaternion.copy(tmp.q2.multiply(tmp.q));
    }

    // Upper sleeves run from each forearm back to its shoulder, off the bottom of the frame.
    [L, R].forEach((arm, i) => {
      const sleeve = sleeves.current[i];
      if (!sleeve) return;
      const showStandingArm = i === 1 ? Boolean(drink) : Boolean(prop === 'havana-cigar' || prop === 'ivory-cigarette-holder');
      sleeve.visible = Boolean(arm?.visible) && (mode === 'seated' || showStandingArm);
      if (!arm || !sleeve.visible) return;
      arm.updateMatrixWorld();
      const a = arm.localToWorld(tmp.a.set(0, 0, 0.16));
      const b = camera.localToWorld(tmp.b.copy(SHOULDER[i]));
      const length = a.distanceTo(b);
      sleeve.position.copy(a).add(b).multiplyScalar(0.5);
      sleeve.quaternion.setFromUnitVectors(tmp.up, tmp.v.copy(a).sub(b).normalize());
      sleeve.scale.set(1, length, 1);
    });
  });

  if (mode === 'hidden') return null;
  const { cloth } = suitMaterials(cosmetics.suit);
  return (
    <group name="hands">
      {(mode === 'seated' || prop === 'havana-cigar' || prop === 'ivory-cigarette-holder') && (
        <group ref={left}>
          <Arm side={-1} cosmetics={cosmetics} />
        </group>
      )}
      <group ref={right}>
        <Arm side={1} cosmetics={cosmetics} grip={Boolean(drink)} />
        {drink && (
          <group ref={glass} name="hands:drink">
            <DrinkGlass drink={drink} fill={fill} />
          </group>
        )}
      </group>
      {[0, 1].map((i) => (
        <mesh
          key={i}
          ref={(mesh) => {
            sleeves.current[i] = mesh;
          }}
          geometry={UPPER_SLEEVE}
          material={cloth}
          frustumCulled={false}
        />
      ))}
    </group>
  );
}
