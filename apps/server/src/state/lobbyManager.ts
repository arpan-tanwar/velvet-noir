import crypto from 'node:crypto';
import {
  BAR_DRINK_MENU,
  checkRoomAccess,
  DEFAULT_ROOM_TIER,
  ROOM_TIER_BY_ID,
  type RoomAccessCheck,
} from '@velvet-noir/db';
import { DAILY_FREE_SPINS_COUNT, TEEN_PATTI_VARIANT_NAMES } from '@velvet-noir/game-engines';
import type {
  BarDrinkServedEvent,
  CosmeticsEquippedEvent,
  CreatePrivateLobbyPayload,
  EquipCosmeticPayload,
  GlassToastedEvent,
  Direction8,
  FloorPlayer,
  GameKind,
  JoinLobbyPayload,
  LobbyStateEvent,
  LobbyType,
  OrderBarDrinkPayload,
  RoomTierId,
  TableSummary,
  TeenPattiVariantId,
  ToastGlassPayload,
  Vector3Pose,
} from '@velvet-noir/shared-events';
import type { ProgressionService } from './progressionService';
import type { Broadcaster, Scheduler, TimerHandle } from './runtime';
import {
  GLOBAL_WALLET_SCOPE,
  type LobbyRecord,
  type PlayerProfile,
  type StateStore,
} from './stateStore';
import { reject, type TableResult } from './tables/baseTable';
import type { TableManager } from './tableManager';

export const ALL_GAMES: readonly GameKind[] = ['teen-patti', 'poker', 'blackjack', 'slots', 'roulette'];
export const TEEN_PATTI_VARIANTS: readonly TeenPattiVariantId[] = TEEN_PATTI_VARIANT_NAMES;
export const PUBLIC_ROOM_PREFIX = 'PUBLIC-';

/** Public shard room-code prefixes per tier (Bronze keeps the legacy `PUBLIC-n`). */
export const TIER_ROOM_PREFIX: Record<RoomTierId, string> = {
  'bronze-floor': 'PUBLIC-',
  'onyx-lounge': 'PUBLIC-ONYX-',
  'apex-penthouse': 'PUBLIC-APEX-',
};

/** Resolves which tier a public room code belongs to (undefined if not a public code). */
export function tierOfPublicRoomCode(roomCode: string): RoomTierId | undefined {
  const code = roomCode.toUpperCase();
  if (code.startsWith(TIER_ROOM_PREFIX['onyx-lounge'])) return 'onyx-lounge';
  if (code.startsWith(TIER_ROOM_PREFIX['apex-penthouse'])) return 'apex-penthouse';
  if (/^PUBLIC-\d+$/.test(code)) return 'bronze-floor';
  return undefined;
}

/** Bounds for 3D floor poses (metres / radians). */
export const POSE_LIMITS = { maxAbsCoord: 500, maxAbsYaw: Math.PI * 8 };
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface LobbyManagerOptions {
  publicShardCapacity: number;
  /** Starting global (public floor) balance for brand-new players. */
  defaultStartingChips: number;
  /** An empty private lobby is torn down after this long. */
  privateLobbyIdleTtlMs: number;
  floorWidth: number;
  floorHeight: number;
  spawnX: number;
  spawnY: number;
}

export const DEFAULT_LOBBY_OPTIONS: LobbyManagerOptions = {
  publicShardCapacity: 50,
  defaultStartingChips: 10_000,
  privateLobbyIdleTtlMs: 10 * 60_000,
  floorWidth: 24,
  floorHeight: 16,
  spawnX: 12,
  spawnY: 15,
};

export const PRIVATE_LOBBY_LIMITS = {
  minStartingStack: 500,
  maxStartingStack: 1_000_000,
  minTurnTimerSec: 5,
  maxTurnTimerSec: 120,
  maxLobbyNameLength: 40,
  maxPasswordLength: 64,
};

interface LobbyRuntime {
  record: LobbyRecord;
  players: Map<string, FloorPlayer>;
  /** Players whose socket dropped (still on the floor during grace). */
  disconnected: Set<string>;
  idleTimer: TimerHandle | null;
  shardIndex: number;
  roomTier: RoomTierId;
}

export interface JoinResult {
  roomCode: string;
  lobby: LobbyRecord;
  rejoined: boolean;
  previousRoomCode?: string;
}

export interface PublicLobbySummary {
  roomCode: string;
  lobbyName: string;
  lobbyType: LobbyType;
  roomTier: RoomTierId;
  playerCount: number;
  capacity: number;
  tables: TableSummary[];
}

export interface PrivateLobbyLookup {
  roomCode: string;
  lobbyName: string;
  lobbyType: 'private';
  hasPassword: boolean;
  playerCount: number;
  startingStack: number;
  turnTimerSec: number;
  allowedGames: GameKind[];
  teenPattiVariant?: TeenPattiVariantId;
}

// ---------------------------------------------------------------------------
// Password hashing (scrypt, constant-time verify)
// ---------------------------------------------------------------------------

export function hashLobbyPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyLobbyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function utcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------

export interface LobbyManagerDeps {
  store: StateStore;
  tableManager: TableManager;
  scheduler: Scheduler;
  broadcaster: Broadcaster;
  options?: Partial<LobbyManagerOptions>;
  tokenFor?: (playerId: string) => string | undefined;
  /** Defaults to the TableManager's progression service. */
  progression?: ProgressionService;
}

export class LobbyManager {
  private readonly lobbies = new Map<string, LobbyRuntime>();
  private readonly playerRoom = new Map<string, string>();
  public readonly options: LobbyManagerOptions;

  constructor(private readonly deps: LobbyManagerDeps) {
    this.options = { ...DEFAULT_LOBBY_OPTIONS, ...(deps.options ?? {}) };
  }

  get progression(): ProgressionService | undefined {
    return this.deps.progression ?? this.deps.tableManager.progression;
  }

  roomTierOf(roomCode: string): RoomTierId | undefined {
    return this.lobbies.get(roomCode)?.roomTier;
  }

  static walletScopeFor(record: LobbyRecord): string {
    return record.lobbyType === 'public' ? GLOBAL_WALLET_SCOPE : record.roomCode;
  }

  /** Creates the first Bronze Floor shard so the floor is ready before anyone connects. */
  async init(): Promise<void> {
    if (![...this.lobbies.values()].some((l) => l.record.lobbyType === 'public' && l.roomTier === DEFAULT_ROOM_TIER)) {
      await this.createPublicShard(DEFAULT_ROOM_TIER);
    }
  }

  getLobby(roomCode: string): LobbyRecord | undefined {
    return this.lobbies.get(roomCode)?.record;
  }

  roomOf(playerId: string): string | undefined {
    return this.playerRoom.get(playerId);
  }

  floorPlayers(roomCode: string): FloorPlayer[] {
    const rt = this.lobbies.get(roomCode);
    if (!rt) return [];
    return [...rt.players.values()].map((p) => this.decorateFloorPlayer(roomCode, p));
  }

  memberIds(roomCode: string): string[] {
    return [...(this.lobbies.get(roomCode)?.players.keys() ?? [])];
  }

  private decorateFloorPlayer(roomCode: string, p: FloorPlayer): FloorPlayer {
    const seat = this.deps.tableManager.seatsOf(p.playerId).find((s) => s.roomCode === roomCode);
    const equippedCosmetics = this.progression?.equippedOf(p.playerId);
    const { equippedCosmetics: _stale, ...rest } = p;
    return {
      ...rest,
      ...(equippedCosmetics ? { equippedCosmetics } : {}),
      seatedTableId: seat?.tableId ?? null,
      seatIndex: seat?.seatIndex ?? null,
    };
  }

  // ---------- creation ----------
  private async createPublicShard(roomTier: RoomTierId): Promise<LobbyRuntime> {
    let shardIndex = 1;
    const used = new Set(
      [...this.lobbies.values()].map((l) => (l.record.lobbyType === 'public' && l.roomTier === roomTier ? l.shardIndex : 0))
    );
    while (used.has(shardIndex)) shardIndex++;
    const record: LobbyRecord = {
      roomCode: `${TIER_ROOM_PREFIX[roomTier]}${shardIndex}`,
      lobbyName:
        roomTier === DEFAULT_ROOM_TIER
          ? `Velvet Noir Floor ${shardIndex}`
          : `${ROOM_TIER_BY_ID[roomTier].name} ${shardIndex}`,
      lobbyType: 'public',
      roomTier,
      hostPlayerId: null,
      passwordHash: null,
      startingStack: this.options.defaultStartingChips,
      turnTimerSec: Math.round(this.deps.tableManager.options.timings.turnTimeoutMs / 1000),
      allowedGames: [...ALL_GAMES],
      createdAtMs: this.deps.scheduler.now(),
    };
    return this.registerLobby(record, shardIndex);
  }

  private async registerLobby(record: LobbyRecord, shardIndex: number): Promise<LobbyRuntime> {
    const rt: LobbyRuntime = {
      record,
      players: new Map(),
      disconnected: new Set(),
      idleTimer: null,
      shardIndex,
      roomTier: record.roomTier ?? DEFAULT_ROOM_TIER,
    };
    this.lobbies.set(record.roomCode, rt);
    this.deps.tableManager.createTablesForLobby(record, LobbyManager.walletScopeFor(record));
    await this.deps.store.saveLobby(record);
    return rt;
  }

  private generateRoomCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < 6; i++) code += ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)];
      if (!this.lobbies.has(code)) return code;
    }
  }

  async createPrivateLobby(payload: CreatePrivateLobbyPayload): Promise<TableResult<{ roomCode: string }>> {
    const L = PRIVATE_LOBBY_LIMITS;
    const name = payload.lobbyName.trim();
    if (name.length === 0 || name.length > L.maxLobbyNameLength) {
      return reject('INVALID_INPUT', `lobbyName must be 1-${L.maxLobbyNameLength} characters`);
    }
    if (!Number.isSafeInteger(payload.startingStack) || payload.startingStack < L.minStartingStack || payload.startingStack > L.maxStartingStack) {
      return reject('INVALID_INPUT', `startingStack must be an integer within [${L.minStartingStack}, ${L.maxStartingStack}]`);
    }
    if (!Number.isInteger(payload.turnTimerSec) || payload.turnTimerSec < L.minTurnTimerSec || payload.turnTimerSec > L.maxTurnTimerSec) {
      return reject('INVALID_INPUT', `turnTimerSec must be an integer within [${L.minTurnTimerSec}, ${L.maxTurnTimerSec}]`);
    }
    const games = [...new Set(payload.allowedGames)];
    if (games.length === 0 || games.some((g) => !ALL_GAMES.includes(g))) {
      return reject('INVALID_INPUT', `allowedGames must be a non-empty subset of ${ALL_GAMES.join(', ')}`);
    }
    const password = payload.password ?? '';
    if (password.length > L.maxPasswordLength) {
      return reject('INVALID_INPUT', `password must be at most ${L.maxPasswordLength} characters`);
    }
    const variant = payload.teenPattiVariant;
    if (variant !== undefined && !TEEN_PATTI_VARIANTS.includes(variant)) {
      return reject('INVALID_INPUT', `teenPattiVariant must be one of ${TEEN_PATTI_VARIANTS.join(', ')}`);
    }

    const record: LobbyRecord = {
      roomCode: this.generateRoomCode(),
      lobbyName: name,
      lobbyType: 'private',
      hostPlayerId: payload.playerId,
      passwordHash: password.length > 0 ? hashLobbyPassword(password) : null,
      startingStack: payload.startingStack,
      turnTimerSec: payload.turnTimerSec,
      allowedGames: ALL_GAMES.filter((g) => games.includes(g)),
      createdAtMs: this.deps.scheduler.now(),
      ...(variant ? { teenPattiVariant: variant } : {}),
    };
    await this.registerLobby(record, 0);
    // Until the host joins, the lobby is "empty": arm the idle teardown.
    this.armIdleTimer(this.lobbies.get(record.roomCode)!);
    return { ok: true, value: { roomCode: record.roomCode } };
  }

  // ---------- routing ----------
  private pickPublicShard(roomTier: RoomTierId, requested?: string): LobbyRuntime | null {
    const cap = this.options.publicShardCapacity;
    if (requested) {
      const rt = this.lobbies.get(requested);
      if (rt && rt.record.lobbyType === 'public' && rt.roomTier === roomTier && rt.players.size < cap) return rt;
    }
    const shards = [...this.lobbies.values()]
      .filter((l) => l.record.lobbyType === 'public' && l.roomTier === roomTier)
      .sort((a, b) => a.shardIndex - b.shardIndex);
    return shards.find((s) => s.players.size < cap) ?? null;
  }

  /** Level & bankroll gate for a room tier (Bronze is always open). */
  async checkTierAccess(playerId: string, roomTier: RoomTierId): Promise<RoomAccessCheck> {
    const progression = this.progression;
    if (progression) return progression.checkAccess(playerId, roomTier);
    const wallet = await this.deps.store.getBalance(GLOBAL_WALLET_SCOPE, playerId);
    return checkRoomAccess({ xpLevel: 1, bankroll: wallet ?? this.options.defaultStartingChips }, roomTier);
  }

  /**
   * Routes a player onto a casino floor:
   * - public: `roomCode` (if a non-full PUBLIC-n shard) or the first shard with space;
   *   a new shard is auto-created when all are full. Private codes are never honoured here.
   * - private: requires a valid invite `roomCode` and the password (host & current members exempt).
   * Public routing is per room tier (`roomTier`, or the tier implied by a public `roomCode`);
   * Onyx / Apex shards are gated by XP level and bankroll (LEVEL_TOO_LOW / BANKROLL_TOO_LOW).
   */
  async joinLobby(payload: JoinLobbyPayload): Promise<TableResult<JoinResult>> {
    const playerId = payload.playerId;
    const previousRoomCode = this.playerRoom.get(playerId);
    const requested = payload.roomCode?.trim().toUpperCase();
    let rt: LobbyRuntime | null;
    const progression = this.progression;
    if (progression) {
      await progression.ensurePlayer({
        playerId,
        displayName: payload.displayName,
        avatarPreset: payload.avatarPreset,
      });
    }

    if (payload.lobbyType === 'private') {
      if (!requested) return reject('ROOM_NOT_FOUND', 'A private lobby invite roomCode is required');
      rt = this.lobbies.get(requested) ?? null;
      if (!rt || rt.record.lobbyType !== 'private') {
        return reject('ROOM_NOT_FOUND', `No private lobby with code ${requested}`);
      }
      const isHost = rt.record.hostPlayerId === playerId;
      const isMember = rt.players.has(playerId);
      if (rt.record.passwordHash && !isHost && !isMember) {
        if (!payload.password || !verifyLobbyPassword(payload.password, rt.record.passwordHash)) {
          return reject('INVALID_PASSWORD', 'Incorrect lobby password');
        }
      }
    } else {
      const requestedTier = requested ? tierOfPublicRoomCode(requested) : undefined;
      const current = previousRoomCode ? this.lobbies.get(previousRoomCode) : undefined;
      const roomTier: RoomTierId =
        payload.roomTier ??
        requestedTier ??
        (current && current.record.lobbyType === 'public' && !requested ? current.roomTier : DEFAULT_ROOM_TIER);
      if (roomTier !== DEFAULT_ROOM_TIER) {
        const access = await this.checkTierAccess(playerId, roomTier);
        if (!access.allowed) return reject(access.code, access.reason);
      }
      if (
        current &&
        current.record.lobbyType === 'public' &&
        current.roomTier === roomTier &&
        (!requested || requested === current.record.roomCode)
      ) {
        rt = current; // reconnecting / re-joining the same shard
      } else {
        rt = this.pickPublicShard(roomTier, requestedTier === roomTier ? requested : undefined);
        if (!rt) rt = await this.createPublicShard(roomTier);
      }
    }

    const roomCode = rt.record.roomCode;
    if (previousRoomCode && previousRoomCode !== roomCode) {
      await this.leaveLobby(playerId, previousRoomCode);
    }

    await this.upsertProfile(payload.playerId, payload.displayName, payload.avatarPreset);
    await this.deps.store.ensureBalance(
      LobbyManager.walletScopeFor(rt.record),
      playerId,
      rt.record.lobbyType === 'public' ? this.options.defaultStartingChips : rt.record.startingStack
    );

    const existing = rt.players.get(playerId);
    const rejoined = existing !== undefined;
    const xpLevel = progression?.levelOf(playerId);
    if (existing) {
      existing.displayName = payload.displayName;
      existing.avatarPreset = payload.avatarPreset;
      if (xpLevel !== undefined) existing.xpLevel = xpLevel;
    } else {
      rt.players.set(playerId, {
        playerId,
        displayName: payload.displayName,
        avatarPreset: payload.avatarPreset,
        gridX: this.options.spawnX,
        gridY: this.options.spawnY,
        facing: 'N',
        ...(xpLevel !== undefined ? { xpLevel } : {}),
        seatedTableId: null,
        seatIndex: null,
      });
    }
    rt.disconnected.delete(playerId);
    this.playerRoom.set(playerId, roomCode);
    this.disarmIdleTimer(rt);
    return {
      ok: true,
      value: {
        roomCode,
        lobby: rt.record,
        rejoined,
        ...(previousRoomCode && previousRoomCode !== roomCode ? { previousRoomCode } : {}),
      },
    };
  }

  private async upsertProfile(playerId: string, displayName: string, avatarPreset: string): Promise<PlayerProfile> {
    const now = this.deps.scheduler.now();
    const existing = await this.deps.store.getPlayer(playerId);
    const profile: PlayerProfile = existing
      ? { ...existing, displayName, avatarPreset, lastSeenAtMs: now }
      : {
          playerId,
          displayName,
          avatarPreset,
          freeSpinsRemaining: DAILY_FREE_SPINS_COUNT,
          lastFreeSpinResetDayUtc: utcDayKey(now),
          slotNonce: 0,
          createdAtMs: now,
          lastSeenAtMs: now,
        };
    await this.deps.store.savePlayer(profile);
    return profile;
  }

  async leaveLobby(playerId: string, roomCode: string): Promise<boolean> {
    const rt = this.lobbies.get(roomCode);
    if (!rt || !rt.players.has(playerId)) return false;
    await this.deps.tableManager.leaveRoom(playerId, roomCode);
    rt.players.delete(playerId);
    rt.disconnected.delete(playerId);
    if (this.playerRoom.get(playerId) === roomCode) this.playerRoom.delete(playerId);
    if (rt.players.size === 0) this.armIdleTimer(rt);
    return true;
  }

  /**
   * Switches a player already on a floor to a room tier's public shard (`enter_room_tier`).
   * Gated exactly like `join_lobby` with `roomTier`.
   */
  async enterRoomTier(playerId: string, roomTier: RoomTierId): Promise<TableResult<JoinResult>> {
    const roomCode = this.playerRoom.get(playerId);
    const me = roomCode ? this.lobbies.get(roomCode)?.players.get(playerId) : undefined;
    if (!me) return reject('UNAUTHENTICATED', 'Join a lobby before changing rooms');
    return this.joinLobby({
      playerId,
      displayName: me.displayName,
      avatarPreset: me.avatarPreset,
      lobbyType: 'public',
      roomTier,
    });
  }

  movePlayer(
    playerId: string,
    roomCode: string,
    gridX: number,
    gridY: number,
    facing: Direction8,
    pos3d?: Vector3Pose
  ): TableResult<FloorPlayer> {
    const p = this.lobbies.get(roomCode)?.players.get(playerId);
    if (!p) return reject('ROOM_NOT_FOUND', 'Not on this lobby floor');
    if (
      !Number.isInteger(gridX) ||
      !Number.isInteger(gridY) ||
      gridX < 0 ||
      gridY < 0 ||
      gridX >= this.options.floorWidth ||
      gridY >= this.options.floorHeight
    ) {
      return reject('INVALID_INPUT', `Grid position must be within ${this.options.floorWidth}x${this.options.floorHeight}`);
    }
    if (pos3d !== undefined) {
      const L = POSE_LIMITS;
      const coordsOk = [pos3d.x, pos3d.y, pos3d.z].every((c) => Number.isFinite(c) && Math.abs(c) <= L.maxAbsCoord);
      if (!coordsOk || !Number.isFinite(pos3d.yaw) || Math.abs(pos3d.yaw) > L.maxAbsYaw) {
        return reject('INVALID_INPUT', `pos3d must be finite with |x|,|y|,|z| <= ${L.maxAbsCoord}`);
      }
    }
    p.gridX = gridX;
    p.gridY = gridY;
    p.facing = facing;
    if (pos3d !== undefined) p.pos3d = { x: pos3d.x, y: pos3d.y, z: pos3d.z, yaw: pos3d.yaw };
    return { ok: true, value: { ...p, ...(p.pos3d ? { pos3d: { ...p.pos3d } } : {}) } };
  }

  /** Velvet Bar order: charges the lobby wallet, awards XP/mission progress, broadcasts to the floor. */
  async orderBarDrink(
    playerId: string,
    payload: OrderBarDrinkPayload
  ): Promise<TableResult<BarDrinkServedEvent>> {
    const rt = this.lobbies.get(payload.roomCode);
    const me = rt?.players.get(playerId);
    if (!rt || !me) return reject('ROOM_NOT_FOUND', 'Not on this lobby floor');
    const progression = this.progression;
    if (!progression) return reject('INVALID_STATE', 'The Velvet Bar is closed (progression disabled)');
    const r = await progression.orderDrink({
      playerId,
      displayName: me.displayName,
      walletScope: LobbyManager.walletScopeFor(rt.record),
      roomTier: rt.roomTier,
      drinkId: payload.drinkId,
    });
    if (r.ok) {
      // The drink now sits in the player's hand / on their felt rail.
      this.deps.tableManager.setActiveDrink(playerId, r.value.drinkId);
      this.deps.broadcaster.toLobby(payload.roomCode, 'bar_drink_served', r.value);
    }
    return r;
  }

  /** Raises a glass to the room (or a table): `glass_toasted` with the drink in hand, if any. */
  toastGlass(playerId: string, payload: ToastGlassPayload): TableResult<GlassToastedEvent> {
    const rt = this.lobbies.get(payload.roomCode);
    const me = rt?.players.get(playerId);
    if (!rt || !me) return reject('ROOM_NOT_FOUND', 'Not on this lobby floor');
    if (payload.tableId !== undefined && this.deps.tableManager.roomOfTable(payload.tableId) !== payload.roomCode) {
      return reject('TABLE_NOT_FOUND', `Table ${payload.tableId} not found in this lobby`);
    }
    const drinkId = this.deps.tableManager.activeDrinkOf(playerId);
    const event: GlassToastedEvent = {
      playerId,
      displayName: me.displayName,
      ...(drinkId ? { drinkName: BAR_DRINK_MENU[drinkId].name } : {}),
      ...(payload.tableId ? { tableId: payload.tableId } : {}),
      ts: this.deps.scheduler.now(),
    };
    this.deps.broadcaster.toLobby(payload.roomCode, 'glass_toasted', event);
    return { ok: true, value: event };
  }

  /**
   * Equips / unequips a cosmetic (ownership validated by ProgressionService), refreshes
   * every seat the player holds and tells the floor via `cosmetics_equipped`.
   */
  async equipCosmetic(playerId: string, payload: EquipCosmeticPayload): Promise<TableResult<CosmeticsEquippedEvent>> {
    const roomCode = this.playerRoom.get(playerId);
    if (!roomCode || !this.lobbies.get(roomCode)?.players.has(playerId)) {
      return reject('UNAUTHENTICATED', 'Join a lobby before changing your look');
    }
    const progression = this.progression;
    if (!progression) return reject('INVALID_STATE', 'The wardrobe is closed (progression disabled)');
    const r = await progression.equipCosmetic(playerId, payload.slot, payload.itemId);
    if (!r.ok) return r;
    const event: CosmeticsEquippedEvent = { playerId, equippedCosmetics: r.value };
    this.deps.tableManager.refreshPlayerSeats(playerId);
    this.deps.broadcaster.toLobby(roomCode, 'cosmetics_equipped', event);
    return { ok: true, value: event };
  }

  // ---------- presence ----------
  handleDisconnect(playerId: string): string | undefined {
    const roomCode = this.playerRoom.get(playerId);
    if (roomCode) this.lobbies.get(roomCode)?.disconnected.add(playerId);
    return roomCode;
  }

  isDisconnected(playerId: string): boolean {
    const roomCode = this.playerRoom.get(playerId);
    return roomCode ? (this.lobbies.get(roomCode)?.disconnected.has(playerId) ?? false) : false;
  }

  /** Grace expired: drop the player from the floor (seats are handled by TableManager). */
  async onGraceExpired(playerId: string): Promise<string | undefined> {
    const roomCode = this.playerRoom.get(playerId);
    if (!roomCode) return undefined;
    const rt = this.lobbies.get(roomCode);
    if (!rt || !rt.disconnected.has(playerId)) return undefined;
    // Keep the floor entry while the server is still playing out a held seat.
    if (this.deps.tableManager.seatsOf(playerId).some((s) => s.roomCode === roomCode)) return undefined;
    rt.players.delete(playerId);
    rt.disconnected.delete(playerId);
    this.playerRoom.delete(playerId);
    if (rt.players.size === 0) this.armIdleTimer(rt);
    return roomCode;
  }

  /**
   * Removes floor players whose grace already expired once the seat the server was
   * playing out for them has been vacated. Returns true if anyone was removed.
   */
  sweepDeparted(roomCode: string): boolean {
    const rt = this.lobbies.get(roomCode);
    if (!rt) return false;
    let changed = false;
    for (const id of [...rt.disconnected]) {
      if (this.deps.tableManager.hasPendingDisconnect(id)) continue;
      if (this.deps.tableManager.seatsOf(id).some((s) => s.roomCode === roomCode)) continue;
      rt.players.delete(id);
      rt.disconnected.delete(id);
      if (this.playerRoom.get(id) === roomCode) this.playerRoom.delete(id);
      changed = true;
    }
    if (changed && rt.players.size === 0) this.armIdleTimer(rt);
    return changed;
  }

  // ---------- private lobby teardown ----------
  private armIdleTimer(rt: LobbyRuntime): void {
    if (rt.record.lobbyType !== 'private' || rt.idleTimer !== null) return;
    rt.idleTimer = this.deps.scheduler.setTimeout(() => {
      rt.idleTimer = null;
      if (rt.players.size === 0) void this.destroyLobby(rt.record.roomCode);
    }, this.options.privateLobbyIdleTtlMs);
  }

  private disarmIdleTimer(rt: LobbyRuntime): void {
    this.deps.scheduler.clearTimeout(rt.idleTimer);
    rt.idleTimer = null;
  }

  async destroyLobby(roomCode: string): Promise<void> {
    const rt = this.lobbies.get(roomCode);
    if (!rt) return;
    this.disarmIdleTimer(rt);
    this.lobbies.delete(roomCode);
    for (const id of rt.players.keys()) if (this.playerRoom.get(id) === roomCode) this.playerRoom.delete(id);
    await this.deps.tableManager.removeTablesForRoom(roomCode);
    await this.deps.store.deleteLobby(roomCode);
    if (rt.record.lobbyType === 'private') await this.deps.store.deleteWalletScope(roomCode);
  }

  // ---------- views ----------
  async buildLobbyState(
    roomCode: string,
    playerId: string,
    shared?: { players: FloorPlayer[]; tables: TableSummary[] }
  ): Promise<LobbyStateEvent | null> {
    const rt = this.lobbies.get(roomCode);
    if (!rt) return null;
    const store = this.deps.store;
    const [balance, profile] = await Promise.all([
      store.getBalance(LobbyManager.walletScopeFor(rt.record), playerId),
      store.getPlayer(playerId),
    ]);
    const today = utcDayKey(this.deps.scheduler.now());
    const freeSpins = !profile
      ? DAILY_FREE_SPINS_COUNT
      : profile.lastFreeSpinResetDayUtc === today
        ? profile.freeSpinsRemaining
        : DAILY_FREE_SPINS_COUNT;
    const sessionToken = this.deps.tokenFor?.(playerId);
    const progress = this.progression ? await this.progression.view(playerId) : null;
    return {
      roomCode,
      lobbyName: rt.record.lobbyName,
      lobbyType: rt.record.lobbyType,
      roomTier: rt.roomTier,
      isHost: rt.record.hostPlayerId === playerId,
      hostPlayerId: rt.record.hostPlayerId,
      players: shared?.players ?? this.floorPlayers(roomCode),
      tables: shared?.tables ?? this.deps.tableManager.tableSummaries(roomCode),
      yourPlayerId: playerId,
      ...(sessionToken ? { sessionToken } : {}),
      yourChips: balance ?? 0,
      ...(progress
        ? {
            yourXp: progress.xp,
            yourXpLevel: progress.xpLevel,
            xpToNextLevel: progress.xpToNextLevel,
            unlockedRooms: progress.unlockedRooms,
            unlockedCosmetics: progress.unlockedCosmetics,
            equippedCosmetics: progress.equippedCosmetics,
            missions: progress.missions,
          }
        : {}),
      freeSpinsRemaining: freeSpins,
    };
  }

  /** Sends every member of a lobby their personalised `lobby_state`. */
  async broadcastLobbyState(roomCode: string): Promise<void> {
    const ids = this.memberIds(roomCode);
    if (ids.length === 0) return;
    // Floor roster + table summaries are identical for every member: build them once.
    const shared = { players: this.floorPlayers(roomCode), tables: this.deps.tableManager.tableSummaries(roomCode) };
    const states = await Promise.all(ids.map((id) => this.buildLobbyState(roomCode, id, shared)));
    states.forEach((s, i) => {
      if (s) this.deps.broadcaster.toPlayer(ids[i], 'lobby_state', s);
    });
  }

  listPublicLobbies(): PublicLobbySummary[] {
    const order = (t: RoomTierId) => ROOM_TIER_BY_ID[t].sortOrder;
    return [...this.lobbies.values()]
      .filter((l) => l.record.lobbyType === 'public')
      .sort((a, b) => order(a.roomTier) - order(b.roomTier) || a.shardIndex - b.shardIndex)
      .map((l) => ({
        roomCode: l.record.roomCode,
        lobbyName: l.record.lobbyName,
        lobbyType: l.record.lobbyType,
        roomTier: l.roomTier,
        playerCount: l.players.size,
        capacity: this.options.publicShardCapacity,
        tables: this.deps.tableManager.tableSummaries(l.record.roomCode),
      }));
  }

  lookupPrivateLobby(roomCode: string): PrivateLobbyLookup | null {
    const rt = this.lobbies.get(roomCode.trim().toUpperCase());
    if (!rt || rt.record.lobbyType !== 'private') return null;
    return {
      roomCode: rt.record.roomCode,
      lobbyName: rt.record.lobbyName,
      lobbyType: 'private',
      hasPassword: rt.record.passwordHash !== null,
      playerCount: rt.players.size,
      startingStack: rt.record.startingStack,
      turnTimerSec: rt.record.turnTimerSec,
      allowedGames: [...rt.record.allowedGames],
      ...(rt.record.teenPattiVariant ? { teenPattiVariant: rt.record.teenPattiVariant } : {}),
    };
  }

  privateLobbyCount(): number {
    return [...this.lobbies.values()].filter((l) => l.record.lobbyType === 'private').length;
  }

  dispose(): void {
    for (const rt of this.lobbies.values()) this.disarmIdleTimer(rt);
  }
}
