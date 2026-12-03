import type { EquippedCosmetics, VipTierId } from './types';

// ---------------------------------------------------------------------------
// Velvet Cash (N$): the second, earnable virtual currency.
//
// Velvet Noir has NO real money anywhere. Velvet Chips are wagered at the tables;
// Velvet Cash is earned by playing (wins, level-ups, missions, the daily wheel) and
// spent in the Cashier on Collector Packs. Neither can be bought, sold or cashed out.
// ---------------------------------------------------------------------------

/** Velvet Cash every new account (and every new Solo save) starts with. */
export const DEFAULT_STARTING_CASH = 25;

/** Display symbol for Velvet Cash. */
export const VELVET_CASH_SYMBOL = 'N$';

/** One-line explanation used by HUD tooltips and the Cashier. */
export const VELVET_CASH_TOOLTIP =
  'Earnable virtual currency — unlock Collector Packs in the Cashier. No real money.';

/** Formats a Velvet Cash amount, e.g. `N$1,250`. */
export function formatVelvetCash(amount: number): string {
  const n = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
  return `${VELVET_CASH_SYMBOL}${n.toLocaleString('en-US')}`;
}

/**
 * How Velvet Cash is earned. Shared by the server (`ProgressionService`) and the Solo
 * house (`localHouse`) so both play by exactly the same numbers.
 */
export const VELVET_CASH_RULES = {
  startingCash: DEFAULT_STARTING_CASH,
  /** Any winning hand / round / spin (net profit > 0). */
  winBase: 1,
  /** Net win of at least `bigWinThreshold` chips. */
  bigWin: 3,
  bigWinThreshold: 100,
  /** Net win of at least `jackpotThreshold` chips (or a slot jackpot). */
  jackpot: 5,
  jackpotThreshold: 500,
  /** Per XP level gained. */
  levelUp: 15,
  /** Per mission claimed (daily or career). */
  missionClaim: 10,
  /** Daily Lucky Wheel bonus range (inclusive). */
  wheelMin: 5,
  wheelMax: 20,
} as const;

/** Velvet Cash for a settled hand / round / spin; 0 unless the player made a profit. */
export function velvetCashForWin(netChipsWon: number, opts: { jackpot?: boolean } = {}): number {
  if (!Number.isFinite(netChipsWon) || netChipsWon <= 0) return 0;
  const r = VELVET_CASH_RULES;
  if (opts.jackpot || netChipsWon >= r.jackpotThreshold) return r.jackpot;
  if (netChipsWon >= r.bigWinThreshold) return r.bigWin;
  return r.winBase;
}

/** Velvet Cash for climbing from `previousLevel` to `nextLevel`. */
export function velvetCashForLevels(previousLevel: number, nextLevel: number): number {
  const gained = Math.floor(nextLevel) - Math.floor(previousLevel);
  return gained > 0 ? gained * VELVET_CASH_RULES.levelUp : 0;
}

/**
 * Daily Lucky Wheel Velvet Cash bonus (always between `wheelMin` and `wheelMax`): a base
 * of N$5, +N$2 per consecutive streak day after the first (up to +N$10), and +N$5 when the
 * wheel landed on a non-chip prize (free spins / XP boost).
 */
export function velvetCashForWheel(input: { dailyStreak: number; prizeKind: 'CHIPS' | 'FREE_SPINS' | 'XP_BOOST' }): number {
  const r = VELVET_CASH_RULES;
  const streak = Math.max(1, Math.floor(Number.isFinite(input.dailyStreak) ? input.dailyStreak : 1));
  const streakBonus = Math.min(10, (streak - 1) * 2);
  const consolation = input.prizeKind === 'CHIPS' ? 0 : 5;
  return Math.max(r.wheelMin, Math.min(r.wheelMax, r.wheelMin + streakBonus + consolation));
}

// ---------------------------------------------------------------------------
// Cashier Collector Packs (bought with earned Velvet Cash only)
// ---------------------------------------------------------------------------

export type StoreBundleId = 'founders-velvet-pack' | 'high-roller-vault' | 'noir-syndicate-edition';

export interface StoreBundleDefinition {
  id: StoreBundleId;
  name: string;
  /** Price in Velvet Cash (N$), the earnable in-game currency. Never real money. */
  priceCash: number;
  /** VIP pass tier granted on unlock (never downgrades an existing higher pass). */
  vipTierGrant: VipTierId;
  /** Play-money Velvet Chips credited to the wallet (no cash value). */
  bonusChips: number;
  /** Cosmetics unlocked by the bundle. */
  cosmeticIds: readonly string[];
  /** Short ribbon label, e.g. "Best Value". */
  badge: string;
  description: string;
}

/** The only purchase mode: pay with earned Velvet Cash. */
export type StorePurchaseMode = 'cash';

export interface StorePurchasePayload {
  bundleId: StoreBundleId;
  /** Always 'cash' (optional for older clients). */
  mode?: StorePurchaseMode;
  /** Idempotency key so retries and double-clicks never double-charge or double-grant. */
  requestId?: string;
}

export interface StorePurchasedEvent {
  playerId: string;
  bundleId: StoreBundleId;
  mode: StorePurchaseMode;
  /** True once chips / VIP / cosmetics were granted. */
  granted: boolean;
  chipsGranted: number;
  vipPassTier?: VipTierId;
  newlyUnlockedCosmetics: string[];
  /** Velvet Chips wallet balance after the grant. */
  newBalance: number;
  /** Velvet Cash spent on this unlock (0 for an idempotent replay). */
  cashSpent: number;
  /** Velvet Cash balance after the purchase. */
  cashBalance: number;
  ts: number;
}

// ---------------------------------------------------------------------------
// Account link & recovery
// ---------------------------------------------------------------------------

export interface AccountLinkPayload {
  /** Public handle (3–24 chars, letters/digits/underscore/dash). */
  handle: string;
  /** 4–8 digit PIN; hashed server-side, never stored in plain text. */
  pin: string;
}

export interface AccountRecoverPayload {
  /** Either the account handle (with `pin`) or a one-time recovery code. */
  handleOrRecoveryCode: string;
  pin?: string;
}

export interface AccountRecoveryInfo {
  handle: string;
  /** One-time recovery code shown exactly once after linking. */
  recoveryCode?: string;
  linkedAt: number;
}

export interface AccountLinkedEvent {
  playerId: string;
  handle: string;
  /** Present only in the response to the linking player; never broadcast. */
  recoveryCode?: string;
  ts: number;
}

export interface AccountRecoveredEvent {
  playerId: string;
  handle: string;
  /** Fresh session token replacing any previous device's token. */
  sessionToken: string;
  ts: number;
}

/** Persisted per-player account state (VIP pass, wheel streak, XP boost, public wallet). */
export interface AccountSnapshot {
  playerId: string;
  accountHandle?: string | null;
  vipPassTier?: VipTierId;
  dailyStreak?: number;
  lastWheelSpinAt?: number | null;
  xpBoostUntil?: number | null;
  xpBoostMultiplier?: number;
  /** Public-lobby wallet balance (private rooms play with their own table stacks). */
  walletChips?: number;
  /** Earned Velvet Cash (N$) balance. */
  cashBalance?: number;
  equippedCosmetics?: EquippedCosmetics;
}
