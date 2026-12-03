import { Redis } from 'ioredis';
import type { GameKind, LobbyType, RoomTierId, TeenPattiVariantId, VipTierId } from '@velvet-noir/shared-events';

/**
 * Closed-loop persistence for Velvet Noir.
 *
 * Everything stored here is virtual play-money: chip balances can only be
 * earned/lost inside the casino and there is intentionally no cash-out,
 * real-money purchase or withdrawal concept anywhere in this layer.
 *
 * Velvet Cash (N$), the earnable second currency, is authoritative in the economy
 * repository (`users.cash_balance`, row-locked on PostgreSQL) so its balance check and
 * debit for a Collector Pack are one atomic step; this layer only carries the keyed chip
 * credit a pack grants (`applyWalletOps`) and the per-`requestId` idempotency claim.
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
  /** Daily Lucky Wheel: epoch ms of the last spin (24h cooldown). */
  lastWheelSpinAt?: number;
  /** Consecutive days the player has spun the daily wheel. */
  dailyStreak?: number;
  /** Provably-fair nonce of the daily wheel. */
  wheelNonce?: number;
  /** Pre-committed seed/hash published before the next daily wheel spin. */
  nextWheelSeed?: { serverSeed: string; serverSeedHash: string; nonce: number };
  /** Timed XP multiplier won on the wheel. */
  xpBoost?: { multiplier: number; expiresAt: number };
  /** Highest VIP club pass bought with chips (effective tier = max(pass, XP tier)). */
  vipPassTier?: VipTierId;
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

/**
 * Provably-fair seed commitment for a wallet-direct mini-game (Baccarat / Noir Dice).
 * The hash is published before the round; persisting it means a restart / redeploy (or a
 * second server instance on the same Redis) still plays the round with the seed it promised.
 */
export interface StoredFairSeed {
  serverSeed: string;
  serverSeedHash: string;
  /** Nonce of the last round already played for this key (next round uses nonce + 1). */
  lastNonce: number;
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

export interface ModerationReportRecord {
  id: string;
  reporterId: string;
  messageId: string;
  roomCode: string;
  targetPlayerId?: string;
  reason?: string;
  snippet?: string;
  verified: boolean;
  ts: number;
}

/** Maximum moderation reports retained by either store (oldest are dropped first). */
export const MAX_MODERATION_REPORTS = 500;
/** How long a (reporter, message) pair stays de-duplicated in Redis. */
export const MODERATION_DEDUP_TTL_SEC = 7 * 24 * 60 * 60;

/**
 * One keyed wallet movement (e.g. the chip credit of a Collector Pack unlock).
 *
 * `target` is the CUMULATIVE amount this key should have moved. The store remembers the
 * target already reached per key, so only the missing part moves: replaying the same op
 * (client retry, restart, duplicate delivery) is a no-op, and a later larger target
 * moves just the difference.
 */
export interface WalletOp {
  key: string;
  kind: 'credit' | 'debit';
  target: number;
  /**
   * Debits stop once the balance reaches this floor (default 0). A negative floor lets the
   * wallet carry a chip debt, e.g. for chips the player still has on a table, which is then
   * repaid automatically by the next credit (cash-out). Whatever cannot be collected above
   * the floor is written off for this key, never retried.
   */
  floor?: number;
}

export interface WalletOpsResult {
  balance: number;
  /** True when the wallet did not exist and was created from `initIfMissing`. */
  initialised: boolean;
  /** Signed chips actually moved per op (0 when already applied or initialised). */
  deltas: number[];
}

export interface WalletOpRecord {
  /** Highest cumulative target applied for this key. */
  target: number;
  /** Signed chips actually moved for this key so far. */
  applied: number;
}

/**
 * Pure semantics shared by the in-memory store (and mirrored line for line by
 * `WALLET_OPS_LUA`): applies `ops` in order to `balance`, mutating `records`.
 */
export function applyWalletOpsPure(
  balance: number | null,
  records: Map<string, WalletOpRecord>,
  ops: readonly WalletOp[],
  initIfMissing: number | undefined
): WalletOpsResult {
  if (balance === null && initIfMissing !== undefined) {
    // The seed value already reflects every op (it comes from the durable ledger).
    for (const op of ops) {
      const prev = records.get(op.key) ?? { target: 0, applied: 0 };
      if (op.target > prev.target) records.set(op.key, { target: op.target, applied: prev.applied });
    }
    return { balance: initIfMissing, initialised: true, deltas: ops.map(() => 0) };
  }
  let bal = balance ?? 0;
  const deltas: number[] = [];
  for (const op of ops) {
    const prev = records.get(op.key) ?? { target: 0, applied: 0 };
    const need = op.target - prev.target;
    if (need <= 0) {
      deltas.push(0);
      continue;
    }
    let delta = need;
    if (op.kind === 'debit') {
      const allowance = Math.max(0, bal - (op.floor ?? 0));
      delta = -Math.min(need, allowance);
    }
    bal += delta;
    records.set(op.key, { target: op.target, applied: prev.applied + delta });
    deltas.push(delta);
  }
  return { balance: bal, initialised: false, deltas };
}

function assertWalletOps(ops: readonly WalletOp[], initIfMissing: number | undefined): void {
  if (initIfMissing !== undefined) assertChipDelta(initIfMissing);
  for (const op of ops) {
    if (typeof op.key !== 'string' || op.key.length === 0 || op.key.length > 256) {
      throw new RangeError('Wallet op key must be a 1-256 character string');
    }
    if (op.kind !== 'credit' && op.kind !== 'debit') throw new RangeError(`Unknown wallet op kind ${String(op.kind)}`);
    assertChipDelta(op.target);
    if (op.target < 0) throw new RangeError('Wallet op target must be >= 0');
    if (op.floor !== undefined) assertChipDelta(op.floor);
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
  /** Account deletion: forgets the player's profile and these wallets. */
  deletePlayerData(playerId: string, walletScopes: readonly string[]): Promise<void>;
  /** Removes every wallet stored under a scope (used when a private lobby is torn down). */
  deleteWalletScope(scope: string): Promise<void>;
  /**
   * Applies keyed wallet movements as ONE atomic operation (a Lua script on Redis): the
   * balance change and the "this key is done" marker are written together, so a crash can
   * never leave chips moved but unmarked (double apply on retry) or marked but unmoved
   * (vanished chips). When the wallet does not exist and `initIfMissing` is given, the
   * wallet is created with that value and every op is marked done without moving chips.
   */
  applyWalletOps(
    scope: string,
    playerId: string,
    ops: readonly WalletOp[],
    options?: { initIfMissing?: number }
  ): Promise<WalletOpsResult>;
  /** Reads what a wallet op key has applied so far (null when never applied). */
  getWalletOp(key: string): Promise<WalletOpRecord | null>;

  getLobby(roomCode: string): Promise<LobbyRecord | null>;
  saveLobby(lobby: LobbyRecord): Promise<void>;
  deleteLobby(roomCode: string): Promise<void>;
  listLobbies(): Promise<LobbyRecord[]>;

  saveTableSnapshot(snapshot: StoredTableSnapshot): Promise<void>;
  getTableSnapshot(tableId: string): Promise<StoredTableSnapshot | null>;
  deleteTableSnapshot(tableId: string): Promise<void>;

  /** Mini-game seed commitments, keyed by `<game>|<playerId>`. */
  getFairSeed(key: string): Promise<StoredFairSeed | null>;
  saveFairSeed(key: string, seed: StoredFairSeed): Promise<void>;
  deleteFairSeed(key: string): Promise<void>;

  /**
   * Idempotency keys (Cashier unlock `requestId`). Atomically claims
   * `key` with `value` when unused and returns null; otherwise returns the stored value.
   */
  claimIdempotencyKey(key: string, value: string): Promise<string | null>;
  /** Overwrites a claimed key's value (e.g. 'pending' -> final result JSON). */
  setIdempotencyValue(key: string, value: string): Promise<void>;
  /** Reads an idempotency key's stored value without mutating it. */
  getIdempotencyValue(key: string): Promise<string | null>;
  /** Releases a claim so a failed operation can be retried. */
  releaseIdempotencyKey(key: string): Promise<void>;

  /**
   * Persists a chat moderation report. Returns false (and stores nothing) when the same
   * reporter already reported the same message. Only the newest `MAX_MODERATION_REPORTS`
   * reports are retained.
   */
  recordModerationReport(report: ModerationReportRecord): Promise<boolean>;
  /** Retained reports, oldest first. */
  listModerationReports(): Promise<ModerationReportRecord[]>;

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
  private readonly fairSeeds = new Map<string, StoredFairSeed>();
  private readonly idempotency = new Map<string, string>();
  private readonly walletOps = new Map<string, WalletOpRecord>();
  private readonly moderationReports: ModerationReportRecord[] = [];
  /** `${reporterId}|${messageId}` for every retained report. */
  private readonly reportDedup = new Set<string>();

  async getPlayer(playerId: string): Promise<PlayerProfile | null> {
    const p = this.players.get(playerId);
    return p ? { ...p } : null;
  }

  async savePlayer(profile: PlayerProfile): Promise<void> {
    this.players.set(profile.playerId, { ...profile });
  }

  async deletePlayerData(playerId: string, walletScopes: readonly string[]): Promise<void> {
    this.players.delete(playerId);
    for (const scope of walletScopes) this.wallets.get(scope)?.delete(playerId);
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

  async applyWalletOps(
    scope: string,
    playerId: string,
    ops: readonly WalletOp[],
    options: { initIfMissing?: number } = {}
  ): Promise<WalletOpsResult> {
    assertWalletOps(ops, options.initIfMissing);
    // Synchronous from here on: nothing can interleave (single JS thread).
    let wallet = this.wallets.get(scope);
    if (!wallet) {
      wallet = new Map();
      this.wallets.set(scope, wallet);
    }
    const before = wallet.get(playerId) ?? null;
    const res = applyWalletOpsPure(before, this.walletOps, ops, options.initIfMissing);
    if (before === null || res.deltas.some((d) => d !== 0)) wallet.set(playerId, res.balance);
    return res;
  }

  async getWalletOp(key: string): Promise<WalletOpRecord | null> {
    const r = this.walletOps.get(key);
    return r ? { ...r } : null;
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

  async getFairSeed(key: string): Promise<StoredFairSeed | null> {
    const seed = this.fairSeeds.get(key);
    return seed ? { ...seed } : null;
  }

  async saveFairSeed(key: string, seed: StoredFairSeed): Promise<void> {
    this.fairSeeds.set(key, { ...seed });
  }

  async deleteFairSeed(key: string): Promise<void> {
    this.fairSeeds.delete(key);
  }

  async claimIdempotencyKey(key: string, value: string): Promise<string | null> {
    const existing = this.idempotency.get(key);
    if (existing !== undefined) return existing;
    this.idempotency.set(key, value);
    return null;
  }

  async setIdempotencyValue(key: string, value: string): Promise<void> {
    this.idempotency.set(key, value);
  }

  async getIdempotencyValue(key: string): Promise<string | null> {
    return this.idempotency.get(key) ?? null;
  }

  async releaseIdempotencyKey(key: string): Promise<void> {
    this.idempotency.delete(key);
  }

  async recordModerationReport(report: ModerationReportRecord): Promise<boolean> {
    const dedupKey = `${report.reporterId}|${report.messageId}`;
    if (this.reportDedup.has(dedupKey)) return false;
    this.reportDedup.add(dedupKey);
    this.moderationReports.push({ ...report });
    while (this.moderationReports.length > MAX_MODERATION_REPORTS) {
      const dropped = this.moderationReports.shift()!;
      this.reportDedup.delete(`${dropped.reporterId}|${dropped.messageId}`);
    }
    return true;
  }

  async listModerationReports(): Promise<ModerationReportRecord[]> {
    return this.moderationReports.map((r) => ({ ...r }));
  }

  async close(): Promise<void> {
    // nothing to release
  }
}

// ---------------------------------------------------------------------------
// Lua scripts (atomic on Redis; `applyWalletOpsPure` documents the same semantics)
// ---------------------------------------------------------------------------

/**
 * KEYS[1] wallet, KEYS[2] wallet-scope set, KEYS[3..] one walletop record per op.
 * ARGV[1] playerId, ARGV[2] initIfMissing ('' = none), then per op: kind, target, floor.
 * Op records are stored as "<target>:<applied>". Returns {initialised, balance, delta1, ...}.
 */
export const WALLET_OPS_LUA = `
local function fmt(n)
  if n == 0 then return '0' end
  return string.format('%.0f', n)
end
local function readOp(key)
  local raw = redis.call('GET', key)
  if not raw then return 0, 0 end
  local sep = string.find(raw, ':', 1, true)
  return tonumber(string.sub(raw, 1, sep - 1)), tonumber(string.sub(raw, sep + 1))
end
local n = #KEYS - 2
local balRaw = redis.call('GET', KEYS[1])
if not balRaw and ARGV[2] ~= '' then
  local init = tonumber(ARGV[2])
  for i = 1, n do
    local target = tonumber(ARGV[2 + (i - 1) * 3 + 2])
    local prevT, prevA = readOp(KEYS[2 + i])
    if target > prevT then redis.call('SET', KEYS[2 + i], fmt(target) .. ':' .. fmt(prevA)) end
  end
  redis.call('SET', KEYS[1], fmt(init))
  redis.call('SADD', KEYS[2], ARGV[1])
  local out = {1, init}
  for i = 1, n do out[#out + 1] = 0 end
  return out
end
local bal = tonumber(balRaw or '0')
local out = {0, 0}
local moved = false
for i = 1, n do
  local base = 2 + (i - 1) * 3
  local kind = ARGV[base + 1]
  local target = tonumber(ARGV[base + 2])
  local floor = tonumber(ARGV[base + 3])
  local prevT, prevA = readOp(KEYS[2 + i])
  local need = target - prevT
  local delta = 0
  if need > 0 then
    delta = need
    if kind == 'debit' then
      local allowance = bal - floor
      if allowance < 0 then allowance = 0 end
      if delta > allowance then delta = allowance end
      delta = -delta
    end
    bal = bal + delta
    redis.call('SET', KEYS[2 + i], fmt(target) .. ':' .. fmt(prevA + delta))
    moved = true
  end
  out[#out + 1] = delta
end
if moved or not balRaw then
  redis.call('SET', KEYS[1], fmt(bal))
  redis.call('SADD', KEYS[2], ARGV[1])
end
out[2] = bal
return out
`;

/**
 * KEYS[1] dedup key, KEYS[2] report list. ARGV[1] report JSON, ARGV[2] max reports,
 * ARGV[3] dedup TTL seconds. Returns 1 when stored, 0 for a duplicate.
 */
export const RECORD_REPORT_LUA = `
if not redis.call('SET', KEYS[1], '1', 'NX', 'EX', tonumber(ARGV[3])) then return 0 end
redis.call('LPUSH', KEYS[2], ARGV[1])
redis.call('LTRIM', KEYS[2], 0, tonumber(ARGV[2]) - 1)
return 1
`;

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
  lrange(key: string, start: number, stop: number): Promise<string[]>;
  /** EVAL a Lua script atomically. */
  eval(script: string, keys: readonly string[], args: ReadonlyArray<string | number>): Promise<unknown>;
  quit(): Promise<unknown>;
}

export function adaptIORedis(client: Redis): RedisLike {
  return {
    lrange: (key, start, stop) => client.lrange(key, start, stop),
    eval: (script, keys, args) => client.eval(script, keys.length, ...keys, ...args.map(String)),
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

  async deletePlayerData(playerId: string, walletScopes: readonly string[]): Promise<void> {
    await this.redis.del(this.k('player', playerId), ...walletScopes.map((scope) => this.walletKey(scope, playerId)));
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

  async applyWalletOps(
    scope: string,
    playerId: string,
    ops: readonly WalletOp[],
    options: { initIfMissing?: number } = {}
  ): Promise<WalletOpsResult> {
    assertWalletOps(ops, options.initIfMissing);
    const keys = [this.walletKey(scope, playerId), this.k('wallet-scope', scope), ...ops.map((op) => this.k('walletop', op.key))];
    const args: Array<string | number> = [playerId, options.initIfMissing === undefined ? '' : options.initIfMissing];
    for (const op of ops) args.push(op.kind, op.target, op.floor ?? 0);
    const raw = (await this.redis.eval(WALLET_OPS_LUA, keys, args)) as Array<number | string>;
    const nums = raw.map((v) => Number(v));
    return { initialised: nums[0] === 1, balance: nums[1] ?? 0, deltas: ops.map((_, i) => nums[2 + i] ?? 0) };
  }

  async getWalletOp(key: string): Promise<WalletOpRecord | null> {
    const raw = await this.redis.get(this.k('walletop', key));
    if (raw === null) return null;
    const [t, a] = raw.split(':').map(Number);
    return Number.isFinite(t) && Number.isFinite(a) ? { target: t!, applied: a! } : null;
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

  async getFairSeed(key: string): Promise<StoredFairSeed | null> {
    return this.readJson<StoredFairSeed>(this.k('fairseed', key));
  }

  async saveFairSeed(key: string, seed: StoredFairSeed): Promise<void> {
    await this.redis.set(this.k('fairseed', key), JSON.stringify(seed));
  }

  async deleteFairSeed(key: string): Promise<void> {
    await this.redis.del(this.k('fairseed', key));
  }

  async claimIdempotencyKey(key: string, value: string): Promise<string | null> {
    const redisKey = this.k('idem', key);
    if (await this.redis.setNx(redisKey, value)) return null;
    return (await this.redis.get(redisKey)) ?? value;
  }

  async setIdempotencyValue(key: string, value: string): Promise<void> {
    await this.redis.set(this.k('idem', key), value);
  }

  async getIdempotencyValue(key: string): Promise<string | null> {
    return this.redis.get(this.k('idem', key));
  }

  async releaseIdempotencyKey(key: string): Promise<void> {
    await this.redis.del(this.k('idem', key));
  }

  async recordModerationReport(report: ModerationReportRecord): Promise<boolean> {
    const stored = await this.redis.eval(
      RECORD_REPORT_LUA,
      [this.k('report-dedup', report.reporterId, report.messageId), this.k('moderation-log')],
      [JSON.stringify(report), MAX_MODERATION_REPORTS, MODERATION_DEDUP_TTL_SEC]
    );
    return Number(stored) === 1;
  }

  async listModerationReports(): Promise<ModerationReportRecord[]> {
    // Newest first in the capped list; return oldest first.
    const raw = await this.redis.lrange(this.k('moderation-log'), 0, MAX_MODERATION_REPORTS - 1);
    const out: ModerationReportRecord[] = [];
    for (const entry of raw.reverse()) {
      try {
        out.push(JSON.parse(entry) as ModerationReportRecord);
      } catch {
        // skip a corrupt entry
      }
    }
    return out;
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
