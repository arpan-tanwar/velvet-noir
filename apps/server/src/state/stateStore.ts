import { Redis } from 'ioredis';
import type { GameKind, LobbyType, RoomTierId, TeenPattiVariantId } from '@velvet-noir/shared-events';

/**
 * Closed-loop persistence for Velvet Noir.
 *
 * Everything stored here is virtual play-money: chip balances can only be
 * earned/lost inside the casino and there is intentionally no cash-out,
 * purchase or withdrawal concept anywhere in this layer.
 *
 * Balances are keyed by a "wallet scope":
 *   - `global`      — the player's casino-floor balance used by public shards.
 *   - `<roomCode>`  — a private-lobby stack seeded from the lobby's `startingStack`.
 */

export const GLOBAL_WALLET_SCOPE = 'global';

export interface PlayerProfile {
  playerId: string;
  displayName: string;
  avatarPreset: string;
  freeSpinsRemaining: number;
  /** UTC day key (YYYY-MM-DD) of the last daily free-spin refill. */
  lastFreeSpinResetDayUtc: string;
  slotNonce: number;
  createdAtMs: number;
  lastSeenAtMs: number;
}

export interface LobbyRecord {
  roomCode: string;
  lobbyName: string;
  lobbyType: LobbyType;
  hostPlayerId: string | null;
  /** `scrypt$<saltHex>$<hashHex>` or null when the lobby has no password. */
  passwordHash: string | null;
  startingStack: number;
  turnTimerSec: number;
  allowedGames: GameKind[];
  createdAtMs: number;
  /** Public shards belong to a room tier (Bronze Floor / Onyx Lounge / Apex Penthouse). */
  roomTier?: RoomTierId;
  /** Private lobbies: host-chosen Teen Patti ruleset (CLASSIC when absent). */
  teenPattiVariant?: TeenPattiVariantId;
}

export interface StoredTableSnapshot {
  tableId: string;
  roomCode: string;
  gameType: GameKind;
  phase: string;
  handId: string;
  updatedAtMs: number;
  /** Fog-of-war (spectator) projection only — never contains hidden cards or seeds. */
  publicSnapshot: unknown;
}

export class InsufficientChipsError extends Error {
  constructor(
    public readonly balance: number,
    public readonly requested: number
  ) {
    super(`Insufficient chips: balance ${balance}, requested ${requested}`);
    this.name = 'InsufficientChipsError';
  }
}

export interface StateStore {
  readonly kind: 'memory' | 'redis';

  getPlayer(playerId: string): Promise<PlayerProfile | null>;
  savePlayer(profile: PlayerProfile): Promise<void>;

  /** Returns the balance, or null when this wallet has never been initialised. */
  getBalance(scope: string, playerId: string): Promise<number | null>;
  /** Initialises the wallet to `initial` iff it does not exist yet. Returns the resulting balance. */
  ensureBalance(scope: string, playerId: string, initial: number): Promise<number>;
  /**
   * Atomically adds `delta` (may be negative). Throws InsufficientChipsError
   * and leaves the balance untouched if the result would go negative.
   */
  adjustBalance(scope: string, playerId: string, delta: number): Promise<number>;
  /** Removes every wallet stored under a scope (used when a private lobby is torn down). */
  deleteWalletScope(scope: string): Promise<void>;

  getLobby(roomCode: string): Promise<LobbyRecord | null>;
  saveLobby(lobby: LobbyRecord): Promise<void>;
  deleteLobby(roomCode: string): Promise<void>;
  listLobbies(): Promise<LobbyRecord[]>;

  saveTableSnapshot(snapshot: StoredTableSnapshot): Promise<void>;
  getTableSnapshot(tableId: string): Promise<StoredTableSnapshot | null>;
  deleteTableSnapshot(tableId: string): Promise<void>;

  close(): Promise<void>;
}

function assertChipDelta(delta: number): void {
  if (!Number.isSafeInteger(delta)) {
    throw new RangeError(`Chip delta must be a safe integer (got ${delta})`);
  }
}

// ---------------------------------------------------------------------------
// In-memory implementation
// ---------------------------------------------------------------------------

export class InMemoryStateStore implements StateStore {
  public readonly kind = 'memory' as const;
  private readonly players = new Map<string, PlayerProfile>();
  private readonly wallets = new Map<string, Map<string, number>>();
  private readonly lobbies = new Map<string, LobbyRecord>();
  private readonly tables = new Map<string, StoredTableSnapshot>();

  async getPlayer(playerId: string): Promise<PlayerProfile | null> {
    const p = this.players.get(playerId);
    return p ? { ...p } : null;
  }

  async savePlayer(profile: PlayerProfile): Promise<void> {
    this.players.set(profile.playerId, { ...profile });
  }

  async getBalance(scope: string, playerId: string): Promise<number | null> {
    return this.wallets.get(scope)?.get(playerId) ?? null;
  }

  async ensureBalance(scope: string, playerId: string, initial: number): Promise<number> {
    assertChipDelta(initial);
    let wallet = this.wallets.get(scope);
    if (!wallet) {
      wallet = new Map();
      this.wallets.set(scope, wallet);
    }
    const existing = wallet.get(playerId);
    if (existing !== undefined) return existing;
    const start = Math.max(0, initial);
    wallet.set(playerId, start);
    return start;
  }

  async adjustBalance(scope: string, playerId: string, delta: number): Promise<number> {
    assertChipDelta(delta);
    let wallet = this.wallets.get(scope);
    if (!wallet) {
      wallet = new Map();
      this.wallets.set(scope, wallet);
    }
    const current = wallet.get(playerId) ?? 0;
    const next = current + delta;
    if (next < 0) throw new InsufficientChipsError(current, -delta);
    wallet.set(playerId, next);
    return next;
  }

  async deleteWalletScope(scope: string): Promise<void> {
    this.wallets.delete(scope);
  }

  async getLobby(roomCode: string): Promise<LobbyRecord | null> {
    const l = this.lobbies.get(roomCode);
    return l ? { ...l, allowedGames: [...l.allowedGames] } : null;
  }

  async saveLobby(lobby: LobbyRecord): Promise<void> {
    this.lobbies.set(lobby.roomCode, { ...lobby, allowedGames: [...lobby.allowedGames] });
  }

  async deleteLobby(roomCode: string): Promise<void> {
    this.lobbies.delete(roomCode);
  }

  async listLobbies(): Promise<LobbyRecord[]> {
    return [...this.lobbies.values()].map((l) => ({ ...l, allowedGames: [...l.allowedGames] }));
  }

  async saveTableSnapshot(snapshot: StoredTableSnapshot): Promise<void> {
    this.tables.set(snapshot.tableId, snapshot);
  }

  async getTableSnapshot(tableId: string): Promise<StoredTableSnapshot | null> {
    return this.tables.get(tableId) ?? null;
  }

  async deleteTableSnapshot(tableId: string): Promise<void> {
    this.tables.delete(tableId);
  }

  async close(): Promise<void> {
    // nothing to release
  }
}

// ---------------------------------------------------------------------------
// Redis implementation
// ---------------------------------------------------------------------------

/** Minimal Redis surface used by RedisStateStore (lets tests inject a fake). */
export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<unknown>;
  /** SET key value NX — resolves true if the key was written. */
  setNx(key: string, value: string): Promise<boolean>;
  del(...keys: string[]): Promise<number>;
  incrby(key: string, delta: number): Promise<number>;
  sadd(key: string, member: string): Promise<number>;
  srem(key: string, member: string): Promise<number>;
  smembers(key: string): Promise<string[]>;
  quit(): Promise<unknown>;
}

export function adaptIORedis(client: Redis): RedisLike {
  return {
    get: (key) => client.get(key),
    set: (key, value) => client.set(key, value),
    setNx: async (key, value) => (await client.set(key, value, 'NX')) === 'OK',
    del: (...keys) => (keys.length === 0 ? Promise.resolve(0) : client.del(...keys)),
    incrby: (key, delta) => client.incrby(key, delta),
    sadd: (key, member) => client.sadd(key, member),
    srem: (key, member) => client.srem(key, member),
    smembers: (key) => client.smembers(key),
    quit: () => client.quit(),
  };
}

export class RedisStateStore implements StateStore {
  public readonly kind = 'redis' as const;

  constructor(
    private readonly redis: RedisLike,
    private readonly prefix = 'vn'
  ) {}

  private k(...parts: string[]): string {
    return [this.prefix, ...parts].join(':');
  }

  private async readJson<T>(key: string): Promise<T | null> {
    const raw = await this.redis.get(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async getPlayer(playerId: string): Promise<PlayerProfile | null> {
    return this.readJson<PlayerProfile>(this.k('player', playerId));
  }

  async savePlayer(profile: PlayerProfile): Promise<void> {
    await this.redis.set(this.k('player', profile.playerId), JSON.stringify(profile));
  }

  private walletKey(scope: string, playerId: string): string {
    return this.k('wallet', scope, playerId);
  }

  async getBalance(scope: string, playerId: string): Promise<number | null> {
    const raw = await this.redis.get(this.walletKey(scope, playerId));
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }

  async ensureBalance(scope: string, playerId: string, initial: number): Promise<number> {
    assertChipDelta(initial);
    const key = this.walletKey(scope, playerId);
    const wrote = await this.redis.setNx(key, String(Math.max(0, initial)));
    if (wrote) {
      await this.redis.sadd(this.k('wallet-scope', scope), playerId);
      return Math.max(0, initial);
    }
    return (await this.getBalance(scope, playerId)) ?? 0;
  }

  async adjustBalance(scope: string, playerId: string, delta: number): Promise<number> {
    assertChipDelta(delta);
    const key = this.walletKey(scope, playerId);
    // INCRBY is atomic; a negative result is rolled back with a compensating INCRBY,
    // so concurrent debits can never leave the wallet below zero.
    const next = await this.redis.incrby(key, delta);
    if (next < 0) {
      const restored = await this.redis.incrby(key, -delta);
      throw new InsufficientChipsError(restored, -delta);
    }
    await this.redis.sadd(this.k('wallet-scope', scope), playerId);
    return next;
  }

  async deleteWalletScope(scope: string): Promise<void> {
    const members = await this.redis.smembers(this.k('wallet-scope', scope));
    await this.redis.del(
      ...members.map((m) => this.walletKey(scope, m)),
      this.k('wallet-scope', scope)
    );
  }

  async getLobby(roomCode: string): Promise<LobbyRecord | null> {
    return this.readJson<LobbyRecord>(this.k('lobby', roomCode));
  }

  async saveLobby(lobby: LobbyRecord): Promise<void> {
    await this.redis.set(this.k('lobby', lobby.roomCode), JSON.stringify(lobby));
    await this.redis.sadd(this.k('lobbies'), lobby.roomCode);
  }

  async deleteLobby(roomCode: string): Promise<void> {
    await this.redis.del(this.k('lobby', roomCode));
    await this.redis.srem(this.k('lobbies'), roomCode);
  }

  async listLobbies(): Promise<LobbyRecord[]> {
    const codes = await this.redis.smembers(this.k('lobbies'));
    const lobbies = await Promise.all(codes.map((c) => this.getLobby(c)));
    return lobbies.filter((l): l is LobbyRecord => l !== null);
  }

  async saveTableSnapshot(snapshot: StoredTableSnapshot): Promise<void> {
    await this.redis.set(this.k('table', snapshot.tableId), JSON.stringify(snapshot));
  }

  async getTableSnapshot(tableId: string): Promise<StoredTableSnapshot | null> {
    return this.readJson<StoredTableSnapshot>(this.k('table', tableId));
  }

  async deleteTableSnapshot(tableId: string): Promise<void> {
    await this.redis.del(this.k('table', tableId));
  }

  async close(): Promise<void> {
    try {
      await this.redis.quit();
    } catch {
      // connection may already be closed
    }
  }
}

// ---------------------------------------------------------------------------
// Factory with automatic dev fallback
// ---------------------------------------------------------------------------

export interface CreateStateStoreOptions {
  redisUrl?: string;
  connectTimeoutMs?: number;
  keyPrefix?: string;
  logger?: Pick<Console, 'info' | 'warn'>;
}

export interface CreatedStateStore {
  store: StateStore;
  /** Present when Redis was requested but unavailable and we fell back to memory. */
  fallbackReason?: string;
}

/**
 * Creates a RedisStateStore when `redisUrl` is reachable, otherwise falls back to
 * an InMemoryStateStore so local development works without Redis running.
 */
export async function createStateStore(
  options: CreateStateStoreOptions = {}
): Promise<CreatedStateStore> {
  const logger = options.logger ?? console;
  if (!options.redisUrl) {
    return { store: new InMemoryStateStore() };
  }

  const connectTimeoutMs = options.connectTimeoutMs ?? 1500;
  let initialConnect = true;
  const client = new Redis(options.redisUrl, {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: connectTimeoutMs,
    // Never retry during the initial probe (fast fallback); reconnect with backoff afterwards.
    retryStrategy: (times) => (initialConnect ? null : Math.min(times * 200, 2000)),
  });
  // Swallow 'error' events so an unreachable Redis never crashes the process.
  client.on('error', () => {});

  try {
    await Promise.race([
      client.connect().then(() => client.ping()),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Redis connect timeout after ${connectTimeoutMs}ms`)), connectTimeoutMs).unref()
      ),
    ]);
    initialConnect = false;
    logger.info(`[VelvetNoir] StateStore: Redis connected (${redactRedisUrl(options.redisUrl)})`);
    return { store: new RedisStateStore(adaptIORedis(client), options.keyPrefix) };
  } catch (err) {
    client.disconnect();
    const reason = err instanceof Error ? err.message : String(err);
    logger.warn(
      `[VelvetNoir] StateStore: Redis unavailable (${reason}); falling back to in-memory store`
    );
    return { store: new InMemoryStateStore(), fallbackReason: reason };
  }
}

function redactRedisUrl(url: string): string {
  return url.replace(/\/\/([^@/]*)@/, '//***@');
}
