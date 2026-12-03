'use client';

/** The European wheel: rotor, frets, turret, tumbling ball, printed felt and marquee. */
import type { TableSummary } from '@velvet-noir/shared-events';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { noirAudio } from '../audio/noirAudio';
import { GAME_LABEL } from '../canvas/floorLayout';
import { pocketAngle, POCKET_ARC, WHEEL_ORDER } from '../lib/roulette';
import type { RouletteHistory } from '../store/types';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { useCasinoModel } from './assetLoader';
import { chipBreakdown } from './chipAnimation';
import { Instances, Placement } from './instancing';
import { gold, MAT, standard, UNIT_BOX, UNIT_CYLINDER, UNIT_PLANE, UNIT_SPHERE } from './materials';
import { GOLD, NoirFigure, Plate, SpeechBubble, Spot } from './primitives';
import { RoomMood } from './roomMood';
import { BallDrop, ballState, betSpot, ORBIT_SPEED, planBallDrop, TRACK_RADIUS } from './rouletteMotion';
import { ChipPile, TableChips } from './TableProps';
import { feltNormalTexture, marqueeBoardTexture, rouletteFeltTexture, wheelTexture } from './textures';
import { ROULETTE_WHEEL, TablePlacement } from './world/layout';

const R = ROULETTE_WHEEL.radius;
const IDLE_SPIN = 0.35;
const LIVE_SPIN = 2.2;

const WHEEL_DISC = new THREE.CircleGeometry(1, 74);
const BOWL_RIM = new THREE.TorusGeometry(1, 0.035, 8, 64);
const TURRET_CONE = new THREE.ConeGeometry(1, 1, 24);
const BALL_RADIUS = 0.017;

/** Brass dividers between the pockets, in the rotor's frame. */
export const FRETS: Placement[] = WHEEL_ORDER.map((_, i) => {
  const a = (i + 0.5) * POCKET_ARC;
  const r = R * 0.69;
  return {
    position: [Math.sin(a) * r, 0.016, -Math.cos(a) * r],
    rotation: [0, -a, 0],
    scale: [0.005, 0.022, R * 0.19],
  };
});

function Wheel({ tableId }: { tableId: string }) {
  const rotor = useRef<THREE.Group>(null);
  const ball = useRef<THREE.Mesh>(null);
  const face = useMemo(
    () => new THREE.MeshStandardMaterial({ map: wheelTexture(), roughness: 0.35, metalness: 0.35 }),
    []
  );
  useEffect(() => () => face.dispose(), [face]);

  const motion = useRef({
    angle: 0,
    radius: TRACK_RADIUS,
    roundId: null as string | null,
    drop: null as BallDrop | null,
    elapsed: 0,
    clicked: 0,
    resting: false,
  });

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const m = motion.current;
    const { roulette, rouletteHistory, table } = casinoStore.getState();
    const result = roulette.result?.tableId === tableId ? roulette.result : null;
    // The spin in flight belongs to the wheel I am playing; other wheels idle.
    const spinning = roulette.spinning && table?.mode === 'roulette' && table.tableId === tableId;
    const live = spinning || (result !== null && !roulette.revealed);
    if (rotor.current) rotor.current.rotation.y -= (live ? LIVE_SPIN : IDLE_SPIN) * dt;

    let height = 0;
    if (spinning) {
      // Awaiting the house: the ball runs the outer track against the rotor.
      m.drop = null;
      m.roundId = null;
      m.resting = false;
      m.angle -= ORBIT_SPEED * dt;
      m.radius = TRACK_RADIUS;
      height = 0.09;
    } else if (result && m.roundId !== result.roundId) {
      m.roundId = result.roundId;
      m.drop = planBallDrop(m.angle, result.winningNumber);
      m.elapsed = 0;
      m.clicked = 0;
      m.resting = false;
    }

    if (m.drop && !m.resting) {
      m.elapsed += dt;
      const s = ballState(m.drop, m.elapsed);
      m.angle = s.angle;
      m.radius = s.radius;
      height = s.height;
      // A click each time the ball strikes a fret on the way down.
      const strikes = Math.floor(Math.max(0, m.elapsed - m.drop.duration * 0.62) * 9);
      if (strikes > m.clicked && !s.settled) {
        m.clicked = strikes;
        noirAudio.play('wheel');
      }
      if (s.settled) {
        m.resting = true;
        if (m.roundId) casinoStore.getState().revealRoulette(m.roundId);
      }
    } else if (!spinning) {
      const last = result?.winningNumber ?? rouletteHistory[tableId]?.[0]?.number ?? 0;
      m.angle = pocketAngle(last);
      m.radius = 0.68;
    }

    if (ball.current) {
      const r = R * m.radius;
      ball.current.position.set(
        Math.sin(m.angle) * r,
        0.012 + BALL_RADIUS + height * R,
        -Math.cos(m.angle) * r
      );
    }
  });

  const trim = gold();
  return (
    <group>
      <mesh geometry={BOWL_RIM} material={trim} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} scale={R * 1.06} />
      <group ref={rotor} name="roulette:rotor">
        <mesh
          geometry={WHEEL_DISC}
          material={face}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.006, 0]}
          scale={R}
        />
        <Instances geometry={UNIT_BOX} material={trim} items={FRETS} />
        <mesh geometry={BOWL_RIM} material={trim} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.016, 0]} scale={R * 0.58} />
        {/* The cone turret and its four-armed handle. */}
        <mesh geometry={TURRET_CONE} material={MAT.brass} position={[0, 0.05, 0]} scale={[R * 0.46, 0.09, R * 0.46]} />
        <mesh geometry={UNIT_CYLINDER} material={trim} position={[0, 0.13, 0]} scale={[0.022, 0.09, 0.022]} />
        {[0, Math.PI / 2].map((a) => (
          <mesh key={a} geometry={UNIT_BOX} material={trim} position={[0, 0.165, 0]} rotation={[0, a, 0]} scale={[0.24, 0.016, 0.016]} />
        ))}
        {[[0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]].map(([x, z]) => (
          <mesh key={`${x}:${z}`} geometry={UNIT_SPHERE} material={trim} position={[x, 0.165, z]} scale={0.018} />
        ))}
        <mesh ref={ball} name="roulette:ball" geometry={UNIT_SPHERE} material={MAT.ivory} scale={BALL_RADIUS} castShadow />
      </group>
    </group>
  );
}

/** Centre and size of the printed betting layout, relative to the table centre. */
const LAYOUT = { dx: 0.57, width: 1.82, depth: 0.775 } as const;

function Layout({ table }: { table: TablePlacement }) {
  const material = useMemo(() => {
    const map = rouletteFeltTexture();
    return new THREE.MeshStandardMaterial({
      map,
      emissive: '#6a5c30',
      emissiveMap: map,
      transparent: true,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  }, []);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh
      geometry={UNIT_PLANE}
      material={material}
      position={[table.x + LAYOUT.dx, table.feltY + 0.002, table.z]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[LAYOUT.width, LAYOUT.depth, 1]}
      receiveShadow
    />
  );
}

function Marquee({ history, position }: { history: RouletteHistory; position: [number, number, number] }) {
  const key = history.map((h) => h.number).join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const map = useMemo(() => marqueeBoardTexture(history), [key]);
  useEffect(() => () => map.dispose(), [map]);
  const frame = gold();
  return (
    <group position={position}>
      <mesh geometry={UNIT_BOX} material={frame} scale={[1.56, 0.52, 0.04]} />
      <mesh position={[0, 0, 0.023]}>
        <planeGeometry args={[1.5, 0.47]} />
        {/* Pushed past 1.0 so the bright digits bloom. */}
        <meshBasicMaterial map={map} color={[1.3, 1.3, 1.3]} toneMapped={false} />
      </mesh>
      {[-0.66, 0.66].map((x) => (
        <mesh key={x} geometry={UNIT_CYLINDER} material={frame} position={[x, -(position[1] + 0.26) / 2, -0.01]} scale={[0.022, position[1] - 0.26, 0.022]} />
      ))}
    </group>
  );
}

const NO_HISTORY: RouletteHistory = [];

export function RouletteZone({
  placement,
  summary,
  mood,
}: {
  placement: TablePlacement;
  summary: TableSummary;
  mood: RoomMood;
}) {
  const { tableId, x, z, feltY } = placement;
  const model = useCasinoModel('roulette-table');
  const active = useCasinoStore((s) => s.table?.tableId === tableId);
  const history = useCasinoStore((s) => s.rouletteHistory[tableId] ?? NO_HISTORY);
  const bets = useCasinoStore((s) => s.snapshots[tableId]?.rouletteBets);
  const revealed = useCasinoStore((s) =>
    s.roulette.revealed && s.roulette.result?.tableId === tableId ? s.roulette.result : null
  );
  const dealerBubble = useCasinoStore((s) => s.bubbles[`dealer:${tableId}`]);

  const felt = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        roughness: 0.9,
        metalness: 0.02,
        normalMap: feltNormalTexture(),
        normalScale: new THREE.Vector2(0.35, 0.35),
      }),
    []
  );
  const trim = gold(mood.accent);
  useEffect(() => {
    felt.color.set(mood.felt);
  }, [felt, mood.felt]);
  useEffect(() => {
    model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      // The static turret gives way to the rotating one.
      if (node.name === 'WheelGoldTurret') node.visible = false;
      else if (/Felt/.test(node.name)) node.material = felt;
      else if (/Gold/.test(node.name)) node.material = trim;
      else if (node.name === 'WheelBowlRim') {
        node.material = standard({ color: '#3a1d0e', roughness: 0.3, metalness: 0.3 });
      }
    });
    return () => felt.dispose();
  }, [model, felt, trim]);

  const settledBets = revealed ? [] : (bets ?? []);
  const piles: ChipPile[] = settledBets.slice(0, 40).map((bet, i) => {
    const { u, v } = betSpot(bet.betType, bet.numbers);
    return {
      // Neighbouring bettors fan out a little instead of stacking inside each other.
      x: x + LAYOUT.dx + (u - 0.5) * LAYOUT.width + ((i % 3) - 1) * 0.012,
      y: feltY,
      z: z + (v - 0.5) * LAYOUT.depth + ((i % 2) - 0.5) * 0.012,
      chips: chipBreakdown(bet.amount, 5),
    };
  });

  return (
    <group name="roulette">
      <group position={[x, 0, z]}>
        <primitive object={model} />
      </group>
      <group position={[x + ROULETTE_WHEEL.dx, ROULETTE_WHEEL.y, z]}>
        <Wheel tableId={tableId} />
      </group>
      <Layout table={placement} />
      <TableChips piles={piles} />
      <Marquee history={history} position={[x - 0.25, 1.48, z - placement.rz - 0.22]} />
      <Spot
        position={[x, 4.9, z + 0.2]}
        target={[x, feltY, z]}
        color={mood.spot}
        intensity={active ? 34 : 46}
        angle={0.6}
        radius={placement.rx * 1.05}
        coneOpacity={active ? 0.03 : 0.075}
      />
      <group position={[placement.dealer.x, 0, placement.dealer.z]} rotation={[0, Math.PI, 0]}>
        <NoirFigure preset="dealer" seed={tableId} />
      </group>
      {dealerBubble && (
        <SpeechBubble
          key={dealerBubble.id}
          text={dealerBubble.text}
          position={[placement.dealer.x, 2.1, placement.dealer.z]}
          width={0.7}
        />
      )}
      {revealed && (
        <Plate
          lines={[
            {
              text: `${revealed.winningNumber} ${revealed.winningColor}`,
              color: revealed.winningColor === 'RED' ? '#ff6a5e' : GOLD,
              size: 40,
              serif: true,
            },
          ]}
          position={[x + ROULETTE_WHEEL.dx, 1.5, z]}
          width={0.5}
        />
      )}
      {!active && (
        <Plate
          lines={[
            { text: placement.label, color: GOLD, size: 36, serif: true },
            { text: GAME_LABEL[summary.gameType], color: '#b9b4ab', size: 22 },
          ]}
          position={[x, 2.45, z]}
          width={1.75}
        />
      )}
    </group>
  );
}
