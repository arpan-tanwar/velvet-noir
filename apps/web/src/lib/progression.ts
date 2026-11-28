/** Display copy and gates mirrored from the house rules; the server stays authoritative. */
import type { BarDrinkId, RoomTierId } from '@velvet-noir/shared-events';

export interface RoomTierInfo {
  id: RoomTierId;
  name: string;
  requiredLevel: number;
  minBankroll: number;
  blurb: string;
}

export const ROOM_TIERS: readonly RoomTierInfo[] = [
  {
    id: 'bronze-floor',
    name: 'The Bronze Floor',
    requiredLevel: 1,
    minBankroll: 0,
    blurb: 'Warm lamps, open stools, low stakes.',
  },
  {
    id: 'onyx-lounge',
    name: 'The Onyx Lounge',
    requiredLevel: 5,
    minBankroll: 5_000,
    blurb: 'Black marble and deeper pots.',
  },
  {
    id: 'apex-penthouse',
    name: 'The Apex Penthouse',
    requiredLevel: 15,
    minBankroll: 50_000,
    blurb: 'The top floor, by reputation only.',
  },
];

/** XP between `level` and the next one. */
export const xpSpanForLevel = (level: number): number => 100 + (Math.max(1, level) - 1) * 75;

export function xpProgress(level: number, xpToNextLevel: number): number {
  const span = xpSpanForLevel(level);
  return Math.min(1, Math.max(0, 1 - xpToNextLevel / span));
}

export type TierStatus = 'current' | 'open' | 'level-locked' | 'bankroll-locked';

export function tierStatus(
  tier: RoomTierInfo,
  state: { roomTier: RoomTierId; unlockedRooms: readonly RoomTierId[]; xpLevel: number; chips: number }
): TierStatus {
  if (state.roomTier === tier.id) return 'current';
  if (state.xpLevel < tier.requiredLevel && !state.unlockedRooms.includes(tier.id)) {
    return 'level-locked';
  }
  return state.chips < tier.minBankroll ? 'bankroll-locked' : 'open';
}

export const BAR_MENU: ReadonlyArray<{
  id: BarDrinkId;
  name: string;
  cost: number;
  note: string;
  color: string;
}> = [
  { id: 'onyx-espresso', name: 'Onyx Espresso Martini', cost: 25, note: 'For the long session.', color: '#3a241a' },
  { id: 'velvet-negroni', name: 'Velvet Negroni', cost: 50, note: 'Bitter, crimson, unhurried.', color: '#c4281f' },
  { id: 'crimson-old-fashioned', name: 'Crimson Old Fashioned', cost: 75, note: 'Smoke, oak, one cube.', color: '#a4501d' },
  { id: 'gold-champagne', name: 'Gold Leaf Champagne', cost: 150, note: 'Toast a good river.', color: '#e8c66a' },
];
