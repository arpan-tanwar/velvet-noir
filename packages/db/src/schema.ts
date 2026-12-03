import type { EquippedCosmetics, RoomTierId, VipTierId } from '@velvet-noir/shared-events';
import {
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

/** Persisted per-mission progress keyed by mission id. */
export interface StoredMissionProgress {
  current: number;
  completed: boolean;
  claimed: boolean;
  completedAtMs?: number;
}

export type MissionProgressMap = Record<string, StoredMissionProgress>;

export interface HandWinnerRecord {
  seatIndex: number;
  playerId: string;
  amount: number;
  xpAwarded: number;
}

/**
 * Room Tier catalog defining progression gates and stakes across the casino.
 *   - Level 1:  The Bronze Floor
 *   - Level 5:  The Onyx Lounge
 *   - Level 15: The Apex Penthouse
 */
export const roomTiers = pgTable('room_tiers', {
  id: varchar('id', { length: 32 }).$type<RoomTierId>().primaryKey(),
  name: varchar('name', { length: 64 }).notNull(),
  requiredLevel: integer('required_level').notNull(),
  minBankroll: bigint('min_bankroll', { mode: 'number' }).notNull(),
  minStake: integer('min_stake').notNull(),
  maxStake: integer('max_stake').notNull(),
  xpMultiplier: real('xp_multiplier').notNull().default(1.0),
  sortOrder: integer('sort_order').notNull(),
});

/**
 * Core player progression & closed-loop virtual bankroll profile.
 * Zero real-money value: Velvet Chips are wagered and Velvet Cash (N$) is earned inside
 * Velvet Noir only. Neither can be bought with, or exchanged for, real money.
 */
export const users = pgTable(
  'users',
  {
  id: varchar('id', { length: 64 }).primaryKey(),
  displayName: varchar('display_name', { length: 64 }).notNull(),
  avatarPreset: varchar('avatar_preset', { length: 32 }).notNull().default('regular'),
  bankroll: bigint('bankroll', { mode: 'number' }).notNull().default(10_000),
  /** Earned Velvet Cash (N$) — the virtual currency spent on Cashier Collector Packs. */
  cashBalance: bigint('cash_balance', { mode: 'number' }).notNull().default(25),
  xp: integer('xp').notNull().default(0),
  xpLevel: integer('xp_level').notNull().default(1),
  unlockedRooms: jsonb('unlocked_rooms')
    .$type<RoomTierId[]>()
    .notNull()
    .default(['bronze-floor']),
  unlockedCosmetics: jsonb('unlocked_cosmetics').$type<string[]>().notNull().default([]),
  /** Currently equipped cosmetic per slot (every id must be in `unlockedCosmetics`). */
  equippedCosmetics: jsonb('equipped_cosmetics').$type<EquippedCosmetics>().notNull().default({}),
  missionProgress: jsonb('mission_progress').$type<MissionProgressMap>().notNull().default({}),
  freeSpinsRemaining: integer('free_spins_remaining').notNull().default(3),
  lastFreeSpinResetDay: varchar('last_free_spin_reset_day', { length: 10 }).notNull(),
  /** SHA-256 of the player's session token; set once, then required to resume the account. */
  sessionTokenHash: text('session_token_hash'),
  /** Normalised (lowercase) account handle for cross-device recovery. */
  accountHandle: varchar('account_handle', { length: 24 }),
  /** scrypt(PIN, handle). */
  pinHash: text('pin_hash'),
  /** SHA-256 of the one-time recovery code (cleared after use). */
  recoveryCodeHash: text('recovery_code_hash'),
  /** Purchased / granted VIP pass (independent of XP-earned VIP tier). */
  vipPassTier: varchar('vip_pass_tier', { length: 16 }).$type<VipTierId>().notNull().default('bronze'),
  dailyStreak: integer('daily_streak').notNull().default(0),
  /** Epoch ms of the last daily wheel spin. */
  lastWheelSpinAt: bigint('last_wheel_spin_at', { mode: 'number' }),
  /** Epoch ms until which the XP boost applies. */
  xpBoostUntil: bigint('xp_boost_until', { mode: 'number' }),
  xpBoostMultiplier: integer('xp_boost_multiplier').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_account_handle_unique').on(table.accountHandle),
    index('users_recovery_code_hash_idx').on(table.recoveryCodeHash),
  ]
);

export type LedgerReason =
  | 'INITIAL_GRANT'
  | 'BUY_IN'
  | 'CASH_OUT'
  | 'HAND_BET'
  | 'HAND_WIN'
  | 'SLOT_SPIN'
  | 'DAILY_BONUS'
  | 'LEVEL_REWARD'
  | 'MISSION_REWARD'
  | 'BAR_DRINK'
  | 'WALLET_SYNC'
  | 'XP_AWARD'
  /** Closed-loop play-money safety net (House Reload / daily stipend). */
  | 'HOUSE_RELOAD'
  /** European Roulette wager / payout mirrored from the wallet. */
  | 'ROULETTE_SPIN'
  /** Chips tipped to the dealer (leave the closed loop as a sink). */
  | 'DEALER_TIP'
  /** Cashier Collector Pack unlocked with Velvet Cash (cash debit + chip grant). */
  | 'STORE_BUNDLE'
  /** Daily wheel prize (chips and / or Velvet Cash). */
  | 'DAILY_WHEEL'
  /** Velvet Cash granted outside gameplay (promotions, admin tools, tests). */
  | 'CASH_GRANT';

/**
 * Append-only closed-loop audit log for every chip, Velvet Cash and XP mutation.
 */
export const economyLedger = pgTable(
  'economy_ledger',
  {
    id: serial('id').primaryKey(),
    userId: varchar('user_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roomTier: varchar('room_tier', { length: 32 }).$type<RoomTierId>().notNull(),
    tableId: varchar('table_id', { length: 64 }),
    handId: varchar('hand_id', { length: 64 }),
    reason: varchar('reason', { length: 32 }).$type<LedgerReason>().notNull(),
    chipDelta: bigint('chip_delta', { mode: 'number' }).notNull(),
    xpDelta: integer('xp_delta').notNull().default(0),
    /** Velvet Cash (N$) moved by this row (earned > 0, spent < 0). */
    cashDelta: integer('cash_delta').notNull().default(0),
    bankrollAfter: bigint('bankroll_after', { mode: 'number' }).notNull(),
    /** Velvet Cash balance after this row. */
    cashAfter: bigint('cash_after', { mode: 'number' }).notNull().default(0),
    xpLevelAfter: integer('xp_level_after').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('economy_ledger_user_idx').on(table.userId, table.createdAt)]
);

/**
 * Settled hand archive linking provably fair server seeds to XP/payout outcomes.
 */
export const handHistory = pgTable(
  'hand_history',
  {
    handId: varchar('hand_id', { length: 64 }).primaryKey(),
    roomCode: varchar('room_code', { length: 32 }).notNull(),
    roomTier: varchar('room_tier', { length: 32 }).$type<RoomTierId>().notNull(),
    tableId: varchar('table_id', { length: 64 }).notNull(),
    gameType: varchar('game_type', { length: 24 }).notNull(),
    potTotal: bigint('pot_total', { mode: 'number' }).notNull(),
    serverSeedHash: varchar('server_seed_hash', { length: 128 }),
    serverSeed: varchar('server_seed', { length: 128 }),
    winnersJson: jsonb('winners_json').$type<HandWinnerRecord[]>().notNull(),
    settledAt: timestamp('settled_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('hand_history_room_idx').on(table.roomCode, table.settledAt)]
);

/** Collector Pack unlocks are final: Velvet Cash is virtual, so there is nothing to refund. */
export type StorePurchaseStatus = 'granted';

/**
 * Durable Collector Pack unlock log, keyed by `store:<playerId>:<requestId>` so a retried or
 * double-clicked unlock is charged (in Velvet Cash) and granted exactly once.
 */
export const storePurchases = pgTable(
  'store_purchases',
  {
    externalKey: varchar('external_key', { length: 160 }).primaryKey(),
    playerId: varchar('player_id', { length: 64 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bundleId: varchar('bundle_id', { length: 32 }).notNull(),
    /** Always 'cash' (Velvet Cash). */
    mode: varchar('mode', { length: 16 }).notNull().default('cash'),
    /** Velvet Cash (N$) charged for the unlock. */
    priceCash: integer('price_cash').notNull().default(0),
    chipsGranted: bigint('chips_granted', { mode: 'number' }).notNull().default(0),
    vipTierGrant: varchar('vip_tier_grant', { length: 16 }).$type<VipTierId>().notNull().default('bronze'),
    cosmeticIds: jsonb('cosmetic_ids').$type<string[]>().notNull().default([]),
    status: varchar('status', { length: 16 }).$type<StorePurchaseStatus>().notNull().default('granted'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('store_purchases_player_idx').on(table.playerId, table.createdAt)]
);

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type RoomTierRow = typeof roomTiers.$inferSelect;
export type EconomyLedgerRow = typeof economyLedger.$inferSelect;
export type HandHistoryRow = typeof handHistory.$inferSelect;
export type StorePurchaseRow = typeof storePurchases.$inferSelect;
