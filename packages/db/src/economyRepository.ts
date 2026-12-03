import type { AccountSnapshot, CosmeticSlot, EquippedCosmetics, RoomTierId, VipTierId } from '@velvet-noir/shared-events';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import {
  buildProgressionSummary,
  COSMETIC_CATALOG,
  computeLevelFromXp,
  DEFAULT_STARTING_BANKROLL,
  DEFAULT_STARTING_CASH,
  isVipTierId,
  maxVipTier,
  ROOM_TIER_CATALOG,
  unlockedRoomsForLevel,
} from './progression';
import { isValidAccountHandle, normalizeAccountHandle, secretHashesEqual } from './accountSecurity';
import {
  economyLedger,
  handHistory,
  type HandWinnerRecord,
  type LedgerReason,
  type MissionProgressMap,
  roomTiers,
  storePurchases,
  type StorePurchaseRow,
  type StorePurchaseStatus,
  type UserRow,
  users,
} from './schema';

export interface UserEconomyRecord {
  id: string;
  displayName: string;
  avatarPreset: string;
  bankroll: number;
  /** Earned Velvet Cash (N$): virtual, never bought with or exchanged for real money. */
  cashBalance: number;
  xp: number;
  xpLevel: number;
  unlockedRooms: RoomTierId[];
  unlockedCosmetics: string[];
  /** Equipped cosmetic per slot; every id is guaranteed to be in `unlockedCosmetics`. */
  equippedCosmetics: EquippedCosmetics;
  missionProgress: MissionProgressMap;
  freeSpinsRemaining: number;
  lastFreeSpinResetDay: string;
  /** Normalised linked account handle (secrets such as token/PIN hashes are never exposed). */
  accountHandle?: string | null;
  vipPassTier?: VipTierId;
  dailyStreak?: number;
  lastWheelSpinAt?: number | null;
  xpBoostUntil?: number | null;
  xpBoostMultiplier?: number;
  createdAt: Date;
  updatedAt: Date;
}

/** Partial update of persisted VIP pass / daily wheel / XP boost state. */
export interface VipWheelStatePatch {
  vipPassTier?: VipTierId;
  dailyStreak?: number;
  lastWheelSpinAt?: number | null;
  xpBoostUntil?: number | null;
  xpBoostMultiplier?: number;
}

export interface AccountLinkResult {
  playerId: string;
  handle: string;
}

export interface AccountRecoveryResult {
  playerId: string;
  newSessionTokenHash: string;
  handle: string | null;
  /** How the player proved ownership. A used recovery code is burned. */
  method: 'pin' | 'recovery-code';
}

export interface RecordStorePurchaseInput {
  /** `store:<playerId>:<requestId>`: a replay of the same key is never charged twice. */
  externalKey: string;
  playerId: string;
  bundleId: string;
  /** Velvet Cash (N$) charged, atomically checked against `cashBalance`. */
  priceCash: number;
  chipsGranted: number;
  vipTierGrant: VipTierId;
  cosmeticIds: readonly string[];
}

export interface RecordStorePurchaseResult {
  duplicate: boolean;
  bundleId: string;
  chipsGranted: number;
  /** Velvet Cash charged by THIS call (0 on a replay). */
  cashSpent: number;
  /** Velvet Cash balance after the call. */
  cashBalance: number;
  vipPassTier: VipTierId;
  newlyUnlockedCosmetics: string[];
  user: UserEconomyRecord;
}

/** A durable Collector Pack unlock (paid with earned Velvet Cash). */
export interface StorePurchaseRecord {
  externalKey: string;
  playerId: string;
  bundleId: string;
  mode: 'cash';
  priceCash: number;
  chipsGranted: number;
  vipTierGrant: VipTierId;
  cosmeticIds: string[];
  status: StorePurchaseStatus;
}

/** A Velvet Cash movement outside a store unlock (wins, level-ups, missions, wheel, grants). */
export interface CashMutationInput {
  userId: string;
  /** Signed: earned > 0, spent < 0. A debit below zero throws `InsufficientCashError`. */
  cashDelta: number;
  reason: LedgerReason;
  roomTier?: RoomTierId;
  tableId?: string;
  handId?: string;
}

function purchaseRowToRecord(r: StorePurchaseRow): StorePurchaseRecord {
  return {
    externalKey: r.externalKey,
    playerId: r.playerId,
    bundleId: r.bundleId,
    mode: 'cash',
    priceCash: Number(r.priceCash ?? 0),
    chipsGranted: Number(r.chipsGranted),
    vipTierGrant: r.vipTierGrant,
    cosmeticIds: Array.isArray(r.cosmeticIds) ? [...r.cosmeticIds] : [],
    status: 'granted',
  };
}

/** Session-token "hash" of an account tombstoned by an older build (kept out of leaderboards). */
const DELETED_ACCOUNT_MARK = 'deleted';

export interface AccountDeletionResult {
  /** True when a stored account was removed (false when there was nothing to erase). */
  erased: boolean;
}

/** Thrown when a Velvet Cash debit (e.g. a Collector Pack unlock) exceeds the balance. */
export class InsufficientCashError extends Error {
  constructor(
    public readonly cashBalance: number,
    public readonly requested: number
  ) {
    super(`Not enough Velvet Cash: balance N$${cashBalance}, needs N$${requested}`);
    this.name = 'InsufficientCashError';
  }
}

function assertCashDelta(delta: number): number {
  if (!Number.isSafeInteger(delta)) throw new RangeError(`cashDelta must be a safe integer (got ${delta})`);
  return delta;
}

function assertPriceCash(price: number): number {
  if (!Number.isSafeInteger(price) || price < 0) {
    throw new RangeError(`priceCash must be a non-negative integer (got ${price})`);
  }
  return price;
}

export class AccountHandleTakenError extends Error {
  constructor(public readonly handle: string) {
    super(`Account handle ${handle} is already taken`);
    this.name = 'AccountHandleTakenError';
  }
}

/** Validates and normalises a VIP / wheel patch (shared by both repositories). */
export function sanitizeVipWheelPatch(patch: VipWheelStatePatch): VipWheelStatePatch {
  const out: VipWheelStatePatch = {};
  if (patch.vipPassTier !== undefined) {
    if (!isVipTierId(patch.vipPassTier)) throw new RangeError(`Unknown VIP tier ${String(patch.vipPassTier)}`);
    out.vipPassTier = patch.vipPassTier;
  }
  const nonNegInt = (v: number, name: string) => {
    if (!Number.isFinite(v) || v < 0) throw new RangeError(`${name} must be a non-negative number`);
    return Math.floor(v);
  };
  if (patch.dailyStreak !== undefined) out.dailyStreak = nonNegInt(patch.dailyStreak, 'dailyStreak');
  if (patch.lastWheelSpinAt !== undefined) {
    out.lastWheelSpinAt = patch.lastWheelSpinAt === null ? null : nonNegInt(patch.lastWheelSpinAt, 'lastWheelSpinAt');
  }
  if (patch.xpBoostUntil !== undefined) {
    out.xpBoostUntil = patch.xpBoostUntil === null ? null : nonNegInt(patch.xpBoostUntil, 'xpBoostUntil');
  }
  if (patch.xpBoostMultiplier !== undefined) {
    out.xpBoostMultiplier = Math.max(1, nonNegInt(patch.xpBoostMultiplier, 'xpBoostMultiplier'));
  }
  return out;
}

/** Builds the public account snapshot from a stored user record. */
export function toAccountSnapshot(user: UserEconomyRecord): AccountSnapshot {
  return {
    playerId: user.id,
    accountHandle: user.accountHandle ?? null,
    vipPassTier: user.vipPassTier ?? 'bronze',
    dailyStreak: user.dailyStreak ?? 0,
    lastWheelSpinAt: user.lastWheelSpinAt ?? null,
    xpBoostUntil: user.xpBoostUntil ?? null,
    xpBoostMultiplier: user.xpBoostMultiplier ?? 1,
    walletChips: Number(user.bankroll),
    cashBalance: Number(user.cashBalance ?? 0),
    equippedCosmetics: { ...(user.equippedCosmetics ?? {}) },
  };
}

function requireValidHandle(handle: string): string {
  const normalized = normalizeAccountHandle(handle);
  if (!isValidAccountHandle(normalized)) {
    throw new RangeError('Account handle must be 3-24 characters: letters, digits, _ or -');
  }
  return normalized;
}

function requireHash(value: string, name: string): string {
  if (typeof value !== 'string' || value.length < 16) throw new RangeError(`${name} must be a hash string`);
  return value;
}

/** Strips secret hashes from a database row. */
function toRecord(row: UserRow): UserEconomyRecord {
  const { sessionTokenHash: _s, pinHash: _p, recoveryCodeHash: _r, ...rest } = row;
  return {
    ...rest,
    bankroll: Number(rest.bankroll),
    cashBalance: Number(rest.cashBalance ?? 0),
    lastWheelSpinAt: rest.lastWheelSpinAt === null ? null : Number(rest.lastWheelSpinAt),
    xpBoostUntil: rest.xpBoostUntil === null ? null : Number(rest.xpBoostUntil),
  };
}

export interface BankrollSyncInput {
  userId: string;
  roomTier: RoomTierId;
  /** Absolute bankroll the authoritative wallet now holds. */
  bankroll: number;
  reason?: LedgerReason;
  tableId?: string;
  handId?: string;
}

export interface CosmeticGrantResult {
  user: UserEconomyRecord;
  newlyUnlocked: string[];
}

export interface EconomyMutationInput {
  userId: string;
  roomTier: RoomTierId;
  reason: LedgerReason;
  chipDelta: number;
  xpDelta?: number;
  /** Velvet Cash moved in the same atomic step (earned > 0; a debit below zero throws). */
  cashDelta?: number;
  tableId?: string;
  handId?: string;
}

export interface EconomyMutationResult {
  user: UserEconomyRecord;
  previousLevel: number;
  newlyUnlockedRooms: RoomTierId[];
}

export interface HandHistoryInput {
  handId: string;
  roomCode: string;
  roomTier: RoomTierId;
  tableId: string;
  gameType: string;
  potTotal: number;
  serverSeedHash?: string;
  serverSeed?: string;
  winners: HandWinnerRecord[];
}

export type LeaderboardSort = 'xp' | 'bankroll';

/** Public-safe leaderboard row (never exposes player ids, ledger or mission data). */
export interface LeaderboardEntry {
  rank: number;
  displayName: string;
  avatarPreset: string;
  xpLevel: number;
  bankroll: number;
}

export const LEADERBOARD_MAX_LIMIT = 50;

function clampLeaderboardLimit(limit: number | undefined): number {
  const n = Math.floor(limit ?? 10);
  return Number.isFinite(n) ? Math.max(1, Math.min(LEADERBOARD_MAX_LIMIT, n)) : 10;
}

function toLeaderboard(rows: Array<Pick<UserEconomyRecord, 'displayName' | 'avatarPreset' | 'xpLevel' | 'bankroll'>>): LeaderboardEntry[] {
  return rows.map((r, i) => ({
    rank: i + 1,
    displayName: r.displayName,
    avatarPreset: r.avatarPreset,
    xpLevel: Number(r.xpLevel),
    bankroll: Number(r.bankroll),
  }));
}

export interface EconomyRepository {
  readonly kind: 'postgres' | 'memory';
  seedRoomTiers(): Promise<void>;
  getUser(userId: string): Promise<UserEconomyRecord | null>;
  ensureUser(input: {
    id: string;
    displayName: string;
    avatarPreset: string;
    initialBankroll?: number;
  }): Promise<UserEconomyRecord>;
  applyEconomyDelta(input: EconomyMutationInput): Promise<EconomyMutationResult>;
  /**
   * Mirrors the authoritative wallet (Redis / in-memory StateStore) into `users.bankroll`.
   * Writes a WALLET_SYNC (or `reason`) ledger row for the difference; no-op when equal.
   */
  syncBankroll(input: BankrollSyncInput): Promise<UserEconomyRecord>;
  /** Adds cosmetics to the player's collection (idempotent). */
  grantCosmetics(userId: string, cosmeticIds: readonly string[]): Promise<CosmeticGrantResult>;
  /**
   * Equips (`itemId`) or unequips (`null`) a cosmetic slot. Throws
   * `CosmeticNotOwnedError` unless the item is in `unlockedCosmetics`.
   */
  equipCosmetic(userId: string, slot: CosmeticSlot, itemId: string | null): Promise<UserEconomyRecord>;
  /** Replaces the persisted mission progress map for a player. */
  saveMissionProgress(userId: string, progress: MissionProgressMap): Promise<void>;
  recordHandHistory(input: HandHistoryInput): Promise<void>;
  /** Top players by XP (ties: bankroll) or by bankroll (ties: XP). `limit` is clamped to 1..50. */
  listLeaderboard(input?: { sortBy?: LeaderboardSort; limit?: number }): Promise<LeaderboardEntry[]>;
  /** True when state survives a server restart (PostgreSQL), false for the in-memory fallback. */
  isPersistentBackend(): boolean;
  /**
   * Binds a session token hash to a player on first use. Returns `true` when the hash
   * matches (or was just registered) and `false` when the player already has a different
   * token bound — e.g. someone replaying a guessed player id after a restart — or when
   * the player does not exist (call `ensureUser` first).
   */
  verifyOrRegisterSessionToken(playerId: string, tokenHash: string): Promise<boolean>;
  /**
   * Links (or re-links) a handle + PIN hash + recovery code hash to a player.
   * Throws `AccountHandleTakenError` if another player owns the handle.
   */
  linkAccount(playerId: string, handle: string, pinHash: string, recoveryHash: string): Promise<AccountLinkResult>;
  /**
   * Recovers an account by (handle, PIN hash) or by (recovery code, recovery code hash).
   * On success the stored session token hash is rotated to `newSessionTokenHash`
   * (invalidating the old device) and a used recovery code is burned. Returns null on
   * any mismatch.
   */
  recoverAccount(
    handleOrRecoveryCode: string,
    pinOrCodeHash: string,
    newSessionTokenHash: string
  ): Promise<AccountRecoveryResult | null>;
  /** Persists VIP pass / daily wheel / XP boost state. */
  saveVipAndWheelState(playerId: string, patch: VipWheelStatePatch): Promise<AccountSnapshot>;
  /** Account snapshot (VIP pass, wheel, boost, public wallet) or null for unknown players. */
  getSnapshot(playerId: string): Promise<AccountSnapshot | null>;
  getStorePurchase(externalKey: string): Promise<StorePurchaseRecord | null>;
  /** Every Collector Pack unlock of a player (oldest first). */
  listStorePurchases(playerId: string): Promise<StorePurchaseRecord[]>;
  /**
   * Atomically checks `cashBalance >= priceCash`, records the unlock (keyed by
   * `externalKey`), debits the Velvet Cash and grants chips, VIP pass tier and cosmetics in
   * one durable step. A replayed key returns `duplicate: true` and charges nothing; an
   * unaffordable unlock throws `InsufficientCashError` and changes nothing.
   */
  recordAndGrantStoreBundle(input: RecordStorePurchaseInput): Promise<RecordStorePurchaseResult>;
  /** Moves Velvet Cash (wins, level-ups, missions, wheel, grants) with a ledger row. */
  adjustCash(input: CashMutationInput): Promise<UserEconomyRecord>;
  /**
   * Erases a player completely: profile, ledger and Collector Pack unlocks (Velvet Cash is
   * virtual, so nothing needs keeping for accounting). Safe to call twice.
   */
  deleteAccount(playerId: string): Promise<AccountDeletionResult>;
  close(): Promise<void>;
}

function cloneUser(u: UserEconomyRecord): UserEconomyRecord {
  return {
    ...u,
    unlockedRooms: [...u.unlockedRooms],
    unlockedCosmetics: [...(u.unlockedCosmetics ?? [])],
    equippedCosmetics: { ...(u.equippedCosmetics ?? {}) },
    missionProgress: structuredClone(u.missionProgress ?? {}),
  };
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export const COSMETIC_SLOTS: readonly CosmeticSlot[] = ['suit', 'cuffs', 'watch', 'ring', 'prop', 'deck'];

export function isCosmeticSlot(value: unknown): value is CosmeticSlot {
  return typeof value === 'string' && (COSMETIC_SLOTS as readonly string[]).includes(value);
}

export class CosmeticNotOwnedError extends Error {
  constructor(
    public readonly itemId: string,
    public readonly reason: 'NOT_UNLOCKED' | 'WRONG_SLOT' = 'NOT_UNLOCKED'
  ) {
    super(
      reason === 'WRONG_SLOT'
        ? `Cosmetic ${itemId} does not fit that slot`
        : `Cosmetic ${itemId} is not unlocked`
    );
    this.name = 'CosmeticNotOwnedError';
  }
}

/** Pure equip transition shared by both repositories (validates ownership + slot). */
export function applyEquip(
  user: Pick<UserEconomyRecord, 'unlockedCosmetics' | 'equippedCosmetics'>,
  slot: CosmeticSlot,
  itemId: string | null
): EquippedCosmetics {
  if (!isCosmeticSlot(slot)) throw new RangeError(`Unknown cosmetic slot ${String(slot)}`);
  const next: EquippedCosmetics = { ...(user.equippedCosmetics ?? {}) };
  if (itemId === null) {
    delete next[slot];
    return next;
  }
  if (!(user.unlockedCosmetics ?? []).includes(itemId)) throw new CosmeticNotOwnedError(itemId);
  const known = COSMETIC_CATALOG[itemId];
  if (known && known.slot !== slot) throw new CosmeticNotOwnedError(itemId, 'WRONG_SLOT');
  next[slot] = itemId;
  return next;
}

export class InsufficientBankrollError extends Error {
  constructor(
    public readonly bankroll: number,
    public readonly requested: number
  ) {
    super(`Insufficient bankroll: balance ${bankroll}, requested ${requested}`);
    this.name = 'InsufficientBankrollError';
  }
}

export class PostgresEconomyRepository implements EconomyRepository {
  public readonly kind = 'postgres' as const;
  private readonly db: NodePgDatabase;

  constructor(private readonly pool: Pool) {
    this.db = drizzle(pool);
  }

  /** Ensures tables and incremental columns exist cleanly on boot (idempotent DDL). */
  async ensureSchema(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS "room_tiers" (
        "id" varchar(32) PRIMARY KEY NOT NULL,
        "name" varchar(64) NOT NULL,
        "required_level" integer NOT NULL,
        "min_bankroll" bigint NOT NULL,
        "min_stake" integer NOT NULL,
        "max_stake" integer NOT NULL,
        "xp_multiplier" real DEFAULT 1 NOT NULL,
        "sort_order" integer NOT NULL
      );
      CREATE TABLE IF NOT EXISTS "users" (
        "id" varchar(64) PRIMARY KEY NOT NULL,
        "display_name" varchar(64) NOT NULL,
        "avatar_preset" varchar(32) DEFAULT 'regular' NOT NULL,
        "bankroll" bigint DEFAULT 10000 NOT NULL,
        "xp" integer DEFAULT 0 NOT NULL,
        "xp_level" integer DEFAULT 1 NOT NULL,
        "unlocked_rooms" jsonb DEFAULT '["bronze-floor"]'::jsonb NOT NULL,
        "unlocked_cosmetics" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "equipped_cosmetics" jsonb DEFAULT '{}'::jsonb NOT NULL,
        "mission_progress" jsonb DEFAULT '{}'::jsonb NOT NULL,
        "free_spins_remaining" integer DEFAULT 3 NOT NULL,
        "last_free_spin_reset_day" varchar(10) NOT NULL,
        "session_token_hash" text,
        "account_handle" varchar(24),
        "pin_hash" text,
        "recovery_code_hash" text,
        "vip_pass_tier" varchar(16) DEFAULT 'bronze' NOT NULL,
        "daily_streak" integer DEFAULT 0 NOT NULL,
        "last_wheel_spin_at" bigint,
        "xp_boost_until" bigint,
        "xp_boost_multiplier" integer DEFAULT 1 NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL
      );
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "unlocked_cosmetics" jsonb DEFAULT '[]'::jsonb NOT NULL;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "equipped_cosmetics" jsonb DEFAULT '{}'::jsonb NOT NULL;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "mission_progress" jsonb DEFAULT '{}'::jsonb NOT NULL;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "session_token_hash" text;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "account_handle" varchar(24);
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pin_hash" text;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "recovery_code_hash" text;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "vip_pass_tier" varchar(16) DEFAULT 'bronze' NOT NULL;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "daily_streak" integer DEFAULT 0 NOT NULL;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_wheel_spin_at" bigint;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "xp_boost_until" bigint;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "xp_boost_multiplier" integer DEFAULT 1 NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "users_account_handle_unique" ON "users" ("account_handle");
      CREATE INDEX IF NOT EXISTS "users_recovery_code_hash_idx" ON "users" ("recovery_code_hash");
      CREATE TABLE IF NOT EXISTS "economy_ledger" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "room_tier" varchar(32) NOT NULL,
        "table_id" varchar(64),
        "hand_id" varchar(64),
        "reason" varchar(32) NOT NULL,
        "chip_delta" bigint NOT NULL,
        "xp_delta" integer DEFAULT 0 NOT NULL,
        "bankroll_after" bigint NOT NULL,
        "xp_level_after" integer NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      );
      CREATE INDEX IF NOT EXISTS "economy_ledger_user_idx" ON "economy_ledger" ("user_id", "created_at");
      CREATE TABLE IF NOT EXISTS "hand_history" (
        "hand_id" varchar(64) PRIMARY KEY NOT NULL,
        "room_code" varchar(32) NOT NULL,
        "room_tier" varchar(32) NOT NULL,
        "table_id" varchar(64) NOT NULL,
        "game_type" varchar(24) NOT NULL,
        "pot_total" bigint NOT NULL,
        "server_seed_hash" varchar(128),
        "server_seed" varchar(128),
        "winners_json" jsonb NOT NULL,
        "settled_at" timestamp with time zone DEFAULT now() NOT NULL
      );
      CREATE INDEX IF NOT EXISTS "hand_history_room_idx" ON "hand_history" ("room_code", "settled_at");
      CREATE TABLE IF NOT EXISTS "store_purchases" (
        "external_key" varchar(160) PRIMARY KEY NOT NULL,
        "player_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "bundle_id" varchar(32) NOT NULL,
        "mode" varchar(16) DEFAULT 'cash' NOT NULL,
        "price_cash" integer DEFAULT 0 NOT NULL,
        "chips_granted" bigint DEFAULT 0 NOT NULL,
        "vip_tier_grant" varchar(16) DEFAULT 'bronze' NOT NULL,
        "cosmetic_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
        "status" varchar(16) DEFAULT 'granted' NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL
      );
      CREATE INDEX IF NOT EXISTS "store_purchases_player_idx" ON "store_purchases" ("player_id", "created_at");
      -- Velvet Cash (0006): earnable virtual currency; every card-payment column is gone.
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "cash_balance" bigint DEFAULT ${DEFAULT_STARTING_CASH} NOT NULL;
      ALTER TABLE "economy_ledger" ADD COLUMN IF NOT EXISTS "cash_delta" integer DEFAULT 0 NOT NULL;
      ALTER TABLE "economy_ledger" ADD COLUMN IF NOT EXISTS "cash_after" bigint DEFAULT 0 NOT NULL;
      ALTER TABLE "store_purchases" ADD COLUMN IF NOT EXISTS "price_cash" integer DEFAULT 0 NOT NULL;
      ALTER TABLE "store_purchases" ALTER COLUMN "mode" SET DEFAULT 'cash';
      DROP INDEX IF EXISTS "store_purchases_pi_idx";
      ALTER TABLE "store_purchases" DROP COLUMN IF EXISTS "amount_cents";
      ALTER TABLE "store_purchases" DROP COLUMN IF EXISTS "payment_intent_id";
      ALTER TABLE "store_purchases" DROP COLUMN IF EXISTS "reversal_seq";
    `);
  }

  async seedRoomTiers(): Promise<void> {
    for (const tier of ROOM_TIER_CATALOG) {
      await this.db
        .insert(roomTiers)
        .values(tier)
        .onConflictDoUpdate({
          target: roomTiers.id,
          set: {
            name: tier.name,
            requiredLevel: tier.requiredLevel,
            minBankroll: tier.minBankroll,
            minStake: tier.minStake,
            maxStake: tier.maxStake,
            xpMultiplier: tier.xpMultiplier,
            sortOrder: tier.sortOrder,
          },
        });
    }
  }

  async getUser(userId: string): Promise<UserEconomyRecord | null> {
    const rows = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
    return rows[0] ? toRecord(rows[0]) : null;
  }

  async ensureUser(input: {
    id: string;
    displayName: string;
    avatarPreset: string;
    initialBankroll?: number;
  }): Promise<UserEconomyRecord> {
    const existing = await this.getUser(input.id);
    if (existing) {
      if (existing.displayName !== input.displayName || existing.avatarPreset !== input.avatarPreset) {
        const [updated] = await this.db
          .update(users)
          .set({
            displayName: input.displayName,
            avatarPreset: input.avatarPreset,
            updatedAt: new Date(),
          })
          .where(eq(users.id, input.id))
          .returning();
        return toRecord(updated!);
      }
      return existing;
    }

    const bankroll = Math.max(0, Math.floor(input.initialBankroll ?? DEFAULT_STARTING_BANKROLL));
    const now = new Date();
    const [inserted] = await this.db
      .insert(users)
      .values({
        id: input.id,
        displayName: input.displayName,
        avatarPreset: input.avatarPreset,
        bankroll,
        cashBalance: DEFAULT_STARTING_CASH,
        xp: 0,
        xpLevel: 1,
        unlockedRooms: ['bronze-floor'],
        freeSpinsRemaining: 3,
        lastFreeSpinResetDay: todayUtc(),
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .returning();

    if (inserted) {
      await this.db.insert(economyLedger).values({
        userId: inserted.id,
        roomTier: 'bronze-floor',
        reason: 'INITIAL_GRANT',
        chipDelta: bankroll,
        xpDelta: 0,
        cashDelta: DEFAULT_STARTING_CASH,
        bankrollAfter: bankroll,
        cashAfter: DEFAULT_STARTING_CASH,
        xpLevelAfter: 1,
      });
      return toRecord(inserted);
    }

    const fallback = await this.getUser(input.id);
    if (!fallback) throw new Error(`Failed to create or fetch user ${input.id}`);
    return fallback;
  }

  async applyEconomyDelta(input: EconomyMutationInput): Promise<EconomyMutationResult> {
    if (!Number.isSafeInteger(input.chipDelta)) {
      throw new RangeError(`chipDelta must be a safe integer (got ${input.chipDelta})`);
    }
    const xpDelta = Math.max(0, Math.floor(input.xpDelta ?? 0));
    const cashDelta = assertCashDelta(input.cashDelta ?? 0);

    return this.db.transaction(async (tx) => {
      const locked = await tx.execute(
        sql`SELECT * FROM users WHERE id = ${input.userId} FOR UPDATE`
      );
      const raw = locked.rows[0] as Record<string, unknown> | undefined;
      if (!raw) throw new Error(`User ${input.userId} not found`);

      const currentBankroll = Number(raw.bankroll);
      const currentCash = Number(raw.cash_balance ?? 0);
      const currentXp = Number(raw.xp);
      const previousLevel = Number(raw.xp_level);
      const previousUnlocked = (raw.unlocked_rooms as RoomTierId[]) ?? ['bronze-floor'];

      const nextBankroll = currentBankroll + input.chipDelta;
      if (nextBankroll < 0) {
        throw new InsufficientBankrollError(currentBankroll, -input.chipDelta);
      }
      const nextCash = currentCash + cashDelta;
      if (nextCash < 0) throw new InsufficientCashError(currentCash, -cashDelta);

      const nextXp = currentXp + xpDelta;
      const summary = buildProgressionSummary(nextXp);
      const newlyUnlockedRooms = summary.unlockedRooms.filter(
        (room) => !previousUnlocked.includes(room)
      );

      const [updated] = await tx
        .update(users)
        .set({
          bankroll: nextBankroll,
          cashBalance: nextCash,
          xp: nextXp,
          xpLevel: summary.xpLevel,
          unlockedRooms: summary.unlockedRooms,
          updatedAt: new Date(),
        })
        .where(eq(users.id, input.userId))
        .returning();

      await tx.insert(economyLedger).values({
        userId: input.userId,
        roomTier: input.roomTier,
        tableId: input.tableId ?? null,
        handId: input.handId ?? null,
        reason: input.reason,
        chipDelta: input.chipDelta,
        xpDelta,
        cashDelta,
        bankrollAfter: nextBankroll,
        cashAfter: nextCash,
        xpLevelAfter: summary.xpLevel,
      });

      return {
        user: toRecord(updated!),
        previousLevel,
        newlyUnlockedRooms,
      };
    });
  }

  async syncBankroll(input: BankrollSyncInput): Promise<UserEconomyRecord> {
    const target = Math.max(0, Math.floor(input.bankroll));
    return this.db.transaction(async (tx) => {
      const locked = await tx.execute(sql`SELECT * FROM users WHERE id = ${input.userId} FOR UPDATE`);
      const raw = locked.rows[0] as Record<string, unknown> | undefined;
      if (!raw) throw new Error(`User ${input.userId} not found`);
      const current = Number(raw.bankroll);
      if (current === target) {
        const rows = await tx.select().from(users).where(eq(users.id, input.userId)).limit(1);
        return toRecord(rows[0]!);
      }
      const [updated] = await tx
        .update(users)
        .set({ bankroll: target, updatedAt: new Date() })
        .where(eq(users.id, input.userId))
        .returning();
      await tx.insert(economyLedger).values({
        userId: input.userId,
        roomTier: input.roomTier,
        tableId: input.tableId ?? null,
        handId: input.handId ?? null,
        reason: input.reason ?? 'WALLET_SYNC',
        chipDelta: target - current,
        xpDelta: 0,
        bankrollAfter: target,
        cashAfter: Number(raw.cash_balance ?? 0),
        xpLevelAfter: Number(raw.xp_level),
      });
      return toRecord(updated!);
    });
  }

  async grantCosmetics(userId: string, cosmeticIds: readonly string[]): Promise<CosmeticGrantResult> {
    return this.db.transaction(async (tx) => {
      const locked = await tx.execute(sql`SELECT * FROM users WHERE id = ${userId} FOR UPDATE`);
      const raw = locked.rows[0] as Record<string, unknown> | undefined;
      if (!raw) throw new Error(`User ${userId} not found`);
      const owned = (raw.unlocked_cosmetics as string[] | null) ?? [];
      const newlyUnlocked = [...new Set(cosmeticIds)].filter((c) => !owned.includes(c));
      const [updated] = await tx
        .update(users)
        .set({ unlockedCosmetics: [...owned, ...newlyUnlocked], updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();
      return { user: toRecord(updated!), newlyUnlocked };
    });
  }

  async equipCosmetic(userId: string, slot: CosmeticSlot, itemId: string | null): Promise<UserEconomyRecord> {
    return this.db.transaction(async (tx) => {
      const locked = await tx.execute(sql`SELECT * FROM users WHERE id = ${userId} FOR UPDATE`);
      const raw = locked.rows[0] as Record<string, unknown> | undefined;
      if (!raw) throw new Error(`User ${userId} not found`);
      const equipped = applyEquip(
        {
          unlockedCosmetics: (raw.unlocked_cosmetics as string[] | null) ?? [],
          equippedCosmetics: (raw.equipped_cosmetics as EquippedCosmetics | null) ?? {},
        },
        slot,
        itemId
      );
      const [updated] = await tx
        .update(users)
        .set({ equippedCosmetics: equipped, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();
      return toRecord(updated!);
    });
  }

  async saveMissionProgress(userId: string, progress: MissionProgressMap): Promise<void> {
    await this.db
      .update(users)
      .set({ missionProgress: progress, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  async recordHandHistory(input: HandHistoryInput): Promise<void> {
    await this.db
      .insert(handHistory)
      .values({
        handId: input.handId,
        roomCode: input.roomCode,
        roomTier: input.roomTier,
        tableId: input.tableId,
        gameType: input.gameType,
        potTotal: input.potTotal,
        serverSeedHash: input.serverSeedHash ?? null,
        serverSeed: input.serverSeed ?? null,
        winnersJson: input.winners,
      })
      .onConflictDoNothing();
  }

  async listLeaderboard(input: { sortBy?: LeaderboardSort; limit?: number } = {}): Promise<LeaderboardEntry[]> {
    const order =
      input.sortBy === 'bankroll' ? [desc(users.bankroll), desc(users.xp)] : [desc(users.xp), desc(users.bankroll)];
    const rows = await this.db
      .select({
        displayName: users.displayName,
        avatarPreset: users.avatarPreset,
        xpLevel: users.xpLevel,
        bankroll: users.bankroll,
      })
      .from(users)
      .where(sql`${users.sessionTokenHash} IS DISTINCT FROM ${DELETED_ACCOUNT_MARK}`)
      .orderBy(...order, users.createdAt)
      .limit(clampLeaderboardLimit(input.limit));
    return toLeaderboard(rows);
  }

  isPersistentBackend(): boolean {
    return true;
  }

  async deleteAccount(playerId: string): Promise<AccountDeletionResult> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`
        UPDATE hand_history SET winners_json = (
          SELECT COALESCE(jsonb_agg(
            CASE WHEN w->>'playerId' = ${playerId} THEN jsonb_set(w, '{playerId}', '"deleted"') ELSE w END
          ), '[]'::jsonb)
          FROM jsonb_array_elements(winners_json) w
        )
        WHERE winners_json @> ${JSON.stringify([{ playerId }])}::jsonb
      `);
      // Velvet Cash is virtual, so nothing is kept "for accounting": deleting the user
      // cascades to the ledger and to every Collector Pack unlock.
      const deleted = await tx.delete(users).where(eq(users.id, playerId)).returning({ id: users.id });
      return { erased: deleted.length > 0 };
    });
  }

  async verifyOrRegisterSessionToken(playerId: string, tokenHash: string): Promise<boolean> {
    if (typeof tokenHash !== 'string' || tokenHash.length === 0) return false;
    // Atomic first-use registration: only binds when no token is stored yet.
    const claimed = await this.db
      .update(users)
      .set({ sessionTokenHash: tokenHash, updatedAt: new Date() })
      .where(and(eq(users.id, playerId), isNull(users.sessionTokenHash)))
      .returning({ id: users.id });
    if (claimed.length > 0) return true;
    const rows = await this.db
      .select({ sessionTokenHash: users.sessionTokenHash })
      .from(users)
      .where(eq(users.id, playerId))
      .limit(1);
    const row = rows[0];
    return !!row && secretHashesEqual(row.sessionTokenHash, tokenHash);
  }

  async linkAccount(playerId: string, handle: string, pinHash: string, recoveryHash: string): Promise<AccountLinkResult> {
    const normalized = requireValidHandle(handle);
    requireHash(pinHash, 'pinHash');
    requireHash(recoveryHash, 'recoveryHash');
    return this.db.transaction(async (tx) => {
      const owner = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.accountHandle, normalized))
        .limit(1);
      if (owner[0] && owner[0].id !== playerId) throw new AccountHandleTakenError(normalized);
      try {
        const updated = await tx
          .update(users)
          .set({ accountHandle: normalized, pinHash, recoveryCodeHash: recoveryHash, updatedAt: new Date() })
          .where(eq(users.id, playerId))
          .returning({ id: users.id });
        if (updated.length === 0) throw new Error(`User ${playerId} not found`);
      } catch (err) {
        if ((err as { code?: string }).code === '23505') throw new AccountHandleTakenError(normalized);
        throw err;
      }
      return { playerId, handle: normalized };
    });
  }

  async recoverAccount(
    handleOrRecoveryCode: string,
    pinOrCodeHash: string,
    newSessionTokenHash: string
  ): Promise<AccountRecoveryResult | null> {
    if (!pinOrCodeHash || !newSessionTokenHash) return null;
    const normalized = normalizeAccountHandle(handleOrRecoveryCode);
    return this.db.transaction(async (tx) => {
      if (isValidAccountHandle(normalized)) {
        const byHandle = await tx
          .select({ id: users.id, pinHash: users.pinHash })
          .from(users)
          .where(eq(users.accountHandle, normalized))
          .limit(1);
        const row = byHandle[0];
        if (row && secretHashesEqual(row.pinHash, pinOrCodeHash)) {
          await tx
            .update(users)
            .set({ sessionTokenHash: newSessionTokenHash, updatedAt: new Date() })
            .where(eq(users.id, row.id));
          return { playerId: row.id, newSessionTokenHash, handle: normalized, method: 'pin' as const };
        }
      }
      const byCode = await tx
        .select({ id: users.id, accountHandle: users.accountHandle, recoveryCodeHash: users.recoveryCodeHash })
        .from(users)
        .where(eq(users.recoveryCodeHash, pinOrCodeHash))
        .limit(1);
      const hit = byCode[0];
      if (!hit || !secretHashesEqual(hit.recoveryCodeHash, pinOrCodeHash)) return null;
      await tx
        .update(users)
        .set({ sessionTokenHash: newSessionTokenHash, recoveryCodeHash: null, updatedAt: new Date() })
        .where(eq(users.id, hit.id));
      return { playerId: hit.id, newSessionTokenHash, handle: hit.accountHandle, method: 'recovery-code' as const };
    });
  }

  async saveVipAndWheelState(playerId: string, patch: VipWheelStatePatch): Promise<AccountSnapshot> {
    const clean = sanitizeVipWheelPatch(patch);
    const [updated] = await this.db
      .update(users)
      .set({ ...clean, updatedAt: new Date() })
      .where(eq(users.id, playerId))
      .returning();
    if (!updated) throw new Error(`User ${playerId} not found`);
    return toAccountSnapshot(toRecord(updated));
  }

  async getSnapshot(playerId: string): Promise<AccountSnapshot | null> {
    const user = await this.getUser(playerId);
    return user ? toAccountSnapshot(user) : null;
  }

  async getStorePurchase(externalKey: string): Promise<StorePurchaseRecord | null> {
    const rows = await this.db
      .select()
      .from(storePurchases)
      .where(eq(storePurchases.externalKey, externalKey))
      .limit(1);
    return rows[0] ? purchaseRowToRecord(rows[0]) : null;
  }

  async listStorePurchases(playerId: string): Promise<StorePurchaseRecord[]> {
    const rows = await this.db
      .select()
      .from(storePurchases)
      .where(eq(storePurchases.playerId, playerId))
      .orderBy(storePurchases.createdAt);
    return rows.map(purchaseRowToRecord);
  }

  async adjustCash(input: CashMutationInput): Promise<UserEconomyRecord> {
    const delta = assertCashDelta(input.cashDelta);
    return this.db.transaction(async (tx) => {
      const locked = await tx.execute(sql`SELECT * FROM users WHERE id = ${input.userId} FOR UPDATE`);
      const raw = locked.rows[0] as Record<string, unknown> | undefined;
      if (!raw) throw new Error(`User ${input.userId} not found`);
      const current = Number(raw.cash_balance ?? 0);
      if (delta === 0) {
        const rows = await tx.select().from(users).where(eq(users.id, input.userId)).limit(1);
        return toRecord(rows[0]!);
      }
      const next = current + delta;
      if (next < 0) throw new InsufficientCashError(current, -delta);
      const [updated] = await tx
        .update(users)
        .set({ cashBalance: next, updatedAt: new Date() })
        .where(eq(users.id, input.userId))
        .returning();
      await tx.insert(economyLedger).values({
        userId: input.userId,
        roomTier: input.roomTier ?? 'bronze-floor',
        tableId: input.tableId ?? null,
        handId: input.handId ?? null,
        reason: input.reason,
        chipDelta: 0,
        xpDelta: 0,
        cashDelta: delta,
        bankrollAfter: Number(raw.bankroll),
        cashAfter: next,
        xpLevelAfter: Number(raw.xp_level),
      });
      return toRecord(updated!);
    });
  }

  async recordAndGrantStoreBundle(input: RecordStorePurchaseInput): Promise<RecordStorePurchaseResult> {
    const chipsGranted = Math.max(0, Math.floor(input.chipsGranted));
    const priceCash = assertPriceCash(input.priceCash);
    return this.db.transaction(async (tx) => {
      // The row lock serialises every unlock of this player: two concurrent requests can
      // never both pass the balance check.
      const locked = await tx.execute(sql`SELECT * FROM users WHERE id = ${input.playerId} FOR UPDATE`);
      const raw = locked.rows[0] as Record<string, unknown> | undefined;
      if (!raw) throw new Error(`User ${input.playerId} not found`);

      const duplicate = async (): Promise<RecordStorePurchaseResult> => {
        const currentRows = await tx.select().from(users).where(eq(users.id, input.playerId)).limit(1);
        const existingUser = toRecord(currentRows[0]!);
        const priorRows = await tx
          .select()
          .from(storePurchases)
          .where(eq(storePurchases.externalKey, input.externalKey))
          .limit(1);
        const prior = priorRows[0];
        return {
          duplicate: true,
          bundleId: prior?.bundleId ?? input.bundleId,
          chipsGranted: prior ? Number(prior.chipsGranted) : chipsGranted,
          cashSpent: 0,
          cashBalance: existingUser.cashBalance,
          vipPassTier: existingUser.vipPassTier ?? 'bronze',
          newlyUnlockedCosmetics: [],
          user: existingUser,
        };
      };

      const prior = await tx
        .select({ key: storePurchases.externalKey })
        .from(storePurchases)
        .where(eq(storePurchases.externalKey, input.externalKey))
        .limit(1);
      if (prior.length > 0) return duplicate();

      const currentCash = Number(raw.cash_balance ?? 0);
      if (currentCash < priceCash) throw new InsufficientCashError(currentCash, priceCash);

      const inserted = await tx
        .insert(storePurchases)
        .values({
          externalKey: input.externalKey,
          playerId: input.playerId,
          bundleId: input.bundleId,
          mode: 'cash',
          priceCash,
          chipsGranted,
          vipTierGrant: input.vipTierGrant,
          cosmeticIds: [...input.cosmeticIds],
          status: 'granted',
        })
        .onConflictDoNothing()
        .returning();
      if (inserted.length === 0) return duplicate();

      const nextCash = currentCash - priceCash;
      const nextBankroll = Number(raw.bankroll) + chipsGranted;
      const owned = (raw.unlocked_cosmetics as string[] | null) ?? [];
      const newlyUnlockedCosmetics = [...new Set(input.cosmeticIds)].filter((c) => !owned.includes(c));
      const prevVip = isVipTierId(raw.vip_pass_tier) ? raw.vip_pass_tier : 'bronze';
      const nextVip = maxVipTier(prevVip, input.vipTierGrant);

      const [updated] = await tx
        .update(users)
        .set({
          cashBalance: nextCash,
          bankroll: nextBankroll,
          vipPassTier: nextVip,
          unlockedCosmetics: [...owned, ...newlyUnlockedCosmetics],
          updatedAt: new Date(),
        })
        .where(eq(users.id, input.playerId))
        .returning();

      await tx.insert(economyLedger).values({
        userId: input.playerId,
        roomTier: 'bronze-floor',
        handId: input.externalKey.slice(0, 64),
        reason: 'STORE_BUNDLE',
        chipDelta: chipsGranted,
        xpDelta: 0,
        cashDelta: -priceCash,
        bankrollAfter: nextBankroll,
        cashAfter: nextCash,
        xpLevelAfter: Number(raw.xp_level),
      });

      return {
        duplicate: false,
        bundleId: input.bundleId,
        chipsGranted,
        cashSpent: priceCash,
        cashBalance: nextCash,
        vipPassTier: nextVip,
        newlyUnlockedCosmetics,
        user: toRecord(updated!),
      };
    });
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export class InMemoryEconomyRepository implements EconomyRepository {
  public readonly kind = 'memory' as const;
  private readonly users = new Map<string, UserEconomyRecord>();
  private readonly ledger: Array<
    EconomyMutationInput & { bankrollAfter: number; cashAfter: number; xpLevelAfter: number }
  > = [];
  private readonly hands = new Map<string, HandHistoryInput>();
  private readonly purchases = new Map<string, StorePurchaseRecord>();
  /** Secret hashes kept apart from user records so they never leak via getUser(). */
  private readonly secrets = new Map<string, { sessionTokenHash: string | null; pinHash: string | null; recoveryCodeHash: string | null }>();

  private secretsFor(userId: string) {
    let entry = this.secrets.get(userId);
    if (!entry) {
      entry = { sessionTokenHash: null, pinHash: null, recoveryCodeHash: null };
      this.secrets.set(userId, entry);
    }
    return entry;
  }

  async seedRoomTiers(): Promise<void> {
    // Catalog is static in-memory via ROOM_TIER_CATALOG.
  }

  async getUser(userId: string): Promise<UserEconomyRecord | null> {
    const row = this.users.get(userId);
    return row ? cloneUser(row) : null;
  }

  async ensureUser(input: {
    id: string;
    displayName: string;
    avatarPreset: string;
    initialBankroll?: number;
  }): Promise<UserEconomyRecord> {
    const existing = this.users.get(input.id);
    if (existing) {
      existing.displayName = input.displayName;
      existing.avatarPreset = input.avatarPreset;
      existing.updatedAt = new Date();
      return cloneUser(existing);
    }
    const now = new Date();
    const record: UserEconomyRecord = {
      id: input.id,
      displayName: input.displayName,
      avatarPreset: input.avatarPreset,
      bankroll: Math.max(0, Math.floor(input.initialBankroll ?? DEFAULT_STARTING_BANKROLL)),
      cashBalance: DEFAULT_STARTING_CASH,
      xp: 0,
      xpLevel: 1,
      unlockedRooms: ['bronze-floor'],
      unlockedCosmetics: [],
      equippedCosmetics: {},
      missionProgress: {},
      freeSpinsRemaining: 3,
      lastFreeSpinResetDay: todayUtc(),
      accountHandle: null,
      vipPassTier: 'bronze',
      dailyStreak: 0,
      lastWheelSpinAt: null,
      xpBoostUntil: null,
      xpBoostMultiplier: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(input.id, record);
    return cloneUser(record);
  }

  async applyEconomyDelta(input: EconomyMutationInput): Promise<EconomyMutationResult> {
    if (!Number.isSafeInteger(input.chipDelta)) {
      throw new RangeError(`chipDelta must be a safe integer (got ${input.chipDelta})`);
    }
    const user = this.users.get(input.userId);
    if (!user) throw new Error(`User ${input.userId} not found`);

    const nextBankroll = user.bankroll + input.chipDelta;
    if (nextBankroll < 0) {
      throw new InsufficientBankrollError(user.bankroll, -input.chipDelta);
    }
    const cashDelta = assertCashDelta(input.cashDelta ?? 0);
    const nextCash = user.cashBalance + cashDelta;
    if (nextCash < 0) throw new InsufficientCashError(user.cashBalance, -cashDelta);

    const previousLevel = user.xpLevel;
    const previousUnlocked = [...user.unlockedRooms];
    const xpDelta = Math.max(0, Math.floor(input.xpDelta ?? 0));
    const nextXp = user.xp + xpDelta;
    const nextLevel = computeLevelFromXp(nextXp);
    const nextUnlocked = unlockedRoomsForLevel(nextLevel);
    const newlyUnlockedRooms = nextUnlocked.filter((room) => !previousUnlocked.includes(room));

    user.bankroll = nextBankroll;
    user.cashBalance = nextCash;
    user.xp = nextXp;
    user.xpLevel = nextLevel;
    user.unlockedRooms = nextUnlocked;
    user.updatedAt = new Date();

    this.ledger.push({
      ...input,
      xpDelta,
      cashDelta,
      bankrollAfter: nextBankroll,
      cashAfter: nextCash,
      xpLevelAfter: nextLevel,
    });

    return {
      user: cloneUser(user),
      previousLevel,
      newlyUnlockedRooms,
    };
  }

  async syncBankroll(input: BankrollSyncInput): Promise<UserEconomyRecord> {
    const user = this.users.get(input.userId);
    if (!user) throw new Error(`User ${input.userId} not found`);
    const target = Math.max(0, Math.floor(input.bankroll));
    const delta = target - user.bankroll;
    if (delta !== 0) {
      user.bankroll = target;
      user.updatedAt = new Date();
      this.ledger.push({
        userId: input.userId,
        roomTier: input.roomTier,
        reason: input.reason ?? 'WALLET_SYNC',
        chipDelta: delta,
        xpDelta: 0,
        ...(input.tableId ? { tableId: input.tableId } : {}),
        ...(input.handId ? { handId: input.handId } : {}),
        bankrollAfter: target,
        cashAfter: user.cashBalance,
        xpLevelAfter: user.xpLevel,
      });
    }
    return cloneUser(user);
  }

  async grantCosmetics(userId: string, cosmeticIds: readonly string[]): Promise<CosmeticGrantResult> {
    const user = this.users.get(userId);
    if (!user) throw new Error(`User ${userId} not found`);
    const newlyUnlocked = [...new Set(cosmeticIds)].filter((c) => !user.unlockedCosmetics.includes(c));
    user.unlockedCosmetics.push(...newlyUnlocked);
    if (newlyUnlocked.length > 0) user.updatedAt = new Date();
    return { user: cloneUser(user), newlyUnlocked };
  }

  async equipCosmetic(userId: string, slot: CosmeticSlot, itemId: string | null): Promise<UserEconomyRecord> {
    const user = this.users.get(userId);
    if (!user) throw new Error(`User ${userId} not found`);
    user.equippedCosmetics = applyEquip(user, slot, itemId);
    user.updatedAt = new Date();
    return cloneUser(user);
  }

  async saveMissionProgress(userId: string, progress: MissionProgressMap): Promise<void> {
    const user = this.users.get(userId);
    if (!user) throw new Error(`User ${userId} not found`);
    user.missionProgress = structuredClone(progress);
    user.updatedAt = new Date();
  }

  async recordHandHistory(input: HandHistoryInput): Promise<void> {
    this.hands.set(input.handId, structuredClone(input));
  }

  async listLeaderboard(input: { sortBy?: LeaderboardSort; limit?: number } = {}): Promise<LeaderboardEntry[]> {
    const byBankroll = input.sortBy === 'bankroll';
    const live = [...this.users.values()].filter((u) => this.secrets.get(u.id)?.sessionTokenHash !== DELETED_ACCOUNT_MARK);
    const rows = live.sort((a, b) =>
      byBankroll
        ? b.bankroll - a.bankroll || b.xp - a.xp || a.createdAt.getTime() - b.createdAt.getTime()
        : b.xp - a.xp || b.bankroll - a.bankroll || a.createdAt.getTime() - b.createdAt.getTime()
    );
    return toLeaderboard(rows.slice(0, clampLeaderboardLimit(input.limit)));
  }

  isPersistentBackend(): boolean {
    return false;
  }

  async deleteAccount(playerId: string): Promise<AccountDeletionResult> {
    // Velvet Cash is virtual, so nothing is kept "for accounting": everything goes.
    const erased = this.users.delete(playerId);
    for (let i = this.ledger.length - 1; i >= 0; i--) {
      if (this.ledger[i]!.userId === playerId) this.ledger.splice(i, 1);
    }
    for (const [key, p] of this.purchases) if (p.playerId === playerId) this.purchases.delete(key);
    for (const [id, hand] of this.hands) {
      this.hands.set(id, {
        ...hand,
        winners: hand.winners.map((w) => (w.playerId === playerId ? { ...w, playerId: 'deleted' } : w)),
      });
    }
    this.secrets.delete(playerId);
    return { erased };
  }

  async verifyOrRegisterSessionToken(playerId: string, tokenHash: string): Promise<boolean> {
    if (typeof tokenHash !== 'string' || tokenHash.length === 0) return false;
    if (!this.users.has(playerId)) return false;
    const secrets = this.secretsFor(playerId);
    if (secrets.sessionTokenHash === null) {
      secrets.sessionTokenHash = tokenHash;
      return true;
    }
    return secretHashesEqual(secrets.sessionTokenHash, tokenHash);
  }

  async linkAccount(playerId: string, handle: string, pinHash: string, recoveryHash: string): Promise<AccountLinkResult> {
    const normalized = requireValidHandle(handle);
    requireHash(pinHash, 'pinHash');
    requireHash(recoveryHash, 'recoveryHash');
    const user = this.users.get(playerId);
    if (!user) throw new Error(`User ${playerId} not found`);
    for (const other of this.users.values()) {
      if (other.id !== playerId && other.accountHandle === normalized) throw new AccountHandleTakenError(normalized);
    }
    const secrets = this.secretsFor(playerId);
    secrets.pinHash = pinHash;
    secrets.recoveryCodeHash = recoveryHash;
    user.accountHandle = normalized;
    user.updatedAt = new Date();
    return { playerId, handle: normalized };
  }

  async recoverAccount(
    handleOrRecoveryCode: string,
    pinOrCodeHash: string,
    newSessionTokenHash: string
  ): Promise<AccountRecoveryResult | null> {
    if (!pinOrCodeHash || !newSessionTokenHash) return null;
    const normalized = normalizeAccountHandle(handleOrRecoveryCode);
    if (isValidAccountHandle(normalized)) {
      for (const user of this.users.values()) {
        if (user.accountHandle !== normalized) continue;
        const secrets = this.secretsFor(user.id);
        if (secretHashesEqual(secrets.pinHash, pinOrCodeHash)) {
          secrets.sessionTokenHash = newSessionTokenHash;
          user.updatedAt = new Date();
          return { playerId: user.id, newSessionTokenHash, handle: normalized, method: 'pin' };
        }
      }
    }
    for (const [userId, secrets] of this.secrets) {
      if (!secretHashesEqual(secrets.recoveryCodeHash, pinOrCodeHash)) continue;
      const user = this.users.get(userId);
      if (!user) continue;
      secrets.sessionTokenHash = newSessionTokenHash;
      secrets.recoveryCodeHash = null;
      user.updatedAt = new Date();
      return { playerId: userId, newSessionTokenHash, handle: user.accountHandle ?? null, method: 'recovery-code' };
    }
    return null;
  }

  async saveVipAndWheelState(playerId: string, patch: VipWheelStatePatch): Promise<AccountSnapshot> {
    const clean = sanitizeVipWheelPatch(patch);
    const user = this.users.get(playerId);
    if (!user) throw new Error(`User ${playerId} not found`);
    Object.assign(user, clean);
    user.updatedAt = new Date();
    return toAccountSnapshot(cloneUser(user));
  }

  async getSnapshot(playerId: string): Promise<AccountSnapshot | null> {
    const user = this.users.get(playerId);
    return user ? toAccountSnapshot(cloneUser(user)) : null;
  }

  async getStorePurchase(externalKey: string): Promise<StorePurchaseRecord | null> {
    const p = this.purchases.get(externalKey);
    return p ? { ...p, cosmeticIds: [...p.cosmeticIds] } : null;
  }

  async listStorePurchases(playerId: string): Promise<StorePurchaseRecord[]> {
    return [...this.purchases.values()]
      .filter((p) => p.playerId === playerId)
      .map((p) => ({ ...p, cosmeticIds: [...p.cosmeticIds] }));
  }

  async adjustCash(input: CashMutationInput): Promise<UserEconomyRecord> {
    const delta = assertCashDelta(input.cashDelta);
    const user = this.users.get(input.userId);
    if (!user) throw new Error(`User ${input.userId} not found`);
    if (delta === 0) return cloneUser(user);
    const next = user.cashBalance + delta;
    if (next < 0) throw new InsufficientCashError(user.cashBalance, -delta);
    user.cashBalance = next;
    user.updatedAt = new Date();
    this.ledger.push({
      userId: input.userId,
      roomTier: input.roomTier ?? 'bronze-floor',
      reason: input.reason,
      chipDelta: 0,
      xpDelta: 0,
      cashDelta: delta,
      ...(input.tableId ? { tableId: input.tableId } : {}),
      ...(input.handId ? { handId: input.handId } : {}),
      bankrollAfter: user.bankroll,
      cashAfter: next,
      xpLevelAfter: user.xpLevel,
    });
    return cloneUser(user);
  }

  async recordAndGrantStoreBundle(input: RecordStorePurchaseInput): Promise<RecordStorePurchaseResult> {
    // Synchronous from here on: nothing can interleave (single JS thread), so the balance
    // check, the Velvet Cash debit and the grant are one atomic step.
    const user = this.users.get(input.playerId);
    if (!user) throw new Error(`User ${input.playerId} not found`);
    const existing = this.purchases.get(input.externalKey);
    if (existing) {
      return {
        duplicate: true,
        bundleId: existing.bundleId,
        chipsGranted: existing.chipsGranted,
        cashSpent: 0,
        cashBalance: user.cashBalance,
        vipPassTier: user.vipPassTier ?? 'bronze',
        newlyUnlockedCosmetics: [],
        user: cloneUser(user),
      };
    }
    const priceCash = assertPriceCash(input.priceCash);
    if (user.cashBalance < priceCash) throw new InsufficientCashError(user.cashBalance, priceCash);
    const chipsGranted = Math.max(0, Math.floor(input.chipsGranted));
    const newlyUnlockedCosmetics = [...new Set(input.cosmeticIds)].filter(
      (c) => !user.unlockedCosmetics.includes(c)
    );
    const vipPassTier = maxVipTier(user.vipPassTier, input.vipTierGrant);
    user.cashBalance -= priceCash;
    user.bankroll += chipsGranted;
    user.vipPassTier = vipPassTier;
    user.unlockedCosmetics.push(...newlyUnlockedCosmetics);
    user.updatedAt = new Date();
    this.purchases.set(input.externalKey, {
      externalKey: input.externalKey,
      playerId: input.playerId,
      bundleId: input.bundleId,
      mode: 'cash',
      priceCash,
      chipsGranted,
      vipTierGrant: input.vipTierGrant,
      cosmeticIds: [...input.cosmeticIds],
      status: 'granted',
    });
    this.ledger.push({
      userId: input.playerId,
      roomTier: 'bronze-floor',
      handId: input.externalKey.slice(0, 64),
      reason: 'STORE_BUNDLE',
      chipDelta: chipsGranted,
      xpDelta: 0,
      cashDelta: -priceCash,
      bankrollAfter: user.bankroll,
      cashAfter: user.cashBalance,
      xpLevelAfter: user.xpLevel,
    });
    return {
      duplicate: false,
      bundleId: input.bundleId,
      chipsGranted,
      cashSpent: priceCash,
      cashBalance: user.cashBalance,
      vipPassTier,
      newlyUnlockedCosmetics,
      user: cloneUser(user),
    };
  }

  getLedgerEntries(userId: string) {
    return this.ledger.filter((e) => e.userId === userId);
  }

  getHandHistory(handId: string): HandHistoryInput | undefined {
    return this.hands.get(handId);
  }

  handHistoryCount(): number {
    return this.hands.size;
  }

  async close(): Promise<void> {
    // nothing to release
  }
}

/** Alias for callers that prefer the shorter name. */
export { InMemoryEconomyRepository as MemoryEconomyRepository };

export async function createEconomyRepository(opts: {
  databaseUrl?: string;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
} = {}): Promise<EconomyRepository> {
  const logger = opts.logger ?? console;
  const databaseUrl = opts.databaseUrl ?? process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.info('[VelvetNoir DB] DATABASE_URL not set; using InMemoryEconomyRepository');
    return new InMemoryEconomyRepository();
  }

  const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 3000 });
  try {
    await pool.query('SELECT 1');
    const repo = new PostgresEconomyRepository(pool);
    await repo.ensureSchema();
    await repo.seedRoomTiers();
    logger.info('[VelvetNoir DB] Connected to PostgreSQL via Drizzle ORM');
    return repo;
  } catch (err) {
    await pool.end().catch(() => {});
    logger.warn(
      `[VelvetNoir DB] PostgreSQL unreachable (${err instanceof Error ? err.message : String(err)}); falling back to InMemoryEconomyRepository`
    );
    return new InMemoryEconomyRepository();
  }
}
