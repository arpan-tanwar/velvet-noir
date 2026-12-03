/**
 * The opening story: five chapters outside the Velvet Noir, timed to the second.
 * Everything here is plain data and arithmetic, shared by the 3D alley, the 2D
 * storyboard fallback, the subtitle strip and the sound cues, so all of them
 * stay in step with one clock.
 */
import type { IntroCue, TalkSpeaker } from '../audio/noirAudio';

export const INTRO_SEEN_KEY = 'vn.introSeen';

export type IntroBeatId = 'alley' | 'collected' | 'ultimatum' | 'last-stake' | 'into-house';

export interface IntroBeat {
  id: IntroBeatId;
  title: string;
  start: number;
  end: number;
  speaker: TalkSpeaker;
  line: string;
}

/** Total running time, in seconds. */
export const INTRO_SECONDS = 21.5;

/** The player's name on the nameplate, or YOU when the alias is blank. */
export const speakerName = (speaker: TalkSpeaker, displayName: string): string =>
  speaker === 'collector' ? 'THE COLLECTOR' : displayName.trim().toUpperCase() || 'YOU';

export const INTRO_BEATS: readonly IntroBeat[] = [
  {
    id: 'alley',
    title: 'The Alley',
    start: 0,
    end: 4.2,
    speaker: 'collector',
    line: 'Twelve grand overdue. Six weeks late. Empty your coat—every last note on you.',
  },
  {
    id: 'collected',
    title: 'Collected',
    start: 4.2,
    end: 9.0,
    speaker: 'collector',
    line: 'Barely covers half the vig. Everything else you’ve got sits sealed on our Velvet Ledger inside.',
  },
  {
    id: 'ultimatum',
    title: 'The Ultimatum',
    start: 9.0,
    end: 13.5,
    speaker: 'collector',
    line: 'The house fronts you 10,000 in chips and N$25. Win twelve grand on top of it by dawn.',
  },
  {
    id: 'last-stake',
    title: 'Last Stake',
    start: 13.5,
    end: 18.0,
    speaker: 'player',
    line: 'Last house stake on the book. One midnight run across nine games—clear the Velvet Ledger clean.',
  },
  {
    id: 'into-house',
    title: 'Into the Velvet Noir',
    start: 18.0,
    end: INTRO_SECONDS,
    speaker: 'player',
    line: 'Midnight starts now. Time to settle the ledger.',
  },
];

/** Roman numerals for the chapter cards. */
export const CHAPTER_NUMERALS = ['I', 'II', 'III', 'IV', 'V'] as const;

/** The beat on screen at `t` seconds (the last one holds after the end). */
export function beatIndexAt(t: number): number {
  for (let i = INTRO_BEATS.length - 1; i >= 0; i--) if (t >= INTRO_BEATS[i]!.start) return i;
  return 0;
}

/** Seconds into a beat before the first letter appears (after the cut settles). */
export const LINE_DELAY = 0.3;
/** Seconds the whole line rests on screen before the next beat. */
export const LINE_HOLD = 0.9;

/** Letters per second for a beat's line, so it always finishes with time to read the end. */
export function typeRate(beat: IntroBeat): number {
  const room = Math.max(0.6, beat.end - beat.start - LINE_DELAY - LINE_HOLD);
  return Math.max(24, beat.line.length / room);
}

/** How many characters of the beat's line are showing `t` seconds into the story. */
export function revealedChars(beat: IntroBeat, t: number): number {
  const local = t - beat.start - LINE_DELAY;
  if (local <= 0) return 0;
  return Math.min(beat.line.length, Math.floor(local * typeRate(beat)));
}

/** One spoken syllable for every this many letters or digits typed. */
export const LETTERS_PER_BLIP = 3;

const SPOKEN = /[\p{L}\p{N}]/u;

/**
 * How many speech blips fall between two reveal counts: one on every third letter
 * or digit, so the murmur keeps a speech-like cadence (about eight to ten syllables
 * a second) and naturally breathes at spaces and punctuation.
 */
export function blipsBetween(line: string, from: number, to: number): number {
  let count = 0;
  let letter = 0;
  for (let i = 0; i < Math.min(to, line.length); i++) {
    if (!SPOKEN.test(line[i]!)) continue;
    if (i >= from && letter % LETTERS_PER_BLIP === 0) count++;
    letter++;
  }
  return count;
}

// ---------------------------------------------------------------------------
// The beats of the action, in story seconds (shared by poses, props, cues, tests)
// ---------------------------------------------------------------------------

export const MOMENTS = {
  /** Chapter 1: the collector and his enforcer stride out of the dark into the lamplight. */
  creditorsArrive: [0.25, 2.3],
  /** The enforcer swings the briefcase onto the crate... */
  caseDown: [2.35, 2.85],
  /** ...and flips its brass latches open. */
  caseOpen: [2.95, 3.45],
  /** Chapter 2: the player lifts the bound cash out over the open case. */
  offerCash: [4.45, 5.35],
  /** The wad leaves the player's hand and lands in the case; loose bills flutter down. */
  cashRelease: 5.5,
  cashLand: 5.9,
  /** Then the chip stack. */
  offerChips: [6.0, 6.7],
  chipsRelease: 6.8,
  chipsLand: 7.08,
  /** The enforcer slams the lid; the latches bite. */
  caseShut: [7.4, 7.72],
  /** He lifts it off the crate by the handle. */
  caseLift: [8.05, 8.6],
  /** Chapter 3: the collector jabs a finger down at the player... */
  jab: [9.15, 10.0],
  /** ...turns on his heel, and both stride off into the fog. */
  creditorsTurn: [9.95, 10.45],
  creditorsLeave: [10.3, 13.5],
  /** The player turns from them, shivering, hand in an empty pocket. */
  playerTurn: [10.7, 11.8],
  pocket: [11.85, 12.55],
  /** Out comes all that's left: one gold chip on a folded N$25 note. */
  leftover: [12.7, 13.35],
  /** Chapter 4: the close-up, then the camera swings round as the doors open. */
  orbit: [15.2, 17.8],
  doorsOpen: [15.9, 16.95],
  resolve: [16.6, 17.6],
  /** Chapter 5: the chip into the breast pocket, then the walk inside. */
  pocketChip: [18.0, 18.65],
  walkIn: [18.7, INTRO_SECONDS],
} as const satisfies Record<string, number | readonly [number, number]>;

/** One-shot sound cues, with the story time they fire at. */
export const INTRO_CUES: ReadonlyArray<readonly [at: number, cue: IntroCue]> = [
  // Two pairs of heels on wet brick.
  [0.45, 'rainStep'],
  [0.95, 'rainStep'],
  [1.45, 'rainStep'],
  [1.95, 'rainStep'],
  [2.8, 'rainStep'],
  [3.05, 'latchOpen'],
  [MOMENTS.cashRelease + 0.04, 'cashSnatch'],
  [MOMENTS.chipsLand - 0.02, 'chipsDrop'],
  [MOMENTS.caseShut[1] - 0.02, 'briefcaseSnap'],
  [10.55, 'rainStep'],
  [11.05, 'rainStep'],
  [11.55, 'rainStep'],
  [12.1, 'rainStep'],
  [MOMENTS.doorsOpen[0] - 0.05, 'doorOpen'],
  [16.35, 'jazzSpill'],
  [19.05, 'rainStep'],
  [19.5, 'rainStep'],
  [19.95, 'rainStep'],
  [20.4, 'rainStep'],
];

/** Cues whose moment falls in (from, to]. */
export function cuesBetween(from: number, to: number): IntroCue[] {
  return INTRO_CUES.filter(([at]) => at > from && at <= to).map(([, cue]) => cue);
}

/** 0..1 progress through beat `index` at `t`. */
export function beatProgress(index: number, t: number): number {
  const beat = INTRO_BEATS[index]!;
  return Math.min(1, Math.max(0, (t - beat.start) / (beat.end - beat.start)));
}

interface IntroStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const browserStorage = (): IntroStorage | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
};

const browserSearch = (): string => {
  try {
    return typeof window === 'undefined' ? '' : window.location.search;
  } catch {
    return '';
  }
};

/**
 * True until the story has been watched or skipped once on this device.
 * `?smoke` (the automated card smoke run) and `?nointro` go straight in.
 */
export function shouldPlayIntro(
  storage: IntroStorage | null = browserStorage(),
  search: string = browserSearch()
): boolean {
  if (!storage) return false;
  const params = new URLSearchParams(search);
  if (params.has('smoke') || params.has('nointro')) return false;
  try {
    return storage.getItem(INTRO_SEEN_KEY) !== '1';
  } catch {
    return false;
  }
}

/**
 * Runs `enter` now, or hands it to `showIntro` to run once the opening story ends,
 * when this is the first entry on the device. Returns true if the story was shown.
 */
export function enterAfterIntro(
  enter: () => void,
  showIntro: (then: () => void) => void,
  storage: IntroStorage | null = browserStorage(),
  search: string = browserSearch()
): boolean {
  if (shouldPlayIntro(storage, search)) {
    showIntro(enter);
    return true;
  }
  enter();
  return false;
}

export function markIntroSeen(storage: IntroStorage | null = browserStorage()): void {
  try {
    storage?.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // Storage disabled: the story may play again next visit.
  }
}

// ---------------------------------------------------------------------------
// Choreography: where everyone is at time t (shared by the 3D alley and tests)
// ---------------------------------------------------------------------------

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0..1 over [a, b] seconds, eased. */
export const span = (t: number, a: number, b: number) => ease((t - a) / (b - a));
/** 0..1 over a [start, end] moment, eased. */
export const during = (t: number, [a, b]: readonly [number, number]) => span(t, a, b);
/** 0..1 over [a, b] seconds, linear. */
const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

export type V3 = readonly [number, number, number];

const lerp3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

/** Where the casino doors stand: the far end of the alley. */
export const DOOR_Z = -6;

/** The crate the briefcase is set on, under the streetlamp; `top` is its lid height. */
export const CRATE = { x: -0.04, z: 0.22, top: 0.6, yaw: 0.06 } as const;

/** The streetlamp head, straight above the crate. */
export const LAMP_HEAD: V3 = [0.02, 3.35, 0.05];

/** Marks on the ground. */
const PLAYER_MARK = { x: 0.46, z: -0.12 };
const COLLECTOR_MARK = { x: -0.66, z: -0.08 };
const ENFORCER_MARK = { x: -0.1, z: -0.36 };

/** Heading (radians about y; 0 faces -z) that looks from one point toward another. */
export const headingTo = (fromX: number, fromZ: number, toX: number, toZ: number) =>
  Math.atan2(-(toX - fromX), -(toZ - fromZ));

const FACE_COLLECTOR = headingTo(PLAYER_MARK.x, PLAYER_MARK.z, COLLECTOR_MARK.x, COLLECTOR_MARK.z);
const FACE_CASE = headingTo(PLAYER_MARK.x, PLAYER_MARK.z, CRATE.x, CRATE.z);
const FACE_DOORS = headingTo(PLAYER_MARK.x, PLAYER_MARK.z, 0, DOOR_Z);
const COLLECTOR_FACE_PLAYER = headingTo(COLLECTOR_MARK.x, COLLECTOR_MARK.z, PLAYER_MARK.x, PLAYER_MARK.z);
/** Facing +z, down the alley toward its mouth (and the camera in chapter 1). */
const FACE_MOUTH = -Math.PI;

export interface Mark {
  x: number;
  z: number;
  yaw: number;
  /** 0..1 how much of a walking stride the legs and arms are in. */
  walk: number;
}

export interface Stage {
  /** Ground position and heading of each figure. */
  player: Mark;
  collector: Mark;
  enforcer: Mark;
  /** The creditors leave the frame for good once chapter 3 ends. */
  creditorsVisible: boolean;
  /** `lens` narrows the field of view below 1 for the close-ups. */
  camera: { position: V3; look: V3; lens: number };
  /** The briefcase: 0 on the crate, 1 in the enforcer's hand; `lid` 0 shut to 1 open. */
  briefcase: { carry: number; lid: number };
  /** 0..1 the bound wad's fall from the player's hand into the case. */
  wadDrop: number;
  /** 0..1 the chip stack's fall into the case. */
  chipsDrop: number;
  /** The last gold chip and the N$25 note in the player's hand. */
  leftoverVisible: boolean;
  /** 0..1 the double doors swinging open. */
  doorsOpen: number;
  /** 0..1 the warm light swelling out of the doors. */
  doorGlow: number;
  /** 0..1 how strongly the overhead streetlamp holds the scene. */
  lampKey: number;
  /** 0..1 a brief dip to black across each cut. */
  cut: number;
  /** 0..1 white-gold fade to the casino at the very end. */
  fade: number;
}

/** Story times of the hard cuts between shots. */
export const CUTS = [INTRO_BEATS[1]!.start, INTRO_BEATS[2]!.start, INTRO_BEATS[3]!.start] as const;
const CUT_HALF = 0.2;

/** Turns `from` toward `to` the short way round. */
const turn = (from: number, to: number, k: number) => {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return from + d * k;
};

function playerMark(t: number): Mark {
  const { x, z } = PLAYER_MARK;
  if (t < MOMENTS.offerCash[0] - 0.25) {
    // Cornered: a half-step back as the creditors close in.
    const flinch = span(t, 1.2, 2.0);
    return { x: x + 0.08 * flinch, z: z + 0.04 * flinch, yaw: FACE_COLLECTOR + 0.1 * flinch, walk: 0 };
  }
  if (t < MOMENTS.playerTurn[0]) {
    // Squares up to the case to hand the money over, then back to the collector.
    const toCase = span(t, 4.2, 4.6) * (1 - span(t, 7.3, 8.0));
    const back = 1 - span(t, 4.2, 4.6);
    return { x: x + 0.08 * back, z: z + 0.04 * back, yaw: lerp(FACE_COLLECTOR, FACE_CASE, toCase * 0.35), walk: 0 };
  }
  if (t < MOMENTS.walkIn[0]) {
    // Turns from the departing creditors toward the casino doors.
    const k = during(t, MOMENTS.playerTurn);
    return { x, z, yaw: turn(FACE_COLLECTOR, FACE_DOORS, k), walk: k > 0 && k < 1 ? 0.35 : 0 };
  }
  // Walks into the light: a couple of accelerating steps, then a steady purposeful stride.
  const go = ramp(t, MOMENTS.walkIn[0], INTRO_SECONDS);
  const accel = 0.14;
  const travelled = (go < accel ? (go * go) / (2 * accel) : go - accel / 2) / (1 - accel / 2);
  const px = lerp(x, 0.06, ease(go));
  const pz = lerp(z, DOOR_Z + 1.0, travelled);
  return { x: px, z: pz, yaw: headingTo(px, pz, 0, DOOR_Z), walk: ease(Math.min(1, go / accel)) };
}

function collectorMark(t: number): Mark {
  const [a0, a1] = MOMENTS.creditorsArrive;
  const from = { x: -2.6, z: -1.6 };
  if (t < MOMENTS.creditorsTurn[0]) {
    const k = ramp(t, a0, a1 - 0.3);
    const travel = headingTo(from.x, from.z, COLLECTOR_MARK.x, COLLECTOR_MARK.z);
    // Leans in on the player as he talks.
    const press = span(t, 1.9, 2.5) * 0.12 + span(t, 4.4, 5.0) * 0.06 - span(t, 7.8, 8.6) * 0.18;
    return {
      x: lerp(from.x, COLLECTOR_MARK.x + press, ease(k)),
      z: lerp(from.z, COLLECTOR_MARK.z, ease(k)),
      yaw: turn(travel, COLLECTOR_FACE_PLAYER, span(t, a1 - 0.6, a1)),
      walk: t > a0 && t < a1 - 0.35 ? 1 - span(t, a1 - 0.75, a1 - 0.35) : 0,
    };
  }
  const leave = ramp(t, MOMENTS.creditorsLeave[0], MOMENTS.creditorsLeave[1]);
  return {
    x: lerp(COLLECTOR_MARK.x, -0.78, ease(leave * 3)),
    z: lerp(COLLECTOR_MARK.z, 5.4, leave),
    yaw: turn(COLLECTOR_FACE_PLAYER, FACE_MOUTH, during(t, MOMENTS.creditorsTurn)),
    walk: t > MOMENTS.creditorsLeave[0] ? 1 : span(t, MOMENTS.creditorsTurn[0] + 0.2, MOMENTS.creditorsLeave[0]) * 0.4,
  };
}

function enforcerMark(t: number): Mark {
  const [a0, a1] = MOMENTS.creditorsArrive;
  const from = { x: -2.95, z: -2.4 };
  if (t < MOMENTS.caseLift[1]) {
    const k = ramp(t, a0 + 0.1, a1);
    const travel = headingTo(from.x, from.z, ENFORCER_MARK.x, ENFORCER_MARK.z);
    return {
      x: lerp(from.x, ENFORCER_MARK.x, ease(k)),
      z: lerp(from.z, ENFORCER_MARK.z, ease(k)),
      yaw: turn(travel, FACE_MOUTH, span(t, a1 - 0.35, a1 + 0.15)),
      walk: t > a0 + 0.1 && t < a1 - 0.1 ? 1 - span(t, a1 - 0.45, a1 - 0.1) : 0,
    };
  }
  // Case in hand, he steps back beside his boss; then the long walk out.
  const aside = span(t, MOMENTS.caseLift[1], MOMENTS.caseLift[1] + 0.75);
  const leave = ramp(t, MOMENTS.creditorsLeave[0] + 0.1, MOMENTS.creditorsLeave[1]);
  const asideMark = { x: -1.2, z: -0.55 };
  return {
    x: lerp(lerp(ENFORCER_MARK.x, asideMark.x, aside), -1.32, span(t, MOMENTS.creditorsTurn[0], MOMENTS.creditorsLeave[0] + 0.4)),
    z: lerp(lerp(ENFORCER_MARK.z, asideMark.z, aside), 4.4, leave),
    yaw: FACE_MOUTH - 0.55 * Math.sin(Math.PI * aside),
    walk: Math.max(aside > 0 && aside < 1 ? 0.7 : 0, t > MOMENTS.creditorsLeave[0] + 0.1 ? 1 : 0),
  };
}

/** The camera, shot by shot. */
function cameraAt(t: number, player: Mark): Stage['camera'] {
  const [b1, b2, b3, b4, b5] = INTRO_BEATS.map((b) => b.start) as [number, number, number, number, number];
  if (t < b2) {
    // 1. Establishing: high and wide down the rainy alley, the marquee behind; a slow push in
    // as the creditors step into the lamplight around the cornered player.
    const k = span(t, b1, b2);
    return {
      position: lerp3([0.7, 2.3, 5.8], [0.5, 1.7, 3.35], k),
      look: lerp3([0.05, 1.75, -3.0], [-0.05, 1.12, -0.2], k),
      lens: 1,
    };
  }
  if (t < b3) {
    // 2. Medium two-shot under the lamp, from the player's side: the money into the case.
    const k = span(t, b2, b3);
    return {
      position: lerp3([0.8, 1.56, 2.55], [0.64, 1.48, 2.22], k),
      look: lerp3([-0.06, 1.12, -0.08], [-0.05, 1.04, 0.0], k),
      lens: 1,
    };
  }
  if (t < b4) {
    // 3. Reverse low medium shot from the doors' side; they walk off into the fog, then the
    // lens settles on the player alone.
    const k = span(t, b3, b3 + 2.4);
    const settle = span(t, 11.4, b4);
    const wide = lerp3([0.32, 0.66, -2.75], [0.38, 0.72, -2.5], k);
    const tight: V3 = [player.x + 0.3, 1.5, player.z - 1.95];
    return {
      position: lerp3(wide, tight, settle),
      look: lerp3(lerp3([-0.12, 1.28, 0.0], [-0.42, 1.32, 1.1], k), [player.x, 1.36, player.z], settle),
      lens: lerp(1, 0.9, settle),
    };
  }
  if (t < b5) {
    // 4. Hero medium close-up from the front (chip and note cupped in both hands, the face
    // above), then a slow orbit round the player's right shoulder that reveals the doors
    // swinging open ahead.
    const push = span(t, b4, MOMENTS.orbit[0]);
    const k = during(t, MOMENTS.orbit);
    const angle = lerp(0.22, ORBIT_END.angle, k);
    const radius = lerp(lerp(1.8, 1.5, push), ORBIT_END.radius, k);
    const height = lerp(1.52, ORBIT_END.height, k);
    const chest: V3 = [player.x, lerp(1.3, 1.34, push), player.z];
    return {
      position: [player.x + Math.sin(angle) * radius, height, player.z - Math.cos(angle) * radius],
      look: lerp3(chest, aheadOf(player), span(t, 16.0, MOMENTS.orbit[1])),
      lens: lerp(0.92, 1, k),
    };
  }
  // 5. Tracking behind the player's shoulder all the way through the doors.
  const settle = span(t, b5, b5 + 1.0);
  const a = ORBIT_END.angle;
  const orbitEnd: V3 = [player.x + Math.sin(a) * ORBIT_END.radius, ORBIT_END.height, player.z - Math.cos(a) * ORBIT_END.radius];
  const track: V3 = [player.x + 0.5, 1.6, player.z + 1.6];
  return {
    position: lerp3(orbitEnd, track, settle),
    look: lerp3(aheadOf(player), [0.02, 1.5, DOOR_Z], settle),
    lens: 1,
  };
}

/** Where the chapter 4 orbit comes to rest, behind the player's right shoulder. */
const ORBIT_END = { angle: 2.55, radius: 1.95, height: 1.72 };
/** A point up the alley in front of the player, between them and the doors. */
const aheadOf = (player: Mark): V3 => [player.x * 0.5, 1.85, player.z - 3.2];

/** Everyone's marks at `t`, as a pure function of story time. */
export function stageAt(t: number): Stage {
  const player = playerMark(t);
  const collector = collectorMark(t);
  const enforcer = enforcerMark(t);

  const carry = t < 5 ? 1 - during(t, MOMENTS.caseDown) : during(t, MOMENTS.caseLift);
  const lid = during(t, MOMENTS.caseOpen) * (1 - during(t, MOMENTS.caseShut));

  let cut = 0;
  for (const at of CUTS) cut = Math.max(cut, 1 - Math.abs(t - at) / CUT_HALF);

  return {
    player,
    collector,
    enforcer,
    creditorsVisible: t < INTRO_BEATS[3]!.start,
    camera: cameraAt(t, player),
    briefcase: { carry, lid },
    wadDrop: ramp(t, MOMENTS.cashRelease, MOMENTS.cashLand),
    chipsDrop: ramp(t, MOMENTS.chipsRelease, MOMENTS.chipsLand),
    leftoverVisible: t >= MOMENTS.leftover[0] && t < MOMENTS.pocketChip[1] - 0.08,
    doorsOpen: during(t, MOMENTS.doorsOpen),
    doorGlow: 0.3 + 0.12 * span(t, 11.5, 13.5) + 0.45 * during(t, MOMENTS.doorsOpen) + 0.4 * span(t, 19, INTRO_SECONDS),
    lampKey: 1 - 0.35 * span(t, 15.5, 18.5),
    cut: Math.max(0, cut) * 0.92,
    fade: span(t, INTRO_SECONDS - 0.85, INTRO_SECONDS),
  };
}

// ---------------------------------------------------------------------------
// Loose bills: a few notes shaken loose as the wad goes in, fluttering down
// ---------------------------------------------------------------------------

export interface FallingBill {
  position: V3;
  /** Euler XYZ; (0, y, 0) lies flat. */
  rotation: V3;
  visible: boolean;
}

/** Where each loose bill comes to rest, and how long it takes to get there. */
const BILL_FLIGHTS: ReadonlyArray<{ delay: number; time: number; land: V3; spin: number; inCase: boolean }> = [
  { delay: 0.0, time: 0.9, land: [CRATE.x - 0.1, CRATE.top + 0.052, CRATE.z + 0.06], spin: 1.1, inCase: true },
  { delay: 0.08, time: 1.1, land: [CRATE.x + 0.06, CRATE.top + 0.054, CRATE.z - 0.04], spin: -1.6, inCase: true },
  { delay: 0.14, time: 1.75, land: [0.42, 0.006, 0.55], spin: 2.2, inCase: false },
  { delay: 0.22, time: 2.05, land: [0.05, 0.006, 0.78], spin: -2.7, inCase: false },
  { delay: 0.3, time: 1.95, land: [-0.48, 0.006, 0.5], spin: 1.9, inCase: false },
  { delay: 0.4, time: 2.3, land: [0.75, 0.006, 0.2], spin: -2.4, inCase: false },
];

export const LOOSE_BILLS = BILL_FLIGHTS.length;

/** Where the wad is let go: just above the open case, on the player's side. */
export const RELEASE_POINT: V3 = [CRATE.x + 0.12, CRATE.top + 0.42, CRATE.z + 0.05];

/** Bill `i` at time `t`: tumbling and swaying as it falls, then lying flat where it lands. */
export function billAt(i: number, t: number): FallingBill {
  const f = BILL_FLIGHTS[i]!;
  const start = MOMENTS.cashRelease + f.delay;
  const k = ramp(t, start, start + f.time);
  // Bills in the case vanish with the lid; the ones in the gutter stay put.
  const visible = t >= start && (!f.inCase || t < MOMENTS.caseShut[1] - 0.05);
  const fall = 1 - (1 - k) * (1 - k);
  const sway = Math.sin(k * Math.PI * 3 + i) * 0.11 * (1 - k);
  const drift = Math.cos(k * Math.PI * 2.4 + i * 1.7) * 0.07 * (1 - k);
  const [sx, sy, sz] = RELEASE_POINT;
  const [lx, ly, lz] = f.land;
  return {
    position: [lerp(sx, lx, k) + sway, lerp(sy, ly, fall), lerp(sz, lz, k) + drift],
    rotation: [Math.sin(k * 9 + i) * 0.9 * (1 - k), f.spin * k + i, Math.cos(k * 7 + i * 2) * 0.8 * (1 - k)],
    visible,
  };
}
