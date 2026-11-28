'use client';

/** Small reusable 3D pieces: cards, chips, name plates, figures, light cones. */
import type { CardView, EquippedCosmetics } from '@velvet-noir/shared-events';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { Ref, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { curlCorner } from './cardCurl';
import { CHIP_COLOR } from './chipAnimation';
import { bubbleTexture, CardBackSkin, cardTexture, LabelLine, labelTexture } from './textures';

export const GOLD = '#d4af37';
export const CRIMSON = '#e62e25';

export const CARD_W = 0.17;
export const CARD_H = 0.245;

const cardGeometry = new THREE.PlaneGeometry(CARD_W, CARD_H);

/** A card lying flat on the felt; `tilt` lifts its far edge toward the viewer. */
export function Card3D({
  card,
  position,
  yaw = 0,
  tilt = 0,
  scale = 1,
  skin,
}: {
  card: CardView;
  position: [number, number, number];
  yaw?: number;
  tilt?: number;
  scale?: number;
  /** Design of the back; faces are the same in every deck. */
  skin?: CardBackSkin;
}) {
  return (
    <group position={position} rotation={[0, yaw, 0]} scale={scale}>
      <group rotation={[tilt, 0, 0]}>
        <mesh geometry={cardGeometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]}>
          {/* Unlit, so ranks and suits keep their true colour under any lamp. */}
          <meshBasicMaterial
            map={cardTexture(card, skin)}
            color="#e4e0d8"
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>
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
}: {
  card: CardView;
  position: [number, number, number];
  tilt?: number;
  scale?: number;
  skin?: CardBackSkin;
  onPeek?: () => void;
}) {
  const lift = useRef<THREE.Group>(null);
  const hovered = useRef(false);
  const amount = useRef(0);
  const { geometry, flat } = useMemo(() => {
    const g = new THREE.PlaneGeometry(CARD_W, CARD_H, 10, 14);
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
    <group position={position} scale={scale}>
      <group ref={lift}>
        <group rotation={[tilt, 0, 0]}>
          <mesh
            geometry={geometry}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.003, 0]}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              point(true);
            }}
            onPointerOut={() => point(false)}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              onPeek?.();
            }}
          >
            <meshBasicMaterial
              map={cardTexture(card, skin)}
              color="#e4e0d8"
              toneMapped={false}
              side={THREE.DoubleSide}
            />
          </mesh>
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

export const chipGeometry = new THREE.CylinderGeometry(0.052, 0.052, 0.016, 20);
const chipMaterials = new Map<number, THREE.MeshStandardMaterial>();

export function chipMaterial(value: number): THREE.MeshStandardMaterial {
  let material = chipMaterials.get(value);
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      color: CHIP_COLOR[value] ?? GOLD,
      emissive: CHIP_COLOR[value] ?? GOLD,
      emissiveIntensity: 0.18,
      roughness: 0.35,
      metalness: 0.35,
    });
    chipMaterials.set(value, material);
  }
  return material;
}

/** Camera-facing name plate rendered from a canvas, with no font downloads. */
export function Plate({
  lines,
  position,
  width = 0.8,
  border,
}: {
  lines: readonly LabelLine[];
  position: [number, number, number];
  width?: number;
  border?: string;
}) {
  const key = JSON.stringify([lines, border]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const label = useMemo(() => labelTexture(lines, { border }), [key]);
  useEffect(() => () => label.texture.dispose(), [label]);
  return (
    <sprite position={position} scale={[width, width / label.aspect, 1]}>
      <spriteMaterial map={label.texture} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

const PRESET_SUITS: Record<string, { coat: string; hat: string }> = {
  inspector: { coat: '#3a3c46', hat: '#14151b' },
  widow: { coat: '#4a1020', hat: '#1b0b10' },
  broker: { coat: '#18283f', hat: '#c4a14a' },
  drifter: { coat: '#4a3a28', hat: '#2a2118' },
  regular: { coat: '#232127', hat: '#7c1713' },
};

const FIGURE = {
  leg: new THREE.CylinderGeometry(0.075, 0.06, 1, 8),
  torso: new THREE.CapsuleGeometry(0.2, 0.34, 4, 12),
  shoulders: new THREE.CapsuleGeometry(0.1, 0.3, 4, 10),
  arm: new THREE.CapsuleGeometry(0.052, 0.3, 3, 8),
  hand: new THREE.SphereGeometry(0.048, 8, 6),
  collar: new THREE.ConeGeometry(0.085, 0.14, 4),
  tie: new THREE.BoxGeometry(0.045, 0.24, 0.02),
  head: new THREE.SphereGeometry(0.135, 16, 12),
  brim: new THREE.CylinderGeometry(0.2, 0.2, 0.022, 20),
  crown: new THREE.CylinderGeometry(0.11, 0.13, 0.13, 20),
  band: new THREE.CylinderGeometry(0.134, 0.134, 0.028, 20),
  lapel: new THREE.BoxGeometry(0.032, 0.26, 0.014),
  cuff: new THREE.CylinderGeometry(0.058, 0.058, 0.045, 10),
  watch: new THREE.CylinderGeometry(0.064, 0.064, 0.028, 12),
  gem: new THREE.OctahedronGeometry(0.018, 0),
};

const figureMaterials = new Map<string, THREE.MeshStandardMaterial>();

/** Guests share one material per colour, solid or faded. */
function figureMaterial(color: string, dimmed: boolean, metalness = 0.2): THREE.MeshStandardMaterial {
  const key = `${color}:${dimmed}:${metalness}`;
  let material = figureMaterials.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      color,
      metalness,
      roughness: 0.6,
      transparent: dimmed,
      opacity: dimmed ? 0.35 : 1,
    });
    figureMaterials.set(key, material);
  }
  return material;
}

/**
 * Stylised Noir figure, about 1.75 tall, facing its local -z.
 * Seated figures drop their legs and sit on stool height.
 */
export function NoirFigure({
  preset,
  bot = false,
  seated = false,
  dimmed = false,
  phase = 0,
  cosmetics,
}: {
  preset: string;
  bot?: boolean;
  seated?: boolean;
  dimmed?: boolean;
  phase?: number;
  /** Wardrobe pieces worn: only their accents are drawn. */
  cosmetics?: EquippedCosmetics;
}) {
  const torso = useRef<THREE.Group>(null);
  const suit = PRESET_SUITS[bot ? 'regular' : preset] ?? PRESET_SUITS.inspector;
  useFrame(({ clock }) => {
    if (torso.current) torso.current.position.y = Math.sin(clock.elapsedTime * 1.4 + phase) * 0.012;
  });
  const hip = seated ? 0.72 : 0.78;
  const tuxedo = cosmetics?.suit === 'onyx-tuxedo';
  const coat = figureMaterial(tuxedo ? '#09090d' : suit.coat, dimmed, tuxedo ? 0.5 : 0.2);
  const hat = figureMaterial(suit.hat, dimmed);
  const skin = figureMaterial('#caa489', dimmed);
  const accent = figureMaterial(bot ? CRIMSON : GOLD, dimmed, 0.8);
  // Arms reach for the table when seated and hang when standing.
  const reach = seated ? 0.95 : 0.1;
  return (
    <group>
      {!seated &&
        [-0.1, 0.1].map((x) => (
          <mesh
            key={x}
            geometry={FIGURE.leg}
            material={figureMaterial('#0c0d12', dimmed)}
            position={[x, hip / 2, 0]}
            scale={[1, hip, 1]}
            castShadow
          />
        ))}
      <group ref={torso}>
        <mesh geometry={FIGURE.torso} material={coat} position={[0, hip + 0.31, 0]} castShadow />
        <mesh geometry={FIGURE.shoulders} material={coat} position={[0, hip + 0.47, 0]} rotation={[0, 0, Math.PI / 2]} />
        {[-0.25, 0.25].map((x) => (
          <group key={x} position={[x, hip + 0.46, 0]} rotation={[reach, 0, 0]}>
            <mesh geometry={FIGURE.arm} material={coat} position={[0, -0.18, 0]} />
            <mesh geometry={FIGURE.hand} material={skin} position={[0, -0.4, 0]} />
            {cosmetics?.cuffs === 'crimson-cuffs' && (
              <mesh
                name="cosmetic:cuffs"
                geometry={FIGURE.cuff}
                material={figureMaterial('#b01227', dimmed)}
                position={[0, -0.335, 0]}
              />
            )}
            {/* Facing -z, the left wrist is at -x. */}
            {x < 0 && cosmetics?.watch === 'gold-chronograph' && (
              <mesh
                name="cosmetic:watch"
                geometry={FIGURE.watch}
                material={figureMaterial(GOLD, dimmed, 0.9)}
                position={[0, -0.355, 0]}
              />
            )}
            {x > 0 && cosmetics?.ring === 'emerald-signet' && (
              <mesh
                name="cosmetic:ring"
                geometry={FIGURE.gem}
                material={figureMaterial('#10c47a', dimmed, 0.7)}
                position={[0, -0.41, -0.045]}
              />
            )}
          </group>
        ))}
        <mesh
          geometry={FIGURE.collar}
          material={figureMaterial('#e9e4d8', dimmed)}
          position={[0, hip + 0.49, -0.165]}
          rotation={[Math.PI, Math.PI / 4, 0]}
          scale={[1, 1, 0.45]}
        />
        <mesh geometry={FIGURE.tie} material={accent} position={[0, hip + 0.37, -0.2]} />
        {tuxedo &&
          [-0.065, 0.065].map((x) => (
            <mesh
              key={x}
              name="cosmetic:suit"
              geometry={FIGURE.lapel}
              material={figureMaterial('#3b3d4c', dimmed, 0.85)}
              position={[x, hip + 0.38, -0.198]}
              rotation={[0, 0, x > 0 ? -0.22 : 0.22]}
            />
          ))}
        <mesh geometry={FIGURE.head} material={skin} position={[0, hip + 0.72, 0]} castShadow />
        <mesh geometry={FIGURE.brim} material={hat} position={[0, hip + 0.82, 0]} />
        <mesh geometry={FIGURE.crown} material={hat} position={[0, hip + 0.89, 0]} />
        <mesh geometry={FIGURE.band} material={accent} position={[0, hip + 0.845, 0]} />
      </group>
    </group>
  );
}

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
