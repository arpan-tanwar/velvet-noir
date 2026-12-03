'use client';

/** The Midnight Onyx & Gold hall: one WebGL canvas driven entirely by the casino store. */
import { Environment, Lightformer, useProgress } from '@react-three/drei';
import type { TableSummary } from '@velvet-noir/shared-events';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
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
import { HiLoZone } from './HiLoZone';
import { LeaderboardKiosk } from './LeaderboardKiosk';
import { RouletteZone } from './RouletteZone';
import { FloorAvatars } from './FloorAvatars';
import { InstancedModel, Vec3 } from './instancing';
import { JazzStage } from './JazzStage';
import { BaccaratZone } from './BaccaratZone';
import { DiceZone } from './DiceZone';
import { Lounge, LoungeSitters } from './Lounge';
import { WheelKiosk } from './WheelKiosk';
import { GOLD } from './primitives';
import { RoomMood, roomMood } from './roomMood';
import { SlotRow } from './SlotRow';
import { TableZone } from './TableZone';
import { VelvetBar } from './VelvetBar';
import {
  BACCARAT_STOOLS,
  buildObstacles,
  buildTargets,
  InteractionTarget,
  layoutSlots,
  layoutTables,
  LOUNGE_SEATS,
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

/**
 * Every stool in the hall in one set of draw calls, each turned so its backrest is
 * behind whoever sits on it; my own card-table chair is left out.
 */
export function Stools({ tables }: { tables: readonly TablePlacement[] }) {
  const mine = useCasinoStore((s) =>
    s.table?.mode === 'seated' ? `${s.table.tableId}:${s.table.seatIndex}` : null
  );
  const { positions, rotations } = useMemo(() => {
    const spots: Array<{ x: number; z: number; yaw: number }> = [
      ...tables.flatMap((table) =>
        table.seats.filter((spot) => `${table.tableId}:${spot.seatIndex}` !== mine)
      ),
      // Bar stools, bistro chairs and the show seats; booths have banquettes.
      ...LOUNGE_SEATS.filter((seat) => seat.kind !== 'booth'),
      ...BACCARAT_STOOLS,
    ];
    return {
      positions: spots.map((spot): Vec3 => [spot.x, 0, spot.z]),
      rotations: spots.map((spot) => spot.yaw),
    };
  }, [tables, mine]);
  return <InstancedModel assetId="casino-stool" positions={positions} rotationsY={rotations} />;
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

/**
 * Shadows from the table lamps barely change frame to frame: re-render the shadow
 * maps at a fixed, preset-dependent rate instead of on every frame.
 */
export const SHADOW_HZ: Record<QualityPreset, number> = { low: 4, balanced: 15, ultra: 30 };

function ShadowBudget({ quality }: { quality: QualityPreset }) {
  const gl = useThree((s) => s.gl);
  const since = useRef(0);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);
  useFrame((_, dt) => {
    since.current += dt;
    if (since.current >= 1 / SHADOW_HZ[quality]) {
      since.current = 0;
      gl.shadowMap.needsUpdate = true;
    }
  });
  return null;
}

/**
 * Read-only probe for the browser smoke test, installed only with `?smoke` in the
 * address: for each card in the room, how far it is from its resting place. It
 * says nothing about ranks, suits or owners.
 */
function SmokeProbe() {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('smoke')) return;
    const probe = window as unknown as { __velvetCards?: () => { off: number; visible: boolean }[] };
    probe.__velvetCards = () => {
      const cards: { off: number; visible: boolean }[] = [];
      scene.traverse((node) => {
        const rest = node.userData.cardRest as [number, number, number] | undefined;
        if (!rest) return;
        const { x, y, z } = node.position;
        cards.push({ off: Math.hypot(x - rest[0], y - rest[1], z - rest[2]), visible: node.visible });
      });
      return cards;
    };
    return () => {
      delete probe.__velvetCards;
    };
  }, [scene]);
  return null;
}

function World({ insetBottom, insetTop }: { insetBottom: number; insetTop: number }) {
  const lobbyTables = useCasinoStore((s) => s.lobby?.tables);
  const roomTier = useCasinoStore((s) => s.roomTier);
  const quality = useUiStore((s) => s.quality);
  const mood = roomMood(roomTier);
  const summaries = lobbyTables ?? HALL_PREVIEW;
  // Geometry depends only on which tables exist, not on pots or phases. Chairs stay
  // put when I sit: everyone sees every seat in the same place.
  const layoutKey = summaries.map((t) => `${t.tableId}:${t.gameType}:${t.maxSeats}`).join('|');
  const layout = useMemo(() => {
    const tables = layoutTables(summaries);
    const slots = layoutSlots(summaries);
    return {
      tables,
      slots,
      targets: buildTargets(tables, slots),
      obstacles: buildObstacles(tables, slots),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey]);

  return (
    <>
      <color attach="background" args={[mood.background]} />
      <fog attach="fog" args={[mood.background, mood.fogNear, mood.fogFar]} />
      {/* A low, warm fill: the lamps and neon do the real lighting. */}
      <ambientLight color={mood.ambient} intensity={mood.ambientIntensity} />
      <hemisphereLight args={[mood.ambient, '#0c0709', 0.38]} />
      <directionalLight position={[6, 9, 8]} color={mood.spot} intensity={0.32} />
      <Reflections mood={mood} />
      <ShadowBudget quality={quality} />
      <SmokeProbe />
      <Suspense fallback={null}>
        <Architecture mood={mood} />
        <Ceiling mood={mood} />
        <Lounge mood={mood} />
        <LoungeSitters />
        <Stools tables={layout.tables} />
        {layout.tables.map((placement) => {
          const summary = summaries.find((t) => t.tableId === placement.tableId);
          if (!summary) return null;
          const Zone = placement.gameType === 'roulette' ? RouletteZone : TableZone;
          return <Zone key={placement.tableId} placement={placement} summary={summary} mood={mood} />;
        })}
        <BaccaratZone mood={mood} />
        <DiceZone mood={mood} />
        <HiLoZone mood={mood} />
        <WheelKiosk mood={mood} />
        <LeaderboardKiosk mood={mood} />
        <SlotRow slots={layout.slots} mood={mood} />
        <VelvetBar mood={mood} />
        <JazzStage mood={mood} />
        <FloorAvatars obstacles={layout.obstacles} />
      </Suspense>
      <ChipAnimator3D tables={layout.tables} />
      <HoverRing targets={layout.targets} />
      <FirstPersonControls3D {...layout} insetBottom={insetBottom} insetTop={insetTop} />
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

/** Post-pass anti-aliasing keeps thin gold trims crisp without MSAA FBO blits that can black-screen on Metal/WebGL2. */
export const MSAA_SAMPLES: Record<QualityPreset, number> = { low: 0, balanced: 0, ultra: 0 };

/**
 * Bloom only catches what is brighter than white (neon, bulbs, gilt speculars);
 * tone mapping moves into the composer, which switches the renderer's own off.
 */
export function PostEffects({ quality = 'balanced' }: { quality?: QualityPreset }) {
  return (
    <EffectComposer multisampling={MSAA_SAMPLES[quality]}>
      <Bloom mipmapBlur luminanceThreshold={1.08} intensity={0.45} />
      <Vignette darkness={0.5} offset={0.32} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <SMAA />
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

/** Noir progress screen shown while 3D models & textures stream in, fading out once ready. */
function WorldLoader() {
  const { active, progress, loaded, total } = useProgress();
  const [hidden, setHidden] = useState(false);
  const doneOnce = useRef(false);
  useEffect(() => {
    if (doneOnce.current) return;
    if (!active && (loaded > 0 || total === 0)) {
      const id = setTimeout(() => {
        doneOnce.current = true;
        setHidden(true);
      }, 220);
      return () => clearTimeout(id);
    }
  }, [active, loaded, total]);
  if (hidden || doneOnce.current) return null;
  const pct = Math.min(100, Math.round(progress));
  return (
    <div
      className={`world-loader${!active ? ' world-loader--done' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={`Loading Velvet Noir casino floor ${pct}%`}
    >
      <div className="world-loader__card">
        <span className="eyebrow">Entering the Floor</span>
        <strong className="world-loader__title">VELVET NOIR</strong>
        <div className="world-loader__bar">
          <div className="world-loader__fill" style={{ width: `${pct}%` }} />
        </div>
        <span className="world-loader__pct">{pct}%</span>
      </div>
    </div>
  );
}

export default function CasinoScene3D({ insetBottom = 0, insetTop = 0 }: { insetBottom?: number; insetTop?: number }) {
  const quality = useUiStore((s) => s.quality);
  const contextLost = useUiStore((s) => s.contextLost);
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        shadows="percentage"
        dpr={QUALITY_DPR[quality]}
        camera={{ fov: 62, near: 0.1, far: 80, position: [0, 2.7, 12.5] }}
        gl={{ antialias: quality === 'low', powerPreference: 'high-performance', toneMappingExposure: 1.3 }}
        style={{ touchAction: 'none' }}
        aria-label="3D casino floor. Walk with W A S D or arrow keys, drag or click to look, press E to interact. Move to stand up from a lounge seat."
      >
        <World insetBottom={insetBottom} insetTop={insetTop} />
        <ContextGuard />
        {/* Rebuilt after a context loss: its buffers do not survive one. */}
        {quality !== 'low' && !contextLost && <PostEffects quality={quality} />}
      </Canvas>
      <WorldLoader />
    </div>
  );
}
