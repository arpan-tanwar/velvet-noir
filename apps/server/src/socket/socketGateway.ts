import crypto from 'node:crypto';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import type {
  ActionAckEvent,
  ActionRejectedEvent,
  ChatMessageEvent,
  ClientToServerEvents,
  JoinLobbyPayload,
  ServerToClientEvents,
} from '@velvet-noir/shared-events';
import type { LobbyManager } from '../state/lobbyManager';
import type { Broadcaster, ServerEventName, ServerEventPayload } from '../state/runtime';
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

export interface SocketGatewayDeps {
  io: VelvetNoirIO;
  lobbyManager: LobbyManager;
  tableManager: TableManager;
  broadcaster: Broadcaster;
  emoteCooldownMs?: number;
  /** Minimum gap between two chat lines from the same player. */
  chatCooldownMs?: number;
  /** Minimum gap between two glass toasts from the same player. */
  toastCooldownMs?: number;
  logger?: Pick<Console, 'warn' | 'error'>;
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
  private chatSeq = 0;
  private readonly pendingLobbyBroadcasts = new Set<string>();
  private broadcastScheduled = false;
  private lobbyFlush: Promise<void> = Promise.resolve();

  constructor(private readonly deps: SocketGatewayDeps) {}

  tokenFor(playerId: string): string | undefined {
    return this.playerTokens.get(playerId);
  }

  private verifyExistingToken(playerId: string, provided?: string): boolean {
    const expected = this.playerTokens.get(playerId);
    if (!expected) return true;
    if (!provided) return false;
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  private ensureToken(playerId: string, provided?: string): string {
    const existing = this.playerTokens.get(playerId);
    if (existing) return existing;
    const token =
      provided && provided.length >= 16 ? provided : crypto.randomBytes(24).toString('hex');
    this.playerTokens.set(playerId, token);
    return token;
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
      if (!this.verifyExistingToken(p.value.playerId, p.value.sessionToken)) {
        return reject('UNAUTHENTICATED', 'Invalid session token for playerId');
      }
      const created = await lobbyManager.createPrivateLobby(p.value);
      if (!created.ok) return created;
      const token = this.ensureToken(p.value.playerId, p.value.sessionToken);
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
      return tableManager.sit(
        id.playerId,
        {
          displayName: socket.data.displayName ?? id.playerId,
          avatarPreset: socket.data.avatarPreset ?? '',
          ...(xpLevel !== undefined ? { xpLevel } : {}),
        },
        p.value,
        id.roomCode
      );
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
      if (!this.allow(this.lastChatAt, id.playerId, this.deps.chatCooldownMs ?? 750)) {
        return reject('RATE_LIMITED', 'Slow down: one message at a time');
      }
      const msg: ChatMessageEvent = {
        id: `chat-${++this.chatSeq}-${Date.now().toString(36)}`,
        roomCode: p.value.roomCode,
        ...(p.value.tableId ? { tableId: p.value.tableId } : {}),
        playerId: id.playerId,
        displayName: socket.data.displayName ?? id.playerId,
        message: p.value.message,
        ts: Date.now(),
      };
      if (audience) {
        // Table chat reaches the table's audience (and always echoes back to the sender).
        for (const viewer of new Set([...audience, id.playerId])) this.deps.broadcaster.toPlayer(viewer, 'chat_message', msg);
      } else {
        this.deps.broadcaster.toLobby(p.value.roomCode, 'chat_message', msg);
      }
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

    socket.on('disconnect', () => this.handleSocketDisconnect(socket));
  }

  private async joinFlow(socket: VelvetNoirSocket, payload: JoinLobbyPayload, _ack: AckFn | undefined): Promise<TableResult> {
    const { lobbyManager, tableManager, broadcaster, io } = this.deps;
    if (socket.data.playerId && socket.data.playerId !== payload.playerId) {
      return reject('UNAUTHENTICATED', 'Socket is bound to a different playerId');
    }
    if (!this.verifyExistingToken(payload.playerId, payload.sessionToken)) {
      return reject('UNAUTHENTICATED', 'Invalid session token for playerId');
    }
    const playerId = payload.playerId;
    const wasFloorDisconnected = lobbyManager.isDisconnected(playerId);
    const r = await lobbyManager.joinLobby(payload);
    if (!r.ok) return r;
    this.ensureToken(playerId, payload.sessionToken);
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
    const roomCode = this.deps.lobbyManager.handleDisconnect(playerId);
    const { graceExpiresAtMs, seats } = this.deps.tableManager.handleDisconnect(playerId);
    if (roomCode && seats.length === 0) {
      this.deps.broadcaster.toLobby(roomCode, 'player_disconnected', { playerId, graceExpiresAtMs });
    }
  }
}
