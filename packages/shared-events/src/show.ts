import type { StageSoloInstrument } from './types';

/**
 * Curated Live Jazz Stage lineup shared by the authoritative server show manager and
 * the browser Solo House, so both play the exact same acts in the same order.
 */
export interface JazzShowAct {
  actId: string;
  title: string;
  artist: string;
  genre: string;
  /** Base tempo; SOLO and ENCORE push it up. */
  bpm: number;
  soloInstrument: StageSoloInstrument;
  /** Stage lighting tint for the act (CSS hex). */
  moodColor: string;
}

export const JAZZ_SHOW_ACTS: readonly JazzShowAct[] = [
  {
    actId: 'velvet-midnight-quartet',
    title: 'Velvet Midnight Quartet',
    artist: 'Lena Moreau & the Velvet Midnight Quartet',
    genre: 'Cool Jazz',
    bpm: 96,
    soloInstrument: 'piano',
    moodColor: '#3a4a8c',
  },
  {
    actId: 'scarlet-brass-ensemble',
    title: 'Scarlet Brass Ensemble',
    artist: 'Rex Calloway & the Scarlet Brass',
    genre: 'Big Band Swing',
    bpm: 148,
    soloInstrument: 'sax',
    moodColor: '#b3263c',
  },
  {
    actId: 'onyx-moon-trio',
    title: 'Onyx Moon Trio',
    artist: 'The Onyx Moon Trio',
    genre: 'Hard Bop',
    bpm: 132,
    soloInstrument: 'bass',
    moodColor: '#5b3f8c',
  },
  {
    actId: 'golden-hour-solo',
    title: 'Golden Hour Solo',
    artist: 'Isadora Vale',
    genre: 'Torch Ballad',
    bpm: 72,
    soloInstrument: 'piano',
    moodColor: '#d4af37',
  },
] as const;
