'use client';

/** Small reusable 3D pieces: cards, chips, name plates, figures, light cones. */
import type { CardView, EquippedCosmetics } from '@velvet-noir/shared-events';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { Ref, RefObject, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { noirAudio, stereoPanTo } from '../audio/noirAudio';
import { curlCorner } from './cardCurl';
import { cardSlabGeometry } from './cardMesh';
import { CHIP_COLOR } from './chipAnimation';
import { bubbleTexture, CardBackSkin, cardTexture, LabelLine, labelTextureCached } from './textures';

export const GOLD = '#d4af37';
export const CRIMSON = '#e62e25';

export const CARD_W = 0.17;
export const CARD_H = 0.245;

/**
 * Vertical lift keeping a tilted card's near edge on, not in, the felt: the tilt
 * drops that edge by sin(tilt) * CARD_H / 2, and a hair more keeps it off the cloth.
 * Scales with the card (it is applied inside the card's scaled group).
 */
export function cardTiltLiftY(tilt: number): number {
  return tilt !== 0 ? Math.sin(Math.abs(tilt)) * (CARD_H / 2) + 0.002 : 0;
}

const cardGeometry = cardSlabGeometry(CARD_W, CARD_H);

const cardMaterials = new Map<THREE.Texture, THREE.MeshStandardMaterial>();
/** Lit linen card stock that catches overhead banker lamps and casts/receives soft shadows. */
function cardMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  let m = cardMaterials.get(map);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      map,
      // Held below white and kept matte: under the table lamps a brighter, glossier
      // face clips and the pips wash out to blank cream.
      color: '#bdb8ae',
      roughness: 0.68,
      metalness: 0,
    });
    cardMaterials.set(map, m);
  }
  return m;
}

export type Vec3Tuple = [number, number, number];

/** Seconds a dealt card spends in the air. */
export const DEAL_SECONDS = 0.42;
const REVEAL_SECONDS = 0.38;

const DEAL_PAN_TMP = new THREE.Vector3();

/**
 * Flies a freshly mounted card from `from` (world space, usually the shoe) to its
 * rest place with a little spin, then flips a face-up card over as it lands.
 * Cards that mount without `from` simply appear in place.
 */
export function useDealIn(
  outer: RefObject<THREE.Group | null>,
  flipper: RefObject<THREE.Group | null>,
  position: Vec3Tuple,
  yaw: number,
  flip: boolean,
  from: Vec3Tuple | undefined,
  delay: number,
  pan?: number
) {
  // Latched at mount: the table only passes `from` on the render where the card is
  // dealt, and a later re-render must not strand the card mid-flight.
  const [origin] = useState(() => from);
  const deal = useRef({
    t: -delay,
    start: null as THREE.Vector3 | null,
    done: !origin,
    voiced: false,
  });
  useFrame((state, dt) => {
    const d = deal.current;
    const g = outer.current;
    if (d.done || !g || !g.parent || !origin) return;
    if (!d.start) d.start = g.parent.worldToLocal(new THREE.Vector3(...origin));
    d.t += Math.min(dt, 0.05);
    g.visible = d.t >= 0;
    if (d.t >= 0 && !d.voiced) {
      d.voiced = true;
      let audioPan = pan;
      if (audioPan === undefined && state?.camera) {
        g.getWorldPosition(DEAL_PAN_TMP);
        audioPan = stereoPanTo(
          state.camera.position.x,
          state.camera.position.z,
          state.camera.rotation.y,
          DEAL_PAN_TMP.x,
          DEAL_PAN_TMP.z
        );
      }
      noirAudio.play('card', audioPan);
    }
    const k = Math.min(1, Math.max(0, d.t / DEAL_SECONDS));
    const e = 1 - (1 - k) ** 3;
    g.position.set(
      d.start.x + (position[0] - d.start.x) * e,
      d.start.y + (position[1] - d.start.y) * e + Math.sin(Math.PI * k) * 0.09,
      d.start.z + (position[2] - d.start.z) * e
    );
    g.rotation.y = yaw + (1 - e) * 2.6;
    const turn = Math.min(1, Math.max(0, (k - 0.35) / 0.65));
    if (flipper.current) flipper.current.rotation.z = flip ? Math.PI * (1 - turn * turn * (3 - 2 * turn)) : 0;
    if (k >= 1) {
      d.done = true;
      g.visible = true;
      g.position.set(...position);
      g.rotation.y = yaw;
      if (flipper.current) flipper.current.rotation.z = 0;
    }
  });
}

/** Plays a tactile lift-and-180-flip whenever a mounted card turns face-up. */
function useRevealFlip(
  flipper: RefObject<THREE.Group | null>,
  lift: RefObject<THREE.Group | null>,
  outer: RefObject<THREE.Group | null>,
  faceUp: boolean,
  pan?: number
) {
  const camera = useThree((s) => s.camera);
  const prev = useRef(faceUp);
  const anim = useRef(REVEAL_SECONDS);
  useEffect(() => {
    if (!prev.current && faceUp) {
      anim.current = 0;
      let audioPan = pan;
      if (audioPan === undefined && camera && outer.current) {
        outer.current.getWorldPosition(DEAL_PAN_TMP);
        audioPan = stereoPanTo(
          camera.position.x,
          camera.position.z,
          camera.rotation.y,
          DEAL_PAN_TMP.x,
          DEAL_PAN_TMP.z
        );
      }
      noirAudio.play('cardFlip', audioPan);
    }
    prev.current = faceUp;
  }, [faceUp, pan, camera, outer]);
  useFrame((_, dt) => {
    if (anim.current >= REVEAL_SECONDS) return;
    anim.current = Math.min(REVEAL_SECONDS, anim.current + Math.min(dt, 0.05));
    const k = anim.current / REVEAL_SECONDS;
    const smooth = k * k * (3 - 2 * k);
    if (flipper.current) {
      flipper.current.rotation.z = Math.PI * (1 - smooth);
      flipper.current.rotation.x = Math.sin(Math.PI * k) * 0.14;
    }
    if (lift.current) {
      lift.current.position.y = Math.sin(Math.PI * k) * 0.055;
    }
    if (k >= 1) {
      if (flipper.current) {
        flipper.current.rotation.z = 0;
        flipper.current.rotation.x = 0;
      }
      if (lift.current) lift.current.position.y = 0;
    }
  });
}

/** A card lying flat on the felt; `tilt` lifts its far edge toward the viewer. */
export function Card3D({
  card,
  position,
  yaw = 0,
  tilt = 0,
  scale = 1,
  skin,
  dealFrom,
  dealDelay = 0,
  pan,
}: {
  card: CardView;
  position: Vec3Tuple;
  yaw?: number;
  tilt?: number;
  scale?: number;
  /** Design of the back; faces are the same in every deck. */
  skin?: CardBackSkin;
  /** World point the card is dealt from when it first appears. */
  dealFrom?: Vec3Tuple;
  dealDelay?: number;
  pan?: number;
}) {
  const outer = useRef<THREE.Group>(null);
  const lift = useRef<THREE.Group>(null);
  const flipper = useRef<THREE.Group>(null);
  useDealIn(outer, flipper, position, yaw, card.faceUp, dealFrom, dealDelay, pan);
  useRevealFlip(flipper, lift, outer, card.faceUp, pan);
  return (
    <group
      ref={outer}
      position={position}
      rotation={[0, yaw, 0]}
      scale={scale}
      visible={!dealFrom || dealDelay <= 0}
      userData={{ cardRest: position }}
    >
      <group ref={lift}>
        <group position={[0, cardTiltLiftY(tilt), 0]} rotation={[tilt, 0, 0]}>
          <group ref={flipper}>
            {/* Face (and paper edge) up, the back underneath. */}
            <mesh
              geometry={cardGeometry}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0.003, 0]}
              castShadow
              receiveShadow
              material={[cardMaterial(cardTexture(card, skin)), cardMaterial(cardTexture({ ...card, faceUp: false }, skin))]}
            />
          </group>
        </group>
      </group>
    </group>
  );
}

/**
 * One of my own cards: hovering lifts it and curls the near corner, and a click
 * on a face-down card asks to peek.
 */
export function PeekCard({
  card,
  position,
  tilt = 0,
  scale = 1,
  skin,
  onPeek,
  dealFrom,
  dealDelay = 0,
  pan,
}: {
  card: CardView;
  position: Vec3Tuple;
  tilt?: number;
  scale?: number;
  skin?: CardBackSkin;
  onPeek?: () => void;
  dealFrom?: Vec3Tuple;
  dealDelay?: number;
  pan?: number;
}) {
  const outer = useRef<THREE.Group>(null);
  const flipper = useRef<THREE.Group>(null);
  useDealIn(outer, flipper, position, 0, false, dealFrom, dealDelay, pan);
  const lift = useRef<THREE.Group>(null);
  useRevealFlip(flipper, lift, outer, card.faceUp, pan);
  const hovered = useRef(false);
  const amount = useRef(0);
  const { geometry, flat } = useMemo(() => {
    const g = cardSlabGeometry(CARD_W, CARD_H, { segX: 8, segY: 12 });
    return { geometry: g, flat: Float32Array.from(g.getAttribute('position').array) };
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      if (hovered.current && typeof document !== 'undefined' && document.body) {
        document.body.style.cursor = '';
      }
    },
    [geometry]
  );

  useFrame((_, dt) => {
    // A blind card sits with its corner just turned, inviting the peek.
    const rest = !card.faceUp && onPeek ? 0.18 : 0;
    const goal = hovered.current ? (card.faceUp ? 0.25 : 1) : rest;
    if (Math.abs(goal - amount.current) < 0.002) return;
    amount.current += (goal - amount.current) * (1 - Math.exp(-12 * dt));
    const attribute = geometry.getAttribute('position') as THREE.BufferAttribute;
    curlCorner(flat, attribute.array as Float32Array, CARD_W, CARD_H, amount.current);
    attribute.needsUpdate = true;
    geometry.computeBoundingSphere();
    if (lift.current) lift.current.position.y = Math.max(0, amount.current - rest) * 0.045;
  });

  const point = (over: boolean) => {
    hovered.current = over;
    if (typeof document !== 'undefined' && document.body) {
      document.body.style.cursor = over && onPeek ? 'pointer' : '';
    }
  };

  return (
    <group
      ref={outer}
      position={position}
      scale={scale}
      visible={!dealFrom || dealDelay <= 0}
      userData={{ cardRest: position }}
    >
      <group ref={lift}>
        <group position={[0, cardTiltLiftY(tilt), 0]} rotation={[tilt, 0, 0]}>
          <group ref={flipper}>
            <mesh
              geometry={geometry}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0.003, 0]}
              castShadow
              receiveShadow
              material={[cardMaterial(cardTexture(card, skin)), cardMaterial(cardTexture({ ...card, faceUp: false }, skin))]}
              onPointerOver={(e: ThreeEvent<PointerEvent>) => {
                e.stopPropagation();
                point(true);
              }}
              onPointerOut={() => point(false)}
              onClick={(e: ThreeEvent<MouseEvent>) => {
                e.stopPropagation();
                onPeek?.();
              }}
            />
          </group>
        </group>
      </group>
    </group>
  );
}

/** Speech above a head. Mount with the message id as `key`; it fades itself out. */
export function SpeechBubble({
  text,
  position,
  width = 0.9,
  seconds = 5,
}: {
  text: string;
  position: [number, number, number];
  width?: number;
  seconds?: number;
}) {
  const bubble = useMemo(() => bubbleTexture(text), [text]);
  useEffect(() => () => bubble.texture.dispose(), [bubble]);
  const material = useRef<THREE.SpriteMaterial>(null);
  const age = useRef(0);
  useFrame((_, dt) => {
    age.current += dt;
    if (!material.current) return;
    const fadeIn = Math.min(1, age.current / 0.18);
    const fadeOut = Math.min(1, Math.max(0, (seconds - age.current) / 0.8));
    material.current.opacity = fadeIn * fadeOut;
  });
  const height = width / bubble.aspect;
  return (
    <sprite position={[position[0], position[1] + height / 2, position[2]]} scale={[width, height, 1]}>
      <spriteMaterial
        ref={material}
        map={bubble.texture}
        transparent
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
      />
    </sprite>
  );
}

/** Chip size: a casino chip's proportions, a touch larger than life to read from a chair. */
export const CHIP_RADIUS = 0.042;
export const CHIP_THICKNESS = 0.0085;
/** Rise per chip in a stack. */
export const CHIP_STEP = 0.0092;

/**
 * A chip with a bevelled rim, six white edge spots running over onto both faces
 * and a pale inlay ring. The `spot` attribute (0..1) whitens the tint there.
 */
export const chipGeometry = (() => {
  const R = CHIP_RADIUS;
  const h = CHIP_THICKNESS / 2;
  const profile = [
    [0, -h],
    [R * 0.6, -h],
    [R * 0.66, -h],
    [R * 0.94, -h],
    [R, -h * 0.7],
    [R, h * 0.7],
    [R * 0.94, h],
    [R * 0.66, h],
    [R * 0.6, h],
    [0, h],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const lathe = new THREE.LatheGeometry(profile, 36);
  const g = lathe.toNonIndexed();
  lathe.dispose();
  g.deleteAttribute('uv');
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const spot = new Float32Array(pos.count);
  for (let t = 0; t < pos.count; t += 3) {
    let x = 0;
    let z = 0;
    let r = 0;
    for (let k = 0; k < 3; k++) {
      x += pos.getX(t + k) / 3;
      z += pos.getZ(t + k) / 3;
    }
    r = Math.hypot(x, z);
    const sector = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 12) % 2;
    const v = r > R * 0.8 ? sector : r > R * 0.6 && r < R * 0.66 ? 0.55 : 0;
    spot.fill(v, t, t + 3);
  }
  g.setAttribute('spot', new THREE.BufferAttribute(spot, 1));
  g.computeVertexNormals();
  return g;
})();

/** Whitens a chip's spots and inlay over its colour (instance tint or material). */
export function withChipSpots<M extends THREE.Material>(material: M, key: string): M {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float spot;\nvarying float vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = spot;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSpot;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.89, 0.82), vSpot);');
  };
  const base = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${base()}|chip-spots-${key}`;
  return material;
}

const chipMaterials = new Map<number, THREE.MeshStandardMaterial>();

export function chipMaterial(value: number): THREE.MeshStandardMaterial {
  let material = chipMaterials.get(value);
  if (!material) {
    material = withChipSpots(
      new THREE.MeshStandardMaterial({
        color: CHIP_COLOR[value] ?? GOLD,
        emissive: CHIP_COLOR[value] ?? GOLD,
        emissiveIntensity: 0.18,
        roughness: 0.35,
        metalness: 0.35,
      }),
      'flight'
    );
    chipMaterials.set(value, material);
  }
  return material;
}

/** Camera-facing name plate rendered from a cached canvas, with no font downloads. */
export function Plate({
  lines,
  position,
  width = 0.8,
  border,
  visible = true,
}: {
  lines: readonly LabelLine[];
  position: [number, number, number];
  width?: number;
  border?: string;
  /** Hidden while the game's own panel is open and already says the same thing. */
  visible?: boolean;
}) {
  const key = JSON.stringify([lines, border]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const label = useMemo(() => labelTextureCached(lines, { border }), [key]);
  return (
    <sprite position={position} scale={[width, width / label.aspect, 1]} visible={visible}>
      <spriteMaterial map={label.texture} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

export { FIGURE_DIMS, NoirFigure, resolveLook } from './NoirFigure';
export type { ArmJoints, FigureAnimator, FigureReaction, FigureRig, LegJoints } from './NoirFigure';

const coneVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const coneFragment = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float fade = pow(vUv.y, 1.6) * smoothstep(0.0, 0.25, vUv.y);
    gl_FragColor = vec4(uColor, uOpacity * fade);
  }
`;

/** A soft additive shaft of light from `from` spreading out toward `to`. */
export function LightShaft({
  from,
  to,
  radius,
  color,
  opacity,
  materialRef,
}: {
  from: [number, number, number];
  to: [number, number, number];
  /** Radius where the shaft meets `to`. */
  radius: number;
  color: string;
  opacity: number;
  /** Lets a caller animate the shaft's strength. */
  materialRef?: Ref<THREE.ShaderMaterial>;
}) {
  const uniforms = useMemo(
    () => ({ uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  uniforms.uColor.value.set(color);
  uniforms.uOpacity.value = opacity;

  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const dir = a.clone().sub(b);
  const length = dir.length();
  const middle = a.add(b).multiplyScalar(0.5);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize()
  );

  return (
    <mesh position={middle} quaternion={quaternion}>
      <coneGeometry args={[radius, length, 32, 1, true]} />
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={coneVertex}
        fragmentShader={coneFragment}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/** A spotlight with a visible shaft beneath it. */
export function Spot({
  position,
  target,
  color,
  intensity,
  angle = 0.55,
  radius,
  shadows = false,
  coneOpacity = 0.11,
  coneFrom,
}: {
  position: [number, number, number];
  target: [number, number, number];
  color: string;
  intensity: number;
  angle?: number;
  radius: number;
  shadows?: boolean;
  coneOpacity?: number;
  /** Where the shaft appears to start, when a lamp hangs below the real light. */
  coneFrom?: [number, number, number];
}) {
  const aim = useMemo(() => new THREE.Object3D(), []);
  return (
    <group>
      <primitive object={aim} position={target} />
      <spotLight
        position={position}
        target={aim}
        color={color}
        intensity={intensity}
        angle={angle}
        penumbra={0.75}
        decay={1.7}
        distance={14}
        castShadow={shadows}
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.0004}
      />
      <LightShaft from={coneFrom ?? position} to={target} radius={radius} color={color} opacity={coneOpacity} />
    </group>
  );
}
