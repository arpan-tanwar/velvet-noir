import type { BarDrinkId, CosmeticSlot, ProgressionSummary, RoomTierId } from '@velvet-noir/shared-events';

export interface RoomTierDefinition {
  id: RoomTierId;
  name: string;
  requiredLevel: number;
  minBankroll: number;
  minStake: number;
  maxStake: number;
  xpMultiplier: number;
  sortOrder: number;
}

export const ROOM_TIER_CATALOG: readonly RoomTierDefinition[] = [
  {
    id: 'bronze-floor',
    name: 'The Bronze Floor',
    requiredLevel: 1,
    minBankroll: 0,
    minStake: 25,
    maxStake: 1_000,
    xpMultiplier: 1.0,
    sortOrder: 1,
  },
  {
    id: 'onyx-lounge',
    name: 'The Onyx Lounge',
    requiredLevel: 5,
    minBankroll: 5_000,
    minStake: 250,
    maxStake: 10_000,
    xpMultiplier: 1.5,
    sortOrder: 2,
  },
  {
    id: 'apex-penthouse',
    name: 'The Apex Penthouse',
    requiredLevel: 15,
    minBankroll: 50_000,
    minStake: 2_500,
    maxStake: 100_000,
    xpMultiplier: 2.5,
    sortOrder: 3,
  },
] as const;

export const ROOM_TIER_BY_ID: Record<RoomTierId, RoomTierDefinition> = {
  'bronze-floor': ROOM_TIER_CATALOG[0]!,
  'onyx-lounge': ROOM_TIER_CATALOG[1]!,
  'apex-penthouse': ROOM_TIER_CATALOG[2]!,
};

export const DEFAULT_STARTING_BANKROLL = 10_000;

/**
 * House Reload (closed-loop virtual play-money safety net): a player whose total
 * chips (wallet + chips seated at tables) drop below `threshold` may top their
 * wallet back up to `target`. Chips have no cash value and never leave the loop.
 */
export const HOUSE_RELOAD_RULES = {
  threshold: 500,
  target: 2_500,
} as const;
export const MAX_XP_LEVEL = 100;

/**
 * Cumulative XP required to reach `level`.
 *   Level 1  -> 0 XP
 *   Level 2  -> 150 XP
 *   Level 5  -> 1,400 XP
 *   Level 15 -> 16,100 XP
 */
export function totalXpForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(MAX_XP_LEVEL, Math.floor(level)));
  if (clamped <= 1) return 0;
  // Quadratic curve: sum_{k=1}^{level-1} (100 + (k - 1) * 75)
  const n = clamped - 1;
  return n * 100 + ((n * (n - 1)) / 2) * 75;
}

export function computeLevelFromXp(xp: number): number {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  while (level < MAX_XP_LEVEL && safeXp >= totalXpForLevel(level + 1)) {
    level += 1;
  }
  return level;
}

export function xpRemainingToNextLevel(xp: number): number {
  const level = computeLevelFromXp(xp);
  if (level >= MAX_XP_LEVEL) return 0;
  return Math.max(0, totalXpForLevel(level + 1) - Math.max(0, Math.floor(xp)));
}

export function unlockedRoomsForLevel(xpLevel: number): RoomTierId[] {
  return ROOM_TIER_CATALOG.filter((tier) => xpLevel >= tier.requiredLevel).map((tier) => tier.id);
}

export function buildProgressionSummary(xp: number): ProgressionSummary {
  const safeXp = Math.max(0, Math.floor(xp));
  const xpLevel = computeLevelFromXp(safeXp);
  return {
    xp: safeXp,
    xpLevel,
    xpToNextLevel: xpRemainingToNextLevel(safeXp),
    unlockedRooms: unlockedRoomsForLevel(xpLevel),
  };
}

export type RoomAccessCheck =
  | { allowed: true; tier: RoomTierDefinition }
  | {
      allowed: false;
      code: 'LEVEL_TOO_LOW' | 'BANKROLL_TOO_LOW';
      reason: string;
      tier: RoomTierDefinition;
    };

export function checkRoomAccess(
  user: { xpLevel: number; bankroll: number; unlockedRooms?: readonly RoomTierId[] },
  roomTierId: RoomTierId
): RoomAccessCheck {
  const tier = ROOM_TIER_BY_ID[roomTierId];
  const hasLevel =
    user.xpLevel >= tier.requiredLevel || (user.unlockedRooms?.includes(roomTierId) ?? false);
  if (!hasLevel) {
    return {
      allowed: false,
      code: 'LEVEL_TOO_LOW',
      reason: `${tier.name} requires XP Level ${tier.requiredLevel} (current: Level ${user.xpLevel}).`,
      tier,
    };
  }
  if (user.bankroll < tier.minBankroll) {
    return {
      allowed: false,
      code: 'BANKROLL_TOO_LOW',
      reason: `${tier.name} requires at least ${tier.minBankroll.toLocaleString()} Velvet Chips (current: ${user.bankroll.toLocaleString()}).`,
      tier,
    };
  }
  return { allowed: true, tier };
}

// ---------------------------------------------------------------------------
// Stakes scaling, XP awards & Velvet Bar menu
// ---------------------------------------------------------------------------

export const DEFAULT_ROOM_TIER: RoomTierId = 'bronze-floor';

export function isRoomTierId(value: unknown): value is RoomTierId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ROOM_TIER_BY_ID, value);
}

/**
 * Multiplier applied to a table's base (Bronze Floor) stakes and buy-ins.
 *   bronze-floor -> 1x, onyx-lounge -> 10x, apex-penthouse -> 100x
 */
export function stakeScaleForTier(roomTierId: RoomTierId): number {
  const base = ROOM_TIER_BY_ID[DEFAULT_ROOM_TIER].minStake;
  return Math.max(1, Math.round(ROOM_TIER_BY_ID[roomTierId].minStake / base));
}

export const XP_RULES = {
  /** Every human dealt into a hand that reaches settlement. */
  handParticipation: 15,
  /** Bonus for winning (net positive) a hand. */
  handWin: 60,
  /** +1 XP per this many net chips won (before tier multiplier, scaled by tier stakes). */
  chipsPerXp: 25,
  /** Cap on chip-derived XP per hand (before tier multiplier). */
  maxChipXpPerHand: 400,
  slotSpin: 5,
  slotWinChipsPerXp: 50,
  maxSlotChipXp: 200,
  barDrink: 25,
} as const;

export function computeHandXp(input: { won: boolean; netChipsWon: number; roomTier: RoomTierId }): number {
  const tier = ROOM_TIER_BY_ID[input.roomTier];
  const scale = stakeScaleForTier(input.roomTier);
  let xp = XP_RULES.handParticipation;
  if (input.won) {
    xp += XP_RULES.handWin;
    const chipXp = Math.floor(Math.max(0, input.netChipsWon) / (XP_RULES.chipsPerXp * scale));
    xp += Math.min(XP_RULES.maxChipXpPerHand, chipXp);
  }
  return Math.max(0, Math.round(xp * tier.xpMultiplier));
}

export function computeSlotXp(input: { betAmount: number; payout: number; roomTier: RoomTierId }): number {
  const tier = ROOM_TIER_BY_ID[input.roomTier];
  const net = Math.max(0, input.payout - input.betAmount);
  const chipXp = Math.min(XP_RULES.maxSlotChipXp, Math.floor(net / XP_RULES.slotWinChipsPerXp));
  return Math.max(0, Math.round((XP_RULES.slotSpin + chipXp) * tier.xpMultiplier));
}

export interface BarDrinkDefinition {
  id: BarDrinkId;
  name: string;
  cost: number;
  xp: number;
}

export const BAR_DRINK_MENU: Readonly<Record<BarDrinkId, BarDrinkDefinition>> = {
  'velvet-negroni': { id: 'velvet-negroni', name: 'Velvet Negroni', cost: 50, xp: XP_RULES.barDrink },
  'onyx-espresso': { id: 'onyx-espresso', name: 'Onyx Espresso Martini', cost: 25, xp: XP_RULES.barDrink },
  'gold-champagne': { id: 'gold-champagne', name: 'Gold Leaf Champagne', cost: 150, xp: XP_RULES.barDrink },
  'crimson-old-fashioned': {
    id: 'crimson-old-fashioned',
    name: 'Crimson Old Fashioned',
    cost: 75,
    xp: XP_RULES.barDrink,
  },
};

export function isBarDrinkId(value: unknown): value is BarDrinkId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BAR_DRINK_MENU, value);
}

/** Dealer tips: allowed range per tip and the flat XP courtesy bonus. */
export const DEALER_TIP_RULES = { minTip: 1, maxTip: 1_000, xp: 10 } as const;

export interface CosmeticDefinition {
  id: string;
  name: string;
  slot: CosmeticSlot;
}

/** Known cosmetics (mission rewards) and the avatar slot each one occupies. */
export const COSMETIC_CATALOG: Readonly<Record<string, CosmeticDefinition>> = {
  'crimson-cuffs': { id: 'crimson-cuffs', name: 'Crimson Cufflinks', slot: 'cuffs' },
  'gold-chronograph': { id: 'gold-chronograph', name: 'Gold Chronograph', slot: 'watch' },
  'champagne-flute': { id: 'champagne-flute', name: 'Champagne Flute', slot: 'prop' },
  'emerald-signet': { id: 'emerald-signet', name: 'Emerald Signet Ring', slot: 'ring' },
  'onyx-tuxedo': { id: 'onyx-tuxedo', name: 'Onyx Tuxedo', slot: 'suit' },
  'apex-crown-deck': { id: 'apex-crown-deck', name: 'Apex Crown Deck', slot: 'deck' },
};
