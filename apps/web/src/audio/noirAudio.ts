/**
 * Late-night noir jazz and table SFX on plain WebAudio.
 *
 * Real recordings (Kenney Casino Audio SFX, CC0; three CC-BY jazz tracks, see
 * public/CREDITS.md) are fetched and decoded lazily and never block anything. Until a sample
 * has decoded (or when there is no fetch, no decodeAudioData, or the network is down) every cue
 * and the band fall back to the synthesised versions below, so the house is never silent.
 */
import type {
  StageShowPhase,
  StageShowStateEvent,
  StageSoloInstrument,
} from '@velvet-noir/shared-events';
import { AUDIO_KEYS, uiStore } from '../store/uiStore';
import { BAR, STAGE } from '../three/world/layout';

export type SfxName =
  | 'chip'
  | 'card'
  | 'cardFlip'
  | 'win'
  | 'spin'
  | 'slotStop'
  | 'slotNearMiss'
  | 'drink'
  | 'toast'
  | 'wheel'
  | 'fret'
  | 'applause'
  | 'lose'
  | 'bust'
  | 'turn'
  | 'tick'
  | 'shuffle'
  | 'allin'
  | 'jackpot'
  | 'levelup'
  | 'mission'
  | 'click'
  | 'step'
  | 'sip'
  | 'dice'
  | 'diceTap'
  | 'wheelTick';

/** Who is talking in the opening story: a speech blip per syllable, never a recording. */
export type TalkSpeaker = 'collector' | 'player';

/** One-shot cues for the opening story. */
export type IntroCue =
  | 'rainStep'
  | 'latchOpen'
  | 'cashSnatch'
  | 'chipsDrop'
  | 'briefcaseSnap'
  | 'doorOpen'
  | 'jazzSpill';

/** Every opening-story cue, in the order the story first uses them. */
export const INTRO_CUE_NAMES: readonly IntroCue[] = [
  'rainStep',
  'latchOpen',
  'cashSnatch',
  'chipsDrop',
  'briefcaseSnap',
  'doorOpen',
  'jazzSpill',
];

/** Level of the opening story's rain bed, under the SFX fader: a hush, never a roar. */
export const INTRO_RAIN_LEVEL = 0.05;

/**
 * Vowel formants (F1, F2 in Hz) the speech blips cycle through, so a line murmurs
 * like words heard through rain rather than one buzzing tone.
 */
export const BLIP_VOWELS: ReadonlyArray<readonly [number, number]> = [
  [730, 1090], // ah
  [570, 840], // aw
  [530, 1840], // eh
  [640, 1190], // uh
  [400, 1600], // ih-ish, kept low so it never whistles
  [450, 1030], // oh
];

/** Pitch range (Hz) and character of each speaker's murmur. */
export const TALK_VOICES = {
  collector: { low: 112, high: 136, wave: 'sawtooth', formantScale: 0.82, peak: 0.16, lowpass: 1500 },
  player: { low: 188, high: 222, wave: 'triangle', formantScale: 1.0, peak: 0.15, lowpass: 2600 },
} as const satisfies Record<TalkSpeaker, { low: number; high: number; wave: OscillatorType; formantScale: number; peak: number; lowpass: number }>;

export interface SpatialMix {
  /** Band level, 0..1.2. */
  music: number;
  /** Low-pass corner on the band: muffled across the hall, open by the stage. */
  brightness: number;
  /** Level of the glass-and-ice ambience from the bar, 0..1. */
  bar: number;
  /** Stereo pan (-0.85..0.85) toward the jazz stage relative to listener yaw. */
  stagePan: number;
  /** Stereo pan (-0.85..0.85) toward the Velvet Bar relative to listener yaw. */
  barPan: number;
  /** Room crowd bed level, softened when seated. */
  roomBed: number;
}

/** Stereo pan (-0.85..0.85) of a world point `(tx, tz)` from listener `(x, z, yaw)`. */
export function stereoPanTo(x: number, z: number, yaw: number, tx: number, tz: number): number {
  const dx = tx - x;
  const dz = tz - z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return 0;
  // Camera forward when yaw=0 is (0, -1), right vector is (cos(yaw), -sin(yaw)).
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const dot = (dx * rx + dz * rz) / dist;
  return Math.max(-0.85, Math.min(0.85, dot * 0.85));
}

/** Where I stand, turned into what I hear and which ear it favours. */
export function spatialMix(x: number, z: number, seated = false, yaw = 0): SpatialMix {
  const near = (distance: number, full: number, gone: number) =>
    Math.min(1, Math.max(0, (gone - distance) / (gone - full)));
  const stage = near(Math.hypot(x - STAGE.x, z - STAGE.z), 4, 28);
  // The counter runs along z, so distance is to its nearest point.
  const dz = Math.max(0, Math.abs(z - BAR.z) - BAR.length / 2);
  const bar = near(Math.hypot(x - BAR.x, dz), 1.5, 11) ** 2;
  // A seated player attends to the felt; the room recedes a little.
  const hush = seated ? 0.82 : 1;
  return {
    music: (0.5 + stage * 0.7) * hush,
    brightness: 1600 + stage ** 2 * 10_400,
    bar: bar * hush,
    stagePan: stereoPanTo(x, z, yaw, STAGE.x, STAGE.z),
    barPan: stereoPanTo(x, z, yaw, BAR.x, BAR.z),
    roomBed: seated ? 0.14 : 0.24,
  };
}

const MUTE_KEY = 'vn.soundMuted';

/** The house tempo when no show is on. */
export const BPM = 74;
export const BAR_SECONDS = (60 / BPM) * 4;
/** What the band will actually play, whatever the stage asks. */
export const TEMPO_RANGE = { min: 68, max: 156 } as const;
const TICK_MS = 200;
const AMBIENCE_TICK_MS = 450;
/** Wide enough to survive the one-second timer throttle of a background tab. */
const LOOKAHEAD_SECONDS = 1.6;

const SFX_BASE = '/audio/sfx/';
const chipUrls = [1, 2, 3].map((n) => `${SFX_BASE}chip-${n}.mp3`);
const cardUrls = [1, 2, 3].map((n) => `${SFX_BASE}card-${n}.mp3`);
const shuffleUrls = [1, 2].map((n) => `${SFX_BASE}shuffle-${n}.mp3`);
const diceUrls = [1, 2, 3].map((n) => `${SFX_BASE}dice-${n}.mp3`);
/** A single resin die tapping the felt / wood rail: crisp click, felt body, no chip ring. */
const diceTapUrls = [1, 2].map((n) => `${SFX_BASE}dice-tap-${n}.mp3`);
const winUrls = [1, 2].map((n) => `${SFX_BASE}win-${n}.mp3`);
const loseUrls = [1, 2].map((n) => `${SFX_BASE}lose-${n}.mp3`);
const applauseUrls = [1, 2].map((n) => `${SFX_BASE}applause-${n}.mp3`);
const wheelTickUrls = [1, 2].map((n) => `${SFX_BASE}wheel-tick-${n}.mp3`);
const slotStopUrls = [1, 2].map((n) => `${SFX_BASE}slot-stop-${n}.mp3`);
const stepUrls = [1, 2].map((n) => `${SFX_BASE}step-${n}.mp3`);
const CHIPS_STACK_URL = `${SFX_BASE}chips-stack.mp3`;
const AMBIENCE_BED_URL = `${SFX_BASE}ambience-floor.mp3`;

/** Cues that play a recording once it has decoded: which files, pitch spread, level, reverb send, durationMs. */
interface SampleCue {
  urls: readonly string[];
  rate: readonly [number, number];
  level: number;
  send: number;
  tailMs?: number;
}
const SAMPLE_CUES: Partial<Record<SfxName, SampleCue>> = {
  chip: { urls: chipUrls, rate: [0.94, 1.06], level: 0.95, send: 0.18 },
  card: { urls: cardUrls, rate: [0.96, 1.05], level: 0.9, send: 0.12 },
  cardFlip: { urls: [`${SFX_BASE}card-flip.mp3`], rate: [0.97, 1.04], level: 0.85, send: 0.12 },
  shuffle: { urls: shuffleUrls, rate: [0.98, 1.02], level: 0.85, send: 0.12 },
  dice: { urls: diceUrls, rate: [0.94, 1.06], level: 0.9, send: 0.16 },
  diceTap: { urls: diceTapUrls, rate: [0.96, 1.04], level: 0.8, send: 0.1 },
  win: { urls: winUrls, rate: [0.98, 1.02], level: 0.85, send: 0.28, tailMs: 3600 },
  jackpot: { urls: [`${SFX_BASE}jackpot.mp3`], rate: [1, 1], level: 0.92, send: 0.35, tailMs: 5200 },
  lose: { urls: loseUrls, rate: [0.97, 1.03], level: 0.72, send: 0.16 },
  bust: { urls: [`${SFX_BASE}bust.mp3`], rate: [0.97, 1.03], level: 0.78, send: 0.18 },
  applause: { urls: applauseUrls, rate: [0.96, 1.04], level: 0.72, send: 0.28, tailMs: 4200 },
  wheel: { urls: [`${SFX_BASE}wheel-spin.mp3`], rate: [0.98, 1.02], level: 0.78, send: 0.15, tailMs: 4200 },
  wheelTick: { urls: wheelTickUrls, rate: [0.95, 1.05], level: 0.7, send: 0.08 },
  spin: { urls: [`${SFX_BASE}slot-spin.mp3`], rate: [0.98, 1.02], level: 0.75, send: 0.14, tailMs: 3400 },
  slotStop: { urls: slotStopUrls, rate: [0.96, 1.04], level: 0.8, send: 0.12 },
  slotNearMiss: { urls: [`${SFX_BASE}slot-near-miss.mp3`], rate: [1, 1], level: 0.75, send: 0.2 },
  drink: { urls: [`${SFX_BASE}drink-pour.mp3`], rate: [0.97, 1.03], level: 0.75, send: 0.16 },
  toast: { urls: [`${SFX_BASE}glass-clink.mp3`], rate: [0.98, 1.02], level: 0.85, send: 0.3 },
  sip: { urls: [`${SFX_BASE}sip.mp3`], rate: [0.96, 1.04], level: 0.7, send: 0.12 },
  step: { urls: stepUrls, rate: [0.92, 1.08], level: 0.52, send: 0.1 },
};
const SFX_SAMPLE_URLS: readonly string[] = [
  ...chipUrls,
  CHIPS_STACK_URL,
  AMBIENCE_BED_URL,
  ...cardUrls,
  `${SFX_BASE}card-flip.mp3`,
  ...shuffleUrls,
  ...diceUrls,
  ...diceTapUrls,
  ...winUrls,
  `${SFX_BASE}jackpot.mp3`,
  ...loseUrls,
  `${SFX_BASE}bust.mp3`,
  ...applauseUrls,
  `${SFX_BASE}wheel-spin.mp3`,
  ...wheelTickUrls,
  `${SFX_BASE}slot-spin.mp3`,
  ...slotStopUrls,
  `${SFX_BASE}slot-near-miss.mp3`,
  `${SFX_BASE}drink-pour.mp3`,
  `${SFX_BASE}glass-clink.mp3`,
  `${SFX_BASE}sip.mp3`,
  ...stepUrls,
  `${SFX_BASE}allin.mp3`,
];

const MUSIC_BASE = '/audio/music/';
/** Original synthesized house set (no solo stem). */
const HOUSE_LOUNGE = `${MUSIC_BASE}house-lounge.mp3`;
/** Original synthesized torch ballad, paired with its sample-locked solo stem (same length & key). */
const GOLDEN_BALLAD = `${MUSIC_BASE}golden-ballad.mp3`;
/** CC-licensed recordings (see public/CREDITS.md). Played as-is: never stemmed, never re-pitched. */
const BAR_JAZZ = `${MUSIC_BASE}bar-jazz.mp3`;
const COFFEE_BLACK = `${MUSIC_BASE}coffee-black.mp3`;
const ACOUSTIC_JAZZ = `${MUSIC_BASE}acoustic-jazz.mp3`;

/** The three genuine CC-licensed jazz recordings wired to stage acts. */
export const CC_MUSIC_TRACKS: readonly string[] = [BAR_JAZZ, COFFEE_BLACK, ACOUSTIC_JAZZ];

const MUSIC_BY_ACT: Readonly<Record<string, string>> = {
  'velvet-midnight-quartet': BAR_JAZZ,
  'scarlet-brass-ensemble': COFFEE_BLACK,
  'onyx-moon-trio': ACOUSTIC_JAZZ,
  'golden-hour-solo': GOLDEN_BALLAD,
};

export interface TrackMeta {
  /** The recording's own tempo (measured), which is what the band is heard playing. */
  bpm: number;
  /** A stem rendered on the same grid, length and key as the track; null for recordings. */
  soloUrl: string | null;
}

export const TRACK_META: Readonly<Record<string, TrackMeta>> = {
  [HOUSE_LOUNGE]: { bpm: 74, soloUrl: null },
  [GOLDEN_BALLAD]: { bpm: 72, soloUrl: `${MUSIC_BASE}golden-ballad-solo.mp3` },
  [BAR_JAZZ]: { bpm: 147, soloUrl: null },
  [COFFEE_BLACK]: { bpm: 150, soloUrl: null },
  [ACOUSTIC_JAZZ]: { bpm: 134, soloUrl: null },
};

/**
 * Recordings always play at their natural speed: re-rating a buffer transposes it, so a
 * solo or encore would land +2..+3 semitones sharp against everything else in the room.
 */
export const TRACK_PLAYBACK_RATE = 1;

/** Featured phases lift the recording's warm mix a touch instead of speeding it up. */
export const phaseMixLift = (phase: StageShowPhase | null): number =>
  phase === 'ENCORE' ? 1.12 : phase === 'SOLO' ? 1.06 : 1;

/** The recording behind an act; the house set (no show) and unknown acts get House Lounge. */
export const musicTrackFor = (actId: string | null): string =>
  (actId && MUSIC_BY_ACT[actId]) || HOUSE_LOUNGE;

/** Level of a recorded track under the spatial stage gain, and its send into the hall reverb. */
const JAZZ_LEVEL = 0.8;
const SOLO_LEVEL = 0.72;
const JAZZ_SEND = 0.22;
/** Time constant for a ~1.2s crossfade between synth and recording, or one recording and the next. */
const CROSSFADE_TC = 0.3;
const CROSSFADE_SECONDS = 1.2;
/** A failing asset is retried at most this often per context, so offline never loops. */
const MAX_LOAD_ATTEMPTS = 2;

interface Chord {
  name: string;
  /** Rootless Rhodes voicing. */
  keys: readonly number[];
  /** Four quarter notes; the last one leans into the next bar's root. */
  walk: readonly [number, number, number, number];
}

// ii–V–i–VI in C minor, then the same turn in F minor and back again.
export const PROGRESSION: readonly Chord[] = [
  { name: 'Dm7b5', keys: [53, 56, 60, 62], walk: [38, 41, 44, 42] },
  { name: 'G7b9', keys: [53, 56, 59, 62], walk: [43, 41, 38, 37] },
  { name: 'Cm9', keys: [51, 55, 58, 62], walk: [36, 38, 39, 45] },
  { name: 'Abmaj7', keys: [51, 55, 60, 63], walk: [44, 43, 41, 42] },
  { name: 'Gm7b5', keys: [53, 58, 61, 65], walk: [43, 46, 49, 47] },
  { name: 'C7b9', keys: [52, 55, 58, 61], walk: [36, 40, 43, 40] },
  { name: 'Fm9', keys: [51, 55, 56, 60], walk: [41, 43, 44, 36] },
  { name: 'G7alt', keys: [53, 56, 59, 63], walk: [43, 47, 41, 39] },
];

/** Muted-horn phrases as [beat, midi, beats], keyed by bar of the progression. */
type Phrase = ReadonlyArray<readonly [number, number, number]>;
const PHRASES: ReadonlyArray<Partial<Record<number, Phrase>>> = [
  {
    1: [[1.66, 71, 0.34], [2, 74, 0.66], [2.66, 68, 1.2]],
    2: [[0, 67, 2.2], [2.66, 70, 0.34], [3, 74, 0.9]],
    6: [[0.66, 68, 0.34], [1, 72, 1], [2.66, 67, 0.34], [3, 65, 0.9]],
  },
  {
    0: [[2, 65, 0.66], [2.66, 68, 0.34], [3, 72, 1]],
    3: [[0, 75, 1.6], [1.66, 72, 0.34], [2, 70, 0.66], [2.66, 67, 1.2]],
    5: [[1, 73, 0.66], [1.66, 70, 0.34], [2, 67, 1.8]],
    7: [[0, 71, 0.66], [0.66, 68, 0.34], [1, 65, 0.66], [1.66, 63, 2]],
  },
];

export const midiToHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

const chord = (
  name: string,
  keys: readonly number[],
  walk: Chord['walk']
): Chord => ({ name, keys, walk });

/** How the rhythm section carries a tune. */
type Feel = 'lounge' | 'swing' | 'bop' | 'ballad';

interface Songbook {
  feel: Feel;
  progression: readonly Chord[];
}

const LOUNGE_SONGS: Songbook = { feel: 'lounge', progression: PROGRESSION };

/** One book per act on the house bill (`JAZZ_SHOW_ACTS`). */
const SONGBOOK: Readonly<Record<string, Songbook>> = {
  // Cool jazz: the house turn.
  'velvet-midnight-quartet': LOUNGE_SONGS,
  // Big band: a bright I–vi–ii–V in B-flat.
  'scarlet-brass-ensemble': {
    feel: 'swing',
    progression: [
      chord('Bb6', [53, 55, 58, 62], [34, 38, 41, 43]),
      chord('G7', [53, 55, 59, 62], [43, 41, 38, 35]),
      chord('Cm7', [51, 55, 58, 60], [36, 39, 43, 42]),
      chord('F9', [51, 55, 57, 60], [41, 39, 36, 33]),
      chord('Dm7', [53, 57, 60, 62], [38, 41, 45, 44]),
      chord('G7b9', [53, 56, 59, 62], [43, 38, 35, 37]),
      chord('Cm7', [51, 55, 58, 60], [36, 38, 39, 42]),
      chord('F13', [51, 57, 60, 62], [41, 45, 43, 45]),
    ],
  },
  // Hard bop: a minor blues in F.
  'onyx-moon-trio': {
    feel: 'bop',
    progression: [
      chord('Fm11', [51, 56, 58, 63], [41, 44, 46, 48]),
      chord('Fm11', [51, 56, 58, 63], [41, 39, 36, 35]),
      chord('Bbm9', [56, 60, 61, 65], [46, 44, 41, 43]),
      chord('Fm11', [51, 56, 58, 63], [41, 44, 43, 38]),
      chord('Db9', [53, 56, 59, 63], [37, 41, 44, 43]),
      chord('C7#9', [52, 58, 63, 66], [36, 40, 43, 42]),
      chord('Fm11', [51, 56, 58, 63], [41, 44, 48, 46]),
      chord('C7alt', [52, 56, 58, 63], [36, 46, 44, 40]),
    ],
  },
  // Torch ballad: slow, lush sevenths in E-flat.
  'golden-hour-solo': {
    feel: 'ballad',
    progression: [
      chord('Ebmaj9', [55, 58, 62, 65], [39, 43, 46, 43]),
      chord('Cm9', [51, 55, 58, 62], [36, 39, 43, 39]),
      chord('Fm9', [56, 60, 63, 67], [41, 44, 48, 44]),
      chord('Bb13sus', [56, 60, 63, 67], [34, 41, 46, 38]),
      chord('Gm7', [53, 58, 62, 65], [43, 46, 50, 46]),
      chord('Abmaj9', [55, 58, 60, 63], [44, 48, 51, 48]),
      chord('Abm6', [53, 56, 59, 63], [44, 47, 51, 47]),
      chord('Eb6/9', [55, 58, 60, 65], [39, 46, 43, 39]),
    ],
  },
};

/** What the band is doing: derived from the stage, or the quiet house set without one. */
export interface Arrangement {
  actId: string | null;
  bpm: number;
  phase: StageShowPhase | null;
  /** Who is out front: only during a solo or an encore. */
  lead: StageSoloInstrument | null;
  /** Intermission: the stand is empty and only the room is heard. */
  resting: boolean;
  feel: Feel;
  progression: readonly Chord[];
}

export function arrangementFor(
  show: Pick<StageShowStateEvent, 'actId' | 'bpm' | 'phase' | 'soloInstrument'> | null
): Arrangement {
  const book = (show && SONGBOOK[show.actId]) || LOUNGE_SONGS;
  const bpm =
    show && Number.isFinite(show.bpm)
      ? Math.min(TEMPO_RANGE.max, Math.max(TEMPO_RANGE.min, show.bpm))
      : BPM;
  const featured = show?.phase === 'SOLO' || show?.phase === 'ENCORE';
  return {
    actId: show?.actId ?? null,
    bpm,
    phase: show?.phase ?? null,
    lead: show && featured ? show.soloInstrument : null,
    resting: show?.phase === 'INTERMISSION',
    ...book,
  };
}

/** Level of one player against the others: forward when leading, back when another does. */
export const stemLevel = (lead: StageSoloInstrument | null, player: StageSoloInstrument): number =>
  lead === null ? 1 : lead === player ? 1.6 : 0.6;

export type ContextFactory = () => AudioContext | null;

const browserContext: ContextFactory = () => {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
};

/** Where the band is, so the performers on stage can play along. */
export interface BeatPhase {
  bpm: number;
  /** Beats since the band struck up (fractional). */
  beat: number;
  /** 0..1 through the current beat. */
  phase: number;
  /** 0..3 within the bar. */
  beatInBar: number;
  /** False when silent: the numbers then follow the wall clock at the same tempo. */
  playing: boolean;
}

/** Everything that outlives mute and unmute. */
interface Rig {
  master: GainNode;
  glue: DynamicsCompressorNode;
  /** SFX and room ambience, under the SFX fader. */
  sfx: GainNode;
  /** One fixed send into the reverb for any effect that wants a tail. */
  sfxSend: GainNode;
  /** The band and its reverb send, under the music fader. */
  music: GainNode;
  musicSend: GainNode;
  /** Dynamic music ducking gain for big win/jackpot/allin stingers. */
  musicDuck: GainNode;
  noise: AudioBuffer;
  /** The band passes through these on its way out, so distance and direction shape it. */
  stage: GainNode;
  air: BiquadFilterNode;
  stageSend: GainNode;
  stagePan: StereoPannerNode | null;
  ambience: GainNode;
  barPan: StereoPannerNode | null;
  roomBed: GainNode;
}

/** The band's own nodes, thrown away on mute so no tail resurfaces later. */
interface Band {
  bus: GainNode;
  /** Synth level on the way to the room filter: faded out while a recording carries the music. */
  synth: GainNode;
  /** The same fader for the synth's reverb sends. */
  synthSend: GainNode;
  keys: BiquadFilterNode;
  bass: BiquadFilterNode;
  brush: BiquadFilterNode;
  horn: GainNode;
  /** The intermission's glasses and murmur, on the same road as the band. */
  room: GainNode;
  echo: DelayNode;
  tremolo: OscillatorNode;
}

/** A recorded track currently carrying the music, looping through the stage chain. */
interface Jazz {
  url: string;
  source: AudioBufferSourceNode;
  fade: GainNode;
  send: GainNode;
  startedAt: number;
  trackBpm: number;
  soloUrl: string | null;
  soloSource: AudioBufferSourceNode | null;
  soloFade: GainNode | null;
}

interface FloorAmbience {
  source: AudioBufferSourceNode;
  fade: GainNode;
}

export function createNoirAudio(factory: ContextFactory = browserContext) {
  let ctx: AudioContext | null = null;
  let rig: Rig | null = null;
  let band: Band | null = null;
  let loop: ReturnType<typeof setInterval> | null = null;
  let ambienceLoop: ReturnType<typeof setInterval> | null = null;
  let floorBed: FloorAmbience | null = null;
  let bar = 0;
  let nextBarAt = 0;
  /** Bars since the current act struck up, so each act starts at the top of its tune. */
  let formBar = 0;
  let arrangement = arrangementFor(null);
  /** Bars already scheduled, so the beat stays continuous across tempo changes. */
  let timeline: Array<{ at: number; beat: number; seconds: number }> = [];
  let muted = false;
  let volume = 0.5;
  let musicVolume = 1;
  let sfxVolume = 1;
  let musicMuted = false;
  let sfxMuted = false;
  let winGate: (() => boolean) | null = null;
  let duckTimer: ReturnType<typeof setTimeout> | null = null;
  // The middle of the hall until the walker reports in.
  let mix: SpatialMix = { music: 1, brightness: 12_000, bar: 0, stagePan: 0, barPan: 0, roomBed: 0.24 };

  const impulse = (audio: AudioContext, seconds: number): AudioBuffer => {
    const length = Math.floor(audio.sampleRate * seconds);
    const buffer = audio.createBuffer(2, length, audio.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
    }
    return buffer;
  };

  /** Decoded recordings, per instance and per context. */
  const samples = new Map<string, AudioBuffer>();
  const inflight = new Map<string, Promise<void>>();
  const attempts = new Map<string, number>();
  let jazz: Jazz | null = null;

  /**
   * Fetches and decodes one recording. Never throws and never blocks: any failure (no fetch,
   * no decodeAudioData, offline, bad file, context gone) just leaves the synthesised cue in use.
   */
  const loadSample = (url: string): Promise<void> => {
    const audio = ctx;
    if (!audio || samples.has(url)) return Promise.resolve();
    const pending = inflight.get(url);
    if (pending) return pending;
    if (typeof fetch === 'undefined' || typeof audio.decodeAudioData !== 'function') {
      return Promise.resolve();
    }
    const tries = attempts.get(url) ?? 0;
    if (tries >= MAX_LOAD_ATTEMPTS) return Promise.resolve();
    attempts.set(url, tries + 1);

    let task: Promise<void> | undefined;
    task = (async () => {
      // Yield first, so `task` is assigned before any synchronous failure reaches `finally`.
      await null;
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`audio ${url}: ${response.status}`);
        const raw = await response.arrayBuffer();
        const buffer = await new Promise<AudioBuffer>((resolve, reject) => {
          // Older Safari only takes callbacks; modern engines return a promise.
          const result = audio.decodeAudioData(raw, resolve, reject) as unknown;
          if (result && typeof (result as Promise<AudioBuffer>).then === 'function') {
            (result as Promise<AudioBuffer>).then(resolve, reject);
          }
        });
        // The context may have closed or been replaced while this was in flight.
        if (ctx !== audio || audio.state === 'closed') return;
        samples.set(url, buffer);
        syncMusic();
        syncFloorBed();
      } catch {
        // Offline, blocked or undecodable: the synth keeps covering for it.
      } finally {
        if (inflight.get(url) === task) inflight.delete(url);
      }
    })();
    inflight.set(url, task);
    return task;
  };

  /** Starts every effect recording and the current act's track; dedupes with anything in flight. */
  const preload = () => {
    if (!ctx) return;
    for (const url of SFX_SAMPLE_URLS) void loadSample(url);
    const track = musicTrackFor(arrangement.actId);
    void loadSample(track);
    const solo = TRACK_META[track]?.soloUrl;
    if (solo) void loadSample(solo);
  };

  const pickLoaded = (urls: readonly string[]): string | null => {
    const ready = urls.filter((url) => samples.has(url));
    return ready.length > 0 ? ready[Math.floor(Math.random() * ready.length)]! : null;
  };

  const between = ([low, high]: readonly [number, number]) => low + Math.random() * (high - low);

  /** One-shot recording into `out`, with a small send to the reverb. False if not decoded yet. */
  const playSample = (
    url: string,
    out: AudioNode,
    at: number,
    rate = 1,
    level = 1,
    send = 0
  ): boolean => {
    const buffer = samples.get(url);
    if (!ctx || !rig || !buffer) return false;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (source.playbackRate) source.playbackRate.value = rate;
    const body = ctx.createGain();
    body.gain.value = level;
    source.connect(body);
    body.connect(out);
    if (send > 0) {
      const tail = ctx.createGain();
      tail.gain.value = send;
      body.connect(tail);
      tail.connect(rig.sfxSend);
    }
    source.start(at);
    return true;
  };

  const playSampledCue = (name: SfxName, out: AudioNode, at: number): { played: boolean; tailMs: number } => {
    const cue = SAMPLE_CUES[name];
    const url = cue && pickLoaded(cue.urls);
    if (!cue || !url) return { played: false, tailMs: 4500 };
    const buffer = samples.get(url);
    const durMs = buffer && typeof buffer.duration === 'number' ? buffer.duration * 1000 : 2000;
    const played = playSample(url, out, at, between(cue.rate), cue.level, cue.send);
    return { played, tailMs: Math.max(cue.tailMs ?? 4500, durMs + 2400) };
  };

  const makePanner = (audio: AudioContext, initialPan: number): StereoPannerNode | null => {
    if (typeof audio.createStereoPanner !== 'function') return null;
    const p = audio.createStereoPanner();
    p.pan.value = initialPan;
    return p;
  };

  const ensure = (): boolean => {
    if (ctx && ctx.state === 'closed') {
      // A closed context can never speak again: drop it and everything decoded against it.
      stopBand();
      stopAmbience();
      samples.clear();
      inflight.clear();
      attempts.clear();
      ctx = null;
      rig = null;
    }
    if (ctx) {
      preload();
      return true;
    }
    ctx = factory();
    if (!ctx) return false;

    const master = ctx.createGain();
    master.gain.value = muted ? 0 : volume;
    master.connect(ctx.destination);

    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -18;
    glue.knee.value = 14;
    glue.ratio.value = 3.5;
    glue.attack.value = 0.012;
    glue.release.value = 0.25;
    glue.connect(master);

    const sfx = ctx.createGain();
    sfx.gain.value = sfxMuted ? 0 : sfxVolume;
    sfx.connect(glue);
    const musicDuck = ctx.createGain();
    musicDuck.gain.value = 1;
    musicDuck.connect(glue);
    const music = ctx.createGain();
    music.gain.value = musicMuted ? 0 : musicVolume;
    music.connect(musicDuck);

    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx, 2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.34;
    reverb.connect(wet);
    wet.connect(glue);

    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const stage = ctx.createGain();
    stage.gain.value = mix.music;
    const stagePan = makePanner(ctx, mix.stagePan);
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = mix.brightness;
    air.connect(stage);
    if (stagePan) {
      stage.connect(stagePan);
      stagePan.connect(music);
    } else {
      stage.connect(music);
    }

    const musicSend = ctx.createGain();
    musicSend.gain.value = musicMuted ? 0 : musicVolume;
    musicSend.connect(reverb);
    const stageSend = ctx.createGain();
    stageSend.gain.value = mix.music;
    stageSend.connect(musicSend);
    const sfxSend = ctx.createGain();
    sfxSend.gain.value = sfxMuted ? 0 : sfxVolume;
    sfxSend.connect(reverb);

    const ambience = ctx.createGain();
    ambience.gain.value = mix.bar;
    const barPan = makePanner(ctx, mix.barPan);
    if (barPan) {
      ambience.connect(barPan);
      barPan.connect(sfx);
    } else {
      ambience.connect(sfx);
    }

    const roomBed = ctx.createGain();
    roomBed.gain.value = mix.roomBed;
    roomBed.connect(sfx);

    rig = {
      master,
      glue,
      sfx,
      sfxSend,
      music,
      musicSend,
      musicDuck,
      noise,
      stage,
      air,
      stageSend,
      stagePan,
      ambience,
      barPan,
      roomBed,
    };
    preload();
    return true;
  };

  const filter = (type: BiquadFilterType, hz: number, q = 0.7): BiquadFilterNode => {
    const node = ctx!.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    return node;
  };

  const buildBand = (): Band => {
    const audio = ctx!;
    const bus = audio.createGain();
    bus.gain.setValueAtTime(0.0001, audio.currentTime);
    bus.gain.exponentialRampToValueAtTime(1, audio.currentTime + 1.5);
    // The synth reaches the room through two faders (dry and reverb send), so a recording can
    // take over the music by crossfading them down without touching the spatial chain.
    const synth = audio.createGain();
    synth.gain.value = 1;
    bus.connect(synth);
    synth.connect(rig!.air);
    const synthSend = audio.createGain();
    synthSend.gain.value = 1;
    synthSend.connect(rig!.stageSend);

    const send = (from: AudioNode, amount: number) => {
      const gain = audio.createGain();
      gain.gain.value = amount;
      from.connect(gain);
      gain.connect(synthSend);
    };

    // Rhodes: a soft low-pass with a slow suitcase tremolo.
    const keys = filter('lowpass', 1900);
    const shimmer = audio.createGain();
    shimmer.gain.value = 0.85;
    const tremolo = audio.createOscillator();
    tremolo.frequency.value = 4.2;
    const depth = audio.createGain();
    depth.gain.value = 0.15;
    tremolo.connect(depth);
    depth.connect(shimmer.gain);
    tremolo.start();
    keys.connect(shimmer);
    shimmer.connect(bus);
    send(shimmer, 0.5);

    const bass = filter('lowpass', 520);
    bass.connect(bus);

    const brush = filter('highpass', 1200);
    brush.connect(bus);
    send(brush, 0.12);

    const room = audio.createGain();
    room.connect(bus);
    send(room, 0.5);

    // The horn trails into a dotted-eighth echo.
    const horn = audio.createGain();
    horn.connect(bus);
    send(horn, 0.8);
    const delay = audio.createDelay(2);
    delay.delayTime.value = (60 / arrangement.bpm) * 0.75;
    const feedback = audio.createGain();
    feedback.gain.value = 0.28;
    const damp = filter('lowpass', 1600);
    horn.connect(delay);
    delay.connect(damp);
    damp.connect(feedback);
    feedback.connect(delay);
    damp.connect(bus);

    return { bus, synth, synthSend, keys, bass, brush, horn, room, echo: delay, tremolo };
  };

  /** A percussive or swelling envelope feeding `out`. */
  const envelope = (
    out: AudioNode,
    at: number,
    attack: number,
    peak: number,
    release: number
  ): GainNode => {
    const gain = ctx!.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
    gain.connect(out);
    return gain;
  };

  const tone = (
    out: AudioNode,
    type: OscillatorType,
    hz: number,
    at: number,
    attack: number,
    peak: number,
    release: number,
    detune = 0
  ): OscillatorNode => {
    const osc = ctx!.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, at);
    if (detune) osc.detune.value = detune;
    osc.connect(envelope(out, at, attack, peak, release));
    osc.start(at);
    osc.stop(at + attack + release + 0.05);
    return osc;
  };

  const hiss = (
    out: AudioNode,
    at: number,
    hz: number,
    peak: number,
    attack: number,
    release: number,
    q = 1
  ) => {
    const source = ctx!.createBufferSource();
    source.buffer = rig!.noise;
    const colour = filter('bandpass', hz, q);
    source.connect(colour);
    colour.connect(envelope(out, at, attack, peak, release));
    source.start(at, Math.random() * 0.4);
    source.stop(at + attack + release + 0.05);
  };

  const rhodes = (out: AudioNode, midi: number, at: number, length: number, peak: number) => {
    const hz = midiToHz(midi);
    tone(out, 'sine', hz, at, 0.012, peak, length);
    tone(out, 'triangle', hz, at, 0.02, peak * 0.45, length * 0.8, 7);
    // The tine: a short bell two octaves up.
    tone(out, 'sine', hz * 4, at, 0.004, peak * 0.12, 0.28);
  };

  const horn = (out: AudioNode, midi: number, at: number, length: number, level = 1) => {
    const audio = ctx!;
    const hz = midiToHz(midi);
    const osc = audio.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(hz * 0.97, at);
    // Scoop up into the note.
    osc.frequency.exponentialRampToValueAtTime(hz, at + 0.09);

    const vibrato = audio.createOscillator();
    vibrato.frequency.value = 5.3;
    const depth = audio.createGain();
    depth.gain.setValueAtTime(0.0001, at);
    depth.gain.exponentialRampToValueAtTime(hz * 0.012, at + Math.min(length * 0.7, 0.7));
    vibrato.connect(depth);
    depth.connect(osc.frequency);

    // The mute: a nasal band that opens and closes like a plunger.
    const mute = filter('bandpass', 900, 2.2);
    mute.frequency.setValueAtTime(600, at);
    mute.frequency.exponentialRampToValueAtTime(1500, at + 0.14);
    mute.frequency.exponentialRampToValueAtTime(850, at + length);

    const body = audio.createGain();
    body.gain.setValueAtTime(0.0001, at);
    body.gain.exponentialRampToValueAtTime(0.085 * level, at + 0.07);
    body.gain.setTargetAtTime(0.06 * level, at + 0.1, 0.2);
    body.gain.setTargetAtTime(0.0001, at + length * 0.85, 0.09);

    osc.connect(mute);
    mute.connect(body);
    body.connect(out);
    osc.start(at);
    vibrato.start(at);
    osc.stop(at + length + 0.4);
    vibrato.stop(at + length + 0.4);
  };

  /** A right-hand or horn line improvised from the chord: eighths that swing. */
  const soloLine = (tune: Chord, index: number): Array<[number, number, number]> => {
    const tones = tune.keys.map((note) => note + 12);
    const swing = 2 / 3;
    const shape = [0, 1, 2, 3, 2, 1, 3, 0];
    const beats = [0, swing, 1, 1 + swing, 2, 2 + swing, 3, 3 + swing];
    return beats.map((beat, i) => [
      beat,
      tones[(shape[i]! + index) % tones.length]!,
      i % 2 === 0 ? swing : 1 - swing,
    ]);
  };

  /** Intermission: the room's low murmur and a glass or two. */
  const intermissionBar = (out: AudioNode, at: number, beat: number) => {
    hiss(out, at, 340 + Math.random() * 160, 0.02, beat * 1.6, beat * 2.2, 0.5);
    const clink = at + Math.random() * beat * 3;
    const hz = 2100 + Math.random() * 1300;
    tone(out, 'sine', hz, clink, 0.003, 0.028, 0.4);
    tone(out, 'sine', hz * 1.5, clink + 0.012, 0.003, 0.012, 0.28);
  };

  const scheduleBar = (at: number) => {
    const players = band!;
    const { progression, feel, lead, resting, bpm } = arrangement;
    const beat = 60 / bpm;
    /** Off-beat eighths land two thirds of the way through the beat. */
    const swing = beat * (2 / 3);
    timeline.push({ at, beat: bar * 4, seconds: beat });
    const index = formBar % progression.length;
    const chorus = Math.floor(formBar / progression.length);
    const tune = progression[index]!;
    bar += 1;
    formBar += 1;
    if (resting) {
      intermissionBar(players.room, at, beat);
      return;
    }

    // Comping: each feel places its second chord differently.
    const keysLevel = stemLevel(lead, 'piano');
    const push =
      feel === 'ballad'
        ? beat * 2
        : feel === 'swing'
          ? beat + swing
          : feel === 'bop'
            ? swing + (index % 2) * beat
            : index % 2 === 0
              ? beat + swing
              : beat * 2 + swing;
    tune.keys.forEach((note, i) => {
      // A ballad rolls its chords slowly and lets them ring.
      const roll = feel === 'ballad' ? 0.05 : 0.014;
      const hold = feel === 'ballad' ? beat * 2.4 : feel === 'bop' ? beat * 0.6 : push * 1.1;
      rhodes(players.keys, note, at + i * roll, hold, 0.062 * keysLevel);
      rhodes(players.keys, note, at + push + i * 0.008, beat * 1.1, 0.034 * keysLevel);
    });
    if (lead === 'piano') {
      for (const [when, note, length] of soloLine(tune, index)) {
        rhodes(players.keys, note, at + when * beat, length * beat * 1.4, 0.075);
      }
    }

    // Upright bass: in two for a ballad, walking otherwise.
    const bassLevel = stemLevel(lead, 'bass');
    const pluck = (note: number, t: number, length: number, level: number) => {
      const hz = midiToHz(note);
      tone(players.bass, 'sine', hz, t, 0.016, 0.24 * level, length * 0.92);
      tone(players.bass, 'triangle', hz, t, 0.008, 0.11 * level, length * 0.55);
    };
    tune.walk.forEach((note, i) => {
      if (feel === 'ballad' && lead !== 'bass' && i % 2 === 1) return;
      const t = at + i * beat;
      pluck(note, t, feel === 'ballad' && lead !== 'bass' ? beat * 2 : beat, bassLevel);
      // A bass solo fills the off-beats an octave up.
      if (lead === 'bass') {
        pluck(tune.walk[(i + 2) % 4]! + 12, t + swing, beat - swing, bassLevel * 0.7);
      }
    });

    // Ride pattern: ding, ding-da, ding, ding-da; hat chick on two and four.
    const kit = feel === 'ballad' ? 0.55 : feel === 'lounge' ? 1 : 1.2;
    for (let i = 0; i < 4; i++) {
      const t = at + i * beat;
      if (feel !== 'ballad') hiss(players.brush, t, 8200, 0.032 * kit, 0.003, 0.22, 0.8);
      if (i % 2 === 1) {
        if (feel !== 'ballad') hiss(players.brush, t + swing, 8600, 0.018 * kit, 0.003, 0.12, 0.8);
        hiss(players.brush, t, 5200, 0.045 * kit, 0.002, 0.06, 2);
      }
      // The brush stirring the snare head.
      hiss(players.brush, t, 2600, 0.016 * kit, beat * 0.45, beat * 0.5, 0.6);
    }

    const hornLevel = stemLevel(lead, 'sax');
    if (lead === 'sax') {
      // Out front: a fresh line every bar.
      soloLine(tune, index + chorus)
        .filter((_, i) => i % 2 === 0 || index % 2 === 1)
        .forEach(([when, note, length]) => {
          horn(players.horn, note, at + when * beat, length * beat * 1.2, hornLevel);
        });
      return;
    }
    // Otherwise the horn takes alternate choruses, then lays out (and for a ballad, rests).
    if (lead !== null || feel === 'ballad' || chorus % 3 === 2) return;
    for (const [when, note, beats] of PHRASES[chorus % 3]![index] ?? []) {
      // The written phrases belong to the house tune; elsewhere, follow the chord.
      const pitch = progression === PROGRESSION ? note : tune.keys[note % tune.keys.length]! + 12;
      horn(players.horn, pitch, at + when * beat, beats * beat);
    }
  };

  /** Now and then at the bar: ice settling, or two glasses meeting. Independent of music mute. */
  const barSounds = () => {
    if (!ctx || !rig || muted || sfxMuted || mix.bar < 0.05 || Math.random() > 0.22) return;
    const at = ctx.currentTime + 0.02;
    if (Math.random() > 0.5) {
      for (let i = 0; i < 3; i++) {
        hiss(rig.ambience, at + i * 0.07, 3200 + Math.random() * 2400, 0.09, 0.002, 0.04, 6);
      }
    } else {
      const hz = 2200 + Math.random() * 1400;
      tone(rig.ambience, 'sine', hz, at, 0.003, 0.05, 0.35);
      tone(rig.ambience, 'sine', hz * 1.5, at, 0.003, 0.025, 0.25);
    }
  };

  /** Continuous casino floor crowd/ice ambience bed, routed through SFX (independent of music). */
  const syncFloorBed = () => {
    if (!ctx || !rig) return;
    const want = !muted && !sfxMuted;
    if (!want) {
      if (floorBed) {
        const gone = floorBed;
        floorBed = null;
        const now = ctx.currentTime;
        try {
          gone.fade.gain.setTargetAtTime(0.0001, now, 0.15);
          gone.source.stop(now + 0.5);
        } catch {
          // Already stopped.
        }
        setTimeout(() => {
          try {
            gone.source.disconnect();
            gone.fade.disconnect();
          } catch {
            // Context gone.
          }
        }, 600);
      }
      return;
    }
    const buffer = samples.get(AMBIENCE_BED_URL);
    if (!buffer || floorBed) return;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const fade = ctx.createGain();
    fade.gain.setValueAtTime(0.0001, now);
    fade.gain.setTargetAtTime(1, now, 0.5);
    source.connect(fade);
    fade.connect(rig.roomBed);
    source.start(now);
    floorBed = { source, fade };
  };

  const startAmbience = () => {
    if (!ctx || muted || sfxMuted) return;
    if (!ambienceLoop) ambienceLoop = setInterval(barSounds, AMBIENCE_TICK_MS);
    if (!samples.has(AMBIENCE_BED_URL)) void loadSample(AMBIENCE_BED_URL);
    syncFloorBed();
  };

  const stopAmbience = () => {
    if (ambienceLoop !== null) clearInterval(ambienceLoop);
    ambienceLoop = null;
    syncFloorBed();
  };

  /** Gently dips music under high-priority celebration / all-in stingers. */
  const duckMusic = (factor = 0.52, holdMs = 1150) => {
    if (!ctx || !rig) return;
    rig.musicDuck.gain.setTargetAtTime(factor, ctx.currentTime, 0.04);
    if (duckTimer !== null) clearTimeout(duckTimer);
    duckTimer = setTimeout(() => {
      duckTimer = null;
      if (ctx && rig) rig.musicDuck.gain.setTargetAtTime(1, ctx.currentTime, 0.28);
    }, holdMs);
  };

  const tick = () => {
    if (!ctx || !band) return;
    // A suspended or stalled clock must not queue a pile-up of late bars.
    if (nextBarAt < ctx.currentTime) {
      nextBarAt = ctx.currentTime + 0.08;
      timeline = [];
    }
    while (nextBarAt - ctx.currentTime < LOOKAHEAD_SECONDS) {
      scheduleBar(nextBarAt);
      nextBarAt += (60 / arrangement.bpm) * 4;
    }
    // Only the bar being heard and those still to come matter.
    while (timeline.length > 1 && timeline[1]!.at <= ctx.currentTime) timeline.shift();
  };

  const startBand = () => {
    if (!ctx || band || muted || musicMuted) return;
    band = buildBand();
    nextBarAt = ctx.currentTime + 0.08;
    timeline = [];
    tick();
    loop = setInterval(tick, TICK_MS);
    // A recording that has already decoded replaces the synth from the first bar.
    syncMusic(true);
    preload();
  };

  const stopBand = () => {
    if (loop !== null) clearInterval(loop);
    loop = null;
    const gone = band;
    band = null;
    // A muted or dismissed band takes its recording with it, so nothing leaks after unmute.
    retireJazz(0.25);
    if (!gone || !ctx) return;
    gone.bus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
    setTimeout(() => {
      gone.tremolo.stop();
      gone.bus.disconnect();
      gone.synth.disconnect();
      gone.synthSend.disconnect();
    }, 400);
  };

  /** Brings the recording and phase-locked solo stem in/out to match the stage show. */
  const syncMusic = (instant = false) => {
    if (!ctx || !rig) return;
    const audio = ctx;
    const wanted = band && !arrangement.resting ? musicTrackFor(arrangement.actId) : null;
    const soloWanted = wanted ? TRACK_META[wanted]?.soloUrl ?? null : null;
    if (wanted && !samples.has(wanted)) void loadSample(wanted);
    if (soloWanted && !samples.has(soloWanted)) void loadSample(soloWanted);
    const target = wanted && samples.has(wanted) ? wanted : null;
    if (jazz && jazz.url !== target) retireJazz(CROSSFADE_SECONDS);
    if (target && !jazz) jazz = startJazz(target);
    if (jazz && jazz.soloUrl && !jazz.soloSource) {
      const soloBuffer = samples.get(jazz.soloUrl);
      if (soloBuffer) {
        const now = audio.currentTime;
        const soloSource = audio.createBufferSource();
        soloSource.buffer = soloBuffer;
        soloSource.loop = true;
        if (soloSource.playbackRate) soloSource.playbackRate.value = TRACK_PLAYBACK_RATE;
        const soloFade = audio.createGain();
        soloFade.gain.setValueAtTime(arrangement.lead ? SOLO_LEVEL : 0.0001, now);
        soloSource.connect(soloFade);
        soloFade.connect(rig.air);
        soloFade.connect(jazz.send);
        const dur = typeof soloBuffer.duration === 'number' && soloBuffer.duration > 0 ? soloBuffer.duration : 1;
        const offset = Math.max(0, (now - jazz.startedAt) % dur);
        soloSource.start(now, offset);
        jazz.soloSource = soloSource;
        jazz.soloFade = soloFade;
      }
    }
    if (jazz) {
      // Pitch stays put (rate 1.0); the show's phase is carried by the warm mix and the solo stem.
      const mixLevel = JAZZ_LEVEL * phaseMixLift(arrangement.phase);
      if (instant) jazz.fade.gain.setValueAtTime(mixLevel, audio.currentTime);
      else jazz.fade.gain.setTargetAtTime(mixLevel, audio.currentTime, CROSSFADE_TC);
      if (jazz.soloFade) {
        const soloGain = arrangement.lead ? SOLO_LEVEL : 0.0001;
        if (instant) jazz.soloFade.gain.setValueAtTime(soloGain, audio.currentTime);
        else jazz.soloFade.gain.setTargetAtTime(soloGain, audio.currentTime, 0.25);
      }
    }
    if (!band) return;
    // The synth gives way while a recording plays and returns when it leaves (intermission,
    // a track not yet decoded). The room murmur rides on the synth, so it is heard at the interval.
    const level = target ? 0 : 1;
    const at = audio.currentTime;
    for (const fader of [band.synth.gain, band.synthSend.gain]) {
      if (instant) fader.setValueAtTime(level, at);
      else fader.setTargetAtTime(level, at, CROSSFADE_TC);
    }
  };

  /** A looping recording + phase-locked solo stem through the stage -> air -> pan -> reverb chain. */
  const startJazz = (url: string): Jazz | null => {
    const buffer = samples.get(url);
    if (!ctx || !rig || !buffer) return null;
    const now = ctx.currentTime;
    const meta = TRACK_META[url] ?? { bpm: BPM, soloUrl: null };
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    if (source.playbackRate) source.playbackRate.value = TRACK_PLAYBACK_RATE;
    const fade = ctx.createGain();
    fade.gain.setValueAtTime(0.0001, now);
    fade.gain.setTargetAtTime(JAZZ_LEVEL * phaseMixLift(arrangement.phase), now, CROSSFADE_TC);
    const send = ctx.createGain();
    send.gain.value = JAZZ_SEND;
    source.connect(fade);
    fade.connect(rig.air);
    fade.connect(send);
    send.connect(rig.stageSend);
    source.start(now);

    let soloSource: AudioBufferSourceNode | null = null;
    let soloFade: GainNode | null = null;
    const soloBuffer = meta.soloUrl ? samples.get(meta.soloUrl) : undefined;
    if (soloBuffer) {
      soloSource = ctx.createBufferSource();
      soloSource.buffer = soloBuffer;
      soloSource.loop = true;
      if (soloSource.playbackRate) soloSource.playbackRate.value = TRACK_PLAYBACK_RATE;
      soloFade = ctx.createGain();
      soloFade.gain.setValueAtTime(arrangement.lead ? SOLO_LEVEL : 0.0001, now);
      soloSource.connect(soloFade);
      soloFade.connect(rig.air);
      soloFade.connect(send);
      soloSource.start(now);
    }

    return {
      url,
      source,
      fade,
      send,
      startedAt: now,
      trackBpm: meta.bpm,
      soloUrl: meta.soloUrl,
      soloSource,
      soloFade,
    };
  };

  /** Fades the active recording (and its solo stem) out over `seconds`, then stops and frees it. */
  const retireJazz = (seconds: number) => {
    const gone = jazz;
    jazz = null;
    if (!gone) return;
    const now = ctx?.currentTime ?? 0;
    try {
      gone.fade.gain.setTargetAtTime(0, now, seconds / 4);
      gone.source.stop(now + seconds + 0.3);
      if (gone.soloFade) gone.soloFade.gain.setTargetAtTime(0, now, seconds / 4);
      if (gone.soloSource) gone.soloSource.stop(now + seconds + 0.3);
    } catch {
      // Already stopped, or its context is gone.
    }
    setTimeout(
      () => {
        try {
          gone.source.stop();
          gone.soloSource?.stop();
        } catch {
          // Already stopped.
        }
        gone.source.disconnect();
        gone.fade.disconnect();
        gone.send.disconnect();
        gone.soloSource?.disconnect();
        gone.soloFade?.disconnect();
      },
      (seconds + 0.5) * 1000
    );
  };

  const applyGain = () => {
    if (rig && ctx) rig.master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.05);
  };

  const setMuted = (next: boolean) => {
    muted = next;
    if (!muted && ensure()) void ctx!.resume?.();
    applyGain();
    if (muted) {
      stopBand();
      stopAmbience();
    } else {
      startBand();
      startAmbience();
    }
    if (muted) stopRain(0.2);
    else startRain();
    uiStore.setState({ soundMuted: muted });
  };

  const store = (key: string, value: string) => {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // No storage here: the choice lasts for this visit only.
    }
  };
  const remember = (value: boolean) => store(MUTE_KEY, value ? '1' : '0');

  const saved = (key: string): string | null => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  };

  const unit = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

  const applyLevels = () => {
    if (!rig || !ctx) return;
    const at = ctx.currentTime;
    const music = musicMuted ? 0 : musicVolume;
    const fx = sfxMuted ? 0 : sfxVolume;
    rig.music.gain.setTargetAtTime(music, at, 0.05);
    rig.musicSend.gain.setTargetAtTime(music, at, 0.05);
    rig.sfx.gain.setTargetAtTime(fx, at, 0.05);
    rig.sfxSend.gain.setTargetAtTime(fx, at, 0.05);
  };

  const setMusicVolume = (next: number) => {
    musicVolume = unit(next);
    applyLevels();
    store(AUDIO_KEYS.musicVolume, String(musicVolume));
    uiStore.setState({ musicVolume });
  };
  const setSfxVolume = (next: number) => {
    sfxVolume = unit(next);
    applyLevels();
    store(AUDIO_KEYS.sfxVolume, String(sfxVolume));
    uiStore.setState({ sfxVolume });
  };
  const setMusicMuted = (next: boolean) => {
    musicMuted = next;
    applyLevels();
    // A muted band is sent home rather than playing to nobody.
    if (musicMuted) stopBand();
    else startBand();
    store(AUDIO_KEYS.musicMuted, musicMuted ? '1' : '0');
    uiStore.setState({ musicMuted });
  };
  const setSfxMuted = (next: boolean) => {
    sfxMuted = next;
    applyLevels();
    if (sfxMuted) {
      stopRain(0.2);
      stopAmbience();
    } else {
      startRain();
      startAmbience();
    }
    store(AUDIO_KEYS.sfxMuted, sfxMuted ? '1' : '0');
    uiStore.setState({ sfxMuted });
  };

  const effects: Record<SfxName, (out: AudioNode, at: number) => void> = {
    chip: (out, at) => {
      tone(out, 'square', 2300 + Math.random() * 500, at, 0.002, 0.045, 0.045);
      hiss(out, at + 0.035, 4200, 0.16, 0.003, 0.06);
      tone(out, 'triangle', 3100 + Math.random() * 300, at + 0.05, 0.002, 0.04, 0.07);
    },
    card: (out, at) => {
      hiss(out, at, 2400, 0.2, 0.02, 0.12, 0.8);
      hiss(out, at + 0.11, 900, 0.14, 0.003, 0.05);
    },
    cardFlip: (out, at) => {
      hiss(out, at, 3400, 0.22, 0.002, 0.07, 1.3);
      tone(out, 'triangle', 360, at, 0.001, 0.09, 0.04);
    },
    win: (out, at) => {
      [72, 75, 79, 82, 86].forEach((note, i) => {
        tone(out, 'triangle', midiToHz(note), at + i * 0.085, 0.008, 0.11, 0.7);
        tone(out, 'sine', midiToHz(note + 12), at + i * 0.085, 0.004, 0.035, 0.45);
      });
      out.connect(rig!.sfxSend);
    },
    spin: (out, at) => {
      for (let i = 0; i < 12; i++) {
        tone(out, 'square', 320 + i * 38, at + i * 0.065, 0.002, 0.032, 0.035);
      }
      hiss(out, at, 700, 0.09, 0.25, 0.55, 0.5);
      // The mechanism: a ratchet that slows, then three reels thudding home.
      for (let i = 0, t = 0; i < 16; i++) {
        t += 0.05 + i * 0.006;
        hiss(out, at + t, 2100, 0.11, 0.001, 0.018, 5);
      }
      [1.15, 1.45, 1.75].forEach((t) => {
        tone(out, 'triangle', 150, at + t, 0.002, 0.14, 0.08);
        hiss(out, at + t, 1200, 0.1, 0.001, 0.04, 2);
      });
    },
    slotStop: (out, at) => {
      tone(out, 'triangle', 190, at, 0.001, 0.14, 0.07);
      hiss(out, at, 1600, 0.12, 0.001, 0.035, 3);
    },
    slotNearMiss: (out, at) => {
      tone(out, 'sine', 520, at, 0.04, 0.08, 0.55);
      tone(out, 'triangle', 780, at + 0.18, 0.04, 0.07, 0.45);
      out.connect(rig!.sfxSend);
    },
    toast: (out, at) => {
      // Crystal: two inharmonic partial stacks, a hair apart.
      [
        [2093, 0.1],
        [3322, 0.07],
        [4978, 0.035],
        [6645, 0.018],
      ].forEach(([hz, peak]) => {
        tone(out, 'sine', hz, at, 0.002, peak, 1.4);
        tone(out, 'sine', hz * 1.007, at + 0.012, 0.002, peak * 0.7, 1.1);
      });
      out.connect(rig!.sfxSend);
    },
    wheel: (out, at) => {
      hiss(out, at, 3600 + Math.random() * 900, 0.14, 0.001, 0.03, 7);
      tone(out, 'triangle', 900 + Math.random() * 300, at, 0.001, 0.04, 0.03);
    },
    drink: (out, at) => {
      hiss(out, at, 1500, 0.07, 0.18, 0.4, 3);
      [2637, 3520].forEach((hz, i) => tone(out, 'sine', hz, at + 0.5 + i * 0.07, 0.003, 0.075, 0.6));
    },
    fret: (out, at) => {
      // A plucked bass string with the click of the finger leaving it.
      tone(out, 'triangle', midiToHz(40), at, 0.004, 0.16, 0.5);
      tone(out, 'sine', midiToHz(52), at, 0.004, 0.06, 0.3);
      hiss(out, at, 1800, 0.05, 0.001, 0.025, 3);
    },
    applause: (out, at) => {
      // A crowd is many short claps that never quite agree.
      for (let i = 0; i < 46; i++) {
        const t = at + i * 0.028 + Math.random() * 0.05;
        const swell = Math.sin((Math.PI * (i + 1)) / 48);
        hiss(out, t, 900 + Math.random() * 1900, 0.03 + swell * 0.09, 0.002, 0.04, 1.4);
      }
      out.connect(rig!.sfxSend);
    },
    lose: (out, at) => {
      tone(out, 'sawtooth', midiToHz(46), at, 0.03, 0.05, 0.45);
      tone(out, 'sawtooth', midiToHz(43), at + 0.2, 0.03, 0.05, 0.7);
      tone(out, 'sine', midiToHz(31), at + 0.2, 0.02, 0.18, 0.8);
    },
    bust: (out, at) => {
      tone(out, 'sine', 70, at, 0.002, 0.3, 0.22);
      hiss(out, at, 240, 0.22, 0.002, 0.09, 1);
      [49, 50, 55, 56].forEach((note) =>
        tone(out, 'square', midiToHz(note), at + 0.04, 0.01, 0.025, 0.4)
      );
    },
    turn: (out, at) => {
      tone(out, 'sine', 1318.5, at, 0.004, 0.09, 0.45);
      tone(out, 'sine', 1975.5, at + 0.09, 0.004, 0.06, 0.55);
    },
    tick: (out, at) => {
      tone(out, 'square', 1800, at, 0.001, 0.025, 0.018);
      hiss(out, at, 5200, 0.04, 0.001, 0.012, 6);
    },
    shuffle: (out, at) => {
      for (let i = 0; i < 24; i++) {
        hiss(out, at + i * 0.021, 2600 + Math.random() * 1800, 0.09, 0.002, 0.018, 1.2);
      }
      hiss(out, at + 0.54, 900, 0.14, 0.004, 0.07);
    },
    allin: (out, at) => {
      [48, 55, 60, 64].forEach((note, i) => {
        tone(out, 'sawtooth', midiToHz(note), at + i * 0.05, 0.22, 0.045, 0.7, i * 4);
      });
      // The stack going over: the recorded stack with a cascade of single chips when decoded.
      const stack = playSample(CHIPS_STACK_URL, out, at + 0.3, 1, 1, 0.22);
      const chips = pickLoaded(chipUrls);
      if (chips) {
        for (let i = 0; i < 10; i++) {
          const t = at + 0.35 + i * 0.06 + Math.random() * 0.025;
          playSample(pickLoaded(chipUrls)!, out, t, between([0.94, 1.06]), 0.7 - i * 0.03, 0.12);
        }
      }
      if (!stack && !chips) {
        for (let i = 0; i < 18; i++) {
          const t = at + 0.35 + i * 0.045 + Math.random() * 0.02;
          tone(out, 'triangle', 2200 + Math.random() * 1400, t, 0.002, 0.035, 0.05);
          hiss(out, t, 4200, 0.07, 0.002, 0.03, 2);
        }
      }
      out.connect(rig!.sfxSend);
    },
    jackpot: (out, at) => {
      [60, 64, 67, 72, 76, 79, 84, 88, 91].forEach((note, i) => {
        tone(out, 'triangle', midiToHz(note), at + i * 0.09, 0.008, 0.1, 0.5);
        tone(out, 'sine', midiToHz(note + 12), at + i * 0.09, 0.004, 0.035, 0.35);
      });
      [72, 76, 79, 84].forEach((note) => {
        tone(out, 'sawtooth', midiToHz(note), at + 0.9, 0.05, 0.03, 1.2, 6);
        tone(out, 'triangle', midiToHz(note), at + 0.9, 0.02, 0.07, 1.4);
      });
      out.connect(rig!.sfxSend);
    },
    levelup: (out, at) => {
      // Cmaj9, rolled upward.
      [60, 64, 67, 71, 74].forEach((note, i) => {
        tone(out, 'sine', midiToHz(note), at + i * 0.11, 0.02, 0.1, 1.2 - i * 0.1);
        tone(out, 'triangle', midiToHz(note), at + i * 0.11, 0.02, 0.04, 0.9);
      });
      out.connect(rig!.sfxSend);
    },
    mission: (out, at) => {
      tone(out, 'triangle', midiToHz(79), at, 0.004, 0.11, 0.25);
      tone(out, 'triangle', midiToHz(86), at + 0.12, 0.004, 0.11, 0.55);
    },
    click: (out, at) => {
      tone(out, 'sine', 620, at, 0.001, 0.06, 0.03);
      hiss(out, at, 3000, 0.04, 0.001, 0.015, 2);
    },
    step: (out, at) => {
      hiss(out, at, 260 + Math.random() * 90, 0.09, 0.006, 0.07, 0.9);
      tone(out, 'sine', 90, at, 0.004, 0.05, 0.06);
    },
    sip: (out, at) => {
      tone(out, 'sine', 2794 + Math.random() * 120, at, 0.002, 0.06, 0.22);
      tone(out, 'sine', 4186, at + 0.008, 0.002, 0.025, 0.16);
      hiss(out, at + 0.16, 1200, 0.045, 0.08, 0.12, 4);
    },
    dice: (out, at) => {
      // Wood on wood, tumbling to rest.
      for (let i = 0, t = 0; i < 11; i++) {
        t += 0.035 + i * 0.006 + Math.random() * 0.02;
        hiss(out, at + t, 1300 + Math.random() * 900, 0.18 - i * 0.01, 0.001, 0.028, 4);
        tone(out, 'triangle', 380 + Math.random() * 220, at + t, 0.001, 0.07, 0.03);
      }
    },
    diceTap: (out, at) => {
      // One resin die on felt: a dry click and a soft woody knock, no ring.
      hiss(out, at, 2400 + Math.random() * 600, 0.14, 0.001, 0.012, 3);
      tone(out, 'triangle', 880 + Math.random() * 60, at, 0.001, 0.035, 0.05);
      tone(out, 'sine', 240 + Math.random() * 20, at, 0.002, 0.06, 0.08);
    },
    wheelTick: (out, at) => {
      tone(out, 'triangle', 640 + Math.random() * 60, at, 0.001, 0.09, 0.035);
      hiss(out, at, 2100, 0.08, 0.001, 0.018, 6);
    },
  };

  /** Per-speaker running intonation, so consecutive syllables drift like a sentence. */
  const talkState: Record<TalkSpeaker, { pitch: number; vowel: number; count: number }> = {
    collector: { pitch: 0.5, vowel: 0, count: 0 },
    player: { pitch: 0.5, vowel: 2, count: 0 },
  };

  /**
   * One murmured syllable: a soft buzz through two vowel formants, with a gentle
   * attack (no click), a pitch that wanders like intonation, and the phrase drooping
   * every few syllables. Quiet enough to sit under the subtitles, never harsh.
   */
  const blip = (out: AudioNode, at: number, speaker: TalkSpeaker) => {
    const audio = ctx!;
    const voice = TALK_VOICES[speaker];
    const state = talkState[speaker];
    state.count++;
    // A random walk in pitch, pulled back toward the middle, with a fall every phrase.
    state.pitch = Math.min(1, Math.max(0, state.pitch * 0.7 + 0.15 + (Math.random() - 0.5) * 0.5));
    const phraseEnd = state.count % 5 === 0;
    const hz = voice.low + (voice.high - voice.low) * (phraseEnd ? state.pitch * 0.35 : state.pitch);
    state.vowel = (state.vowel + 1 + Math.floor(Math.random() * (BLIP_VOWELS.length - 1))) % BLIP_VOWELS.length;
    const [f1, f2] = BLIP_VOWELS[state.vowel]!;
    const length = (speaker === 'collector' ? 0.075 : 0.062) + Math.random() * 0.03 + (phraseEnd ? 0.03 : 0);

    const osc = audio.createOscillator();
    osc.type = voice.wave;
    osc.frequency.setValueAtTime(hz, at);
    osc.frequency.exponentialRampToValueAtTime(hz * (phraseEnd ? 0.86 : 0.95 + Math.random() * 0.08), at + length);
    // Two formants in parallel, summed and softened: the vowel.
    const first = filter('bandpass', f1 * voice.formantScale, 3.2);
    const second = filter('bandpass', f2 * voice.formantScale, 4.5);
    const body = filter('lowpass', voice.lowpass, 0.5);
    const secondLevel = audio.createGain();
    secondLevel.gain.value = 0.55;
    osc.connect(first);
    osc.connect(second);
    second.connect(secondLevel);
    first.connect(body);
    secondLevel.connect(body);
    body.connect(envelope(out, at, 0.014, voice.peak, length));
    osc.start(at);
    osc.stop(at + length + 0.08);
    // A warm chest tone underneath, an octave down, very low.
    tone(out, 'sine', hz / 2, at, 0.016, voice.peak * 0.22, length);
    // A soft consonant on some syllables only.
    if (Math.random() < 0.45) hiss(out, at, speaker === 'collector' ? 1800 : 2600, 0.012, 0.004, 0.016, 1.4);
  };

  /** A small brass click: two metal tones and a tick of noise. */
  const latch = (out: AudioNode, at: number, pitch = 1) => {
    tone(out, 'triangle', 2650 * pitch, at, 0.001, 0.05, 0.03);
    tone(out, 'sine', 4100 * pitch, at + 0.003, 0.001, 0.025, 0.02);
    hiss(out, at, 6200, 0.08, 0.001, 0.014, 5);
  };

  /** Chips clattering into a lined case: recordings when decoded, else synth clicks. */
  const chipClatter = (out: AudioNode, at: number, count: number, level: number) => {
    const chips = pickLoaded(chipUrls);
    if (chips) {
      for (let i = 0; i < count; i++) {
        const url = pickLoaded(chipUrls)!;
        playSample(url, out, at + i * 0.045 + Math.random() * 0.02, between([0.88, 1.06]), level - i * 0.04, 0.08);
      }
      return;
    }
    for (let i = 0; i < count + 2; i++) {
      const t = at + i * 0.036 + Math.random() * 0.02;
      tone(out, 'triangle', 2400 + Math.random() * 1400, t, 0.002, 0.035, 0.04);
      hiss(out, t, 4400, 0.05, 0.002, 0.022, 2);
    }
  };

  const introEffects: Record<IntroCue, (out: AudioNode, at: number) => void> = {
    rainStep: (out, at) => {
      // A heel on wet brick: a soft thud with a splash on top.
      tone(out, 'sine', 80 + Math.random() * 20, at, 0.004, 0.08, 0.08);
      hiss(out, at, 340 + Math.random() * 120, 0.09, 0.004, 0.07, 0.9);
      hiss(out, at + 0.012, 3800 + Math.random() * 1200, 0.045, 0.003, 0.11, 1.4);
    },
    latchOpen: (out, at) => {
      // Two thumbs on two brass latches, and the lid lifting on its hinge.
      latch(out, at, 1);
      latch(out, at + 0.09, 0.94);
      hiss(out, at + 0.16, 700, 0.03, 0.08, 0.3, 0.8);
    },
    cashSnatch: (out, at) => {
      // The bound bills slapping into the case, then loose notes fluttering.
      tone(out, 'sine', 150, at, 0.002, 0.12, 0.08);
      hiss(out, at, 900, 0.2, 0.001, 0.07, 1.3);
      hiss(out, at + 0.02, 3200, 0.16, 0.001, 0.05, 2.2);
      for (let i = 0; i < 5; i++) {
        hiss(out, at + 0.14 + i * 0.13 + Math.random() * 0.05, 4200 + Math.random() * 1500, 0.05, 0.02, 0.09, 1.6);
      }
    },
    chipsDrop: (out, at) => {
      tone(out, 'sine', 210, at, 0.002, 0.05, 0.05);
      chipClatter(out, at, 6, 0.5);
    },
    briefcaseSnap: (out, at) => {
      // The lid slammed on leather: a low thud, then both latches biting home.
      tone(out, 'sine', 118, at, 0.002, 0.3, 0.16);
      tone(out, 'sine', 72, at, 0.003, 0.2, 0.22);
      hiss(out, at, 380, 0.22, 0.001, 0.1, 0.8);
      latch(out, at + 0.07, 1.05);
      latch(out, at + 0.12, 0.98);
      out.connect(rig!.sfxSend);
    },
    doorOpen: (out, at) => {
      // A warm brass latch and the heavy door swinging on its hinge.
      tone(out, 'triangle', 420, at, 0.001, 0.12, 0.05);
      hiss(out, at, 2400, 0.12, 0.001, 0.025, 3);
      tone(out, 'sine', 140, at + 0.06, 0.004, 0.14, 0.18);
      tone(out, 'sawtooth', 96, at + 0.14, 0.18, 0.02, 0.7, 8);
      hiss(out, at + 0.12, 420, 0.06, 0.3, 0.9, 0.6);
      out.connect(rig!.sfxSend);
    },
    jazzSpill: (out, at) => {
      // The band inside, heard through the open doors: a muffled Rhodes chord and a brushed hat.
      const muffle = filter('lowpass', 900, 0.6);
      muffle.connect(out);
      [50, 57, 60, 64, 69].forEach((note, i) => rhodes(muffle, note, at + i * 0.035, 1.8, 0.05));
      [74, 72].forEach((note, i) => rhodes(muffle, note, at + 0.75 + i * 0.28, 0.6, 0.035));
      for (let i = 0; i < 4; i++) hiss(muffle, at + i * 0.38, 7000, 0.02, 0.01, 0.12, 2);
      out.connect(rig!.sfxSend);
    },
  };

  // ---- the opening story's rain bed ----
  let rainWanted = false;
  let rain: { source: AudioBufferSourceNode; gain: GainNode; nodes: AudioNode[] } | null = null;

  /** Starts the rain when it is wanted and audible; false when it cannot (muted, headless). */
  const startRain = (): boolean => {
    if (!rainWanted) return false;
    if (rain) return true;
    if (muted || sfxMuted) return false;
    try {
      if (!ensure() || !ctx || !rig) return false;
      const audio = ctx;
      // Three seconds of its own noise, so the loop never ticks at one hertz.
      const length = Math.max(1, Math.floor(audio.sampleRate * 3));
      const buffer = audio.createBuffer(1, length, audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      // Soft hiss: no rumble, no fizz.
      const low = filter('highpass', 450, 0.5);
      const high = filter('lowpass', 5200, 0.4);
      const patter = filter('peaking', 2400, 0.8);
      patter.gain.value = 3;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.0001, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(INTRO_RAIN_LEVEL, audio.currentTime + 1.4);
      source.connect(low);
      low.connect(high);
      high.connect(patter);
      patter.connect(gain);
      gain.connect(rig.sfx);
      source.start(audio.currentTime);
      rain = { source, gain, nodes: [low, high, patter, gain] };
      return true;
    } catch {
      rain = null;
      return false;
    }
  };

  /** Fades the rain out (or cuts it at once) and frees its nodes. */
  const stopRain = (fade = 0.45) => {
    const current = rain;
    if (!current) return;
    rain = null;
    const audio = ctx;
    const release = () => {
      try {
        current.source.stop();
      } catch {
        // Already stopped.
      }
      try {
        current.source.disconnect();
        for (const node of current.nodes) node.disconnect();
      } catch {
        // Context already gone.
      }
    };
    if (!audio || fade <= 0) {
      release();
      return;
    }
    try {
      current.gain.gain.setTargetAtTime(0.0001, audio.currentTime, fade / 3);
    } catch {
      // Fall through to the release.
    }
    setTimeout(release, fade * 1000 + 60);
  };

  /** Builds the context if a gesture already allowed it; false when silent or headless. */
  const voiceOut = (): AudioNode | null => {
    if (muted || sfxMuted) return null;
    try {
      if (!ensure() || !ctx || !rig) return null;
      const out = ctx.createGain();
      out.connect(rig.sfx);
      setTimeout(() => out.disconnect(), 3000);
      return out;
    } catch {
      return null;
    }
  };

  return {
    /** Must be called from a user gesture the first time sound is switched on. */
    setMuted,
    toggle() {
      setMuted(!muted);
      remember(muted);
    },
    setVolume(next: number) {
      volume = Math.min(1, Math.max(0, next));
      applyGain();
      uiStore.setState({ volume });
    },
    setMusicVolume,
    setMusicMuted,
    setSfxVolume,
    setSfxMuted,
    isMuted: () => muted,
    isMusicMuted: () => musicMuted,
    isSfxMuted: () => sfxMuted,
    /** Lets the store veto the win jingle when the chips are going elsewhere. */
    setWinGate(gate: (() => boolean) | null) {
      winGate = gate;
    },
    /** Live tempo, locked to the playing recording when decoded, else the synth timeline. */
    getBeatPhase(): BeatPhase {
      const playing = Boolean(ctx && band && !muted && !musicMuted);
      let seconds = 60 / arrangement.bpm;
      let beat = performance.now() / 1000 / seconds;
      if (playing && jazz) {
        seconds = 60 / jazz.trackBpm;
        beat = Math.max(0, (ctx!.currentTime - jazz.startedAt) / seconds);
      } else if (playing && timeline.length > 0) {
        const now = ctx!.currentTime;
        let current = timeline[0]!;
        for (const entry of timeline) if (entry.at <= now) current = entry;
        seconds = current.seconds;
        beat = current.beat + (now - current.at) / seconds;
      }
      beat = Math.max(0, beat);
      return {
        bpm: Math.round(60 / seconds),
        beat,
        phase: beat % 1,
        beatInBar: Math.floor(beat) % 4,
        playing,
      };
    },
    /**
     * Follows the Live Jazz Stage. Takes effect from the next unscheduled bar; null
     * returns to the quiet house set.
     */
    setStageShow(
      show: Pick<StageShowStateEvent, 'actId' | 'bpm' | 'phase' | 'soloInstrument'> | null
    ) {
      const next = arrangementFor(show);
      if (next.actId !== arrangement.actId) formBar = 0;
      arrangement = next;
      if (band && ctx) {
        band.echo.delayTime.setTargetAtTime((60 / next.bpm) * 0.75, ctx.currentTime, 0.2);
      }
      // Crossfade to the new act's recording (or out of it at the interval).
      if (ctx) {
        const track = musicTrackFor(next.actId);
        void loadSample(track);
        const solo = TRACK_META[track]?.soloUrl;
        if (solo) void loadSample(solo);
      }
      syncMusic();
    },
    getArrangement: (): Arrangement => arrangement,
    /** Called as the walker moves; updates distance EQ, room bed, and stereo panning. */
    setListenerPose(x: number, z: number, seated: boolean, yaw = 0) {
      mix = spatialMix(x, z, seated, yaw);
      if (!ctx || !rig) return;
      const now = ctx.currentTime;
      rig.stage.gain.setTargetAtTime(mix.music, now, 0.25);
      rig.stageSend.gain.setTargetAtTime(mix.music, now, 0.25);
      rig.air.frequency.setTargetAtTime(mix.brightness, now, 0.25);
      rig.ambience.gain.setTargetAtTime(mix.bar, now, 0.25);
      rig.roomBed.gain.setTargetAtTime(mix.roomBed, now, 0.35);
      rig.stagePan?.pan.setTargetAtTime(mix.stagePan, now, 0.12);
      rig.barPan?.pan.setTargetAtTime(mix.barPan, now, 0.12);
    },
    /** Honour the levels and mutes chosen on an earlier visit. */
    restorePreference() {
      const music = saved(AUDIO_KEYS.musicVolume);
      const fx = saved(AUDIO_KEYS.sfxVolume);
      if (music) setMusicVolume(Number(music));
      if (fx) setSfxVolume(Number(fx));
      if (saved(AUDIO_KEYS.musicMuted) === '1') setMusicMuted(true);
      if (saved(AUDIO_KEYS.sfxMuted) === '1') setSfxMuted(true);
      if (saved(MUTE_KEY) === '1') setMuted(true);
    },
    /**
     * Browsers only start audio from a click or key press, so call this from one.
     * Starts band + ambience immediately and finishes resuming suspended contexts cleanly.
     */
    unlockFromGesture(): boolean {
      if (muted || !ensure()) return false;
      const audio = ctx!;
      const startAll = () => {
        if (ctx !== audio || muted) return;
        applyGain();
        startBand();
        startAmbience();
      };
      if (audio.state !== 'running' && typeof audio.resume === 'function') {
        void audio.resume().then(startAll).catch(() => undefined);
      }
      startAll();
      return audio.state === 'running';
    },
    play(name: SfxName, pan?: number) {
      // Never builds the context itself: that is the gesture's job.
      if (muted || sfxMuted || !ctx || !rig) return;
      if (name === 'win' && winGate && !winGate()) return;
      const out = ctx.createGain();
      const clampedPan =
        typeof pan === 'number' && Number.isFinite(pan) ? Math.max(-0.85, Math.min(0.85, pan)) : 0;
      const panner = clampedPan !== 0 ? makePanner(ctx, clampedPan) : null;
      if (panner) {
        out.connect(panner);
        panner.connect(rig.sfx);
      } else {
        out.connect(rig.sfx);
      }
      if (name === 'jackpot' || name === 'allin' || name === 'levelup') {
        duckMusic(0.45, name === 'jackpot' ? 2100 : 1200);
      } else if (name === 'win' || name === 'applause' || name === 'mission') {
        duckMusic(0.68, 900);
      }
      const at = ctx.currentTime;
      // A decoded recording where there is one; otherwise the synthesised cue.
      const sampled = playSampledCue(name, out, at);
      if (!sampled.played) effects[name](out, at);
      setTimeout(() => {
        try {
          out.disconnect();
          panner?.disconnect();
        } catch {
          // Context already closed.
        }
      }, sampled.tailMs);
    },
    /**
     * One synthesised syllable of speech for the opening story: a low gravelly murmur for the
     * collector, a tighter mid-register one for the player. Silent when muted or headless.
     */
    playTalkBlip(speaker: TalkSpeaker): boolean {
      const out = voiceOut();
      if (!out) return false;
      try {
        blip(out, ctx!.currentTime, speaker);
        return true;
      } catch {
        return false;
      }
    },
    /** The opening story's cues: footsteps, latches, the cash and chips, the lid, the doors, the band. */
    playIntroCue(name: IntroCue): boolean {
      const out = voiceOut();
      if (!out) return false;
      try {
        introEffects[name](out, ctx!.currentTime);
        return true;
      } catch {
        return false;
      }
    },
    /**
     * A soft rain hiss under the opening story, on the SFX fader. Wanted until
     * `stopIntroAmbience`: it waits out a mute and comes back with the sound.
     * Returns true when the rain is actually falling now.
     */
    startIntroAmbience(): boolean {
      rainWanted = true;
      return startRain();
    },
    /** Fades the rain out and forgets it (story ended or skipped). Safe to call twice. */
    stopIntroAmbience() {
      rainWanted = false;
      stopRain();
    },
    isIntroAmbiencePlaying: (): boolean => rain !== null,
    /** Resolves once every recording now being fetched has decoded or failed. Never rejects. */
    async samplesReady(): Promise<void> {
      while (inflight.size > 0) await Promise.all([...inflight.values()]);
    },
    /** Which recording, if any, is carrying the music (null: the synthesised band, or silence). */
    getMusicTrack: (): string | null => jazz?.url ?? null,
    dispose() {
      muted = true;
      rainWanted = false;
      if (duckTimer !== null) clearTimeout(duckTimer);
      duckTimer = null;
      stopRain(0);
      stopBand();
      stopAmbience();
      void ctx?.close?.();
      ctx = null;
      rig = null;
      samples.clear();
      inflight.clear();
      attempts.clear();
      bar = 0;
      formBar = 0;
      timeline = [];
      uiStore.setState({ soundMuted: true });
    },
  };
}

export const noirAudio = createNoirAudio();
