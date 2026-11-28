'use client';

/** My own forearms, cuffs, jewellery and glass at a card table. */
import type { EquippedCosmetics } from '@velvet-noir/shared-events';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { HeldDrink, heldDrink } from '../lib/cosmetics';
import { BAR_MENU } from '../lib/progression';
import { mySeat } from '../store/selectors';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { drinkSpot, TOAST_SECONDS, toastLift, visibleFloorY } from './handsMotion';
import { gold, MAT, standard, UNIT_BOX, UNIT_CYLINDER, UNIT_SPHERE } from './materials';
import { TablePlacement } from './world/layout';

/** Distance of the hands in front of the eye; nothing else comes this close. */
const DEPTH = 0.62;

const SLEEVE = new THREE.CylinderGeometry(0.036, 0.052, 0.26, 16);
const SHIRT_CUFF = new THREE.CylinderGeometry(0.037, 0.037, 0.034, 16);
const PALM = new THREE.CapsuleGeometry(0.028, 0.032, 4, 10);
const FINGER = new THREE.CapsuleGeometry(0.0085, 0.045, 3, 8);
const BAND = new THREE.TorusGeometry(0.0098, 0.0028, 8, 16);
const GEM = new THREE.OctahedronGeometry(0.0075, 0);
const STRAP = new THREE.CylinderGeometry(0.039, 0.039, 0.016, 20, 1, true);

function suitMaterials(suit: string | undefined) {
  return suit === 'onyx-tuxedo'
    ? {
        cloth: standard({ color: '#08080c', roughness: 0.42, metalness: 0.45, emissive: '#050508' }),
        trim: standard({ color: '#34364a', roughness: 0.18, metalness: 0.85, emissive: '#0b0c12' }),
      }
    : {
        cloth: standard({ color: '#2b2d38', roughness: 0.85, metalness: 0.05, emissive: '#0a0a0f' }),
        trim: standard({ color: '#3a3d4a', roughness: 0.7, metalness: 0.1, emissive: '#0d0e13' }),
      };
}

const SKIN = standard({ color: '#c8997c', roughness: 0.62, metalness: 0, emissive: '#2a140c' });

function Watch() {
  const seconds = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    // A mechanical tick: one step a second.
    if (seconds.current) {
      seconds.current.rotation.y = -Math.floor(clock.elapsedTime) * (Math.PI / 30);
    }
  });
  const trim = gold('#d4af37');
  return (
    <group name="cosmetic:watch" position={[0, 0.004, -0.112]}>
      <mesh geometry={STRAP} material={trim} rotation={[Math.PI / 2, 0, 0]} />
      <group position={[0, 0.04, 0]}>
        <mesh geometry={UNIT_CYLINDER} material={trim} scale={[0.022, 0.009, 0.022]} />
        <mesh geometry={UNIT_CYLINDER} material={MAT.lacquer} position={[0, 0.005, 0]} scale={[0.018, 0.002, 0.018]} />
        <mesh geometry={UNIT_BOX} material={MAT.ivory} position={[0, 0.0066, -0.004]} scale={[0.0016, 0.001, 0.01]} />
        <mesh geometry={UNIT_BOX} material={MAT.ivory} position={[0.0035, 0.0068, 0]} scale={[0.008, 0.001, 0.0016]} />
        <group ref={seconds} position={[0, 0.0078, 0]}>
          <mesh geometry={UNIT_BOX} material={standard({ color: '#e62e25', emissive: '#e62e25' })} position={[0, 0, -0.007]} scale={[0.001, 0.001, 0.015]} />
        </group>
      </group>
    </group>
  );
}

/** One forearm and hand reaching along local -z from the wrist at the origin. */
function Arm({ side, cosmetics }: { side: -1 | 1; cosmetics: EquippedCosmetics }) {
  const { cloth, trim } = suitMaterials(cosmetics.suit);
  const crimson = cosmetics.cuffs === 'crimson-cuffs';
  const cuff = crimson
    ? standard({ color: '#9c1026', roughness: 0.55, emissive: '#2c0309' })
    : standard({ color: '#e9e4d8', roughness: 0.6, emissive: '#22211e' });
  const link = crimson ? gold('#e8c15a') : MAT.chrome;
  return (
    <group>
      <mesh geometry={SLEEVE} material={cloth} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.045]} />
      {cosmetics.suit === 'onyx-tuxedo' && (
        <mesh name="cosmetic:suit" geometry={UNIT_BOX} material={trim} position={[0, 0.044, 0.05]} scale={[0.008, 0.004, 0.24]} />
      )}
      {/* Buttons on the sleeve. */}
      {[0.06, 0.082, 0.104].map((z) => (
        <mesh key={z} geometry={UNIT_SPHERE} material={trim} position={[side * 0.041, 0.016, z - 0.085]} scale={0.006} />
      ))}
      <mesh
        name={crimson ? 'cosmetic:cuffs' : undefined}
        geometry={SHIRT_CUFF}
        material={cuff}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, -0.095]}
      />
      <mesh geometry={UNIT_SPHERE} material={link} position={[side * 0.036, 0.008, -0.095]} scale={0.0095} />
      {side === -1 && cosmetics.watch === 'gold-chronograph' && <Watch />}
      <group position={[0, -0.004, -0.15]}>
        <mesh geometry={PALM} material={SKIN} rotation={[Math.PI / 2, 0, 0]} scale={[1.2, 1, 0.62]} />
        {[-0.027, -0.009, 0.009, 0.027].map((x, i) => (
          <group key={x} position={[x, -0.003, -0.056 + Math.abs(i - 1.5) * 0.006]} rotation={[-0.22, 0, 0]}>
            <mesh geometry={FINGER} material={SKIN} rotation={[Math.PI / 2, 0, 0]} />
            {/* Right hand, ring finger: second from the outside. */}
            {side === 1 && i === 2 && cosmetics.ring === 'emerald-signet' && (
              <group name="cosmetic:ring" position={[0, 0, 0.006]}>
                <mesh geometry={BAND} material={gold('#d4af37')} />
                <mesh geometry={GEM} material={standard({ color: '#12d184', emissive: '#07864f', emissiveIntensity: 1.4, metalness: 0.4, roughness: 0.1 })} position={[0, 0.012, 0]} />
              </group>
            )}
          </group>
        ))}
        <mesh geometry={FINGER} material={SKIN} position={[-side * 0.038, -0.006, -0.012]} rotation={[Math.PI / 2, 0, side * 0.7]} />
      </group>
    </group>
  );
}

const GLASS = {
  tumbler: new THREE.CylinderGeometry(0.038, 0.034, 0.09, 20, 1, true),
  bowl: new THREE.CylinderGeometry(0.03, 0.012, 0.1, 20, 1, true),
  martini: new THREE.CylinderGeometry(0.05, 0.004, 0.05, 20, 1, true),
  cube: new THREE.BoxGeometry(0.026, 0.026, 0.026),
};

const LIQUID: Record<HeldDrink, string> = {
  ...(Object.fromEntries(BAR_MENU.map((d) => [d.id, d.color])) as Record<string, string>),
  'champagne-flute': '#f1d378',
} as Record<HeldDrink, string>;

/** The glass in its own shape: flute, martini or rocks tumbler. Origin at its foot. */
export function DrinkGlass({ drink }: { drink: HeldDrink }) {
  const liquid = standard({
    color: LIQUID[drink],
    emissive: LIQUID[drink],
    emissiveIntensity: 0.4,
    roughness: 0.15,
  });
  const stemmed = drink === 'champagne-flute' || drink === 'gold-champagne';
  if (stemmed || drink === 'onyx-espresso') {
    const flute = stemmed;
    return (
      <group name={`drink:${drink}`}>
        <mesh geometry={UNIT_CYLINDER} material={MAT.glass} position={[0, 0.003, 0]} scale={[0.027, 0.006, 0.027]} />
        <mesh geometry={UNIT_CYLINDER} material={MAT.glass} position={[0, 0.04, 0]} scale={[0.004, 0.072, 0.004]} />
        <mesh geometry={flute ? GLASS.bowl : GLASS.martini} material={MAT.glass} position={[0, flute ? 0.125 : 0.1, 0]} />
        <mesh
          geometry={flute ? GLASS.bowl : GLASS.martini}
          material={liquid}
          position={[0, flute ? 0.112 : 0.096, 0]}
          scale={flute ? [0.85, 0.7, 0.85] : [0.85, 0.8, 0.85]}
        />
      </group>
    );
  }
  return (
    <group name={`drink:${drink}`}>
      <mesh geometry={GLASS.tumbler} material={MAT.glass} position={[0, 0.045, 0]} />
      <mesh geometry={UNIT_CYLINDER} material={liquid} position={[0, 0.026, 0]} scale={[0.031, 0.046, 0.031]} />
      <mesh geometry={GLASS.cube} material={MAT.glass} position={[0.004, 0.05, 0.002]} rotation={[0.3, 0.7, 0.2]} />
    </group>
  );
}

export function FirstPersonHands3D({
  tables,
  insetBottom = 0,
}: {
  tables: readonly TablePlacement[];
  insetBottom?: number;
}) {
  const table = useCasinoStore((s) => s.table);
  const cosmetics = useCasinoStore((s) => s.equippedCosmetics);
  const drink = useCasinoStore((s) =>
    heldDrink(mySeat(s)?.activeDrink ?? s.myDrink, s.equippedCosmetics)
  );
  const placement =
    table?.mode === 'seated' ? tables.find((t) => t.tableId === table.tableId) : undefined;
  const seatIndex = table?.seatIndex ?? 0;
  const rest = useMemo(
    () => (placement ? drinkSpot(placement, seatIndex) : null),
    [placement, seatIndex]
  );

  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const rig = useRef<THREE.Group>(null);
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const glass = useRef<THREE.Group>(null);
  const motion = useRef({ seq: casinoStore.getState().lastToast?.seq ?? 0, elapsed: TOAST_SECONDS });
  const scratch = useMemo(() => new THREE.Vector3(), []);

  useFrame((frame, rawDt) => {
    if (!placement || !rest) return;
    const dt = Math.min(rawDt, 0.1);
    const m = motion.current;
    const state = casinoStore.getState();
    const toast = state.lastToast;
    if (toast && toast.seq !== m.seq) {
      m.seq = toast.seq;
      // My own toast, or one raised at my table.
      if (toast.playerId === state.lobby?.yourPlayerId || toast.tableId === placement.tableId) {
        m.elapsed = 0;
      }
    }
    m.elapsed = Math.min(TOAST_SECONDS, m.elapsed + dt);
    const lift = toastLift(m.elapsed);

    if (rig.current) {
      rig.current.position.copy(camera.position);
      rig.current.quaternion.copy(camera.quaternion);
    }
    const floor = visibleFloorY(DEPTH, camera.fov, insetBottom, size.height);
    const half = DEPTH * Math.tan((camera.fov * Math.PI) / 360) * (size.width / Math.max(1, size.height));
    const spread = Math.min(0.27, half * 0.66);
    const breathe = Math.sin(frame.clock.elapsedTime * 1.3) * 0.002;
    left.current?.position.set(-spread, floor + 0.052 + breathe, -DEPTH);
    right.current?.position.set(
      spread - lift * 0.06,
      floor + 0.052 - breathe + lift * 0.11,
      -DEPTH - lift * 0.03
    );

    if (glass.current) {
      // Raised toward the middle of the table, where the other glasses meet it.
      scratch.set(
        (placement.x + rest.x) / 2,
        rest.y + 0.36,
        (placement.z + rest.z) / 2
      );
      glass.current.position.set(rest.x, rest.y, rest.z).lerp(scratch, lift);
      glass.current.rotation.set(0, 0, lift * 0.28);
    }
  });

  if (!placement || !rest) return null;
  return (
    <>
      <group ref={rig} name="hands">
        <group ref={left}>
          <group rotation={[0.34, -0.3, 0]}>
            <Arm side={-1} cosmetics={cosmetics} />
          </group>
        </group>
        <group ref={right}>
          <group rotation={[0.34, 0.3, 0]}>
            <Arm side={1} cosmetics={cosmetics} />
          </group>
        </group>
      </group>
      {drink && (
        <group ref={glass} name="hands:drink" position={[rest.x, rest.y, rest.z]}>
          <mesh geometry={UNIT_CYLINDER} material={MAT.brass} position={[0, 0.003, 0]} scale={[0.052, 0.005, 0.052]} />
          <DrinkGlass drink={drink} />
        </group>
      )}
    </>
  );
}
