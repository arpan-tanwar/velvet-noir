/**
 * Display copy, gates and reward rules mirrored from the house (`packages/db`).
 * The server stays authoritative online; the solo house plays by the same numbers.
 */
import type {
  BarDrinkId,
  MissionMetric,
  RoomTierId,
  StoreBundleDefinition,
  StoreBundleId,
  VipTierId,
} from '@velvet-noir/shared-events';
import { BAR_DRINK_MENU, BAR_XP_RULES, computeBarDrinkXp } from './cosmetics';

export { computeBarDrinkXp };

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

/** Stake multiplier and XP multiplier per floor. */
export const ROOM_TIER_RULES: Record<RoomTierId, { stakeScale: number; xpMultiplier: number }> = {
  'bronze-floor': { stakeScale: 1, xpMultiplier: 1 },
  'onyx-lounge': { stakeScale: 10, xpMultiplier: 1.5 },
  'apex-penthouse': { stakeScale: 100, xpMultiplier: 2.5 },
};

export const STARTING_BANKROLL = 10_000;
export const HOUSE_RELOAD_RULES = { threshold: 500, target: 2_500 } as const;
export const MAX_XP_LEVEL = 100;

/** XP between `level` and the next one. */
export const xpSpanForLevel = (level: number): number => 100 + (Math.max(1, level) - 1) * 75;

export function totalXpForLevel(level: number): number {
  const n = Math.max(1, Math.min(MAX_XP_LEVEL, Math.floor(level))) - 1;
  return n * 100 + ((n * (n - 1)) / 2) * 75;
}

export function computeLevelFromXp(xp: number): number {
  const safe = Math.max(0, Math.floor(xp));
  let level = 1;
  while (level < MAX_XP_LEVEL && safe >= totalXpForLevel(level + 1)) level += 1;
  return level;
}

export function xpRemainingToNextLevel(xp: number): number {
  const level = computeLevelFromXp(xp);
  if (level >= MAX_XP_LEVEL) return 0;
  return Math.max(0, totalXpForLevel(level + 1) - Math.max(0, Math.floor(xp)));
}

export const unlockedRoomsForLevel = (level: number): RoomTierId[] =>
  ROOM_TIERS.filter((t) => level >= t.requiredLevel).map((t) => t.id);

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

// ---------------- XP awards ----------------

export const XP_RULES = {
  handParticipation: 15,
  handWin: 60,
  chipsPerXp: 25,
  maxChipXpPerHand: 400,
  slotSpin: 5,
  slotWinChipsPerXp: 50,
  maxSlotChipXp: 200,
  barDrinkChipsPerXp: BAR_XP_RULES.chipsPerXp,
  barDrinkMinXp: BAR_XP_RULES.minXp,
  barDrinkMaxXp: BAR_XP_RULES.maxXp,
} as const;

export function computeHandXp(input: { won: boolean; netChipsWon: number; roomTier: RoomTierId }): number {
  const { stakeScale, xpMultiplier } = ROOM_TIER_RULES[input.roomTier];
  let xp: number = XP_RULES.handParticipation;
  if (input.won) {
    const chipXp = Math.floor(Math.max(0, input.netChipsWon) / (XP_RULES.chipsPerXp * stakeScale));
    xp += XP_RULES.handWin + Math.min(XP_RULES.maxChipXpPerHand, chipXp);
  }
  return Math.max(0, Math.round(xp * xpMultiplier));
}

export function computeSlotXp(input: { betAmount: number; payout: number; roomTier: RoomTierId }): number {
  const net = Math.max(0, input.payout - input.betAmount);
  const chipXp = Math.min(XP_RULES.maxSlotChipXp, Math.floor(net / XP_RULES.slotWinChipsPerXp));
  return Math.max(
    0,
    Math.round((XP_RULES.slotSpin + chipXp) * ROOM_TIER_RULES[input.roomTier].xpMultiplier)
  );
}

export const DEALER_TIP_RULES = { minTip: 1, maxTip: 1_000, chipsPerXp: 25, maxXpPerTip: 15 } as const;

export function computeDealerTipXp(amount: number): number {
  const tip = Number.isFinite(amount) ? Math.floor(amount) : 0;
  return tip >= DEALER_TIP_RULES.chipsPerXp
    ? Math.min(DEALER_TIP_RULES.maxXpPerTip, Math.floor(tip / DEALER_TIP_RULES.chipsPerXp))
    : 0;
}

// ---------------- VIP ----------------

export interface VipTierInfo {
  id: VipTierId;
  name: string;
  minXp: number;
  wheelBonusPct: number;
  barDiscountPct: number;
  bonusDailyFreeSpins: number;
  color: string;
}

const vip = (
  id: VipTierId,
  name: string,
  minXp: number,
  wheelBonusPct: number,
  barDiscountPct: number,
  bonusDailyFreeSpins: number,
  color: string
): VipTierInfo => ({ id, name, minXp, wheelBonusPct, barDiscountPct, bonusDailyFreeSpins, color });

export const VIP_TIERS: readonly VipTierInfo[] = [
  vip('bronze', 'Bronze', 0, 0, 0, 0, '#a0703c'),
  vip('silver', 'Silver', 2_500, 5, 5, 0, '#c0c0c8'),
  vip('gold', 'Gold', 10_000, 10, 10, 1, '#d4af37'),
  vip('velvet', 'Velvet', 30_000, 20, 15, 2, '#7a1f3d'),
  vip('obsidian', 'Obsidian', 75_000, 35, 20, 3, '#1b1b24'),
  vip('noir-elite', 'Noir Elite', 150_000, 50, 25, 5, '#e8e2d0'),
];

export const vipTierInfo = (id: VipTierId): VipTierInfo =>
  VIP_TIERS.find((t) => t.id === id) ?? VIP_TIERS[0]!;

export function vipTierForXp(xp: number): VipTierId {
  const safe = Math.max(0, Number.isFinite(xp) ? Math.floor(xp) : 0);
  let tier: VipTierId = 'bronze';
  for (const t of VIP_TIERS) if (safe >= t.minXp) tier = t.id;
  return tier;
}

export function nextVipTier(xp: number): { tier: VipTierInfo; xpNeeded: number } | null {
  const safe = Math.max(0, Number.isFinite(xp) ? Math.floor(xp) : 0);
  const next = VIP_TIERS.find((t) => t.minXp > safe);
  return next ? { tier: next, xpNeeded: next.minXp - safe } : null;
}

/** Price of a club pass, bought one tier at a time. Tiers earned by XP are free. */
export const VIP_PASS_PRICES: Readonly<Record<VipTierId, number>> = {
  bronze: 0,
  silver: 10_000,
  gold: 50_000,
  velvet: 150_000,
  obsidian: 500_000,
  'noir-elite': 1_500_000,
};

/** My standing is the better of what XP earned and what a pass bought. */
export function higherVipTier(a: VipTierId, b: VipTierId): VipTierId {
  const rank = (id: VipTierId) => VIP_TIERS.findIndex((t) => t.id === id);
  return rank(b) > rank(a) ? b : a;
}

// ---------------- Store bundles ----------------

/** Mirrors the house's Collector Packs, unlocked with earned Velvet Cash (N$). No real money. */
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
];

export const storeBundle = (id: string): StoreBundleDefinition | undefined =>
  STORE_BUNDLES.find((b) => b.id === id);

export const isStoreBundleId = (value: unknown): value is StoreBundleId =>
  STORE_BUNDLES.some((b) => b.id === value);

// ---------------- Floor rules ----------------

/** Every bar stool, booth and show chair the house lets a player take. */
export const LOUNGE_SPOT_IDS: readonly string[] = [
  'bar-stool-0',
  'bar-stool-1',
  'bar-stool-2',
  'bar-stool-3',
  'bar-stool-4',
  'lounge-booth-east',
  'lounge-bistro-0',
  'lounge-bistro-1',
  'lounge-booth-stage',
  'show-seat-0',
  'show-seat-1',
  'show-seat-2',
  'show-seat-3',
  'show-seat-4',
  'show-seat-5',
];

export const STAGE_TIP_LIMITS = { min: 5, max: 5_000 } as const;
/** Per bet spot on the Bronze Floor; higher floors scale both by their stakes. */
export const BACCARAT_LIMITS = { minBet: 10, maxBet: 5_000 } as const;
export const DICE_LIMITS = { minBet: 10, maxBet: 2_000 } as const;

// ---------------- Missions ----------------

export interface MissionDefinition {
  id: string;
  title: string;
  description: string;
  metric: MissionMetric;
  target: number;
  rewardChips: number;
  rewardXp: number;
  rewardUnlock?: string;
}

const mission = (
  id: string,
  title: string,
  description: string,
  metric: MissionMetric,
  target: number,
  rewardChips: number,
  rewardXp: number,
  rewardUnlock: string
): MissionDefinition => ({ id, title, description, metric, target, rewardChips, rewardXp, rewardUnlock });

/** Mirrors the server's `MISSION_CATALOG`. */
export const MISSION_CATALOG: readonly MissionDefinition[] = [
  mission('first-blood', 'First Blood at the Felt', 'Win your first hand at any table.', 'HANDS_WON_TOTAL', 1, 2_500, 250, 'crimson-cuffs'),
  mission('high-roller-appetite', 'High-Roller Appetite', 'Win 15,000 chips in total across the floor.', 'CHIPS_WON_TOTAL', 15_000, 5_000, 1_200, 'gold-chronograph'),
  mission('velvet-regular', 'Velvet Regular', 'Order 2 signature drinks at the Velvet Bar.', 'BAR_DRINKS_ORDERED', 2, 1_500, 300, 'champagne-flute'),
  mission('midnight-reels', 'Spin the Midnight Reels', 'Spin the Vintage Noir Slots 5 times.', 'SLOT_SPINS_TOTAL', 5, 2_000, 400, 'emerald-signet'),
  mission('onyx-ascendant', 'Onyx Ascendant', 'Reach XP Level 5 to unlock The Onyx Lounge.', 'REACH_LEVEL', 5, 10_000, 1_500, 'onyx-tuxedo'),
  mission('apex-syndicate', 'Apex Syndicate', 'Reach XP Level 15 to unlock The Apex Penthouse.', 'REACH_LEVEL', 15, 50_000, 0, 'apex-crown-deck'),
];

// ---------------- Daily contracts ----------------

const DAY_MS = 24 * 60 * 60_000;
export const DAILY_MISSION_PREFIX = 'daily:';
export const DAILY_MISSIONS_PER_DAY = 3;

const daily = (
  id: string,
  title: string,
  description: string,
  metric: MissionMetric,
  target: number,
  rewardChips: number,
  rewardXp: number
): MissionDefinition => ({ id, title, description, metric, target, rewardChips, rewardXp });

/** Mirrors the server's `DAILY_MISSION_POOL`. */
export const DAILY_MISSION_POOL: readonly MissionDefinition[] = [
  daily('hands-3', 'Nightly Grind', 'Win 3 hands at any table today.', 'HANDS_WON_TOTAL', 3, 750, 150),
  daily('reels-10', 'Reel Regular', 'Spin the Vintage Noir Slots 10 times today.', 'SLOT_SPINS_TOTAL', 10, 500, 120),
  daily('nightcap', 'Nightcap', 'Order a drink at the Velvet Bar today.', 'BAR_DRINKS_ORDERED', 1, 300, 80),
  daily('chips-2500', 'Paper Profit', 'Win 2,500 chips on public floors today.', 'CHIPS_WON_TOTAL', 2_500, 1_000, 200),
  daily('hands-8', 'Closing Time', 'Win 8 hands at any table today.', 'HANDS_WON_TOTAL', 8, 1_500, 300),
  daily('rounds-2', 'House Round', 'Order 2 drinks (or rounds) at the Velvet Bar today.', 'BAR_DRINKS_ORDERED', 2, 600, 120),
];

/** The three contracts of the UTC day containing `nowMs`, keyed `daily:<date>:<id>` as the server does. */
export function dailyMissionsFor(nowMs: number): MissionDefinition[] {
  const n = DAILY_MISSION_POOL.length;
  const day = Math.floor(nowMs / DAY_MS);
  const dayKey = new Date(nowMs).toISOString().slice(0, 10);
  const picked: MissionDefinition[] = [];
  for (let i = 0; picked.length < DAILY_MISSIONS_PER_DAY && i < n * 2; i++) {
    const def = DAILY_MISSION_POOL[(day + i * 2 + Math.floor(i / n)) % n]!;
    if (!picked.includes(def)) picked.push(def);
  }
  return picked.map((d) => ({ ...d, id: `${DAILY_MISSION_PREFIX}${dayKey}:${d.id}` }));
}

// ---------------- Bar menu view ----------------

const BAR_COPY: Record<BarDrinkId, { note: string; color: string }> = {
  'onyx-espresso': { note: 'For the long session.', color: '#3a241a' },
  'velvet-negroni': { note: 'Bitter, crimson, unhurried.', color: '#c4281f' },
  'crimson-old-fashioned': { note: 'Smoke, oak, one cube.', color: '#a4501d' },
  'gold-champagne': { note: 'Toast a good river.', color: '#e8c66a' },
  'midnight-absinthe': { note: 'The last call, in green.', color: '#3fbf7f' },
};

/** Cheapest first. `color` is the liquid in the glass, `auraColor` the glow on the avatar. */
export const BAR_MENU: ReadonlyArray<{
  id: BarDrinkId;
  name: string;
  cost: number;
  note: string;
  color: string;
  auraColor: string;
  sips: number;
}> = Object.values(BAR_DRINK_MENU)
  .map((d) => ({
    id: d.id,
    name: d.name,
    cost: d.cost,
    ...BAR_COPY[d.id],
    auraColor: d.auraColor,
    sips: d.sips,
  }))
  .sort((a, b) => a.cost - b.cost);
