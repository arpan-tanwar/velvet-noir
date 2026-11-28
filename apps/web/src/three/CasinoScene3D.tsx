'use client';

/** The Midnight Onyx & Gold hall: one WebGL canvas driven entirely by the casino store. */
import { Environment, Lightformer } from '@react-three/drei';
import type { TableSummary } from '@velvet-noir/shared-events';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PREVIEW_TABLES } from '../canvas/floorLayout';
import { QualityPreset, uiStore, useUiStore } from '../store/uiStore';
import { useCasinoStore } from '../store/useCasinoStore';
import { Architecture } from './Architecture';
import { Ceiling } from './Ceiling';
import { preloadCasinoAssets } from './assetLoader';
import { ChipAnimator3D } from './ChipAnimator3D';
import { FirstPersonControls3D } from './FirstPersonControls3D';
import { FirstPersonHands3D } from './FirstPersonHands3D';
import { LeaderboardKiosk } from './LeaderboardKiosk';
import { RouletteZone } from './RouletteZone';
import { FloorAvatars } from './FloorAvatars';
import { InstancedModel, Vec3 } from './instancing';
import { JazzStage } from './JazzStage';
import { Lounge } from './Lounge';
import { GOLD } from './primitives';
import { RoomMood, roomMood } from './roomMood';
import { SlotRow } from './SlotRow';
import { TableZone } from './TableZone';
import { VelvetBar } from './VelvetBar';
import {
  BAR,
  BAR_STOOL_Z,
  BISTRO_STOOLS,
  buildObstacles,
  buildTargets,
  InteractionTarget,
  layoutSlots,
  layoutTables,
  TablePlacement,
} from './world/layout';

preloadCasinoAssets();

/** What stands in the hall before the house has sent its table list. */
const HALL_PREVIEW: readonly TableSummary[] = [
  ...PREVIEW_TABLES,
  {
    tableId: 'preview-rl',
    label: 'European Roulette',
    gameType: 'roulette',
    phase: 'IDLE',
    pot: 0,
    occupiedSeats: 0,
    maxSeats: 8,
    minBet: 10,
    maxBet: 5000,
    gridX: 5,
    gridY: 11,
  },
];

/** Every stool in the hall in one set of draw calls; my own chair is left out. */
export function Stools({ tables }: { tables: readonly TablePlacement[] }) {
  const mine = useCasinoStore((s) =>
    s.table?.mode === 'seated' ? `${s.table.tableId}:${s.table.seatIndex}` : null
  );
  const positions = useMemo<Vec3[]>(
    () => [
      ...tables.flatMap((table) =>
        table.seats
          .filter((spot) => `${table.tableId}:${spot.seatIndex}` !== mine)
          .map((spot): Vec3 => [spot.x, 0, spot.z])
      ),
      ...BAR_STOOL_Z.map((z): Vec3 => [BAR.x - 0.95, 0, BAR.z + z]),
      ...BISTRO_STOOLS.map((spot): Vec3 => [spot.x, 0, spot.z]),
    ],
    [tables, mine]
  );
  return <InstancedModel assetId="casino-stool" positions={positions} />;
}

/** Gold ring on the floor around whatever the player is aiming at. */
function HoverRing({ targets }: { targets: readonly InteractionTarget[] }) {
  const hovered = useUiStore((s) => s.hovered?.id);
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const material = mesh.current?.material as THREE.MeshBasicMaterial | undefined;
    if (material) material.opacity = 0.6 + Math.sin(clock.elapsedTime * 4) * 0.25;
  });
  const target = targets.find((t) => t.id === hovered);
  if (!target) return null;
  return (
    <mesh
      ref={mesh}
      position={[target.x, 0.03, target.z]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[target.rx + 0.45, target.rz + 0.45, 1]}
    >
      <ringGeometry args={[0.94, 1, 72]} />
      <meshBasicMaterial color={GOLD} transparent toneMapped={false} />
    </mesh>
  );
}

/** Local light-box reflections for the metals and marble; nothing is downloaded. */
function Reflections({ mood }: { mood: RoomMood }) {
  return (
    <Environment key={mood.tier} resolution={128} frames={1}>
      <Lightformer intensity={1.6} color={mood.spot} position={[0, 6, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 3, 1]} />
      <Lightformer intensity={1.2} color={mood.neon} position={[-9, 2, -4]} rotation={[0, Math.PI / 2, 0]} scale={[10, 0.6, 1]} />
      <Lightformer intensity={1.2} color={mood.accent} position={[9, 3, 2]} rotation={[0, -Math.PI / 2, 0]} scale={[10, 1.2, 1]} />
      <Lightformer intensity={0.8} color="#6e7bb0" position={[0, 3, 10]} rotation={[0, Math.PI, 0]} scale={[8, 1, 1]} />
      <Lightformer intensity={0.9} color={mood.accent} position={[0, 2, -10]} scale={[14, 2.5, 1]} />
    </Environment>
  );
}

function World({ insetBottom }: { insetBottom: number }) {
  const lobbyTables = useCasinoStore((s) => s.lobby?.tables);
  const roomTier = useCasinoStore((s) => s.roomTier);
  const mood = roomMood(roomTier);
  // The chair I am in, or walking to, is turned toward the front of its table.
  const heroTable = useCasinoStore((s) =>
    s.table?.mode === 'seated' ? s.table.tableId : (s.pendingSit?.tableId ?? null)
  );
  const heroSeat = useCasinoStore((s) =>
    s.table?.mode === 'seated' ? s.table.seatIndex : (s.pendingSit?.seatIndex ?? null)
  );
  const summaries = lobbyTables ?? HALL_PREVIEW;
  // Geometry depends only on which tables exist, not on pots or phases.
  const layoutKey = summaries.map((t) => `${t.tableId}:${t.gameType}:${t.maxSeats}`).join('|');
  const layout = useMemo(() => {
    const tables = layoutTables(
      summaries,
      heroTable !== null && heroSeat !== null
        ? { tableId: heroTable, seatIndex: heroSeat }
        : null
    );
    const slots = layoutSlots(summaries);
    return {
      tables,
      slots,
      targets: buildTargets(tables, slots),
      obstacles: buildObstacles(tables, slots),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey, heroTable, heroSeat]);

  return (
    <>
      <color attach="background" args={[mood.background]} />
      <fog attach="fog" args={[mood.background, mood.fogNear, mood.fogFar]} />
      <ambientLight color={mood.ambient} intensity={mood.ambientIntensity} />
      <hemisphereLight args={[mood.ambient, '#1a1216', 0.9]} />
      <directionalLight position={[6, 9, 8]} color={mood.spot} intensity={0.55} />
      <Reflections mood={mood} />
      <Suspense fallback={null}>
        <Architecture mood={mood} />
        <Ceiling mood={mood} />
        <Lounge mood={mood} />
        <Stools tables={layout.tables} />
        {layout.tables.map((placement) => {
          const summary = summaries.find((t) => t.tableId === placement.tableId);
          if (!summary) return null;
          const Zone = placement.gameType === 'roulette' ? RouletteZone : TableZone;
          return <Zone key={placement.tableId} placement={placement} summary={summary} mood={mood} />;
        })}
        <LeaderboardKiosk mood={mood} />
        <SlotRow slots={layout.slots} mood={mood} />
        <VelvetBar mood={mood} />
        <JazzStage mood={mood} />
        <FloorAvatars obstacles={layout.obstacles} />
      </Suspense>
      <ChipAnimator3D tables={layout.tables} />
      <HoverRing targets={layout.targets} />
      <FirstPersonControls3D {...layout} insetBottom={insetBottom} />
      {/* After the controls, so the hands follow this frame's camera. */}
      <FirstPersonHands3D tables={layout.tables} insetBottom={insetBottom} />
    </>
  );
}

/** Device pixel ratio range per preset; `low` also drops the post-processing pass. */
export const QUALITY_DPR: Record<QualityPreset, [number, number]> = {
  low: [1, 1],
  balanced: [1, 1.5],
  ultra: [1, 2],
};

/**
 * Bloom only catches what is brighter than white (neon, bulbs, gilt speculars);
 * tone mapping moves into the composer, which switches the renderer's own off.
 */
export function PostEffects() {
  return (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur luminanceThreshold={1.08} intensity={0.42} />
      <Vignette darkness={0.42} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}

/** A dropped GPU context is survivable: say so, and let the browser restore it. */
function ContextGuard() {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const canvas = gl.domElement;
    const lost = (event: Event) => {
      // Without this the browser never offers the context back.
      event.preventDefault();
      uiStore.setState({ contextLost: true });
    };
    const restored = () => {
      uiStore.setState({ contextLost: false });
      invalidate();
    };
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      uiStore.setState({ contextLost: false });
    };
  }, [gl, invalidate]);
  return null;
}

export default function CasinoScene3D({ insetBottom = 0 }: { insetBottom?: number }) {
  const quality = useUiStore((s) => s.quality);
  const contextLost = useUiStore((s) => s.contextLost);
  return (
    <Canvas
      shadows="percentage"
      dpr={QUALITY_DPR[quality]}
      camera={{ fov: 62, near: 0.1, far: 80, position: [0, 2.7, 12.5] }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMappingExposure: 1.35 }}
      style={{ touchAction: 'none' }}
      aria-label="3D casino floor. Walk with W A S D or arrow keys, drag or click to look, press E to interact."
    >
      <World insetBottom={insetBottom} />
      <ContextGuard />
      {/* Rebuilt after a context loss: its buffers do not survive one. */}
      {quality !== 'low' && !contextLost && <PostEffects />}
    </Canvas>
  );
}
