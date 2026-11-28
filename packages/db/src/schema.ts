import type { EquippedCosmetics, RoomTierId } from '@velvet-noir/shared-events';
import {
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  timestamp,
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
 * Zero real-money value; chips can only be earned or wagered inside Velvet Noir.
 */
export const users = pgTable('users', {
  id: varchar('id', { length: 64 }).primaryKey(),
  displayName: varchar('display_name', { length: 64 }).notNull(),
  avatarPreset: varchar('avatar_preset', { length: 32 }).notNull().default('regular'),
  bankroll: bigint('bankroll', { mode: 'number' }).notNull().default(10_000),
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
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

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
  | 'DEALER_TIP';

/**
 * Append-only closed-loop audit log for every chip and XP mutation.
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
    bankrollAfter: bigint('bankroll_after', { mode: 'number' }).notNull(),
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

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type RoomTierRow = typeof roomTiers.$inferSelect;
export type EconomyLedgerRow = typeof economyLedger.$inferSelect;
export type HandHistoryRow = typeof handHistory.$inferSelect;
