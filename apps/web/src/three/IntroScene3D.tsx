'use client';

/**
 * The opening story's set: a rain-slicked brick alley at midnight outside the
 * Velvet Noir's crimson doors, a streetlamp's amber cone over a crate, and the
 * collector's open briefcase. Everything moves to the story clock
 * (`time.current`, in seconds), never to the canvas's own clock, so the
 * subtitles, sound cues and skip button always agree with what is on screen.
 */
import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { MutableRefObject, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  billAt,
  CRATE,
  DOOR_Z,
  during,
  INTRO_BEATS,
  LAMP_HEAD,
  LOOSE_BILLS,
  MOMENTS,
  span,
  stageAt,
} from '../components/introScript';
import { mixArmPose, poseArm, type ArmPose } from './characterModels';
import { walkCycle } from './FloorAvatars';
import { chipGeometry, chipMaterial, CHIP_STEP, FigureAnimator, FigureRig, NoirFigure } from './primitives';

type Clock = MutableRefObject<number>;

const GOLD = '#d4af37';
const CRIMSON = '#a8182b';
const L = -1 as const;
const R = 1 as const;

// ---------------------------------------------------------------------------
// Poses (all arms go through poseArm, so every angle stays anatomical)
// ---------------------------------------------------------------------------

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Legs, arms and body in stride, blended in by `weight`. Arms in stride hang close
 * to the coat and swing only forward and back; `carrying` keeps one arm still.
 */
function stride(rig: FigureRig, phase: number, weight: number, carrying: 'left' | 'right' | 'both' | null = null) {
  if (weight <= 0) return;
  const w = walkCycle(phase, 1);
  rig.legs.forEach((leg, i) => {
    if (leg.hip) leg.hip.rotation.x = lerp(leg.hip.rotation.x, w.hips[i], weight);
    if (leg.knee) leg.knee.rotation.x = lerp(leg.knee.rotation.x, w.knees[i], weight);
  });
  rig.arms.forEach((arm, i) => {
    if (carrying === 'both' || (carrying === 'left' && i === 0) || (carrying === 'right' && i === 1)) return;
    poseArm(arm, i === 0 ? L : R, { raise: w.shoulders[i], spread: 0.06, bend: w.elbows[i], wrist: 0.1 }, weight);
  });
  if (rig.body) {
    rig.body.position.y += w.bob * weight;
    rig.body.rotation.y = lerp(rig.body.rotation.y, w.twist, weight);
  }
}

/** Jaw moving with the words while a line is being typed out. */
const talk = (rig: FigureRig, t: number, beat: number) => {
  const b = INTRO_BEATS[beat]!;
  if (t > b.start + 0.3 && t < b.end - 0.85) {
    rig.open = Math.max(rig.open, (0.5 + 0.5 * Math.sin(t * 17)) * Math.abs(Math.sin(t * 6.3)) * 0.5);
  }
};

const lean = (rig: FigureRig, x: number) => {
  if (rig.body) rig.body.rotation.x += x;
};
const look = (rig: FigureRig, x: number, y = 0, z = 0, k = 1) => {
  const h = rig.head;
  if (!h || k <= 0) return;
  h.rotation.x += (x - h.rotation.x) * k;
  h.rotation.y += (y - h.rotation.y) * k;
  h.rotation.z += (z - h.rotation.z) * k;
};

// The player's arms.
const HANG: ArmPose = { raise: 0.06, spread: 0.04, bend: 0.22, wrist: 0.1 };
const SLUMP: ArmPose = { raise: 0.14, spread: -0.04, turn: 0.2, bend: 0.4, wrist: 0.15 };
/** Both hands clutching the money to the chest. */
const CLUTCH_L: ArmPose = { raise: -0.08, spread: -0.08, turn: 0.85, bend: 1.9, wrist: 0.15, palm: -0.1 };
const CLUTCH_R: ArmPose = { raise: -0.08, spread: 0.2, turn: 0.9, bend: 1.9, wrist: 0.2 };
/** Holding the wad (or the chips) out over the open case, palm turning down to let go. */
const OFFER_L: ArmPose = { raise: 1.08, spread: 0.02, turn: 0.42, bend: 0.5, wrist: -0.1, palm: 0.35 };
const OFFER_R: ArmPose = { raise: 1.02, spread: 0.0, turn: 0.45, bend: 0.55, wrist: -0.1, palm: 0.35 };
/** A hand jammed in the empty coat pocket at the hip. */
const POCKET_R: ArmPose = { raise: -0.1, spread: 0.2, turn: -0.15, bend: 0.62, wrist: 0.35 };
/** Both hands cupped in front of the belly, palms rolled up, around the last chip. */
const HOLD_R: ArmPose = { raise: 0.08, spread: 0.15, turn: 0.85, bend: 1.68, wrist: -0.2, palm: -0.9 };
const HOLD_L: ArmPose = { raise: 0.05, spread: 0.15, turn: 0.9, bend: 1.6, wrist: -0.15, palm: -0.9 };
/** A fist closed round the chip, held at the sternum. */
const RESOLVE_R: ArmPose = { raise: -0.1, spread: -0.04, turn: 0.9, bend: 2.05, wrist: 0.15, palm: -0.4 };
/** Into the inside breast pocket. */
const BREAST_R: ArmPose = { raise: 0.28, spread: -0.2, turn: 1.1, bend: 2.25, wrist: 0.3 };

function playerPose(rig: FigureRig, t: number) {
  const [aL, aR] = rig.arms;
  const shiver = Math.sin(t * 37) * 0.018 + Math.sin(t * 23) * 0.012;

  if (t < INTRO_BEATS[1]!.start) {
    // Cornered, clutching the cash; a glance up as the creditors close in.
    lean(rig, -0.12);
    look(rig, -0.28 + 0.2 * span(t, 1.0, 2.0) - 0.08 * span(t, 3.0, 3.8), 0.12 * span(t, 1.0, 2.0));
    poseArm(aL, L, { ...CLUTCH_L, raise: CLUTCH_L.raise + shiver });
    poseArm(aR, R, { ...CLUTCH_R, raise: CLUTCH_R.raise - shiver });
    return;
  }
  if (t < INTRO_BEATS[2]!.start) {
    // The wad out over the case and let go, then the chips; arms fall.
    const cashOut = during(t, MOMENTS.offerCash) * (1 - span(t, MOMENTS.cashRelease + 0.35, MOMENTS.cashRelease + 0.95));
    const cashOpen = span(t, MOMENTS.cashRelease - 0.08, MOMENTS.cashRelease + 0.1);
    const chipsOut = during(t, MOMENTS.offerChips) * (1 - span(t, MOMENTS.chipsRelease + 0.3, MOMENTS.chipsRelease + 0.9));
    const chipsOpen = span(t, MOMENTS.chipsRelease - 0.08, MOMENTS.chipsRelease + 0.1);
    const after = span(t, MOMENTS.cashRelease + 0.35, MOMENTS.cashRelease + 0.95);
    const giveUp = span(t, MOMENTS.chipsRelease + 0.3, MOMENTS.chipsRelease + 0.9);
    lean(rig, -0.1 - 0.12 * Math.max(cashOut, chipsOut));
    look(rig, -0.42, 0.05);
    // Reluctance: the hand hesitates over the case before it lets go.
    const hesitate = Math.sin(t * 9) * 0.04 * (1 - cashOpen) * cashOut;
    const leftBase = mixArmPose(CLUTCH_L, SLUMP, after);
    poseArm(aL, L, mixArmPose(leftBase, { ...OFFER_L, raise: OFFER_L.raise + hesitate, palm: lerp(0.35, 1.1, cashOpen), wrist: lerp(-0.1, 0.35, cashOpen) }, cashOut));
    const rightBase = mixArmPose(CLUTCH_R, SLUMP, giveUp);
    poseArm(aR, R, mixArmPose(rightBase, { ...OFFER_R, palm: lerp(0.35, 1.1, chipsOpen), wrist: lerp(-0.1, 0.35, chipsOpen) }, chipsOut));
    return;
  }
  if (t < INTRO_BEATS[3]!.start) {
    // Flinching from the jab, turning from the creditors, a hand in an empty pocket,
    // then out comes the last chip.
    const flinch = span(t, 9.15, 9.5);
    const pocket = during(t, MOMENTS.pocket) * (1 - span(t, MOMENTS.leftover[0], MOMENTS.leftover[1]));
    const hold = during(t, MOMENTS.leftover);
    lean(rig, -0.08 - 0.1 * flinch + Math.sin(t * 29) * 0.006);
    look(rig, lerp(-0.2, -0.5, flinch) - 0.06 * pocket, -0.32 * pocket);
    poseArm(aL, L, mixArmPose({ ...SLUMP, raise: SLUMP.raise + shiver }, HOLD_L, hold));
    poseArm(aR, R, mixArmPose(mixArmPose({ ...SLUMP, raise: SLUMP.raise - shiver }, POCKET_R, pocket), HOLD_R, hold));
    // A shuffle of the feet as they turn away.
    stride(rig, (t - MOMENTS.playerTurn[0]) * 5.5, stageAt(t).player.walk, 'both');
    return;
  }
  if (t < INTRO_BEATS[4]!.start) {
    // The close-up: staring down at the chip and note; then the chin comes up.
    const up = span(t, 15.3, 16.4);
    const resolve = during(t, MOMENTS.resolve);
    const tremble = shiver * (1 - resolve);
    lean(rig, lerp(-0.1, 0.03, resolve));
    look(rig, lerp(-0.36, -0.08, up) + 0.18 * resolve, 0);
    rig.smile = 0.3 * resolve;
    poseArm(aR, R, mixArmPose({ ...HOLD_R, raise: HOLD_R.raise + tremble }, RESOLVE_R, resolve));
    poseArm(aL, L, mixArmPose({ ...HOLD_L, raise: HOLD_L.raise - tremble }, HANG, resolve));
    return;
  }
  // Chip into the breast pocket, then the walk in.
  const s = stageAt(t);
  const tuck = during(t, MOMENTS.pocketChip) * (1 - span(t, MOMENTS.pocketChip[1] - 0.05, MOMENTS.pocketChip[1] + 0.35));
  look(rig, 0.06, 0);
  rig.smile = 0.3;
  lean(rig, 0.02);
  poseArm(aR, R, mixArmPose(RESOLVE_R, HANG, span(t, MOMENTS.pocketChip[0], MOMENTS.pocketChip[0] + 0.2)));
  poseArm(aL, L, HANG);
  poseArm(aR, R, BREAST_R, tuck);
  stride(rig, (t - MOMENTS.walkIn[0]) * 7.6, s.player.walk, tuck > 0.05 ? 'right' : null);
}

// The collector's arms.
const AKIMBO_L: ArmPose = { raise: -0.15, spread: 0.6, turn: 1.4, bend: 1.3, wrist: 0.3 };
const POINT_R: ArmPose = { raise: 1.22, spread: 0.06, turn: 0.15, bend: 0.2, wrist: -0.12 };
const POINT_DOWN_R: ArmPose = { raise: 0.78, spread: 0.06, turn: 0.3, bend: 0.12, wrist: -0.3 };
const GIMME_R: ArmPose = { raise: 0.82, spread: 0.08, turn: 0.35, bend: 1.15, wrist: 0.2, palm: -1.1 };

function collectorPose(rig: FigureRig, t: number) {
  const [aL, aR] = rig.arms;
  const s = stageAt(t);
  if (t < INTRO_BEATS[1]!.start) {
    talk(rig, t, 0);
    stride(rig, (t - MOMENTS.creditorsArrive[0]) * 6.3, s.collector.walk);
    const set = span(t, 1.85, 2.35);
    // A jabbing finger in time with the words.
    const jab = Math.max(0, Math.sin(t * 8)) * 0.12 * span(t, 2.4, 2.6);
    lean(rig, -0.07 * set);
    look(rig, -0.1, Math.sin(t * 1.7) * 0.06, 0, set);
    poseArm(aL, L, AKIMBO_L, set);
    poseArm(aR, R, { ...POINT_R, raise: POINT_R.raise + jab, bend: POINT_R.bend + jab * 0.8 }, span(t, 2.1, 2.5));
    return;
  }
  if (t < INTRO_BEATS[2]!.start) {
    talk(rig, t, 1);
    // Points at the case, beckons with an open palm for the chips, then a satisfied nod.
    const toCase = 1 - span(t, MOMENTS.cashLand, MOMENTS.cashLand + 0.3);
    const beckon = span(t, MOMENTS.cashLand, MOMENTS.cashLand + 0.3) * (1 - span(t, MOMENTS.chipsLand, MOMENTS.chipsLand + 0.4));
    const done = span(t, MOMENTS.chipsLand, MOMENTS.chipsLand + 0.5);
    const curl = Math.max(0, Math.sin(t * 10)) * 0.35 * beckon;
    lean(rig, -0.09 * (1 - done));
    look(rig, -0.22 + 0.16 * done, 0.12 * (1 - done), 0);
    poseArm(aL, L, AKIMBO_L);
    poseArm(aR, R, POINT_DOWN_R, toCase);
    poseArm(aR, R, { ...GIMME_R, bend: GIMME_R.bend + curl }, beckon);
    poseArm(aR, R, HANG, done);
    return;
  }
  // The finger jabbed down at the player, then the turn and the walk out.
  talk(rig, t, 2);
  const [j0, j1] = MOMENTS.jab;
  const jab = span(t, j0, j0 + 0.2) * (1 - span(t, j1, j1 + 0.25));
  const thrust = Math.max(0, Math.sin((t - j0) * 11)) * 0.14 * jab;
  lean(rig, -0.1 * jab);
  look(rig, -0.2 * jab, 0);
  poseArm(aL, L, AKIMBO_L, 1 - span(t, MOMENTS.creditorsTurn[0], MOMENTS.creditorsTurn[1]));
  poseArm(aR, R, { ...POINT_DOWN_R, raise: 0.95 + thrust, bend: 0.1, wrist: -0.35 }, jab);
  stride(rig, (t - MOMENTS.creditorsLeave[0]) * 7.2, s.collector.walk);
}

// The enforcer's arms.
const CARRY_R: ArmPose = { raise: 0.04, spread: 0.16, turn: 0.05, bend: 0.1, wrist: 0 };
const SET_DOWN_R: ArmPose = { raise: 0.72, spread: 0.06, turn: 0.2, bend: 0.32, wrist: 0 };
const LID_UP: ArmPose = { raise: 0.62, spread: -0.04, turn: 0.3, bend: 0.75, wrist: -0.2, palm: 0.3 };
const LID_DOWN: ArmPose = { raise: 0.72, spread: -0.04, turn: 0.25, bend: 0.12, wrist: -0.35, palm: 0.4 };
const FOLDED_L: ArmPose = { raise: 0.22, spread: 0.06, turn: 1.4, bend: 1.7, wrist: 0 };

/** Every named arm pose in the story, for the anatomy checks in the tests. */
export const INTRO_ARM_POSES: Readonly<Record<string, ArmPose>> = {
  HANG, SLUMP, CLUTCH_L, CLUTCH_R, OFFER_L, OFFER_R, POCKET_R, HOLD_R, HOLD_L, RESOLVE_R, BREAST_R,
  AKIMBO_L, POINT_R, POINT_DOWN_R, GIMME_R,
  CARRY_R, SET_DOWN_R, LID_UP, LID_DOWN, FOLDED_L,
};

function enforcerPose(rig: FigureRig, t: number) {
  const [aL, aR] = rig.arms;
  const s = stageAt(t);
  look(rig, -0.12, 0);
  if (t < INTRO_BEATS[1]!.start) {
    // Strides in with the case, swings it onto the crate, thumbs the latches.
    stride(rig, (t - MOMENTS.creditorsArrive[0]) * 6.8 + 1.4, s.enforcer.walk, 'right');
    const down = during(t, MOMENTS.caseDown);
    const set = down * (1 - span(t, MOMENTS.caseDown[1], MOMENTS.caseOpen[0] + 0.1));
    const lid = span(t, MOMENTS.caseOpen[0] - 0.1, MOMENTS.caseOpen[1]);
    lean(rig, -0.22 * set - 0.14 * lid);
    look(rig, -0.35 * Math.max(set, lid * 0.8), 0);
    poseArm(aR, R, CARRY_R);
    poseArm(aR, R, SET_DOWN_R, set);
    poseArm(aL, L, LID_UP, lid);
    poseArm(aR, R, LID_UP, lid);
    return;
  }
  if (t < INTRO_BEATS[2]!.start) {
    // Holds the lid up while the money goes in, slams it, lifts the case off the crate.
    const shut = during(t, MOMENTS.caseShut);
    const lift = during(t, MOMENTS.caseLift);
    const hands = 1 - span(t, MOMENTS.caseShut[1] + 0.05, MOMENTS.caseShut[1] + 0.3);
    const reach = span(t, MOMENTS.caseShut[1] + 0.1, MOMENTS.caseLift[0]) * (1 - lift);
    lean(rig, lerp(-0.14, -0.3, shut) * hands - 0.24 * reach - 0.06 * lift);
    look(rig, -0.38, 0);
    poseArm(aL, L, mixArmPose(LID_UP, LID_DOWN, shut));
    poseArm(aR, R, mixArmPose(LID_UP, LID_DOWN, shut));
    poseArm(aL, L, FOLDED_L, 1 - hands);
    poseArm(aR, R, SET_DOWN_R, reach);
    poseArm(aR, R, CARRY_R, lift);
    poseArm(aL, L, HANG, lift);
    stride(rig, (t - MOMENTS.caseLift[1]) * 6.5, s.enforcer.walk, 'right');
    return;
  }
  // Carries the case off into the fog.
  poseArm(aL, L, HANG);
  poseArm(aR, R, CARRY_R);
  look(rig, -0.05, 0);
  stride(rig, (t - MOMENTS.creditorsTurn[0]) * 7.4, s.enforcer.walk, 'right');
}

/** The three performances, by story time, for the whole-story anatomy sweep in the tests. */
export const INTRO_PERFORMANCES = { player: playerPose, collector: collectorPose, enforcer: enforcerPose } as const;

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------

const canvas = (w: number, h: number) => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  return g ? { c, g } : null;
};

const toTexture = (c: HTMLCanvasElement, srgb = true) => {
  const texture = new THREE.CanvasTexture(c);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

function signTexture(): THREE.CanvasTexture | null {
  const k = canvas(1024, 192);
  if (!k) return null;
  const { c, g } = k;
  g.fillStyle = '#0c0608';
  g.fillRect(0, 0, 1024, 192);
  g.strokeStyle = GOLD;
  g.lineWidth = 6;
  g.strokeRect(10, 10, 1004, 172);
  g.font = '400 112px "Playfair Display", "Bodoni 72", Didot, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = '#ff3344';
  g.shadowBlur = 28;
  g.fillStyle = '#ffd9a0';
  g.fillText('VELVET NOIR', 512, 100);
  return toTexture(c);
}

function glowTexture(color: string): THREE.CanvasTexture | null {
  const k = canvas(128, 128);
  if (!k) return null;
  const { c, g } = k;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return toTexture(c, false);
}

/** Old wet brick: uneven courses, soot, dark mortar. */
function brickTexture(): THREE.CanvasTexture | null {
  const k = canvas(512, 512);
  if (!k) return null;
  const { c, g } = k;
  g.fillStyle = '#0d0909';
  g.fillRect(0, 0, 512, 512);
  const rows = 16;
  const h = 512 / rows;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 ? 32 : 0;
    for (let x = -64 + offset; x < 512; x += 64) {
      const tone = 34 + rnd() * 26;
      g.fillStyle = `rgb(${tone + 14}, ${tone * 0.55}, ${tone * 0.45})`;
      g.fillRect(x + 2, r * h + 2, 60, h - 4);
      // Soot and wet streaks.
      g.fillStyle = `rgba(0,0,0,${0.1 + rnd() * 0.3})`;
      g.fillRect(x + 2, r * h + 2 + rnd() * h * 0.5, 60, h * 0.4);
    }
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(rnd() * 512, 0, 2 + rnd() * 6, 512);
  }
  const texture = toTexture(c);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** A note: green intaglio, a pale oval, N$ and 100 in the corners. */
function billTexture(): THREE.CanvasTexture | null {
  const k = canvas(256, 120);
  if (!k) return null;
  const { c, g } = k;
  g.fillStyle = '#7fb36a';
  g.fillRect(0, 0, 256, 120);
  g.strokeStyle = '#2d5a2a';
  g.lineWidth = 8;
  g.strokeRect(6, 6, 244, 108);
  g.lineWidth = 2;
  g.strokeRect(16, 16, 224, 88);
  g.fillStyle = '#cfe8b8';
  g.beginPath();
  g.ellipse(128, 60, 34, 40, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#244a22';
  g.font = '700 26px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('N$', 128, 62);
  g.font = '700 22px Georgia, serif';
  g.fillText('100', 44, 34);
  g.fillText('100', 212, 88);
  return toTexture(c);
}

/** The edge of a bound stack: hundreds of paper leaves. */
function stackEdgeTexture(): THREE.CanvasTexture | null {
  const k = canvas(64, 64);
  if (!k) return null;
  const { c, g } = k;
  for (let y = 0; y < 64; y += 2) {
    g.fillStyle = y % 4 ? '#a9cf92' : '#5f8f50';
    g.fillRect(0, y, 64, 2);
  }
  return toTexture(c);
}

function plankTexture(): THREE.CanvasTexture | null {
  const k = canvas(128, 128);
  if (!k) return null;
  const { c, g } = k;
  for (let i = 0; i < 4; i++) {
    g.fillStyle = ['#3a2a1c', '#33251a', '#3d2c1e', '#2f2217'][i]!;
    g.fillRect(0, i * 32, 128, 31);
    g.fillStyle = '#120c08';
    g.fillRect(0, i * 32 + 31, 128, 1);
  }
  g.strokeStyle = '#1a120c';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 122, 122);
  g.beginPath();
  g.moveTo(6, 6);
  g.lineTo(122, 122);
  g.stroke();
  return toTexture(c);
}

// ---------------------------------------------------------------------------
// The money
// ---------------------------------------------------------------------------

const BUNDLE = { long: 0.2, wide: 0.09, thick: 0.034 };
const BUNDLE_GEOMETRY = new THREE.BoxGeometry(BUNDLE.long, BUNDLE.thick, BUNDLE.wide);
const BAND_GEOMETRY = new THREE.BoxGeometry(0.034, BUNDLE.thick + 0.003, BUNDLE.wide + 0.003);
const BILL_GEOMETRY = new THREE.BoxGeometry(0.19, 0.0015, 0.085);

function useMoneyMaterials() {
  const bundle = useMemo(() => {
    const face = billTexture();
    const edge = stackEdgeTexture();
    // A little self-light so the money always reads in the dark.
    const faceMat = new THREE.MeshStandardMaterial({ map: face, color: '#ffffff', roughness: 0.7, emissive: '#3d7a32', emissiveIntensity: 0.55, emissiveMap: face });
    const edgeMat = new THREE.MeshStandardMaterial({ map: edge, color: '#ffffff', roughness: 0.85, emissive: '#2f5e28', emissiveIntensity: 0.45 });
    const band = new THREE.MeshStandardMaterial({ color: '#f1e3b8', roughness: 0.5, metalness: 0.2, emissive: '#7a5a14', emissiveIntensity: 0.35 });
    const loose = new THREE.MeshStandardMaterial({ map: face, roughness: 0.75, emissive: '#3d7a32', emissiveIntensity: 0.7, emissiveMap: face, side: THREE.DoubleSide });
    // Box faces: +x, -x, +y, -y, +z, -z.
    const stack = [edgeMat, edgeMat, faceMat, faceMat, edgeMat, edgeMat];
    return { stack, band, loose, disposeList: [face, edge, faceMat, edgeMat, band, loose] };
  }, []);
  useEffect(() => () => bundle.disposeList.forEach((d) => d?.dispose()), [bundle]);
  return bundle;
}

/** Two thick bound stacks of green bills, criss-crossed. */
function Wad({ materials }: { materials: ReturnType<typeof useMoneyMaterials> }) {
  return (
    <group name="intro:wad">
      {[0, 1].map((i) => (
        <group key={i} position={[0, i * (BUNDLE.thick + 0.002), 0]} rotation={[0, i * 0.28 - 0.1, 0]}>
          <mesh geometry={BUNDLE_GEOMETRY} material={materials.stack} />
          <mesh geometry={BAND_GEOMETRY} material={materials.band} />
        </group>
      ))}
    </group>
  );
}

/** A stack of purple and gold chips. */
function ChipStack({ count = 8 }: { count?: number }) {
  return (
    <group name="intro:chips">
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} geometry={chipGeometry} material={chipMaterial(i % 3 === 2 ? 1000 : 500)} position={[0, i * CHIP_STEP, 0]} rotation={[0, i * 0.7, 0]} />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// The briefcase
// ---------------------------------------------------------------------------

const CASE = { w: 0.48, d: 0.34, h: 0.1, lid: 0.04, wall: 0.014 };
/** Lid angle when fully open: a little past upright. */
const LID_OPEN = -1.92;
/** Where the handle sits in the case's own frame (front wall, middle). */
const HANDLE_LOCAL = new THREE.Vector3(0, (CASE.h + CASE.lid) * 0.55, CASE.d / 2 + 0.028);
/** Case carried upright by the handle: front edge up, its length along the stride. */
const CARRY_TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)).premultiply(
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
);

const WAD_SLOT = { position: [-0.085, CASE.wall, 0.02] as const, rotation: [0, 0.08, 0] as const };
const CHIPS_SLOT = { position: [0.14, CASE.wall + 0.005, -0.04] as const };

function Briefcase({
  lid,
  wadIn,
  chipsIn,
  materials,
}: {
  lid: MutableRefObject<THREE.Group | null>;
  wadIn: MutableRefObject<THREE.Group | null>;
  chipsIn: MutableRefObject<THREE.Group | null>;
  materials: ReturnType<typeof useMoneyMaterials>;
}) {
  const { leather, lining, brass } = useMemo(
    () => ({
      leather: new THREE.MeshStandardMaterial({ color: '#0d0908', roughness: 0.58, metalness: 0.0, emissive: '#140806', emissiveIntensity: 0.35, envMapIntensity: 0.35 }),
      lining: new THREE.MeshStandardMaterial({ color: '#7a1020', roughness: 0.95, emissive: '#3a0610', emissiveIntensity: 0.55 }),
      brass: new THREE.MeshStandardMaterial({ color: '#e2b84a', metalness: 1, roughness: 0.22, emissive: '#6b4a10', emissiveIntensity: 0.55 }),
    }),
    []
  );
  useEffect(
    () => () => {
      leather.dispose();
      lining.dispose();
      brass.dispose();
    },
    [leather, lining, brass]
  );
  const { w, d, h, wall } = CASE;
  return (
    <group name="intro:briefcase">
      {/* The tray: floor and four walls, lined in crimson velvet. */}
      <mesh position={[0, wall / 2, 0]} material={leather}>
        <boxGeometry args={[w, wall, d]} />
      </mesh>
      <mesh position={[0, wall + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lining}>
        <planeGeometry args={[w - wall * 2, d - wall * 2]} />
      </mesh>
      {[1, -1].map((z) => (
        <mesh key={`fb${z}`} position={[0, h / 2, (z * (d - wall)) / 2]} material={leather}>
          <boxGeometry args={[w, h, wall]} />
        </mesh>
      ))}
      {[1, -1].map((x) => (
        <mesh key={`lr${x}`} position={[(x * (w - wall)) / 2, h / 2, 0]} material={leather}>
          <boxGeometry args={[wall, h, d - wall * 2]} />
        </mesh>
      ))}
      {/* Lining on the inside of the walls. */}
      {[1, -1].map((z) => (
        <mesh key={`li${z}`} position={[0, h / 2 + 0.004, (z * (d - wall * 2 - 0.002)) / 2]} rotation={[0, z > 0 ? Math.PI : 0, 0]} material={lining}>
          <planeGeometry args={[w - wall * 2, h - 0.01]} />
        </mesh>
      ))}
      {/* Brass corners, clasps and the handle on the front wall. */}
      {[-1, 1].map((x) =>
        [-1, 1].map((z) => (
          <mesh key={`c${x}${z}`} position={[(x * w) / 2, h * 0.3, (z * d) / 2]} material={brass}>
            <boxGeometry args={[0.028, 0.03, 0.028]} />
          </mesh>
        ))
      )}
      {[-0.15, 0.15].map((x) => (
        <mesh key={`clasp${x}`} position={[x, h - 0.016, d / 2 + 0.006]} material={brass}>
          <boxGeometry args={[0.046, 0.03, 0.012]} />
        </mesh>
      ))}
      <group position={[0, (h + CASE.lid) * 0.55, d / 2 + 0.012]}>
        <mesh position={[0, 0, 0.016]} material={leather}>
          <boxGeometry args={[0.13, 0.016, 0.018]} />
        </mesh>
        {[-0.06, 0.06].map((x) => (
          <mesh key={x} position={[x, 0, 0.006]} material={brass}>
            <boxGeometry args={[0.016, 0.02, 0.02]} />
          </mesh>
        ))}
      </group>
      {/* What goes in. */}
      <group ref={wadIn} position={WAD_SLOT.position} rotation={WAD_SLOT.rotation} visible={false}>
        <Wad materials={materials} />
      </group>
      <group ref={chipsIn} position={CHIPS_SLOT.position} visible={false}>
        <ChipStack />
      </group>
      {/* The lid, hinged along the back top edge. */}
      <group ref={lid} position={[0, h, -d / 2]}>
        <mesh position={[0, CASE.lid / 2, d / 2]} material={leather}>
          <boxGeometry args={[w, CASE.lid, d]} />
        </mesh>
        <mesh position={[0, -0.001, d / 2]} rotation={[Math.PI / 2, 0, 0]} material={lining}>
          <planeGeometry args={[w - wall * 2, d - wall * 2]} />
        </mesh>
        {[-0.15, 0.15].map((x) => (
          <mesh key={x} position={[x, 0.008, d + 0.006]} material={brass}>
            <boxGeometry args={[0.04, 0.022, 0.012]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Set pieces
// ---------------------------------------------------------------------------

function Facade({ time }: { time: Clock }) {
  const sign = useMemo(signTexture, []);
  const red = useMemo(() => glowTexture('rgba(255,40,60,0.9)'), []);
  const warm = useMemo(() => glowTexture('rgba(255,190,110,0.95)'), []);
  useEffect(
    () => () => {
      sign?.dispose();
      red?.dispose();
      warm?.dispose();
    },
    [sign, red, warm]
  );
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const interior = useRef<THREE.MeshBasicMaterial>(null);
  const spill = useRef<THREE.PointLight>(null);
  const beam = useRef<THREE.SpotLight>(null);
  const carpet = useRef<THREE.MeshBasicMaterial>(null);
  const marquee = useRef<THREE.PointLight>(null);
  const halo = useRef<THREE.SpriteMaterial>(null);
  const bulbs = useRef<THREE.InstancedMesh>(null);
  const beamTarget = useMemo(() => new THREE.Object3D(), []);

  const bulbSpots = useMemo(() => {
    const spots: Array<[number, number]> = [];
    for (let i = 0; i <= 14; i++) {
      const x = -1.7 + (3.4 * i) / 14;
      spots.push([x, 0.4], [x, -0.4]);
    }
    for (const y of [-0.2, 0, 0.2]) spots.push([-1.78, y], [1.78, y]);
    return spots;
  }, []);

  useLayoutEffect(() => {
    const mesh = bulbs.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    bulbSpots.forEach(([x, y], i) => {
      m.makeTranslation(x, 3.45 + y, DOOR_Z + 0.36);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color('#ffd48a'));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [bulbSpots]);

  const color = useMemo(() => new THREE.Color(), []);
  useFrame(() => {
    const t = time.current;
    const s = stageAt(t);
    const open = s.doorsOpen * 1.3;
    if (left.current) left.current.rotation.y = open;
    if (right.current) right.current.rotation.y = -open;
    if (interior.current) interior.current.color.setRGB(1, 0.72, 0.42).multiplyScalar(0.55 + s.doorGlow * 1.5);
    if (spill.current) spill.current.intensity = 3 + s.doorGlow * 18 + s.doorsOpen * 14;
    if (beam.current) beam.current.intensity = s.doorsOpen * 60 + s.fade * 40;
    if (carpet.current) carpet.current.opacity = s.doorsOpen * 0.42 + s.fade * 0.3;
    if (marquee.current) marquee.current.intensity = 5 + Math.sin(t * 3.1) * 0.6 + Math.sin(t * 11.7) * 0.25;
    if (halo.current) halo.current.opacity = 0.3 + s.doorGlow * 0.55;
    const mesh = bulbs.current;
    if (mesh?.instanceColor) {
      // A chase of marquee bulbs running round the sign.
      bulbSpots.forEach((_, i) => {
        const on = 0.45 + 0.55 * (Math.sin(i * 0.9 - t * 7) > 0.2 ? 1 : 0.25);
        mesh.setColorAt(i, color.setRGB(1 * on * 1.6, 0.8 * on * 1.4, 0.48 * on));
      });
      mesh.instanceColor.needsUpdate = true;
    }
  });

  const z = DOOR_Z;
  const wall = <meshStandardMaterial color="#1c1416" roughness={0.88} />;
  return (
    <group name="intro:facade">
      {/* The casino frontage, with a gap for the doors. */}
      <mesh position={[-2.25, 3, z]}>
        <boxGeometry args={[2.9, 6, 0.4]} />
        {wall}
      </mesh>
      <mesh position={[2.25, 3, z]}>
        <boxGeometry args={[2.9, 6, 0.4]} />
        {wall}
      </mesh>
      <mesh position={[0, 4.4, z]}>
        <boxGeometry args={[1.6, 3.2, 0.4]} />
        {wall}
      </mesh>
      {/* Crimson awning pilasters with gilt caps. */}
      {[-1.05, 1.05].map((x) => (
        <group key={x} position={[x, 0, z + 0.25]}>
          <mesh position={[0, 1.5, 0]}>
            <boxGeometry args={[0.22, 3, 0.18]} />
            <meshStandardMaterial color="#4a0a14" roughness={0.5} emissive="#1a0206" emissiveIntensity={0.5} />
          </mesh>
          <mesh position={[0, 3.02, 0]}>
            <boxGeometry args={[0.28, 0.08, 0.22]} />
            <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.3} emissive={GOLD} emissiveIntensity={0.15} />
          </mesh>
        </group>
      ))}
      {/* Gilt frame. */}
      {[-0.82, 0.82].map((x) => (
        <mesh key={x} position={[x, 1.42, z + 0.22]}>
          <boxGeometry args={[0.08, 2.84, 0.08]} />
          <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.3} emissive={GOLD} emissiveIntensity={0.15} />
        </mesh>
      ))}
      <mesh position={[0, 2.86, z + 0.22]}>
        <boxGeometry args={[1.72, 0.08, 0.08]} />
        <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.3} emissive={GOLD} emissiveIntensity={0.15} />
      </mesh>
      {/* A low marble step. */}
      <mesh position={[0, 0.05, z + 0.55]}>
        <boxGeometry args={[2.0, 0.1, 0.55]} />
        <meshStandardMaterial color="#2a2326" roughness={0.25} metalness={0.3} />
      </mesh>
      {/* Warm interior seen through the doors. */}
      <mesh position={[0, 1.4, z - 0.15]}>
        <planeGeometry args={[1.6, 2.8]} />
        <meshBasicMaterial ref={interior} color="#ffb870" toneMapped={false} />
      </mesh>
      {/* Crimson doors, hinged at their outer edges. */}
      {[
        { ref: left, x: -0.78, dir: 1 },
        { ref: right, x: 0.78, dir: -1 },
      ].map(({ ref, x, dir }) => (
        <group key={x} ref={ref} position={[x, 0, z + 0.05]}>
          <mesh position={[dir * 0.39, 1.4, 0]}>
            <boxGeometry args={[0.76, 2.78, 0.06]} />
            <meshStandardMaterial color={CRIMSON} roughness={0.35} metalness={0.2} emissive="#3a0408" emissiveIntensity={0.6} />
          </mesh>
          {/* Tufted panels and a gold push plate. */}
          {[0.75, 1.95].map((y) => (
            <mesh key={y} position={[dir * 0.39, y, 0.034]}>
              <boxGeometry args={[0.56, 0.9, 0.012]} />
              <meshStandardMaterial color="#7d0f1f" roughness={0.6} emissive="#2a0307" emissiveIntensity={0.5} />
            </mesh>
          ))}
          <mesh position={[dir * 0.68, 1.35, 0.05]}>
            <boxGeometry args={[0.03, 0.4, 0.03]} />
            <meshStandardMaterial color={GOLD} metalness={1} roughness={0.25} />
          </mesh>
        </group>
      ))}
      {/* The marquee and its chasing bulbs. */}
      {sign && (
        <mesh position={[0, 3.45, z + 0.32]}>
          <planeGeometry args={[3.2, 0.6]} />
          <meshBasicMaterial map={sign} toneMapped={false} />
        </mesh>
      )}
      <instancedMesh ref={bulbs} args={[undefined, undefined, bulbSpots.length]}>
        <sphereGeometry args={[0.03, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {red && (
        <sprite position={[0, 3.45, z + 0.5]} scale={[6.2, 2.4, 1]}>
          <spriteMaterial map={red} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      )}
      {warm && (
        <sprite position={[0, 1.4, z + 0.4]} scale={[4.2, 4.2, 1]}>
          <spriteMaterial ref={halo} map={warm} transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      )}
      {/* Golden light spilling out across the wet street once the doors open. */}
      <mesh position={[0, 0.012, z + 2.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.6, 4.4]} />
        <meshBasicMaterial ref={carpet} map={warm ?? undefined} color="#ffbf73" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <primitive object={beamTarget} position={[0, 0, z + 5]} />
      <spotLight ref={beam} color="#ffc27a" position={[0, 2.3, z - 0.4]} target={beamTarget} angle={0.62} penumbra={0.8} intensity={0} distance={14} decay={1.3} />
      <pointLight ref={marquee} color="#ff2a3c" position={[0, 3.3, z + 1.2]} intensity={5} distance={9} decay={1.6} />
      <pointLight ref={spill} color="#ffb06a" position={[0, 1.5, z + 0.9]} intensity={6} distance={12} decay={1.4} />
      {/* Wrought-iron railings either side of the step. */}
      {[-1, 1].map((sideX) => (
        <group key={sideX} position={[sideX * 1.55, 0, z + 0.85]}>
          <mesh position={[0, 0.95, 0]}>
            <boxGeometry args={[1.1, 0.04, 0.04]} />
            <meshStandardMaterial color="#0b0b0e" metalness={0.8} roughness={0.35} />
          </mesh>
          {Array.from({ length: 9 }, (_, i) => (
            <group key={i} position={[-0.5 + i * 0.125, 0, 0]}>
              <mesh position={[0, 0.47, 0]}>
                <boxGeometry args={[0.018, 0.94, 0.018]} />
                <meshStandardMaterial color="#0b0b0e" metalness={0.8} roughness={0.35} />
              </mesh>
              <mesh position={[0, 1.0, 0]}>
                <coneGeometry args={[0.022, 0.08, 6]} />
                <meshStandardMaterial color="#5c4a22" metalness={0.9} roughness={0.3} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/** A soft additive cone of lamplight with rain-haze falloff. */
const beamMaterial = (color: string, strength: number, height: number) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: strength }, uHeight: { value: height } },
    vertexShader: /* glsl */ `
      varying float vFall;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      uniform float uHeight;
      void main() {
        vFall = clamp((uHeight * 0.5 - position.y) / uHeight, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vFall;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      uniform vec3 uColor;
      uniform float uStrength;
      void main() {
        float facing = abs(dot(normalize(vNormalV), normalize(vViewDir)));
        float edge = pow(facing, 1.6);
        float fall = pow(1.0 - vFall, 1.35) * smoothstep(0.0, 0.06, vFall);
        gl_FragColor = vec4(uColor * uStrength * edge * fall, 1.0);
      }
    `,
  });

function StreetLamp({ time }: { time: Clock }) {
  const light = useRef<THREE.SpotLight>(null);
  const fill = useRef<THREE.PointLight>(null);
  const bulb = useRef<THREE.MeshBasicMaterial>(null);
  const pool = useRef<THREE.MeshBasicMaterial>(null);
  const warm = useMemo(() => glowTexture('rgba(255,190,110,0.95)'), []);
  const target = useMemo(() => new THREE.Object3D(), []);
  const [hx, hy, hz] = LAMP_HEAD;
  const coneHeight = hy - 0.05;
  const coneRadius = 1.55;
  const cone = useMemo(() => beamMaterial('#ffb35c', 0.42, coneHeight), [coneHeight]);
  useEffect(
    () => () => {
      warm?.dispose();
      cone.dispose();
    },
    [warm, cone]
  );
  const post = { x: 1.75, z: -0.75 };
  const armLength = Math.hypot(post.x - hx, post.z - hz);
  const armYaw = Math.atan2(-(hz - post.z), hx - post.x);

  useFrame(() => {
    const t = time.current;
    const s = stageAt(t);
    // A tired bulb: a steady hum with now and then a stutter.
    const stutter = Math.sin(t * 2.3) > 0.95 ? 0.55 + 0.3 * Math.sin(t * 61) : 1;
    const k = (0.92 + Math.sin(t * 17) * 0.03 + Math.sin(t * 5.3) * 0.04) * stutter * s.lampKey;
    if (light.current) light.current.intensity = 46 * k;
    if (fill.current) fill.current.intensity = 3.5 * k;
    if (bulb.current) bulb.current.color.setRGB(1, 0.8, 0.5).multiplyScalar(0.6 + k * 1.8);
    cone.uniforms.uStrength!.value = 0.42 * k;
    if (pool.current) pool.current.opacity = 0.5 * k;
  });

  return (
    <group name="intro:lamp">
      <mesh position={[post.x, 1.75, post.z]}>
        <cylinderGeometry args={[0.05, 0.075, 3.5, 12]} />
        <meshStandardMaterial color="#121216" metalness={0.75} roughness={0.4} />
      </mesh>
      <mesh position={[post.x, 0.15, post.z]}>
        <cylinderGeometry args={[0.12, 0.15, 0.3, 12]} />
        <meshStandardMaterial color="#121216" metalness={0.75} roughness={0.4} />
      </mesh>
      {/* The gooseneck arm out over the crate. */}
      <group position={[(post.x + hx) / 2, hy + 0.22, (post.z + hz) / 2]} rotation={[0, armYaw, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.03, 0.03, armLength, 8]} />
          <meshStandardMaterial color="#121216" metalness={0.75} roughness={0.4} />
        </mesh>
      </group>
      <mesh position={[hx, hy + 0.12, hz]}>
        <coneGeometry args={[0.28, 0.24, 16, 1, true]} />
        <meshStandardMaterial color="#1b1b20" metalness={0.6} roughness={0.4} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[hx, hy + 0.04, hz]}>
        <sphereGeometry args={[0.08, 14, 10]} />
        <meshBasicMaterial ref={bulb} color="#ffc777" toneMapped={false} />
      </mesh>
      {/* The visible beam through the rain, and the pool it makes on the wet brick. */}
      <mesh position={[hx, hy - coneHeight / 2, hz]} material={cone} renderOrder={2}>
        <coneGeometry args={[coneRadius, coneHeight, 40, 1, true]} />
      </mesh>
      <mesh position={[hx, 0.008, hz]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[coneRadius * 2.4, coneRadius * 2.4]} />
        <meshBasicMaterial ref={pool} map={warm ?? undefined} color="#ffb35c" transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <primitive object={target} position={[hx, 0, hz]} />
      <spotLight ref={light} color="#ffb35c" position={[hx, hy, hz]} target={target} angle={0.62} penumbra={0.55} intensity={46} distance={9} decay={1.35} />
      <pointLight ref={fill} color="#ffb35c" position={[hx, hy - 0.3, hz]} intensity={3.5} distance={5} decay={1.6} />
    </group>
  );
}

const RAIN_DROPS = 1100;
const RAIN_BOX = { x: 7.2, y: 7, z: 14 };

/** Diagonal streaks falling through the lamp light. */
function Rain() {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(RAIN_DROPS * 6);
    for (let i = 0; i < RAIN_DROPS; i++) {
      const x = (Math.random() - 0.5) * RAIN_BOX.x;
      const y = Math.random() * RAIN_BOX.y;
      const z = 6 - Math.random() * RAIN_BOX.z;
      pos.set([x, y, z, x + 0.05, y + 0.34, z], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const attr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const a = attr.array as Float32Array;
    for (let i = 0; i < RAIN_DROPS; i++) {
      const o = i * 6;
      const dy = -9.5 * dt;
      const dx = -1.4 * dt;
      a[o] += dx;
      a[o + 1] += dy;
      a[o + 3] += dx;
      a[o + 4] += dy;
      if (a[o + 1] < 0) {
        const x = (Math.random() - 0.5) * RAIN_BOX.x;
        a[o] = x;
        a[o + 1] = RAIN_BOX.y;
        a[o + 3] = x + 0.05;
        a[o + 4] = RAIN_BOX.y + 0.34;
      }
    }
    attr.needsUpdate = true;
  });
  return (
    <lineSegments geometry={geometry} frustumCulled={false}>
      <lineBasicMaterial color="#a9bce0" transparent opacity={0.34} depthWrite={false} />
    </lineSegments>
  );
}

const RIPPLES = 16;

function Street({ time }: { time: Clock }) {
  const brick = useMemo(brickTexture, []);
  const streak = useMemo(() => glowTexture('rgba(255,255,255,0.9)'), []);
  const wallBrick = useMemo(() => {
    if (!brick) return null;
    const t = brick.clone();
    t.repeat.set(7, 3);
    t.needsUpdate = true;
    return t;
  }, [brick]);
  const puddles = useMemo(
    () =>
      Array.from({ length: 11 }, (_, i) => ({
        x: Math.sin(i * 12.9) * 2.3,
        z: 1.2 - ((i * 0.73) % 1) * 6.5 + Math.cos(i * 4.1) * 0.6,
        r: 0.35 + ((i * 0.37) % 1) * 0.6,
      })),
    []
  );
  const ripples = useRef<THREE.Group>(null);
  useFrame(() => {
    const t = time.current;
    ripples.current?.children.forEach((child, i) => {
      const p = puddles[i % puddles.length]!;
      const phase = (t * (0.9 + (i % 5) * 0.13) + i * 0.37) % 1;
      const mesh = child as THREE.Mesh;
      mesh.position.set(p.x + Math.sin(i * 7.7) * p.r * 0.8, 0.012, p.z + Math.cos(i * 3.3) * p.r * 0.5);
      mesh.scale.setScalar(0.02 + phase * 0.16);
      (mesh.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.35;
    });
  });
  const rippleGeometry = useMemo(() => new THREE.RingGeometry(0.82, 1, 28), []);
  useEffect(
    () => () => {
      brick?.dispose();
      streak?.dispose();
      wallBrick?.dispose();
      rippleGeometry.dispose();
    },
    [brick, streak, wallBrick, rippleGeometry]
  );
  return (
    <group name="intro:street">
      {/* Wet cobbles: dark, glossy, catching every light. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -2]}>
        <planeGeometry args={[14, 26]} />
        <meshStandardMaterial color="#0d0d12" roughness={0.2} metalness={0.6} />
      </mesh>
      {puddles.map((p, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[p.x, 0.004, p.z]} scale={[p.r * 1.6, p.r, 1]}>
          <circleGeometry args={[1, 28]} />
          <meshStandardMaterial color="#06060a" roughness={0.02} metalness={0.95} />
        </mesh>
      ))}
      <group ref={ripples}>
        {Array.from({ length: RIPPLES }, (_, i) => (
          <mesh key={i} geometry={rippleGeometry} rotation={[-Math.PI / 2, 0, 0]}>
            <meshBasicMaterial color="#c9d6ff" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        ))}
      </group>
      {/* Long reflections of the lamp, the marquee and the doors smeared across the wet street. */}
      {streak &&
        [
          { x: LAMP_HEAD[0], z: LAMP_HEAD[2] + 1.6, w: 0.7, l: 3.4, color: '#ffb35c', o: 0.32 },
          { x: 0, z: DOOR_Z + 2.4, w: 2.6, l: 4.6, color: '#ff3040', o: 0.22 },
          { x: 0, z: DOOR_Z + 1.6, w: 1.0, l: 3.2, color: '#ffc27a', o: 0.28 },
        ].map((r, i) => (
          <mesh key={i} position={[r.x, 0.01, r.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
            <planeGeometry args={[r.w, r.l]} />
            <meshBasicMaterial map={streak} color={r.color} transparent opacity={r.o} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
        ))}
      {/* Brick walls closing in on both sides. */}
      {[-3.4, 3.4].map((x) => (
        <mesh key={x} position={[x, 3, -1.5]}>
          <boxGeometry args={[0.4, 6, 18]} />
          <meshStandardMaterial map={wallBrick ?? undefined} color="#8c7a78" roughness={0.62} metalness={0.12} />
        </mesh>
      ))}
      {/* Pilasters breaking up the walls. */}
      {[-3.15, 3.15].flatMap((x) =>
        [-4.2, -0.2, 3.6].map((z) => (
          <mesh key={`${x}:${z}`} position={[x, 3, z]}>
            <boxGeometry args={[0.18, 6, 0.4]} />
            <meshStandardMaterial color="#120e10" roughness={0.8} />
          </mesh>
        ))
      )}
      <FireEscape />
      {/* A back door with a caged blue bulb, the dumpster, crates and a drain pipe. */}
      <mesh position={[-3.18, 1.1, -2.6]}>
        <boxGeometry args={[0.06, 2.2, 1.0]} />
        <meshStandardMaterial color="#1b2124" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[-3.1, 2.45, -2.6]}>
        <sphereGeometry args={[0.06, 10, 8]} />
        <meshBasicMaterial color="#9fb8ff" toneMapped={false} />
      </mesh>
      <pointLight color="#6f8fe8" position={[-2.8, 2.4, -2.6]} intensity={3} distance={5} decay={1.6} />
      <mesh position={[-2.65, 0.55, -4.1]}>
        <boxGeometry args={[1.0, 1.1, 1.5]} />
        <meshStandardMaterial color="#14231c" roughness={0.55} metalness={0.4} />
      </mesh>
      <mesh position={[-2.65, 1.13, -4.1]} rotation={[0, 0, 0.12]}>
        <boxGeometry args={[1.06, 0.06, 1.56]} />
        <meshStandardMaterial color="#0e1913" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[-2.75, 0.3, -1.4]} rotation={[0, 0.35, 0]}>
        <boxGeometry args={[0.6, 0.6, 0.6]} />
        <meshStandardMaterial color="#231a14" roughness={0.9} />
      </mesh>
      <mesh position={[-2.8, 0.82, -1.35]} rotation={[0, -0.2, 0]}>
        <boxGeometry args={[0.44, 0.44, 0.44]} />
        <meshStandardMaterial color="#1d1611" roughness={0.9} />
      </mesh>
      <mesh position={[3.12, 2.5, 0.8]}>
        <cylinderGeometry args={[0.06, 0.06, 5, 8]} />
        <meshStandardMaterial color="#202026" metalness={0.6} roughness={0.5} />
      </mesh>
      {/* Beyond the alley mouth: the cold haze of the street. */}
      <AlleyMouth />
    </group>
  );
}

function FireEscape() {
  const iron = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0c0c10', metalness: 0.8, roughness: 0.4 }), []);
  useEffect(() => () => iron.dispose(), [iron]);
  const x = 3.2 - 0.42;
  return (
    <group name="intro:fire-escape">
      {[2.7, 4.7].map((y) => (
        <group key={y} position={[x, y, -2.4]}>
          <mesh material={iron}>
            <boxGeometry args={[0.85, 0.04, 2.4]} />
          </mesh>
          <mesh position={[-0.42, 0.9, 0]} material={iron}>
            <boxGeometry args={[0.03, 0.03, 2.4]} />
          </mesh>
          {Array.from({ length: 13 }, (_, i) => (
            <mesh key={i} position={[-0.42, 0.45, -1.2 + i * 0.2]} material={iron}>
              <boxGeometry args={[0.016, 0.9, 0.016]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* The stair between the landings, and the ladder hanging down. */}
      <mesh position={[x + 0.1, 3.7, -2.4]} rotation={[0.72, 0, 0]} material={iron}>
        <boxGeometry args={[0.5, 0.04, 2.6]} />
      </mesh>
      {[-0.18, 0.18].map((dz) => (
        <mesh key={dz} position={[x - 0.3, 1.95, -1.4 + dz]} material={iron}>
          <boxGeometry args={[0.025, 1.5, 0.025]} />
        </mesh>
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={`r${i}`} position={[x - 0.3, 1.35 + i * 0.24, -1.4]} material={iron}>
          <boxGeometry args={[0.02, 0.02, 0.36]} />
        </mesh>
      ))}
    </group>
  );
}

function AlleyMouth() {
  const haze = useMemo(() => glowTexture('rgba(110,140,210,0.6)'), []);
  useEffect(() => () => haze?.dispose(), [haze]);
  if (!haze) return null;
  return (
    <sprite position={[0, 1.6, 9.5]} scale={[9, 5, 1]}>
      <spriteMaterial map={haze} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  );
}

function Crate() {
  const planks = useMemo(plankTexture, []);
  useEffect(() => () => planks?.dispose(), [planks]);
  return (
    <group name="intro:crate" position={[CRATE.x, 0, CRATE.z]} rotation={[0, CRATE.yaw, 0]}>
      <mesh position={[0, CRATE.top / 2, 0]}>
        <boxGeometry args={[0.62, CRATE.top, 0.52]} />
        <meshStandardMaterial map={planks ?? undefined} color="#b39a84" roughness={0.85} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Cast and props
// ---------------------------------------------------------------------------

const P = new THREE.Vector3();
const Q = new THREE.Quaternion();
const Q2 = new THREE.Quaternion();
const V = new THREE.Vector3();
const SCALE = new THREE.Vector3();
const CRATE_POSE = {
  position: new THREE.Vector3(CRATE.x, CRATE.top, CRATE.z),
  quaternion: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), CRATE.yaw),
};

/** One gold chip on a folded N$25 note: all the player has left. */
function Leftover({ group, materials }: { group: MutableRefObject<THREE.Group | null>; materials: ReturnType<typeof useMoneyMaterials> }) {
  const sparkle = useMemo(() => glowTexture('rgba(255,224,140,0.9)'), []);
  useEffect(() => () => sparkle?.dispose(), [sparkle]);
  return (
    <group ref={group} visible={false} position={[-0.034, -0.065, -0.01]} rotation={[0, 0, -Math.PI / 2]}>
      <mesh geometry={chipGeometry} material={chipMaterial(1000)} position={[0, 0.014, 0]} scale={1.55} />
      <mesh position={[0, 0, 0]} rotation={[0, 0.5, 0]} material={materials.loose} scale={[0.55, 6, 0.85]}>
        <boxGeometry args={[0.19, 0.0015, 0.085]} />
      </mesh>
      {sparkle && (
        <sprite position={[0, 0.03, 0]} scale={[0.16, 0.16, 1]}>
          <spriteMaterial map={sparkle} transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      )}
    </group>
  );
}

function Cast({ time, playerPreset, playerSeed }: { time: Clock; playerPreset: string; playerSeed: string }) {
  const player = useRef<THREE.Group>(null);
  const collector = useRef<THREE.Group>(null);
  const enforcer = useRef<THREE.Group>(null);
  const wadHand = useRef<THREE.Group>(null);
  const chipsHand = useRef<THREE.Group>(null);
  const leftover = useRef<THREE.Group>(null);
  const caseGrip = useRef<THREE.Object3D>(null);
  const briefcase = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Group>(null);
  const wadIn = useRef<THREE.Group>(null);
  const chipsIn = useRef<THREE.Group>(null);
  const wadFlying = useRef<THREE.Group>(null);
  const chipsFlying = useRef<THREE.Group>(null);
  const bills = useRef<THREE.Group>(null);
  const collectorKey = useRef<THREE.PointLight>(null);
  const camera = useThree((st) => st.camera);
  const materials = useMoneyMaterials();

  // Where each thing left the hand, captured the last frame it was still held.
  const from = useMemo(
    () => ({
      wad: { p: new THREE.Vector3(), q: new THREE.Quaternion(), set: false },
      chips: { p: new THREE.Vector3(), q: new THREE.Quaternion(), set: false },
    }),
    []
  );

  const animators = useMemo(
    () => ({
      player: ((rig) => playerPose(rig, time.current)) as FigureAnimator,
      collector: ((rig) => collectorPose(rig, time.current)) as FigureAnimator,
      enforcer: ((rig) => enforcerPose(rig, time.current)) as FigureAnimator,
    }),
    [time]
  );

  useFrame(() => {
    const t = time.current;
    const s = stageAt(t);
    const place = (g: THREE.Group | null, m: { x: number; z: number; yaw: number }, visible = true) => {
      if (!g) return;
      g.position.set(m.x, 0, m.z);
      g.rotation.y = m.yaw;
      g.visible = visible;
    };
    place(player.current, s.player);
    place(collector.current, s.collector, s.creditorsVisible);
    place(enforcer.current, s.enforcer, s.creditorsVisible);
    // A soft warm key on the collector, from the lens's side of him and a little to
    // one side, so the man doing the talking reads against the cold alley whichever
    // way the cut looks at him. Kept in the scene at zero when he is gone so the
    // light count (and the shaders) never change mid-film.
    const key = collectorKey.current;
    if (key) {
      const { x, z } = s.collector;
      let dx = camera.position.x - x;
      let dz = camera.position.z - z;
      const flat = Math.hypot(dx, dz) || 1;
      dx /= flat;
      dz /= flat;
      key.position.set(x + dx * 0.85 - dz * 0.4, 1.85, z + dz * 0.85 + dx * 0.4);
      key.intensity = s.creditorsVisible ? 1.4 : 0;
    }

    // --- the briefcase: in the enforcer's fist or on the crate ---
    const c = briefcase.current;
    if (c && caseGrip.current) {
      c.visible = s.creditorsVisible;
      caseGrip.current.updateWorldMatrix(true, false);
      caseGrip.current.matrixWorld.decompose(P, Q, SCALE);
      // Carried: hang the case so its handle sits in the grip, upright, along the stride.
      Q2.setFromAxisAngle(V.set(0, 1, 0), s.enforcer.yaw).multiply(CARRY_TURN);
      const handPos = V.copy(HANDLE_LOCAL).applyQuaternion(Q2).negate().add(P);
      c.position.lerpVectors(CRATE_POSE.position, handPos, s.briefcase.carry);
      c.position.y += Math.sin(Math.PI * s.briefcase.carry) * 0.12;
      c.quaternion.slerpQuaternions(CRATE_POSE.quaternion, Q2, s.briefcase.carry);
      if (lid.current) lid.current.rotation.x = LID_OPEN * s.briefcase.lid;
    }

    // --- the wad: in the hand, falling, then in the case ---
    const fly = (
      held: THREE.Group | null,
      flying: THREE.Group | null,
      inside: THREE.Group | null,
      k: number,
      memo: { p: THREE.Vector3; q: THREE.Quaternion; set: boolean }
    ) => {
      if (!held || !flying || !inside) return;
      const holding = k <= 0;
      held.visible = holding && t < MOMENTS.caseShut[0];
      if (holding) {
        held.updateWorldMatrix(true, false);
        held.matrixWorld.decompose(memo.p, memo.q, SCALE);
        memo.set = true;
      }
      inside.visible = k >= 1;
      flying.visible = k > 0 && k < 1 && memo.set;
      if (!flying.visible) return;
      inside.updateWorldMatrix(true, false);
      inside.matrixWorld.decompose(P, Q, SCALE);
      const fall = k * k;
      flying.position.lerpVectors(memo.p, P, fall);
      flying.position.y += Math.sin(Math.PI * k) * 0.05;
      flying.quaternion.slerpQuaternions(memo.q, Q, Math.min(1, k * 1.4));
    };
    fly(wadHand.current, wadFlying.current, wadIn.current, s.wadDrop, from.wad);
    fly(chipsHand.current, chipsFlying.current, chipsIn.current, s.chipsDrop, from.chips);
    // Before the hand-off the chips ride in the right fist; in chapter 1 they are on show too.
    if (chipsHand.current) chipsHand.current.visible = s.chipsDrop <= 0;
    if (leftover.current) leftover.current.visible = s.leftoverVisible;

    // --- loose bills fluttering down ---
    bills.current?.children.forEach((child, i) => {
      const b = billAt(i, t);
      child.visible = b.visible;
      if (!b.visible) return;
      child.position.set(...b.position);
      child.rotation.set(...b.rotation);
    });
  });

  return (
    <>
      <group ref={player}>
        <NoirFigure
          preset={playerPreset}
          seed={playerSeed}
          animate={animators.player}
          leftHand={
            <group ref={wadHand} position={[0.03, -0.075, -0.01]} rotation={[0, 0, Math.PI / 2]}>
              <Wad materials={materials} />
            </group>
          }
          rightHand={
            <>
              <group ref={chipsHand} position={[-0.03, -0.07, 0]} rotation={[0, 0, Math.PI / 2]}>
                <ChipStack count={7} />
              </group>
              <Leftover group={leftover} materials={materials} />
            </>
          }
        />
      </group>
      <pointLight ref={collectorKey} color="#ffc58a" intensity={0} distance={2.6} decay={1.8} />
      <group ref={collector}>
        <NoirFigure preset="collector" seed="intro-collector" animate={animators.collector} />
      </group>
      <group ref={enforcer}>
        <NoirFigure preset="enforcer" seed="intro-enforcer" animate={animators.enforcer} rightHand={<object3D ref={caseGrip} position={[0, -0.06, 0]} />} />
      </group>
      <group ref={briefcase}>
        <Briefcase lid={lid} wadIn={wadIn} chipsIn={chipsIn} materials={materials} />
      </group>
      <group ref={wadFlying} visible={false}>
        <Wad materials={materials} />
      </group>
      <group ref={chipsFlying} visible={false}>
        <ChipStack />
      </group>
      <group ref={bills} name="intro:loose-bills">
        {Array.from({ length: LOOSE_BILLS }, (_, i) => (
          <mesh key={i} geometry={BILL_GEOMETRY} material={materials.loose} visible={false} />
        ))}
      </group>
    </>
  );
}

/** Narrowest horizontal view, in degrees: an upright phone gets a wider lens, not a cropped story. */
const MIN_HORIZONTAL_FOV = 56;
const BASE_FOV = 34;

/** Vertical field of view for an aspect ratio, keeping at least MIN_HORIZONTAL_FOV across. */
export function introFov(aspect: number): number {
  const half = THREE.MathUtils.degToRad(MIN_HORIZONTAL_FOV / 2);
  const needed = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(half) / Math.max(0.2, aspect)));
  return Math.min(85, Math.max(BASE_FOV, needed));
}

function Director({ time }: { time: Clock }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const look = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const s = stageAt(time.current);
    if (camera instanceof THREE.PerspectiveCamera) {
      const fov = Math.max(26, introFov(size.width / Math.max(1, size.height)) * s.camera.lens);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
    camera.position.set(...s.camera.position);
    look.set(...s.camera.look);
    camera.lookAt(look);
  });
  return null;
}

/** Slow banks of mist drifting across the alley floor. */
function Mist({ time }: { time: Clock }) {
  const texture = useMemo(() => glowTexture('rgba(150,160,190,0.22)'), []);
  useEffect(() => () => texture?.dispose(), [texture]);
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const t = time.current;
    group.current?.children.forEach((child, i) => {
      child.position.x = ((i * 2.7 + t * (0.16 + i * 0.02)) % 9) - 4.5;
    });
  });
  if (!texture) return null;
  return (
    <group ref={group} name="intro:mist">
      {Array.from({ length: 10 }, (_, i) => (
        <sprite key={i} position={[0, 0.45 + (i % 3) * 0.35, 6 - i * 1.25]} scale={[5, 1.6, 1]}>
          <spriteMaterial map={texture} transparent opacity={0.45} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

export default function IntroScene3D({ time, playerPreset, playerSeed }: { time: Clock; playerPreset: string; playerSeed: string }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ fov: BASE_FOV, near: 0.05, far: 40, position: [0.7, 2.25, 5.6] }}
      gl={{ antialias: false, powerPreference: 'high-performance', toneMappingExposure: 1.24 }}
      aria-label="Opening story: a rainy alley outside the Velvet Noir"
    >
      <color attach="background" args={['#06070d']} />
      <fog attach="fog" args={['#0b0d17', 4.2, 16]} />
      <ambientLight color="#56689b" intensity={0.46} />
      <hemisphereLight args={['#4c5b92', '#120b0f', 0.52]} />
      {/* Cold moonlit rims from both ends of the alley so silhouettes & faces read even in Chapter 3. */}
      <directionalLight color="#7e97e6" position={[-2.5, 5, -7]} intensity={1.45} />
      <directionalLight color="#738ad6" position={[2.2, 4.2, 7.5]} intensity={0.95} />
      <pointLight color="#ff5268" position={[0, 2.6, DOOR_Z + 1.8]} intensity={3.2} distance={8} decay={1.5} />
      <Environment resolution={64} frames={1}>
        <Lightformer intensity={1.5} color="#ffb06a" position={[0, 2, DOOR_Z - 2]} scale={[3, 3, 1]} />
        <Lightformer intensity={1.3} color="#ff2a3c" position={[0, 4, DOOR_Z - 2]} scale={[6, 1, 1]} />
        <Lightformer intensity={1.0} color="#ffb35c" position={[0, 6, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[2, 2, 1]} />
        <Lightformer intensity={0.75} color="#6b7cb8" position={[0, 6, 4]} rotation={[Math.PI / 2, 0, 0]} scale={[10, 10, 1]} />
      </Environment>
      <Director time={time} />
      <Street time={time} />
      <Facade time={time} />
      <StreetLamp time={time} />
      <Crate />
      <Cast time={time} playerPreset={playerPreset} playerSeed={playerSeed} />
      <Rain />
      <Mist time={time} />
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur luminanceThreshold={1.06} intensity={0.4} />
        <Vignette darkness={0.42} offset={0.34} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <SMAA />
      </EffectComposer>
    </Canvas>
  );
}
