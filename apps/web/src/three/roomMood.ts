import type { RoomTierId } from '@velvet-noir/shared-events';

export interface RoomMood {
  tier: RoomTierId;
  signage: string;
  background: string;
  accent: string;
  neon: string;
  spot: string;
  ambient: string;
  ambientIntensity: number;
  felt: string;
  /** The shell the floor is built in. */
  architecture: 'parlour' | 'mezzanine' | 'penthouse';
  fogNear: number;
  fogFar: number;
}

export const ROOM_MOODS: Record<RoomTierId, RoomMood> = {
  'bronze-floor': {
    tier: 'bronze-floor',
    signage: 'THE BRONZE FLOOR',
    background: '#0d0705',
    accent: '#c4873d',
    neon: '#e6612a',
    spot: '#ffcf8c',
    ambient: '#9a6a48',
    ambientIntensity: 0.95,
    felt: '#0b4d3a',
    architecture: 'parlour',
    // The haze closes in: a small, warm room.
    fogNear: 15,
    fogFar: 46,
  },
  'onyx-lounge': {
    tier: 'onyx-lounge',
    signage: 'THE ONYX LOUNGE',
    background: '#05060b',
    accent: '#d4af37',
    neon: '#b3173f',
    spot: '#ffe9bd',
    ambient: '#5b6390',
    ambientIntensity: 0.8,
    felt: '#10284f',
    architecture: 'mezzanine',
    fogNear: 20,
    fogFar: 56,
  },
  'apex-penthouse': {
    tier: 'apex-penthouse',
    signage: 'THE APEX PENTHOUSE',
    background: '#07050a',
    accent: '#f1d98a',
    neon: '#8d3dff',
    spot: '#fff6df',
    ambient: '#7a6a99',
    ambientIntensity: 0.95,
    felt: '#4a0f2b',
    architecture: 'penthouse',
    fogNear: 28,
    fogFar: 72,
  },
};

export const roomMood = (tier: RoomTierId | undefined): RoomMood =>
  ROOM_MOODS[tier ?? 'bronze-floor'];
