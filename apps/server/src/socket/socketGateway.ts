import crypto from 'node:crypto';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import type {
  ActionAckEvent,
  ActionRejectedEvent,
  ChatMessageEvent,
  ClientToServerEvents,
  JoinLobbyPayload,
  RejectionCode,
  ServerToClientEvents,
} from '@velvet-noir/shared-events';
import { hashSessionToken, type EconomyRepository } from '@velvet-noir/db';
import type { AccountService } from '../state/accountService';
import type { LobbyManager } from '../state/lobbyManager';
import type { HiLoService } from '../state/hiLoService';
import type { MiniGameService } from '../state/miniGames';
import type { Broadcaster, ServerEventName, ServerEventPayload } from '../state/runtime';
import { MAX_MODERATION_REPORTS, type ModerationReportRecord, type StateStore } from '../state/stateStore';
import { reject, type TableResult } from '../state/tables/baseTable';
import type { TableManager } from '../state/tableManager';
import * as v from './validation';

export interface SocketData {
  playerId?: string;
  displayName?: string;
  avatarPreset?: string;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
type InterServerEvents = {};
export type VelvetNoirIO = SocketIOServer<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
export type VelvetNoirSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

type AckFn = (res: ActionAckEvent | ActionRejectedEvent) => void;
type LooseEmitter = { emit(event: string, payload: unknown): boolean };
type LooseSocket = { on(event: string, fn: (...args: unknown[]) => void): void };

export const playerRoom = (playerId: string) => `player:${playerId}`;
export const lobbyRoom = (roomCode: string) => `lobby:${roomCode}`;

/** Broadcaster backed by Socket.io rooms: every socket of a player joins `player:<id>`. */
export class SocketIOBroadcaster implements Broadcaster {
  constructor(private readonly io: VelvetNoirIO) {}

  toPlayer<E extends ServerEventName>(playerId: string, event: E, payload: ServerEventPayload<E>): void {
    (this.io.to(playerRoom(playerId)) as unknown as LooseEmitter).emit(event, payload);
  }

  toLobby<E extends ServerEventName>(roomCode: string, event: E, payload: ServerEventPayload<E>): void {
    (this.io.to(lobbyRoom(roomCode)) as unknown as LooseEmitter).emit(event, payload);
  }
}

/** Economy-sensitive actions that are rate limited per player. */
export type RateLimitedAction =
  | 'slot_spin'
  | 'tip_dealer'
  | 'order_bar_drink'
  | 'order_bar_round'
  | 'sip_drink'
  | 'stage_applaud'
  | 'stage_tip'
  | 'baccarat_play'
  | 'dice_play'
  | 'hilo_play'
  | 'daily_wheel_spin'
  | 'shop_buy_cosmetic'
  | 'vip_upgrade'
  | 'claim_mission'
  | 'table_rebuy'
  | 'sit_lounge'
  | 'report_chat_message';

/** Minimum gap (ms) between two of the same action from one player. */
export const DEFAULT_ACTION_COOLDOWNS_MS: Readonly<Record<RateLimitedAction, number>> = {
  slot_spin: 350,
  tip_dealer: 1_000,
  order_bar_drink: 1_500,
  order_bar_round: 5_000,
  sip_drink: 750,
  stage_applaud: 1_500,
  stage_tip: 1_000,
  baccarat_play: 800,
  dice_play: 800,
  hilo_play: 250,
  daily_wheel_spin: 1_000,
  shop_buy_cosmetic: 500,
  vip_upgrade: 1_000,
  claim_mission: 300,
  table_rebuy: 500,
  sit_lounge: 300,
  report_chat_message: 1_500,
};

export interface SocketGatewayDeps {
  io: VelvetNoirIO;
  lobbyManager: LobbyManager;
  tableManager: TableManager;
  broadcaster: Broadcaster;
  /** Baccarat / Noir Dice (optional: tests may run without it). */
  miniGames?: MiniGameService;
  hiLo?: HiLoService;
  /** Per-action cooldown overrides (0 disables a limit). */
  actionCooldownsMs?: Partial<Record<RateLimitedAction, number>>;
  emoteCooldownMs?: number;
  /** Minimum gap between two chat lines from the same player. */
  chatCooldownMs?: number;
  /** Minimum gap between two glass toasts from the same player. */
  toastCooldownMs?: number;
  logger?: Pick<Console, 'warn' | 'error'>;
  /**
   * Durable session binding: the hash of each player's session token lives in the
   * economy repository, so a restart never lets a caller claim someone else's playerId.
   */
  economy?: EconomyRepository;
  /** Account link / recovery and store checkout over the socket (REST mirrors it). */
  account?: AccountService;
  /** Durable state store (persists moderation reports when configured). */
  store?: StateStore;
  /** Chat spam guard: identical-line window and burst limit. */
  chatRepeatWindowMs?: number;
  chatBurst?: { max: number; windowMs: number };
  /** Whether to honour `x-forwarded-for` on socket handshakes for rate limits. */
  trustProxy?: boolean | number;
  /** Max new account creations per IP per windowMs (default 25 / 60s). */
  newAccountLimit?: { maxAttempts: number; windowMs: number };
}

/** Reportable chat lines kept per room, and rooms kept (least recently active dropped first). */
export const RECENT_CHAT_PER_ROOM = 200;
export const RECENT_CHAT_ROOMS = 500;

interface RecentChatRecord {
  id: string;
  roomCode: string;
  playerId: string;
  message: string;
  ts: number;
  /** Players who already reported this line. */
  reporters: Set<string>;
}

/** Wire code for a session token that does not match the account (not yet in shared RejectionCode). */
export const INVALID_SESSION = 'INVALID_SESSION' as RejectionCode;
const invalidSession = () => reject(INVALID_SESSION, 'Session token does not match this account');

const MIN_CLIENT_TOKEN_LENGTH = 16;
const MAX_CLIENT_TOKEN_LENGTH = 256;

function tokensEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/**
 * Typed Socket.io gateway: validates every inbound event, routes it to the
 * authoritative lobby / table managers, and replies with `action_ack` /
 * `action_rejected` (through the Socket.io ack callback when one is supplied).
 */
export class SocketGateway {
  private seq = 0;
  private readonly presence = new Map<string, Set<string>>();
  private readonly playerTokens = new Map<string, string>();
  private readonly lastEmoteAt = new Map<string, number>();
  private readonly lastChatAt = new Map<string, number>();
  private readonly lastToastAt = new Map<string, number>();
  private readonly lastActionAt = new Map<RateLimitedAction, Map<string, number>>();
  /**
   * Players whose live token was minted by the server and never reached a client (their
   * join failed, e.g. wrong lobby password). Nobody can hold such a token, so the next
   * token-less join may claim it instead of being locked out.
   */
  private readonly undeliveredTokens = new Set<string>();
  private readonly chatHistory = new Map<string, { fingerprint: string; at: number; recent: number[] }>();
  private readonly newAccountHits = new Map<string, number[]>();
  /**
   * Reportable chat lines, bucketed per room so one busy room can never evict another
   * room's history. Each record remembers who already reported it.
   */
  private readonly recentChatByRoom = new Map<string, Map<string, RecentChatRecord>>();
  public readonly moderationReports: ModerationReportRecord[] = [];
  private chatSeq = 0;
  private reportSeq = 0;
  private readonly pendingLobbyBroadcasts = new Set<string>();
  private broadcastScheduled = false;
  private lobbyFlush: Promise<void> = Promise.resolve();

  constructor(private readonly deps: SocketGatewayDeps) {}

  /** Remembers a chat line for reporting (bounded per room and in the number of rooms). */
  private rememberChat(rec: RecentChatRecord): void {
    let room = this.recentChatByRoom.get(rec.roomCode);
    if (room) {
      // Re-insert so the Map's order tracks recently active rooms.
      this.recentChatByRoom.delete(rec.roomCode);
    } else {
      room = new Map();
    }
    this.recentChatByRoom.set(rec.roomCode, room);
    room.set(rec.id, rec);
    while (room.size > RECENT_CHAT_PER_ROOM) room.delete(room.keys().next().value!);
    while (this.recentChatByRoom.size > RECENT_CHAT_ROOMS) {
      this.recentChatByRoom.delete(this.recentChatByRoom.keys().next().value!);
    }
  }

  private clientIpOf(socket: VelvetNoirSocket): string {
    if (this.deps.trustProxy) {
      const fwd = socket.handshake.headers?.['x-forwarded-for'];
      const raw = Array.isArray(fwd) ? fwd[0] : fwd;
      if (typeof raw === 'string') {
        const hops = raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const count = typeof this.deps.trustProxy === 'number' ? Math.max(1, Math.floor(this.deps.trustProxy)) : 1;
        const resolved = hops.length > 0 ? hops[Math.max(0, hops.length - count)] : undefined;
        if (resolved) return resolved;
      }
    }
    return socket.handshake.address || 'unknown';
  }

  private allowNewAccountForIp(ip: string): boolean {
    const cfg = this.deps.newAccountLimit ?? { maxAttempts: 25, windowMs: 60_000 };
    if (cfg.maxAttempts <= 0) return true;
    const now = Date.now();
    const recent = (this.newAccountHits.get(ip) ?? []).filter((t) => now - t < cfg.windowMs);
    if (recent.length >= cfg.maxAttempts) return false;
    this.newAccountHits.set(ip, [...recent, now]);
    if (this.newAccountHits.size > 10_000) {
      for (const [k, v] of this.newAccountHits) if (v.every((t) => now - t >= cfg.windowMs)) this.newAccountHits.delete(k);
    }
    return true;
  }

  tokenFor(playerId: string): string | undefined {
    return this.playerTokens.get(playerId);
  }

  /**
   * HTTP auth helper: 'ok' when `provided` matches the player's session token — the live
   * one, or (after a restart) the hash persisted in the economy repository — 'missing'
   * when none was supplied / the player is unknown, 'mismatch' otherwise.
   */
  async verifySessionToken(playerId: string, provided: string | undefined): Promise<'ok' | 'missing' | 'mismatch'> {
    if (!provided) return 'missing';
    const live = this.playerTokens.get(playerId);
    if (live) return tokensEqual(live, provided) ? 'ok' : 'mismatch';
    const economy = this.deps.economy;
    if (!economy || provided.length < MIN_CLIENT_TOKEN_LENGTH || provided.length > MAX_CLIENT_TOKEN_LENGTH) {
      return economy && (await economy.getUser(playerId)) ? 'mismatch' : 'missing';
    }
    if (!(await economy.getUser(playerId))) return 'missing';
    if (!(await economy.verifyOrRegisterSessionToken(playerId, hashSessionToken(provided)))) return 'mismatch';
    this.playerTokens.set(playerId, provided);
    return 'ok';
  }

  /** Account deletion: forgets the token and chat trail and signs every device out. */
  forgetAccount(playerId: string): void {
    this.playerTokens.delete(playerId);
    this.undeliveredTokens.delete(playerId);
    this.chatHistory.delete(playerId);
    for (const room of this.recentChatByRoom.values()) {
      for (const [id, line] of room) if (line.playerId === playerId) room.delete(id);
    }
    this.deps.io.in(playerRoom(playerId)).disconnectSockets(true);
  }

  /**
   * Account recovery rotated the player's token: adopt it and sign out every socket
   * still bound to the old one.
   */
  rotateSessionToken(playerId: string, sessionToken: string): void {
    this.playerTokens.set(playerId, sessionToken);
    this.undeliveredTokens.delete(playerId);
    this.deps.io.in(playerRoom(playerId)).disconnectSockets(true);
  }

  /** Per-player, per-action rate limit. True when allowed (and recorded). */
  private allowAction(action: RateLimitedAction, playerId: string): boolean {
    const cooldown = this.deps.actionCooldownsMs?.[action] ?? DEFAULT_ACTION_COOLDOWNS_MS[action];
    if (cooldown <= 0) return true;
    let map = this.lastActionAt.get(action);
    if (!map) {
      map = new Map();
      this.lastActionAt.set(action, map);
    }
    return this.allow(map, playerId, cooldown);
  }

  private rateLimited(action: RateLimitedAction) {
    return reject('RATE_LIMITED', `Slow down: ${action.replace(/_/g, ' ')} is on cooldown`);
  }

  /**
   * Authenticates `playerId` for this socket and returns its session token.
   * - A live session (this process) must be presented exactly.
   * - Otherwise the token hash persisted in the economy repository decides: a brand-new
   *   player binds the supplied (or a freshly minted) token on first use; an existing
   *   account only accepts its own token — a caller's arbitrary token is NEVER adopted.
   * Existing accounts are verified before any write, so an impersonator cannot even
   * rename the victim on the way to being rejected.
   */
  private async authenticate(
    payload: {
      playerId: string;
      sessionToken?: string;
      displayName: string;
      avatarPreset: string;
    },
    clientIp = 'unknown'
  ): Promise<{ ok: true; token: string } | ReturnType<typeof reject>> {
    const { playerId } = payload;
    const provided = payload.sessionToken?.trim() || undefined;
    const live = this.playerTokens.get(playerId);
    if (live) {
      if (provided && tokensEqual(live, provided)) return { ok: true, token: live };
      if (!provided && this.undeliveredTokens.has(playerId)) return { ok: true, token: live };
      return invalidSession();
    }
    const usable =
      provided && provided.length >= MIN_CLIENT_TOKEN_LENGTH && provided.length <= MAX_CLIENT_TOKEN_LENGTH ? provided : undefined;
    const economy = this.deps.economy;
    if (!economy) {
      if (!this.allowNewAccountForIp(clientIp)) {
        return reject('RATE_LIMITED', 'Too many new guest sessions created from this network');
      }
      const token = usable ?? crypto.randomBytes(24).toString('hex');
      this.playerTokens.set(playerId, token);
      if (!usable) this.undeliveredTokens.add(playerId);
      return { ok: true, token };
    }
    if (!(await economy.getUser(playerId))) {
      if (!this.allowNewAccountForIp(clientIp)) {
        return reject('RATE_LIMITED', 'Too many new guest sessions created from this network');
      }
      const progression = this.deps.lobbyManager.progression;
      if (progression) {
        await progression.ensurePlayer({ playerId, displayName: payload.displayName, avatarPreset: payload.avatarPreset });
      } else {
        await economy.ensureUser({ id: playerId, displayName: payload.displayName, avatarPreset: payload.avatarPreset });
      }
    }
    const token = usable ?? crypto.randomBytes(24).toString('hex');
    if (!(await economy.verifyOrRegisterSessionToken(playerId, hashSessionToken(token)))) return invalidSession();
    // Two first-time joins may race: keep whichever token the repository bound.
    const winner = this.playerTokens.get(playerId);
    if (winner && !tokensEqual(winner, token)) return invalidSession();
    this.playerTokens.set(playerId, token);
    if (!usable) this.undeliveredTokens.add(playerId);
    return { ok: true, token };
  }

  /** Repeat / burst spam guard for chat. True when allowed (and recorded). */
  private allowChatLine(playerId: string, message: string): { ok: true } | { ok: false; message: string } {
    const now = Date.now();
    const fingerprint = v.chatFingerprint(message);
    const prev = this.chatHistory.get(playerId);
    const repeatWindow = this.deps.chatRepeatWindowMs ?? 20_000;
    if (prev && fingerprint.length > 0 && prev.fingerprint === fingerprint && now - prev.at < repeatWindow) {
      return { ok: false, message: 'You just said that' };
    }
    const burst = this.deps.chatBurst ?? { max: 6, windowMs: 15_000 };
    const recent = (prev?.recent ?? []).filter((t) => now - t < burst.windowMs);
    if (recent.length >= burst.max) return { ok: false, message: 'Slow down: too many messages' };
    recent.push(now);
    this.chatHistory.set(playerId, { fingerprint, at: now, recent });
    return { ok: true };
  }

  private get logger(): Pick<Console, 'warn' | 'error'> {
    return this.deps.logger ?? console;
  }

  attach(): void {
    this.deps.io.on('connection', (socket) => this.bind(socket));
  }

  /**
   * Coalesces lobby_state refreshes: any number of seat / join / leave events in a
   * tick collapse into one rebuild per room. Flushes are serialised, so requests that
   * arrive while a rebuild is in flight fold into the single follow-up flush instead
   * of spawning overlapping rebuilds. (`player_move` never lands here: it fans out a
   * lightweight `player_moved` delta only.)
   */
  scheduleLobbyBroadcast(roomCode: string): void {
    this.pendingLobbyBroadcasts.add(roomCode);
    if (this.broadcastScheduled) return;
    this.broadcastScheduled = true;
    const previous = this.lobbyFlush;
    setImmediate(() => {
      this.lobbyFlush = (async () => {
        await previous;
        await this.deps.tableManager.idle();
        // Snapshot the rooms only now, so everything queued meanwhile rides along.
        this.broadcastScheduled = false;
        const rooms = [...this.pendingLobbyBroadcasts];
        this.pendingLobbyBroadcasts.clear();
        await Promise.all(rooms.map((room) => this.deps.lobbyManager.broadcastLobbyState(room)));
      })().catch((err) => this.logger.error('[VelvetNoir] lobby broadcast failed', err));
    });
  }

  /** Resolves once every queued lobby_state flush has been sent (tests / shutdown). */
  async lobbyBroadcastIdle(): Promise<void> {
    while (this.broadcastScheduled) await new Promise<void>((r) => setImmediate(r));
    await this.lobbyFlush;
  }

  /** TableManager hook: seats changed in a room. */
  onSeatingChanged(roomCode: string): void {
    this.deps.lobbyManager.sweepDeparted(roomCode);
    this.scheduleLobbyBroadcast(roomCode);
  }

  /** TableManager hook: a disconnected player's grace window elapsed. */
  onGraceExpired(playerId: string): void {
    void this.deps.lobbyManager
      .onGraceExpired(playerId)
      .then((room) => {
        if (room) this.scheduleLobbyBroadcast(room);
      })
      .catch((err) => this.logger.error('[VelvetNoir] grace expiry failed', err));
  }

  connectedSocketCount(playerId: string): number {
    return this.presence.get(playerId)?.size ?? 0;
  }

  // ---------------------------------------------------------------------------

  private respond(
    socket: VelvetNoirSocket,
    event: string,
    ack: AckFn | undefined,
    result: TableResult<unknown>,
    alwaysAck = true
  ): void {
    if (result.ok) {
      if (!ack && !alwaysAck) return;
      const payload: ActionAckEvent = {
        event,
        seq: ++this.seq,
        serverTs: Date.now(),
        ...(result.handId ? { handId: result.handId } : {}),
      };
      if (ack) ack(payload);
      else socket.emit('action_ack', payload);
    } else {
      const payload: ActionRejectedEvent = { event, code: result.code, message: result.message };
      if (ack) ack(payload);
      else socket.emit('action_rejected', payload);
    }
  }

  private on(
    socket: VelvetNoirSocket,
    event: keyof ClientToServerEvents,
    handler: (raw: unknown, ack: AckFn | undefined) => Promise<TableResult<unknown> | null> | TableResult<unknown> | null,
    opts: { alwaysAck?: boolean } = {}
  ): void {
    (socket as unknown as LooseSocket).on(event, (raw: unknown, maybeAck: unknown) => {
      const ack = typeof maybeAck === 'function' ? (maybeAck as AckFn) : undefined;
      Promise.resolve()
        .then(() => handler(raw, ack))
        .then((result) => {
          if (result) this.respond(socket, event, ack, result, opts.alwaysAck ?? true);
        })
        .catch((err) => {
          this.logger.error(`[VelvetNoir] ${event} handler failed`, err);
          this.respond(socket, event, ack, reject('INVALID_STATE', 'Internal server error'));
        });
    });
  }

  /** Per-player cooldown gate: true when allowed (and the timestamp is recorded). */
  private allow(map: Map<string, number>, playerId: string, cooldownMs: number): boolean {
    const now = Date.now();
    const last = map.get(playerId);
    if (last !== undefined && now - last < cooldownMs) return false;
    map.set(playerId, now);
    return true;
  }

  private identity(socket: VelvetNoirSocket): { playerId: string; roomCode: string | undefined } | null {
    const playerId = socket.data.playerId;
    if (!playerId) return null;
    return { playerId, roomCode: this.deps.lobbyManager.roomOf(playerId) };
  }

  private bind(socket: VelvetNoirSocket): void {
    const { lobbyManager, tableManager } = this.deps;
    const unauth = () => reject('UNAUTHENTICATED', 'Send join_lobby first');
    const invalid = (message: string) => reject('INVALID_INPUT', message);

    this.on(socket, 'join_lobby', async (raw, ack) => {
      const p = v.parseJoinLobby(raw);
      if (!p.ok) return invalid(p.message);
      return this.joinFlow(socket, p.value, ack);
    });

    this.on(socket, 'enter_room_tier', async (raw, ack) => {
      const id = this.identity(socket);
      if (!id || !id.roomCode) return unauth();
      const p = v.parseEnterRoomTier(raw);
      if (!p.ok) return invalid(p.message);
      const access = await lobbyManager.checkTierAccess(id.playerId, p.value.roomTier);
      if (!access.allowed) return reject(access.code, access.reason);
      return this.joinFlow(
        socket,
        {
          playerId: id.playerId,
          ...(this.playerTokens.get(id.playerId) ? { sessionToken: this.playerTokens.get(id.playerId)! } : {}),
          displayName: socket.data.displayName ?? id.playerId,
          avatarPreset: socket.data.avatarPreset ?? 'regular',
          lobbyType: 'public',
          roomTier: p.value.roomTier,
        },
        ack
      );
    });

    this.on(socket, 'order_bar_drink', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseOrderBarDrink(raw);
      if (!p.ok) return invalid(p.message);
      if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
      if (!this.allowAction('order_bar_drink', id.playerId)) return this.rateLimited('order_bar_drink');
      const r = await lobbyManager.orderBarDrink(id.playerId, p.value);
      if (!r.ok) return r;
      this.scheduleLobbyBroadcast(p.value.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'create_private_lobby', async (raw, ack) => {
      const p = v.parseCreatePrivateLobby(raw);
      if (!p.ok) return invalid(p.message);
      if (socket.data.playerId && socket.data.playerId !== p.value.playerId) {
        return reject('UNAUTHENTICATED', 'Socket is bound to a different playerId');
      }
      const auth = await this.authenticate(p.value, this.clientIpOf(socket));
      if (!auth.ok) return auth;
      const created = await lobbyManager.createPrivateLobby(p.value);
      if (!created.ok) return created;
      const token = auth.token;
      return this.joinFlow(
        socket,
        {
          playerId: p.value.playerId,
          sessionToken: token,
          displayName: p.value.displayName,
          avatarPreset: p.value.avatarPreset,
          lobbyType: 'private',
          roomCode: created.value.roomCode,
        },
        ack
      );
    });

    this.on(socket, 'leave_lobby', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseLeaveLobby(raw);
      if (!p.ok) return invalid(p.message);
      if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
      await lobbyManager.leaveLobby(id.playerId, p.value.roomCode);
      this.deps.io.in(playerRoom(id.playerId)).socketsLeave(lobbyRoom(p.value.roomCode));
      this.scheduleLobbyBroadcast(p.value.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(
      socket,
      'player_move',
      (raw) => {
        const id = this.identity(socket);
        if (!id) return unauth();
        const p = v.parsePlayerMove(raw);
        if (!p.ok) return invalid(p.message);
        if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
        const r = lobbyManager.movePlayer(
          id.playerId,
          p.value.roomCode,
          p.value.gridX,
          p.value.gridY,
          p.value.facing,
          p.value.pos3d
        );
        if (!r.ok) return r;
        socket.to(lobbyRoom(p.value.roomCode)).emit('player_moved', {
          playerId: id.playerId,
          gridX: r.value.gridX,
          gridY: r.value.gridY,
          facing: r.value.facing,
          ...(p.value.pos3d && r.value.pos3d ? { pos3d: r.value.pos3d } : {}),
        });
        return { ok: true, value: undefined };
      },
      { alwaysAck: false }
    );

    this.on(
      socket,
      'floor_emote',
      (raw) => {
        const id = this.identity(socket);
        if (!id) return unauth();
        const p = v.parseFloorEmote(raw);
        if (!p.ok) return invalid(p.message);
        if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
        const now = Date.now();
        const last = this.lastEmoteAt.get(id.playerId) ?? 0;
        if (now - last < (this.deps.emoteCooldownMs ?? 400)) return reject('RATE_LIMITED', 'Emoting too fast');
        this.lastEmoteAt.set(id.playerId, now);
        this.deps.io.to(lobbyRoom(p.value.roomCode)).emit('floor_emote', {
          playerId: id.playerId,
          displayName: socket.data.displayName ?? id.playerId,
          emoteCode: p.value.emoteCode,
          ...(p.value.message ? { message: p.value.message } : {}),
          ts: now,
        });
        return { ok: true, value: undefined };
      },
      { alwaysAck: false }
    );

    this.on(socket, 'sit_at_seat', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseSitAtSeat(raw);
      if (!p.ok) return invalid(p.message);
      const xpLevel = lobbyManager.progression?.levelOf(id.playerId);
      const r = await tableManager.sit(
        id.playerId,
        {
          displayName: socket.data.displayName ?? id.playerId,
          avatarPreset: socket.data.avatarPreset ?? '',
          ...(xpLevel !== undefined ? { xpLevel } : {}),
        },
        p.value,
        id.roomCode
      );
      // Taking a table seat frees any lounge / bar / show seat the player held.
      if (r.ok) lobbyManager.clearLounge(id.playerId);
      return r;
    });

    this.on(socket, 'leave_seat', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseLeaveSeat(raw);
      if (!p.ok) return invalid(p.message);
      return tableManager.leaveSeat(id.playerId, p.value.tableId, id.roomCode);
    });

    this.on(socket, 'spectate_table', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseSpectate(raw);
      if (!p.ok) return invalid(p.message);
      return tableManager.spectate(id.playerId, p.value, id.roomCode);
    });

    this.on(socket, 'place_bet', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parsePlaceBet(raw);
      if (!p.ok) return invalid(p.message);
      return tableManager.placeBet(id.playerId, p.value, id.roomCode);
    });

    this.on(socket, 'deal_cards', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseDealCards(raw);
      if (!p.ok) return invalid(p.message);
      return tableManager.deal(id.playerId, p.value, id.roomCode);
    });

    this.on(socket, 'player_action', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parsePlayerAction(raw);
      if (!p.ok) return invalid(p.message);
      return tableManager.action(id.playerId, p.value, id.roomCode);
    });

    this.on(socket, 'sideshow_respond', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseSideshowRespond(raw);
      if (!p.ok) return invalid(p.message);
      return tableManager.sideshowRespond(id.playerId, p.value, id.roomCode);
    });

    this.on(socket, 'slot_spin', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseSlotSpin(raw);
      if (!p.ok) return invalid(p.message);
      if (!this.allowAction('slot_spin', id.playerId)) return this.rateLimited('slot_spin');
      const r = await tableManager.slotSpin(id.playerId, p.value, id.roomCode);
      return r.ok ? { ok: true, value: undefined, handId: r.value.spinId } : r;
    });

    this.on(socket, 'equip_cosmetic', async (raw) => {
      const id = this.identity(socket);
      if (!id || !id.roomCode) return unauth();
      const p = v.parseEquipCosmetic(raw);
      if (!p.ok) return invalid(p.message);
      const r = await lobbyManager.equipCosmetic(id.playerId, p.value);
      if (!r.ok) return r;
      this.scheduleLobbyBroadcast(id.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'roulette_bet', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseRouletteBet(raw);
      if (!p.ok) return invalid(p.message);
      const r = await tableManager.rouletteBet(id.playerId, socket.data.displayName ?? id.playerId, p.value, id.roomCode);
      if (!r.ok) return r;
      if (id.roomCode) this.scheduleLobbyBroadcast(id.roomCode);
      return { ok: true, value: undefined, handId: r.value.roundId };
    });

    this.on(socket, 'roulette_spin', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseRouletteSpin(raw);
      if (!p.ok) return invalid(p.message);
      const r = await tableManager.rouletteSpin(id.playerId, p.value, id.roomCode);
      return r.ok ? { ok: true, value: undefined, handId: r.value.roundId } : r;
    });

    // ---------------- Wave 2A ----------------

    this.on(socket, 'table_rebuy', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseTableRebuy(raw);
      if (!p.ok) return invalid(p.message);
      if (!this.allowAction('table_rebuy', id.playerId)) return this.rateLimited('table_rebuy');
      const r = await tableManager.rebuy(id.playerId, p.value, id.roomCode);
      return r.ok ? { ok: true, value: undefined } : r;
    });

    this.on(socket, 'roulette_clear_bets', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseRouletteClearBets(raw);
      if (!p.ok) return invalid(p.message);
      const r = await tableManager.rouletteClearBets(id.playerId, p.value.tableId, id.roomCode);
      return r.ok ? { ok: true, value: undefined, handId: r.value.roundId } : r;
    });

    this.on(socket, 'roulette_undo_bet', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseRouletteUndoBet(raw);
      if (!p.ok) return invalid(p.message);
      const r = await tableManager.rouletteUndoBet(id.playerId, p.value.tableId, id.roomCode);
      return r.ok ? { ok: true, value: undefined, handId: r.value.roundId } : r;
    });

    this.on(socket, 'roulette_rebet', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseRouletteRebet(raw);
      if (!p.ok) return invalid(p.message);
      const r = await tableManager.rouletteRebet(id.playerId, socket.data.displayName ?? id.playerId, p.value, id.roomCode);
      return r.ok ? { ok: true, value: undefined, handId: r.value.roundId } : r;
    });

    this.on(socket, 'order_bar_round', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseOrderBarRound(raw);
      if (!p.ok) return invalid(p.message);
      if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
      if (!this.allowAction('order_bar_round', id.playerId)) return this.rateLimited('order_bar_round');
      const r = await lobbyManager.orderBarRound(id.playerId, p.value);
      if (!r.ok) return r;
      this.scheduleLobbyBroadcast(p.value.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'sip_drink', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseSipDrink(raw);
      if (!p.ok) return invalid(p.message);
      if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
      if (!this.allowAction('sip_drink', id.playerId)) return this.rateLimited('sip_drink');
      const r = lobbyManager.sipDrink(id.playerId, p.value.roomCode);
      if (!r.ok) return r;
      if (r.value.finished) this.scheduleLobbyBroadcast(p.value.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'sit_lounge', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseSitLounge(raw);
      if (!p.ok) return invalid(p.message);
      if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
      if (!this.allowAction('sit_lounge', id.playerId)) return this.rateLimited('sit_lounge');
      const r = lobbyManager.sitLounge(id.playerId, p.value.roomCode, p.value.spotId);
      if (!r.ok) return r;
      this.scheduleLobbyBroadcast(p.value.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'leave_lounge', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseLeaveLounge(raw);
      if (!p.ok) return invalid(p.message);
      if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
      const r = lobbyManager.leaveLounge(id.playerId, p.value.roomCode);
      if (!r.ok) return r;
      this.scheduleLobbyBroadcast(p.value.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'stage_tip', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseStageTip(raw);
      if (!p.ok) return invalid(p.message);
      if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
      if (!this.allowAction('stage_tip', id.playerId)) return this.rateLimited('stage_tip');
      const r = await lobbyManager.stageTip(id.playerId, p.value.roomCode, p.value.amount);
      if (!r.ok) return r;
      this.scheduleLobbyBroadcast(p.value.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'stage_applaud', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseStageApplaud(raw);
      if (!p.ok) return invalid(p.message);
      if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
      if (!this.allowAction('stage_applaud', id.playerId)) return this.rateLimited('stage_applaud');
      const r = lobbyManager.stageApplaud(id.playerId, p.value.roomCode);
      return r.ok ? { ok: true, value: undefined } : r;
    });

    this.on(socket, 'hilo_play', async (raw) => {
      const id = this.identity(socket);
      if (!id || !id.roomCode) return unauth();
      const p = v.parseHiLoPlay(raw);
      if (!p.ok) return invalid(p.message);
      const ctx = lobbyManager.contextOf(id.roomCode);
      const hiLo = this.deps.hiLo;
      if (!ctx || !hiLo) return reject('INVALID_STATE', 'The Hi-Lo ladder is closed');
      if (!this.allowAction('hilo_play', id.playerId)) return this.rateLimited('hilo_play');
      const r = await hiLo.play(id.playerId, ctx, p.value);
      if (r.ok) this.scheduleLobbyBroadcast(id.roomCode);
      return r;
    });

    this.on(socket, 'baccarat_play', async (raw) => {
      const id = this.identity(socket);
      if (!id || !id.roomCode) return unauth();
      const p = v.parseBaccaratPlay(raw);
      if (!p.ok) return invalid(p.message);
      const ctx = lobbyManager.contextOf(id.roomCode);
      const games = this.deps.miniGames;
      if (!ctx || !games) return reject('INVALID_STATE', 'The baccarat table is closed');
      if (!this.allowAction('baccarat_play', id.playerId)) return this.rateLimited('baccarat_play');
      const r = await games.playBaccarat(id.playerId, ctx, p.value);
      if (!r.ok) return r;
      this.scheduleLobbyBroadcast(id.roomCode);
      return { ok: true, value: undefined, handId: r.value.roundId };
    });

    this.on(socket, 'dice_play', async (raw) => {
      const id = this.identity(socket);
      if (!id || !id.roomCode) return unauth();
      const p = v.parseDicePlay(raw);
      if (!p.ok) return invalid(p.message);
      const ctx = lobbyManager.contextOf(id.roomCode);
      const games = this.deps.miniGames;
      if (!ctx || !games) return reject('INVALID_STATE', 'The dice rail is closed');
      if (!this.allowAction('dice_play', id.playerId)) return this.rateLimited('dice_play');
      const r = await games.playDice(id.playerId, ctx, p.value);
      if (!r.ok) return r;
      this.scheduleLobbyBroadcast(id.roomCode);
      return { ok: true, value: undefined, handId: r.value.roundId };
    });

    this.on(socket, 'daily_wheel_spin', async (raw) => {
      const id = this.identity(socket);
      if (!id || !id.roomCode) return unauth();
      const p = v.parseDailyWheelSpin(raw);
      if (!p.ok) return invalid(p.message);
      const progression = lobbyManager.progression;
      if (!progression) return reject('INVALID_STATE', 'The Lucky Wheel is closed');
      if (!this.allowAction('daily_wheel_spin', id.playerId)) return this.rateLimited('daily_wheel_spin');
      const r = await progression.spinDailyWheel(id.playerId, p.value.clientSeed);
      if (!r.ok) return r;
      this.scheduleLobbyBroadcast(id.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'shop_buy_cosmetic', async (raw) => {
      const id = this.identity(socket);
      if (!id || !id.roomCode) return unauth();
      const p = v.parseShopBuyCosmetic(raw);
      if (!p.ok) return invalid(p.message);
      const progression = lobbyManager.progression;
      if (!progression) return reject('INVALID_STATE', 'The boutique is closed');
      if (!this.allowAction('shop_buy_cosmetic', id.playerId)) return this.rateLimited('shop_buy_cosmetic');
      const r = await progression.buyCosmetic(id.playerId, p.value.itemId, p.value.equip ?? false);
      if (!r.ok) return r;
      if (r.value.equippedCosmetics) {
        tableManager.refreshPlayerSeats(id.playerId);
        this.deps.broadcaster.toLobby(id.roomCode, 'cosmetics_equipped', {
          playerId: id.playerId,
          equippedCosmetics: r.value.equippedCosmetics,
        });
      }
      this.scheduleLobbyBroadcast(id.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'vip_upgrade', async (raw) => {
      const id = this.identity(socket);
      if (!id || !id.roomCode) return unauth();
      const p = v.parseVipUpgrade(raw);
      if (!p.ok) return invalid(p.message);
      const progression = lobbyManager.progression;
      if (!progression) return reject('INVALID_STATE', 'The VIP desk is closed');
      if (!this.allowAction('vip_upgrade', id.playerId)) return this.rateLimited('vip_upgrade');
      const r = await progression.vipUpgrade(id.playerId, p.value.targetTier);
      if (!r.ok) return r;
      if (p.value.targetTier) this.scheduleLobbyBroadcast(id.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'claim_mission', async (raw) => {
      const id = this.identity(socket);
      if (!id || !id.roomCode) return unauth();
      const p = v.parseClaimMission(raw);
      if (!p.ok) return invalid(p.message);
      const progression = lobbyManager.progression;
      if (!progression) return reject('INVALID_STATE', 'Missions are unavailable');
      if (!this.allowAction('claim_mission', id.playerId)) return this.rateLimited('claim_mission');
      const r = await progression.claimMission(id.playerId, p.value.missionId);
      if (!r.ok) return r;
      this.scheduleLobbyBroadcast(id.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'table_chat', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseTableChat(raw);
      if (!p.ok) return invalid(p.message);
      if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
      let audience: string[] | null = null;
      if (p.value.tableId) {
        if (tableManager.roomOfTable(p.value.tableId) !== p.value.roomCode) {
          return reject('TABLE_NOT_FOUND', `Table ${p.value.tableId} not found in this lobby`);
        }
        audience = tableManager.tableAudience(p.value.tableId) ?? [];
      }
      const moderated = v.moderateChatMessage(p.value.message);
      if (!moderated.ok) return invalid(moderated.reason);
      if (!this.allow(this.lastChatAt, id.playerId, this.deps.chatCooldownMs ?? 750)) {
        return reject('RATE_LIMITED', 'Slow down: one message at a time');
      }
      const spam = this.allowChatLine(id.playerId, moderated.message);
      if (!spam.ok) return reject('RATE_LIMITED', spam.message);
      const msg: ChatMessageEvent = {
        id: `chat-${++this.chatSeq}-${Date.now().toString(36)}`,
        roomCode: p.value.roomCode,
        ...(p.value.tableId ? { tableId: p.value.tableId } : {}),
        playerId: id.playerId,
        displayName: socket.data.displayName ?? id.playerId,
        message: moderated.message,
        ts: Date.now(),
      };
      this.rememberChat({
        id: msg.id,
        roomCode: msg.roomCode,
        playerId: msg.playerId,
        message: msg.message,
        ts: msg.ts,
        reporters: new Set(),
      });
      if (audience) {
        // Table chat reaches the table's audience (and always echoes back to the sender).
        for (const viewer of new Set([...audience, id.playerId])) this.deps.broadcaster.toPlayer(viewer, 'chat_message', msg);
      } else {
        this.deps.broadcaster.toLobby(p.value.roomCode, 'chat_message', msg);
      }
      return { ok: true, value: undefined };
    });

    this.on(socket, 'report_chat_message', async (raw) => {
      const id = this.identity(socket);
      if (!id || !id.roomCode) return unauth();
      const p = v.parseReportChatMessage(raw);
      if (!p.ok) return invalid(p.message);
      if (!this.allowAction('report_chat_message', id.playerId)) return this.rateLimited('report_chat_message');
      const recorded = this.recentChatByRoom.get(id.roomCode)?.get(p.value.messageId);
      if (!recorded || recorded.roomCode !== id.roomCode) {
        return reject('INVALID_INPUT', 'Chat message not found in this lobby');
      }
      if (recorded.reporters.has(id.playerId)) {
        return reject('INVALID_ACTION', 'You have already reported this message');
      }
      // Claimed before any await so two concurrent reports cannot both pass.
      recorded.reporters.add(id.playerId);
      const report: ModerationReportRecord = {
        id: `rep-${++this.reportSeq}-${Date.now().toString(36)}`,
        reporterId: id.playerId,
        messageId: recorded.id,
        roomCode: id.roomCode,
        targetPlayerId: recorded.playerId,
        snippet: recorded.message.slice(0, 120),
        verified: true,
        ts: Date.now(),
        ...(p.value.reason ? { reason: p.value.reason } : {}),
      };
      const stored = this.deps.store
        ? await this.deps.store.recordModerationReport(report).catch((err) => {
            this.deps.logger?.warn?.('[VelvetNoir Moderation] failed to persist report', err);
            return true;
          })
        : true;
      // The durable store de-duplicates across restarts / instances as well.
      if (!stored) return reject('INVALID_ACTION', 'You have already reported this message');
      this.moderationReports.push(report);
      if (this.moderationReports.length > MAX_MODERATION_REPORTS) this.moderationReports.shift();
      this.deps.logger?.warn?.(
        `[VelvetNoir Moderation] report by ${id.playerId} on message=${recorded.id} target=${recorded.playerId}`
      );
      return { ok: true, value: undefined };
    });

    this.on(socket, 'toast_glass', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseToastGlass(raw);
      if (!p.ok) return invalid(p.message);
      if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
      if (!this.allow(this.lastToastAt, id.playerId, this.deps.toastCooldownMs ?? 1_500)) {
        return reject('RATE_LIMITED', 'Let the last toast land first');
      }
      const r = lobbyManager.toastGlass(id.playerId, p.value);
      return r.ok ? { ok: true, value: undefined } : r;
    });

    this.on(socket, 'tip_dealer', async (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseTipDealer(raw);
      if (!p.ok) return invalid(p.message);
      if (!this.allowAction('tip_dealer', id.playerId)) return this.rateLimited('tip_dealer');
      const r = await tableManager.tipDealer(id.playerId, socket.data.displayName ?? id.playerId, p.value, id.roomCode);
      if (!r.ok) return r;
      if (id.roomCode) this.scheduleLobbyBroadcast(id.roomCode);
      return { ok: true, value: undefined };
    });

    this.on(socket, 'toggle_sit_out', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseToggleSitOut(raw);
      if (!p.ok) return invalid(p.message);
      return tableManager.toggleSitOut(id.playerId, p.value, id.roomCode);
    });

    this.on(socket, 'queue_for_seat', (raw) => {
      const id = this.identity(socket);
      if (!id) return unauth();
      const p = v.parseQueueForSeat(raw);
      if (!p.ok) return invalid(p.message);
      const r = tableManager.queueForSeat(id.playerId, p.value, id.roomCode);
      return r.ok ? { ok: true, value: undefined } : r;
    });

    this.on(
      socket,
      'sync_state',
      async (raw) => {
        const id = this.identity(socket);
        if (!id) return unauth();
        const p = v.parseSyncState(raw);
        if (!p.ok) return invalid(p.message);
        if (id.roomCode !== p.value.roomCode) return reject('ROOM_NOT_FOUND', 'You are not in that lobby');
        const rec = tableManager.handleReconnect(id.playerId);
        const state = await lobbyManager.buildLobbyState(p.value.roomCode, id.playerId);
        if (state) socket.emit('lobby_state', state);
        const alreadySent = new Set(rec.seats.map((s) => s.tableId));
        const wanted = p.value.tableId ? [p.value.tableId] : tableManager.spectatingOf(id.playerId);
        for (const tableId of wanted) {
          if (alreadySent.has(tableId)) continue;
          const snapshot = tableManager.snapshotFor(tableId, id.playerId, p.value.roomCode);
          if (!snapshot) return reject('TABLE_NOT_FOUND', `Table ${tableId} not found in this lobby`);
          socket.emit('table_snapshot', snapshot);
        }
        return { ok: true, value: undefined };
      },
      { alwaysAck: false }
    );

    this.bindAccountEvents(socket);

    socket.on('disconnect', () => this.handleSocketDisconnect(socket));
  }

  /**
   * `AccountClientToServerEvents` (store_purchase, account_link, account_recover) — the
   * REST endpoints are the primary API; these mirror them for socket-only clients.
   */
  private bindAccountEvents(socket: VelvetNoirSocket): void {
    const account = this.deps.account;
    if (!account) return;
    const loose = socket as unknown as LooseSocket & { emit(event: string, payload: unknown): boolean };
    const handle = (event: string, fn: (raw: Record<string, unknown>) => Promise<TableResult<unknown>>) => {
      loose.on(event, (raw: unknown, maybeAck: unknown) => {
        const ack = typeof maybeAck === 'function' ? (maybeAck as AckFn) : undefined;
        const body = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
        Promise.resolve()
          .then(() => fn(body))
          .then((result) => this.respond(socket, event, ack, result))
          .catch((err) => {
            this.logger.error(`[VelvetNoir] ${event} handler failed`, err);
            this.respond(socket, event, ack, reject('INVALID_STATE', 'Internal server error'));
          });
      });
    };
    const fromAccount = (r: { ok: false; code: string; message: string }) => reject(r.code as RejectionCode, r.message);

    handle('account_link', async (body) => {
      const id = this.identity(socket);
      if (!id) return reject('UNAUTHENTICATED', 'Send join_lobby first');
      const r = await account.link(id.playerId, body.handle, body.pin);
      if (!r.ok) return fromAccount(r);
      // The one-time recovery code goes to this socket only (never the player room).
      loose.emit('account_linked', r.value);
      if (id.roomCode) this.scheduleLobbyBroadcast(id.roomCode);
      return { ok: true, value: undefined };
    });

    handle('account_recover', async (body) => {
      const r = await account.recover(`socket:${this.clientIpOf(socket)}`, body.handleOrRecoveryCode, body.pin);
      if (!r.ok) return fromAccount(r);
      loose.emit('account_recovered', r.value);
      return { ok: true, value: undefined };
    });

    handle('store_purchase', async (body) => {
      const id = this.identity(socket);
      if (!id) return reject('UNAUTHENTICATED', 'Send join_lobby first');
      const r = await account.checkout(id.playerId, body);
      if (!r.ok) return fromAccount(r);
      // Fresh grants already reached every tab via onStorePurchased; an idempotent
      // replay is answered to the requesting socket only.
      if (!r.value.granted || r.value.duplicate) {
        const { ok: _ok, duplicate: _dup, ...event } = r.value;
        loose.emit('store_purchased', event);
      }
      return { ok: true, value: undefined };
    });
  }

  private async joinFlow(socket: VelvetNoirSocket, payload: JoinLobbyPayload, _ack: AckFn | undefined): Promise<TableResult> {
    const { lobbyManager, tableManager, broadcaster, io } = this.deps;
    if (socket.data.playerId && socket.data.playerId !== payload.playerId) {
      return reject('UNAUTHENTICATED', 'Socket is bound to a different playerId');
    }
    const auth = await this.authenticate(payload, this.clientIpOf(socket));
    if (!auth.ok) return auth;
    const playerId = payload.playerId;
    const wasFloorDisconnected = lobbyManager.isDisconnected(playerId);
    const r = await lobbyManager.joinLobby({ ...payload, sessionToken: auth.token });
    if (!r.ok) return r;
    // The token now rides in this player's private lobby_state.
    this.undeliveredTokens.delete(playerId);
    const { roomCode, previousRoomCode } = r.value;

    socket.data.playerId = playerId;
    socket.data.displayName = payload.displayName;
    socket.data.avatarPreset = payload.avatarPreset;
    await socket.join(playerRoom(playerId));
    let sockets = this.presence.get(playerId);
    if (!sockets) {
      sockets = new Set();
      this.presence.set(playerId, sockets);
    }
    sockets.add(socket.id);

    if (previousRoomCode) {
      io.in(playerRoom(playerId)).socketsLeave(lobbyRoom(previousRoomCode));
      this.scheduleLobbyBroadcast(previousRoomCode);
    }
    for (const room of socket.rooms) {
      if (room.startsWith('lobby:') && room !== lobbyRoom(roomCode)) await socket.leave(room);
    }
    io.in(playerRoom(playerId)).socketsJoin(lobbyRoom(roomCode));
    await socket.join(lobbyRoom(roomCode));

    // Reconnect within grace: restore seats (player_reconnected + private snapshot).
    const rec = tableManager.handleReconnect(playerId);
    if (wasFloorDisconnected && rec.seats.length === 0) {
      broadcaster.toLobby(roomCode, 'player_reconnected', { playerId });
    }
    // Floor ambience for the arriving player: live stage, lounge seating, fairness commitments.
    const stage = lobbyManager.stageState(roomCode);
    if (stage) broadcaster.toPlayer(playerId, 'stage_show_state', stage);
    broadcaster.toPlayer(playerId, 'lounge_occupancy', lobbyManager.loungeOccupancy(roomCode));
    await tableManager.announceSlotCommitments(playerId, roomCode);
    await this.deps.miniGames?.announce(playerId, roomCode);
    await this.deps.hiLo?.announce(playerId, roomCode);
    await lobbyManager.progression?.announceWheelCommitment(playerId);
    this.scheduleLobbyBroadcast(roomCode);
    return { ok: true, value: undefined };
  }

  private handleSocketDisconnect(socket: VelvetNoirSocket): void {
    const playerId = socket.data.playerId;
    if (!playerId) return;
    const sockets = this.presence.get(playerId);
    sockets?.delete(socket.id);
    if (sockets && sockets.size > 0) return; // another tab is still connected
    this.presence.delete(playerId);
    // A player who walked away from the lounge frees their seat for everyone else.
    const loungeRoom = this.deps.lobbyManager.clearLounge(playerId);
    if (loungeRoom) this.scheduleLobbyBroadcast(loungeRoom);
    const roomCode = this.deps.lobbyManager.handleDisconnect(playerId);
    const { graceExpiresAtMs, seats } = this.deps.tableManager.handleDisconnect(playerId);
    if (roomCode && seats.length === 0) {
      this.deps.broadcaster.toLobby(roomCode, 'player_disconnected', { playerId, graceExpiresAtMs });
    }
  }
}
