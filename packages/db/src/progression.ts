import type {
  BarDrinkId,
  CosmeticCatalogItem,
  CosmeticRarity,
  CosmeticSlot,
  ProgressionSummary,
  RoomTierId,
  StoreBundleDefinition,
  StoreBundleId,
  VipTierId,
} from '@velvet-noir/shared-events';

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
 * Velvet Cash (N$): the earnable second currency (starter balance + earning rules live in
 * `@velvet-noir/shared-events` so the server and the Solo house share one rulebook).
 */
export {
  DEFAULT_STARTING_CASH,
  VELVET_CASH_RULES,
  velvetCashForLevels,
  velvetCashForWheel,
  velvetCashForWin,
} from '@velvet-noir/shared-events';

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
    vipTier: vipTierForXp(safeXp),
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
  /**
   * @deprecated Legacy flat drink XP (was 25 — a 25-chip espresso then bought 25 XP, so
   * Silver VIP cost ~2,500 chips and undercut the 10,000-chip pass). Drink XP now
   * scales with price: use `computeBarDrinkXp(cost)` / `BAR_DRINK_MENU[id].xp`.
   * Kept at the new minimum (1) so stale callers can no longer farm XP.
   */
  barDrink: 1,
  /** Chips spent at the bar per 1 XP. */
  barDrinkChipsPerXp: 25,
  /** Minimum XP for any drink. */
  barDrinkMinXp: 1,
  /** Cap on XP per drink. */
  barDrinkMaxXp: 15,
} as const;

/**
 * XP for ordering a bar drink: 1 XP per 25 chips, at least 1 and at most 15.
 *   25-chip espresso -> 1 XP · 50 -> 2 · 150 -> 6 · 200-chip absinthe -> 8
 */
export function computeBarDrinkXp(cost: number): number {
  const safe = Number.isFinite(cost) ? Math.max(0, cost) : 0;
  return Math.max(
    XP_RULES.barDrinkMinXp,
    Math.min(XP_RULES.barDrinkMaxXp, Math.floor(safe / XP_RULES.barDrinkChipsPerXp))
  );
}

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
  /** How many sips the held drink lasts. */
  sips: number;
  /** How long the drink stays in hand before it is finished automatically. */
  durationMs: number;
  /** Line shown when the drink is served / toasted. */
  toastLine: string;
  /** Glow colour of the drink aura on the avatar (CSS hex). */
  auraColor: string;
}

const MINUTE_MS = 60_000;

export const BAR_DRINK_MENU: Readonly<Record<BarDrinkId, BarDrinkDefinition>> = {
  'velvet-negroni': {
    id: 'velvet-negroni',
    name: 'Velvet Negroni',
    cost: 50,
    xp: computeBarDrinkXp(50),
    sips: 4,
    durationMs: 8 * MINUTE_MS,
    toastLine: 'Bitter, red and dangerous — just like the house edge.',
    auraColor: '#b3263c',
  },
  'onyx-espresso': {
    id: 'onyx-espresso',
    name: 'Onyx Espresso Martini',
    cost: 25,
    xp: computeBarDrinkXp(25),
    sips: 3,
    durationMs: 5 * MINUTE_MS,
    toastLine: 'Black as the midnight shift. Stay sharp.',
    auraColor: '#3b2a20',
  },
  'gold-champagne': {
    id: 'gold-champagne',
    name: 'Gold Leaf Champagne',
    cost: 150,
    xp: computeBarDrinkXp(150),
    sips: 5,
    durationMs: 10 * MINUTE_MS,
    toastLine: 'To fortune — may she stay till closing.',
    auraColor: '#d4af37',
  },
  'crimson-old-fashioned': {
    id: 'crimson-old-fashioned',
    name: 'Crimson Old Fashioned',
    cost: 75,
    xp: computeBarDrinkXp(75),
    sips: 4,
    durationMs: 9 * MINUTE_MS,
    toastLine: 'Old money, older secrets.',
    auraColor: '#8b1e1e',
  },
  'midnight-absinthe': {
    id: 'midnight-absinthe',
    name: 'Midnight Absinthe',
    cost: 200,
    xp: computeBarDrinkXp(200),
    sips: 3,
    durationMs: 6 * MINUTE_MS,
    toastLine: 'The green fairy deals the last hand.',
    auraColor: '#3fbf7f',
  },
};

export function isBarDrinkId(value: unknown): value is BarDrinkId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BAR_DRINK_MENU, value);
}

/**
 * Dealer tips: allowed range per tip.
 *
 * XP-farming fix: tip XP now scales with chips tipped (see `computeDealerTipXp`) —
 * previously every tip, even a single chip, granted a flat +10 XP.
 * `xp` is retained only as a deprecated legacy field for existing callers; new code
 * must use `computeDealerTipXp(amount)`.
 */
export const DEALER_TIP_RULES = {
  minTip: 1,
  maxTip: 1_000,
  /** @deprecated Flat legacy courtesy XP (farmable with 1-chip tips). Use `computeDealerTipXp`. */
  xp: 10,
  /** Chips tipped per 1 XP. Tips below this earn no XP. */
  chipsPerXp: 25,
  /** XP cap per tip. */
  maxXpPerTip: 15,
} as const;

/** XP awarded for a dealer tip: 1 XP per 25 chips, 0 below 25 chips, capped at 15 XP. */
export function computeDealerTipXp(tipAmount: number): number {
  const amount = Number.isFinite(tipAmount) ? Math.floor(tipAmount) : 0;
  return amount >= DEALER_TIP_RULES.chipsPerXp
    ? Math.min(DEALER_TIP_RULES.maxXpPerTip, Math.floor(amount / DEALER_TIP_RULES.chipsPerXp))
    : 0;
}

// ---------------------------------------------------------------------------
// VIP tiers (lifetime XP based)
// ---------------------------------------------------------------------------

export interface VipTierDefinition {
  id: VipTierId;
  name: string;
  /** Lifetime XP required. */
  minXp: number;
  /** Bonus % applied to daily wheel chip prizes. */
  wheelBonusPct: number;
  /** Discount % at the Velvet Bar. */
  barDiscountPct: number;
  /** Extra slot free spins granted per day. */
  bonusDailyFreeSpins: number;
  color: string;
  sortOrder: number;
}

export const VIP_TIERS: readonly VipTierDefinition[] = [
  { id: 'bronze', name: 'Bronze', minXp: 0, wheelBonusPct: 0, barDiscountPct: 0, bonusDailyFreeSpins: 0, color: '#a0703c', sortOrder: 1 },
  { id: 'silver', name: 'Silver', minXp: 2_500, wheelBonusPct: 5, barDiscountPct: 5, bonusDailyFreeSpins: 0, color: '#c0c0c8', sortOrder: 2 },
  { id: 'gold', name: 'Gold', minXp: 10_000, wheelBonusPct: 10, barDiscountPct: 10, bonusDailyFreeSpins: 1, color: '#d4af37', sortOrder: 3 },
  { id: 'velvet', name: 'Velvet', minXp: 30_000, wheelBonusPct: 20, barDiscountPct: 15, bonusDailyFreeSpins: 2, color: '#7a1f3d', sortOrder: 4 },
  { id: 'obsidian', name: 'Obsidian', minXp: 75_000, wheelBonusPct: 35, barDiscountPct: 20, bonusDailyFreeSpins: 3, color: '#1b1b24', sortOrder: 5 },
  { id: 'noir-elite', name: 'Noir Elite', minXp: 150_000, wheelBonusPct: 50, barDiscountPct: 25, bonusDailyFreeSpins: 5, color: '#e8e2d0', sortOrder: 6 },
] as const;

export const VIP_TIER_BY_ID: Readonly<Record<VipTierId, VipTierDefinition>> = Object.fromEntries(
  VIP_TIERS.map((t) => [t.id, t])
) as Record<VipTierId, VipTierDefinition>;

export function isVipTierId(value: unknown): value is VipTierId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(VIP_TIER_BY_ID, value);
}

/** Highest VIP tier whose `minXp` the player has reached. */
export function vipTierForXp(xp: number): VipTierId {
  const safeXp = Math.max(0, Number.isFinite(xp) ? Math.floor(xp) : 0);
  let tier: VipTierId = 'bronze';
  for (const t of VIP_TIERS) {
    if (safeXp >= t.minXp) tier = t.id;
  }
  return tier;
}

/** The next tier above `xp` and the XP still needed, or null at Noir Elite. */
export function nextVipTier(xp: number): { tier: VipTierDefinition; xpNeeded: number } | null {
  const safeXp = Math.max(0, Number.isFinite(xp) ? Math.floor(xp) : 0);
  const next = VIP_TIERS.find((t) => t.minXp > safeXp);
  return next ? { tier: next, xpNeeded: next.minXp - safeXp } : null;
}

// ---------------------------------------------------------------------------
// Cosmetics catalog (mission rewards + luxury shop)
// ---------------------------------------------------------------------------

/** Catalog entry. `price: 0` means unlock-only (mission reward), not sold in the shop. */
export type CosmeticDefinition = CosmeticCatalogItem;

export const COSMETIC_RARITY_ORDER: readonly CosmeticRarity[] = ['common', 'rare', 'epic', 'legendary'];

const cosmetic = (
  id: string,
  name: string,
  slot: CosmeticSlot,
  rarity: CosmeticRarity,
  price: number,
  minLevel: number,
  description: string
): CosmeticDefinition => ({ id, name, slot, rarity, price, minLevel, description });

/** Known cosmetics and the avatar slot each one occupies. */
export const COSMETIC_CATALOG: Readonly<Record<string, CosmeticDefinition>> = {
  // Mission rewards (unlock-only)
  'crimson-cuffs': cosmetic('crimson-cuffs', 'Crimson Cufflinks', 'cuffs', 'rare', 0, 1, 'Blood-red enamel cufflinks earned the hard way.'),
  'gold-chronograph': cosmetic('gold-chronograph', 'Gold Chronograph', 'watch', 'epic', 0, 1, 'A gold chronograph that never misses the last call.'),
  'champagne-flute': cosmetic('champagne-flute', 'Champagne Flute', 'prop', 'rare', 0, 1, 'A crystal flute for celebrating a well-played river.'),
  'emerald-signet': cosmetic('emerald-signet', 'Emerald Signet Ring', 'ring', 'epic', 0, 1, 'An emerald signet that seals deals and secrets.'),
  'onyx-tuxedo': cosmetic('onyx-tuxedo', 'Onyx Tuxedo', 'suit', 'epic', 0, 1, 'Midnight-black tuxedo cut for the Onyx Lounge.'),
  'apex-crown-deck': cosmetic('apex-crown-deck', 'Apex Crown Deck', 'deck', 'legendary', 0, 1, 'Gilded crown-back cards reserved for penthouse legends.'),

  // Luxury shop
  'pinstripe-charcoal-suit': cosmetic('pinstripe-charcoal-suit', 'Charcoal Pinstripe Suit', 'suit', 'common', 2_500, 1, 'Double-breasted charcoal wool with chalk pinstripes — the detective classic.'),
  'midnight-velvet-dinner-jacket': cosmetic('midnight-velvet-dinner-jacket', 'Midnight Velvet Dinner Jacket', 'suit', 'legendary', 75_000, 20, 'Deep blue crushed velvet with silk peak lapels. Heads turn; dealers sweat.'),
  'silver-knot-cuffs': cosmetic('silver-knot-cuffs', 'Silver Knot Cufflinks', 'cuffs', 'common', 1_500, 1, 'Braided sterling silk-knot cufflinks for a quiet, confident shuffle.'),
  'black-diamond-cuffs': cosmetic('black-diamond-cuffs', 'Black Diamond Cufflinks', 'cuffs', 'epic', 25_000, 10, 'Pavé black diamonds that catch the low light on every raise.'),
  'brass-pocket-watch': cosmetic('brass-pocket-watch', 'Brass Pocket Watch', 'watch', 'rare', 6_000, 3, 'A hand-wound brass pocket watch with a cracked, storied crystal.'),
  'obsidian-tourbillon': cosmetic('obsidian-tourbillon', 'Obsidian Tourbillon', 'watch', 'legendary', 90_000, 25, 'Skeletonised tourbillon in an obsidian case — time bends for high rollers.'),
  'ruby-pinky-ring': cosmetic('ruby-pinky-ring', 'Ruby Pinky Ring', 'ring', 'rare', 8_000, 5, 'A pigeon-blood ruby set in rose gold. Tap it twice for luck.'),
  'noir-sapphire-band': cosmetic('noir-sapphire-band', 'Noir Sapphire Band', 'ring', 'epic', 30_000, 12, 'Midnight sapphires channel-set in blackened platinum.'),
  'havana-cigar': cosmetic('havana-cigar', 'Hand-Rolled Havana', 'prop', 'common', 2_000, 1, 'A slow-burning Havana with a perfect ash. Smoke rings sold separately.'),
  'ivory-cigarette-holder': cosmetic('ivory-cigarette-holder', 'Faux-Ivory Cigarette Holder', 'prop', 'rare', 7_500, 4, 'A long art-deco holder for punctuating devastating table talk.'),
  'red-velvet-deck': cosmetic('red-velvet-deck', 'Red Velvet Deck', 'deck', 'rare', 5_000, 2, 'Crimson flocked card backs with a gold Velvet Noir monogram.'),
  'gilded-noir-deck': cosmetic('gilded-noir-deck', 'Gilded Noir Deck', 'deck', 'legendary', 60_000, 18, 'Matte-black cards edged in 24k gilt that shimmer on every deal.'),
};

/** Shop inventory: cosmetics that can be bought with chips, cheapest first. */
export const SHOP_COSMETICS: readonly CosmeticDefinition[] = Object.values(COSMETIC_CATALOG)
  .filter((c) => c.price > 0)
  .sort((a, b) => a.price - b.price);

export type CosmeticPurchaseCheck =
  | { allowed: true; item: CosmeticDefinition }
  | {
      allowed: false;
      code: 'UNKNOWN_ITEM' | 'NOT_FOR_SALE' | 'ALREADY_OWNED' | 'LEVEL_TOO_LOW' | 'INSUFFICIENT_CHIPS';
      reason: string;
    };

/** Pure validation for a shop purchase (does not mutate anything). */
export function checkCosmeticPurchase(
  user: { bankroll: number; xpLevel: number; unlockedCosmetics?: readonly string[] },
  itemId: string
): CosmeticPurchaseCheck {
  const item = Object.prototype.hasOwnProperty.call(COSMETIC_CATALOG, itemId) ? COSMETIC_CATALOG[itemId] : undefined;
  if (!item) return { allowed: false, code: 'UNKNOWN_ITEM', reason: `Unknown cosmetic ${itemId}` };
  if (item.price <= 0) return { allowed: false, code: 'NOT_FOR_SALE', reason: `${item.name} cannot be bought` };
  if (user.unlockedCosmetics?.includes(itemId)) {
    return { allowed: false, code: 'ALREADY_OWNED', reason: `You already own ${item.name}` };
  }
  if (user.xpLevel < item.minLevel) {
    return { allowed: false, code: 'LEVEL_TOO_LOW', reason: `${item.name} requires Level ${item.minLevel}` };
  }
  if (user.bankroll < item.price) {
    return { allowed: false, code: 'INSUFFICIENT_CHIPS', reason: `${item.name} costs ${item.price.toLocaleString()} chips` };
  }
  return { allowed: true, item };
}

// ---------------------------------------------------------------------------
// Cashier Collector Packs (unlocked with earned Velvet Cash, never real money)
// ---------------------------------------------------------------------------

export type { StoreBundleDefinition, StoreBundleId };

/** Collector Packs, unlocked with earned Velvet Cash (N$). No real money anywhere. */
export const STORE_BUNDLES: readonly StoreBundleDefinition[] = [
  {
    id: 'founders-velvet-pack',
    name: "Founder's Velvet Pack",
    priceCash: 50,
    vipTierGrant: 'silver',
    bonusChips: 25_000,
    cosmeticIds: ['red-velvet-deck', 'silver-knot-cuffs'],
    badge: 'Starter',
    description: 'Silver VIP pass, 25,000 Velvet Chips, the Red Velvet Deck and Silver Knot Cufflinks.',
  },
  {
    id: 'high-roller-vault',
    name: "High-Roller Collector's Vault",
    priceCash: 150,
    vipTierGrant: 'gold',
    bonusChips: 100_000,
    cosmeticIds: ['black-diamond-cuffs', 'brass-pocket-watch', 'ruby-pinky-ring'],
    badge: 'Most Popular',
    description: 'Gold VIP pass, 100,000 Velvet Chips and a vault of black diamonds, brass and rubies.',
  },
  {
    id: 'noir-syndicate-edition',
    name: 'Noir Syndicate Edition',
    priceCash: 300,
    vipTierGrant: 'velvet',
    bonusChips: 250_000,
    cosmeticIds: ['midnight-velvet-dinner-jacket', 'gilded-noir-deck', 'noir-sapphire-band'],
    badge: 'Best Value',
    description: 'Velvet VIP pass, 250,000 Velvet Chips, the Midnight Velvet Dinner Jacket, Gilded Noir Deck and Noir Sapphire Band.',
  },
] as const;

export const STORE_BUNDLE_BY_ID: Readonly<Record<StoreBundleId, StoreBundleDefinition>> = Object.fromEntries(
  STORE_BUNDLES.map((b) => [b.id, b])
) as Record<StoreBundleId, StoreBundleDefinition>;

export function isStoreBundleId(value: unknown): value is StoreBundleId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(STORE_BUNDLE_BY_ID, value);
}

/** Higher of two VIP tiers — a bundle grant never downgrades an existing pass. */
export function maxVipTier(a: VipTierId | null | undefined, b: VipTierId | null | undefined): VipTierId {
  const ra = a && isVipTierId(a) ? VIP_TIER_BY_ID[a].sortOrder : 0;
  const rb = b && isVipTierId(b) ? VIP_TIER_BY_ID[b].sortOrder : 0;
  if (ra === 0 && rb === 0) return 'bronze';
  return ra >= rb ? (a as VipTierId) : (b as VipTierId);
}
