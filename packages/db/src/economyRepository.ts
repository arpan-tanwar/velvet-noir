import type { CosmeticSlot, EquippedCosmetics, RoomTierId } from '@velvet-noir/shared-events';
import { desc, eq, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import {
  buildProgressionSummary,
  COSMETIC_CATALOG,
  computeLevelFromXp,
  DEFAULT_STARTING_BANKROLL,
  ROOM_TIER_CATALOG,
  unlockedRoomsForLevel,
} from './progression';
import {
  economyLedger,
  handHistory,
  type HandWinnerRecord,
  type LedgerReason,
  type MissionProgressMap,
  roomTiers,
  users,
} from './schema';

export interface UserEconomyRecord {
  id: string;
  displayName: string;
  avatarPreset: string;
  bankroll: number;
  xp: number;
  xpLevel: number;
  unlockedRooms: RoomTierId[];
  unlockedCosmetics: string[];
  /** Equipped cosmetic per slot; every id is guaranteed to be in `unlockedCosmetics`. */
  equippedCosmetics: EquippedCosmetics;
  missionProgress: MissionProgressMap;
  freeSpinsRemaining: number;
  lastFreeSpinResetDay: string;
  createdAt: Date;
  updatedAt: Date;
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
    return rows[0] ?? null;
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
        return updated!;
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
        bankrollAfter: bankroll,
        xpLevelAfter: 1,
      });
      return inserted;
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

    return this.db.transaction(async (tx) => {
      const locked = await tx.execute(
        sql`SELECT * FROM users WHERE id = ${input.userId} FOR UPDATE`
      );
      const raw = locked.rows[0] as Record<string, unknown> | undefined;
      if (!raw) throw new Error(`User ${input.userId} not found`);

      const currentBankroll = Number(raw.bankroll);
      const currentXp = Number(raw.xp);
      const previousLevel = Number(raw.xp_level);
      const previousUnlocked = (raw.unlocked_rooms as RoomTierId[]) ?? ['bronze-floor'];

      const nextBankroll = currentBankroll + input.chipDelta;
      if (nextBankroll < 0) {
        throw new InsufficientBankrollError(currentBankroll, -input.chipDelta);
      }

      const nextXp = currentXp + xpDelta;
      const summary = buildProgressionSummary(nextXp);
      const newlyUnlockedRooms = summary.unlockedRooms.filter(
        (room) => !previousUnlocked.includes(room)
      );

      const [updated] = await tx
        .update(users)
        .set({
          bankroll: nextBankroll,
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
        bankrollAfter: nextBankroll,
        xpLevelAfter: summary.xpLevel,
      });

      return {
        user: updated!,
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
        return rows[0]!;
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
        xpLevelAfter: Number(raw.xp_level),
      });
      return updated!;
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
      return { user: updated!, newlyUnlocked };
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
      return updated!;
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
      .orderBy(...order, users.createdAt)
      .limit(clampLeaderboardLimit(input.limit));
    return toLeaderboard(rows);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export class InMemoryEconomyRepository implements EconomyRepository {
  public readonly kind = 'memory' as const;
  private readonly users = new Map<string, UserEconomyRecord>();
  private readonly ledger: Array<EconomyMutationInput & { bankrollAfter: number; xpLevelAfter: number }> = [];
  private readonly hands = new Map<string, HandHistoryInput>();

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
      xp: 0,
      xpLevel: 1,
      unlockedRooms: ['bronze-floor'],
      unlockedCosmetics: [],
      equippedCosmetics: {},
      missionProgress: {},
      freeSpinsRemaining: 3,
      lastFreeSpinResetDay: todayUtc(),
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

    const previousLevel = user.xpLevel;
    const previousUnlocked = [...user.unlockedRooms];
    const xpDelta = Math.max(0, Math.floor(input.xpDelta ?? 0));
    const nextXp = user.xp + xpDelta;
    const nextLevel = computeLevelFromXp(nextXp);
    const nextUnlocked = unlockedRoomsForLevel(nextLevel);
    const newlyUnlockedRooms = nextUnlocked.filter((room) => !previousUnlocked.includes(room));

    user.bankroll = nextBankroll;
    user.xp = nextXp;
    user.xpLevel = nextLevel;
    user.unlockedRooms = nextUnlocked;
    user.updatedAt = new Date();

    this.ledger.push({
      ...input,
      xpDelta,
      bankrollAfter: nextBankroll,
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
    const rows = [...this.users.values()].sort((a, b) =>
      byBankroll
        ? b.bankroll - a.bankroll || b.xp - a.xp || a.createdAt.getTime() - b.createdAt.getTime()
        : b.xp - a.xp || b.bankroll - a.bankroll || a.createdAt.getTime() - b.createdAt.getTime()
    );
    return toLeaderboard(rows.slice(0, clampLeaderboardLimit(input.limit)));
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
