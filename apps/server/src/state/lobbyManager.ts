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
  BarDrinkId,
  BarDrinkServedEvent,
  BarRoundServedEvent,
  DrinkSippedEvent,
  HeldDrinkState,
  LoungeOccupancyEvent,
  OrderBarRoundPayload,
  StageApplaudedEvent,
  StageShowStateEvent,
  StageTippedEvent,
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
import { ShowManager, type StagePhaseDurations } from './showManager';
import type { Broadcaster, Scheduler, TimerHandle } from './runtime';
import {
  GLOBAL_WALLET_SCOPE,
  InsufficientChipsError,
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
  /** Jazz Stage phase lengths (tests shorten them). */
  stagePhaseMs?: Partial<StagePhaseDurations>;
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

/** Lounge / bar / show seating spots players can occupy on every floor. */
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

/** A floor round (no tableId / recipients) serves guests within this many grid cells of the buyer. */
export const BAR_ROUND_RADIUS = 3;
export const BAR_ROUND_MAX_GUESTS = 12;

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
  /** spotId -> occupant */
  lounge: Map<string, { playerId: string; displayName: string; since: number }>;
}

export interface LobbyContext {
  roomCode: string;
  walletScope: string;
  roomTier: RoomTierId;
  lobbyType: LobbyType;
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
  /** Floor roster changed outside a request (e.g. a drink expired): refresh lobby_state. */
  onFloorChanged?: (roomCode: string) => void;
}

export class LobbyManager {
  private readonly lobbies = new Map<string, LobbyRuntime>();
  private readonly playerRoom = new Map<string, string>();
  /** Drink each player is holding (sips left, auto-finishes at `expiresAt`). */
  private readonly heldDrinks = new Map<string, HeldDrinkState & { timer: TimerHandle | null }>();
  public readonly options: LobbyManagerOptions;
  public readonly show: ShowManager;

  constructor(private readonly deps: LobbyManagerDeps) {
    this.options = { ...DEFAULT_LOBBY_OPTIONS, ...(deps.options ?? {}) };
    this.show = new ShowManager({
      scheduler: deps.scheduler,
      broadcaster: deps.broadcaster,
      ...(this.options.stagePhaseMs ? { phaseDurations: this.options.stagePhaseMs } : {}),
    });
  }

  /** Wallet scope / tier / lobby type for a room (undefined if unknown). */
  contextOf(roomCode: string): LobbyContext | undefined {
    const rt = this.lobbies.get(roomCode);
    if (!rt) return undefined;
    return {
      roomCode,
      walletScope: LobbyManager.walletScopeFor(rt.record),
      roomTier: rt.roomTier,
      lobbyType: rt.record.lobbyType,
    };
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
    const { equippedCosmetics: _stale, loungeSpotId: _spot, heldDrinkId: _held, ...rest } = p;
    const spot = this.loungeSpotOf(roomCode, p.playerId);
    const held = this.heldDrinkOf(p.playerId);
    return {
      ...rest,
      ...(equippedCosmetics ? { equippedCosmetics } : {}),
      seatedTableId: seat?.tableId ?? null,
      seatIndex: seat?.seatIndex ?? null,
      loungeSpotId: spot ?? null,
      heldDrinkId: held?.drinkId ?? null,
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
      lounge: new Map(),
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
    // Durable VIP pass / daily wheel / streak / XP boost survive restarts and Redis flushes.
    const merged = this.progression ? await this.progression.mergePersistedAccountState(profile) : profile;
    await this.deps.store.savePlayer(merged);
    return merged;
  }

  async leaveLobby(playerId: string, roomCode: string): Promise<boolean> {
    const rt = this.lobbies.get(roomCode);
    if (!rt || !rt.players.has(playerId)) return false;
    await this.deps.tableManager.leaveRoom(playerId, roomCode);
    this.vacateLounge(rt, playerId);
    this.finishDrink(playerId);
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
      lobbyType: rt.record.lobbyType,
      drinkId: payload.drinkId,
    });
    if (r.ok) {
      // The drink now sits in the player's hand / on their felt rail.
      this.serveDrink(playerId, r.value.drinkId);
      this.deps.broadcaster.toLobby(payload.roomCode, 'bar_drink_served', r.value);
    }
    return r;
  }

  // ---------- bar ritual: held drinks, sips, rounds ----------

  /** The drink a player is currently holding (undefined once finished / expired). */
  heldDrinkOf(playerId: string): HeldDrinkState | undefined {
    const held = this.heldDrinks.get(playerId);
    if (!held || held.expiresAt <= this.deps.scheduler.now() || held.sipsLeft <= 0) return undefined;
    return { drinkId: held.drinkId, sipsLeft: held.sipsLeft, expiresAt: held.expiresAt };
  }

  private serveDrink(playerId: string, drinkId: BarDrinkId): void {
    const drink = BAR_DRINK_MENU[drinkId];
    const prev = this.heldDrinks.get(playerId);
    if (prev) this.deps.scheduler.clearTimeout(prev.timer);
    const expiresAt = this.deps.scheduler.now() + drink.durationMs;
    const entry: HeldDrinkState & { timer: TimerHandle | null } = { drinkId, sipsLeft: drink.sips, expiresAt, timer: null };
    entry.timer = this.deps.scheduler.setTimeout(() => {
      if (this.heldDrinks.get(playerId) !== entry) return;
      entry.timer = null;
      this.finishDrink(playerId);
      const room = this.playerRoom.get(playerId);
      if (room) this.deps.onFloorChanged?.(room);
    }, drink.durationMs);
    this.heldDrinks.set(playerId, entry);
    this.deps.tableManager.setActiveDrink(playerId, drinkId);
  }

  private finishDrink(playerId: string): void {
    const held = this.heldDrinks.get(playerId);
    if (!held) return;
    this.deps.scheduler.clearTimeout(held.timer);
    this.heldDrinks.delete(playerId);
    this.deps.tableManager.setActiveDrink(playerId, null);
  }

  /** `sip_drink`: one sip of the held drink; the last sip finishes it. */
  sipDrink(playerId: string, roomCode: string): TableResult<DrinkSippedEvent> {
    const me = this.lobbies.get(roomCode)?.players.get(playerId);
    if (!me) return reject('ROOM_NOT_FOUND', 'Not on this lobby floor');
    const held = this.heldDrinkOf(playerId);
    const entry = this.heldDrinks.get(playerId);
    if (!held || !entry) {
      if (entry) this.finishDrink(playerId);
      return reject('INVALID_STATE', 'Your glass is empty: order something at the Velvet Bar');
    }
    entry.sipsLeft -= 1;
    const finished = entry.sipsLeft <= 0;
    if (finished) this.finishDrink(playerId);
    const event: DrinkSippedEvent = {
      playerId,
      displayName: me.displayName,
      drinkId: held.drinkId,
      sipsLeft: Math.max(0, entry.sipsLeft),
      finished,
      ts: this.deps.scheduler.now(),
    };
    this.deps.broadcaster.toLobby(roomCode, 'drink_sipped', event);
    return { ok: true, value: event };
  }

  /**
   * `order_bar_round`: the buyer is debited ONCE for every guest served (explicit
   * recipients, everyone at `tableId`, or everyone near the buyer on the floor) and
   * every guest — buyer included — gets the drink in hand.
   */
  async orderBarRound(playerId: string, payload: OrderBarRoundPayload): Promise<TableResult<BarRoundServedEvent>> {
    const rt = this.lobbies.get(payload.roomCode);
    const me = rt?.players.get(playerId);
    if (!rt || !me) return reject('ROOM_NOT_FOUND', 'Not on this lobby floor');
    const progression = this.progression;
    if (!progression) return reject('INVALID_STATE', 'The Velvet Bar is closed (progression disabled)');
    let guests: string[];
    if (payload.recipientPlayerIds && payload.recipientPlayerIds.length > 0) {
      const unknown = payload.recipientPlayerIds.filter((id) => !rt.players.has(id));
      if (unknown.length > 0) return reject('INVALID_INPUT', `Not on this floor: ${unknown.join(', ')}`);
      guests = payload.recipientPlayerIds;
    } else if (payload.tableId) {
      if (this.deps.tableManager.roomOfTable(payload.tableId) !== payload.roomCode) {
        return reject('TABLE_NOT_FOUND', `Table ${payload.tableId} not found in this lobby`);
      }
      guests = (this.deps.tableManager.tableAudience(payload.tableId) ?? []).filter((id) => rt.players.has(id));
    } else {
      guests = [...rt.players.values()]
        .filter((p) => Math.max(Math.abs(p.gridX - me.gridX), Math.abs(p.gridY - me.gridY)) <= BAR_ROUND_RADIUS)
        .sort(
          (a, b) =>
            Math.max(Math.abs(a.gridX - me.gridX), Math.abs(a.gridY - me.gridY)) -
            Math.max(Math.abs(b.gridX - me.gridX), Math.abs(b.gridY - me.gridY))
        )
        .map((p) => p.playerId);
    }
    const recipients = [playerId, ...guests.filter((id) => id !== playerId)].slice(0, BAR_ROUND_MAX_GUESTS);
    const r = await progression.orderDrink({
      playerId,
      displayName: me.displayName,
      walletScope: LobbyManager.walletScopeFor(rt.record),
      roomTier: rt.roomTier,
      lobbyType: rt.record.lobbyType,
      drinkId: payload.drinkId,
      servings: recipients.length,
    });
    if (!r.ok) return r;
    // Guests may have left while the order was poured.
    const served = recipients.filter((id) => rt.players.has(id));
    for (const id of served) this.serveDrink(id, payload.drinkId);
    const event: BarRoundServedEvent = {
      buyerPlayerId: playerId,
      buyerDisplayName: me.displayName,
      drinkId: payload.drinkId,
      drinkName: r.value.drinkName,
      recipientPlayerIds: served,
      totalCost: r.value.cost,
      newBalance: r.value.newBalance,
      toastLine: BAR_DRINK_MENU[payload.drinkId].toastLine,
      ...(payload.tableId ? { tableId: payload.tableId } : {}),
      ts: this.deps.scheduler.now(),
    };
    this.deps.broadcaster.toLobby(payload.roomCode, 'bar_round_served', event);
    return { ok: true, value: event };
  }

  // ---------- lounge seating ----------

  private loungeSpotOf(roomCode: string, playerId: string): string | undefined {
    const rt = this.lobbies.get(roomCode);
    if (!rt) return undefined;
    for (const [spotId, o] of rt.lounge) if (o.playerId === playerId) return spotId;
    return undefined;
  }

  loungeOccupancy(roomCode: string): LoungeOccupancyEvent {
    const rt = this.lobbies.get(roomCode);
    return {
      roomCode,
      spots: LOUNGE_SPOT_IDS.map((spotId) => {
        const o = rt?.lounge.get(spotId);
        return o ? { spotId, playerId: o.playerId, displayName: o.displayName, since: o.since } : { spotId, playerId: null };
      }),
    };
  }

  private broadcastLounge(roomCode: string): void {
    this.deps.broadcaster.toLobby(roomCode, 'lounge_occupancy', this.loungeOccupancy(roomCode));
  }

  /** Frees the player's lounge spot in `rt` (no broadcast). Returns true if they held one. */
  private vacateLounge(rt: LobbyRuntime, playerId: string): boolean {
    for (const [spotId, o] of rt.lounge) {
      if (o.playerId === playerId) {
        rt.lounge.delete(spotId);
        return true;
      }
    }
    return false;
  }

  sitLounge(playerId: string, roomCode: string, spotId: string): TableResult<LoungeOccupancyEvent> {
    const rt = this.lobbies.get(roomCode);
    const me = rt?.players.get(playerId);
    if (!rt || !me) return reject('ROOM_NOT_FOUND', 'Not on this lobby floor');
    if (!LOUNGE_SPOT_IDS.includes(spotId)) return reject('INVALID_INPUT', `Unknown lounge spot ${spotId}`);
    const occupant = rt.lounge.get(spotId);
    if (occupant && occupant.playerId !== playerId) return reject('SEAT_OCCUPIED', 'Someone is already sitting there');
    if (occupant?.playerId === playerId) return { ok: true, value: this.loungeOccupancy(roomCode) };
    if (this.deps.tableManager.seatsOf(playerId).some((s) => s.roomCode === roomCode)) {
      return reject('ALREADY_SEATED', 'Leave your table seat before taking a lounge seat');
    }
    this.vacateLounge(rt, playerId);
    rt.lounge.set(spotId, { playerId, displayName: me.displayName, since: this.deps.scheduler.now() });
    this.broadcastLounge(roomCode);
    return { ok: true, value: this.loungeOccupancy(roomCode) };
  }

  leaveLounge(playerId: string, roomCode: string): TableResult<LoungeOccupancyEvent> {
    const rt = this.lobbies.get(roomCode);
    if (!rt || !rt.players.has(playerId)) return reject('ROOM_NOT_FOUND', 'Not on this lobby floor');
    if (!this.vacateLounge(rt, playerId)) return reject('INVALID_STATE', 'You are not sitting in the lounge');
    this.broadcastLounge(roomCode);
    return { ok: true, value: this.loungeOccupancy(roomCode) };
  }

  /** Clears the player's lounge spot wherever they are (sat at a table, disconnected, left). */
  clearLounge(playerId: string): string | undefined {
    const roomCode = this.playerRoom.get(playerId);
    const rt = roomCode ? this.lobbies.get(roomCode) : undefined;
    if (!rt || !roomCode || !this.vacateLounge(rt, playerId)) return undefined;
    this.broadcastLounge(roomCode);
    return roomCode;
  }

  // ---------- live Jazz Stage ----------

  stageState(roomCode: string): StageShowStateEvent | undefined {
    return this.lobbies.has(roomCode) ? this.show.state(roomCode) : undefined;
  }

  stageApplaud(playerId: string, roomCode: string): TableResult<StageApplaudedEvent> {
    const me = this.lobbies.get(roomCode)?.players.get(playerId);
    if (!me) return reject('ROOM_NOT_FOUND', 'Not on this lobby floor');
    const state = this.show.applaud(roomCode);
    const event: StageApplaudedEvent = {
      playerId,
      displayName: me.displayName,
      applauseCount: state.applauseCount,
      ts: this.deps.scheduler.now(),
    };
    this.deps.broadcaster.toLobby(roomCode, 'stage_applauded', event);
    this.deps.broadcaster.toLobby(roomCode, 'stage_show_state', state);
    return { ok: true, value: event };
  }

  /** Tips the act: debits the lobby wallet, updates the tally / top tipper, awards fan XP. */
  async stageTip(playerId: string, roomCode: string, amount: number): Promise<TableResult<StageTippedEvent>> {
    const rt = this.lobbies.get(roomCode);
    const me = rt?.players.get(playerId);
    if (!rt || !me) return reject('ROOM_NOT_FOUND', 'Not on this lobby floor');
    if (!Number.isSafeInteger(amount) || amount < 1) return reject('INVALID_INPUT', 'Tip must be a positive integer');
    if (this.show.isIntermission(roomCode)) return reject('INVALID_STATE', 'The band is on a break; the tip jar opens with the next act');
    const scope = LobbyManager.walletScopeFor(rt.record);
    const debit = await this.deps.tableManager.runWallet(scope, playerId, async (): Promise<TableResult<number>> => {
      try {
        return { ok: true, value: await this.deps.store.adjustBalance(scope, playerId, -amount) };
      } catch (err) {
        if (err instanceof InsufficientChipsError) {
          return reject('INSUFFICIENT_CHIPS', `Wallet balance ${err.balance} is below the ${amount} chip tip`);
        }
        throw err;
      }
    });
    if (!debit.ok) return debit;
    const state = this.show.tip(roomCode, me.displayName, amount);
    const event: StageTippedEvent = {
      playerId,
      displayName: me.displayName,
      amount,
      totalTips: state.totalTips,
      topTipperName: state.topTipperName,
      newBalance: debit.value,
      ts: this.deps.scheduler.now(),
    };
    this.deps.broadcaster.toLobby(roomCode, 'stage_tipped', event);
    this.deps.broadcaster.toLobby(roomCode, 'stage_show_state', state);
    if (this.progression) {
      await this.progression.onStageTip(playerId, { roomTier: rt.roomTier, lobbyType: rt.record.lobbyType, amount });
    }
    return { ok: true, value: event };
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
    this.clearLounge(playerId);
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
    if (this.vacateLounge(rt, playerId)) this.broadcastLounge(roomCode);
    this.finishDrink(playerId);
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
      if (this.vacateLounge(rt, id)) this.broadcastLounge(roomCode);
      this.finishDrink(id);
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
    this.show.removeRoom(roomCode);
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
            // The player's true public wallet, even while playing a private room's stack.
            walletChips: progress.bankroll,
            yourCash: progress.cashBalance,
            ...(progress.accountHandle ? { accountHandle: progress.accountHandle } : {}),
          }
        : {}),
      freeSpinsRemaining: freeSpins,
      ...(profile?.vipPassTier ? { vipPassTier: profile.vipPassTier } : {}),
      ...(profile?.dailyStreak !== undefined ? { dailyStreak: profile.dailyStreak } : {}),
      ...(profile?.lastWheelSpinAt !== undefined ? { lastWheelSpinAt: profile.lastWheelSpinAt } : {}),
      ...(profile?.xpBoost && profile.xpBoost.expiresAt > this.deps.scheduler.now()
        ? { xpBoostUntil: profile.xpBoost.expiresAt, xpBoostMultiplier: profile.xpBoost.multiplier }
        : {}),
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
    for (const held of this.heldDrinks.values()) this.deps.scheduler.clearTimeout(held.timer);
    this.heldDrinks.clear();
    this.show.dispose();
  }
}
