import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import type {
  ActionAckEvent,
  ActionRejectedEvent,
  ClientToServerEvents,
  ServerToClientEvents,
} from '@velvet-noir/shared-events';
import { startVelvetNoirServer, type ServerBundle } from '../index';
import { MISSION_CATALOG } from '../state/missionManager';
import { InMemoryStateStore } from '../state/stateStore';
import { silentLogger } from './helpers';

type Events = ServerToClientEvents;
type EventName = keyof Events;
type Payload<E extends EventName> = Parameters<Events[E]>[0];
type Reply = ActionAckEvent | ActionRejectedEvent;

const GRACE_MS = 400;

/** socket.io-client wrapper that records every event so tests never race the server. */
class TestClient {
  readonly log: Array<{ event: string; payload: unknown }> = [];
  private waiters: Array<() => void> = [];
  private constructor(readonly socket: ClientSocket<ServerToClientEvents, ClientToServerEvents>) {
    socket.onAny((event: string, payload: unknown) => {
      this.log.push({ event, payload });
      for (const w of this.waiters) w();
    });
  }

  static async connect(url: string): Promise<TestClient> {
    const socket: ClientSocket<ServerToClientEvents, ClientToServerEvents> = connectClient(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    return new TestClient(socket);
  }

  mark(): number {
    return this.log.length;
  }

  waitFor<E extends EventName>(
    event: E,
    pred: (p: Payload<E>) => boolean = () => true,
    since = 0,
    timeoutMs = 3_000
  ): Promise<Payload<E>> {
    return new Promise((resolve, reject) => {
      const check = () => {
        for (let i = since; i < this.log.length; i++) {
          const e = this.log[i];
          if (e.event === event && pred(e.payload as Payload<E>)) {
            cleanup();
            resolve(e.payload as Payload<E>);
            return true;
          }
        }
        return false;
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`timed out waiting for ${event}`));
      }, timeoutMs);
      const cleanup = () => {
        clearTimeout(timer);
        this.waiters = this.waiters.filter((w) => w !== waiter);
      };
      const waiter = () => {
        check();
      };
      this.waiters.push(waiter);
      check();
    });
  }

  /** Emits with a Socket.io acknowledgement callback. */
  request(event: keyof ClientToServerEvents, payload: unknown): Promise<Reply> {
    return new Promise((resolve) => {
      (this.socket.emit as unknown as (e: string, p: unknown, ack: (r: Reply) => void) => void)(event, payload, resolve);
    });
  }

  /** Emits without an ack (server answers with action_ack / action_rejected events). */
  send(event: keyof ClientToServerEvents, payload: unknown): void {
    (this.socket.emit as unknown as (e: string, p: unknown) => void)(event, payload);
  }

  close(): void {
    this.socket.disconnect();
  }
}

type LobbiesResponse = { lobbies: Array<{ roomCode: string; tables: Array<{ gameType: string }> }> };

const isRejected = (r: Reply): r is ActionRejectedEvent => 'code' in r;

describe('Socket.io gateway integration (real socket.io-client connections)', () => {
  let server: ServerBundle & { port: number };
  let url: string;
  const clients: TestClient[] = [];

  const client = async () => {
    const c = await TestClient.connect(url);
    clients.push(c);
    return c;
  };

  const joinPublic = async (c: TestClient, playerId: string) => {
    const since = c.mark();
    const r = await c.request('join_lobby', { playerId, displayName: `N-${playerId}`, avatarPreset: 'fedora', lobbyType: 'public' });
    expect(isRejected(r)).toBe(false);
    return c.waitFor('lobby_state', (s) => s.yourPlayerId === playerId, since);
  };

  beforeAll(async () => {
    server = await startVelvetNoirServer({
      port: 0,
      host: '127.0.0.1',
      store: new InMemoryStateStore(),
      logger: silentLogger,
      graceMs: GRACE_MS,
      emoteCooldownMs: 0,
      // Back-to-back spins below; the slot cooldown has its own test in wave2a.test.ts.
      actionCooldownsMs: { slot_spin: 0 },
      timings: {
        turnTimeoutMs: 10_000,
        autoStartDelayMs: null,
        settlementDelayMs: 100,
        bettingWindowMs: null,
        autopilotActDelayMs: 0,
      },
    });
    url = `http://127.0.0.1:${server.port}`;
  });

  afterAll(async () => {
    for (const c of clients) c.close();
    await server.close();
  });

  it('serves GET /health and GET /api/lobbies', async () => {
    const health = await (await fetch(`${url}/health`)).json();
    expect(health).toMatchObject({ status: 'ok', service: 'velvet-noir-server', store: 'memory' });

    const lobbies = (await (await fetch(`${url}/api/lobbies`)).json()) as LobbiesResponse;
    expect(lobbies.lobbies[0].roomCode).toBe('PUBLIC-1');
    expect(lobbies.lobbies[0].tables.map((t: { gameType: string }) => t.gameType).sort()).toEqual([
      'blackjack',
      'poker',
      'roulette',
      'slots',
      'teen-patti',
    ]);
    const missing = await fetch(`${url}/api/lobbies?roomCode=NOPE99`);
    expect(missing.status).toBe(404);
  });

  it('validates payloads and requires join_lobby before table actions', async () => {
    const c = await client();
    const bad = await c.request('join_lobby', { displayName: 'x', lobbyType: 'public' });
    expect(bad).toMatchObject({ event: 'join_lobby', code: 'INVALID_INPUT' });
    const unauth = await c.request('sit_at_seat', { tableId: 'PUBLIC-1:poker-1', seatIndex: 0, buyInChips: 500, clientSeed: '' });
    expect(unauth).toMatchObject({ code: 'UNAUTHENTICATED' });
    const since = c.mark();
    c.send('leave_seat', { tableId: 42 });
    expect(await c.waitFor('action_rejected', (r) => r.event === 'leave_seat', since)).toMatchObject({ code: 'UNAUTHENTICATED' });
    c.close();
  });

  it('routes public floor players, broadcasts movement and emotes', async () => {
    const a = await client();
    const b = await client();
    const aState = await joinPublic(a, 'floor-a');
    expect(aState.roomCode).toBe('PUBLIC-1');
    expect(aState.yourChips).toBe(10_000);
    const since = a.mark();
    await joinPublic(b, 'floor-b');
    const updated = await a.waitFor('lobby_state', (s) => s.players.some((p) => p.playerId === 'floor-b'), since);
    expect(updated.players.map((p) => p.playerId)).toEqual(expect.arrayContaining(['floor-a', 'floor-b']));

    b.send('player_move', { roomCode: 'PUBLIC-1', gridX: 3, gridY: 7, facing: 'NE' });
    expect(await a.waitFor('player_moved', (m) => m.playerId === 'floor-b')).toEqual({
      playerId: 'floor-b',
      gridX: 3,
      gridY: 7,
      facing: 'NE',
    });
    b.send('player_move', { roomCode: 'PUBLIC-1', gridX: 999, gridY: 0, facing: 'N' });
    expect(await b.waitFor('action_rejected', (r) => r.event === 'player_move')).toMatchObject({ code: 'INVALID_INPUT' });

    a.send('floor_emote', { roomCode: 'PUBLIC-1', emoteCode: 'tip_fedora', message: 'evening' });
    expect(await b.waitFor('floor_emote', (e) => e.playerId === 'floor-a')).toMatchObject({
      emoteCode: 'tip_fedora',
      displayName: 'N-floor-a',
      message: 'evening',
    });
    a.close();
    b.close();
  });

  it('creates password-protected private lobbies and enforces the password on join', async () => {
    const host = await client();
    const since = host.mark();
    const created = await host.request('create_private_lobby', {
      playerId: 'priv-host',
      displayName: 'Host',
      avatarPreset: 'fedora',
      lobbyName: 'Back Room',
      password: 'noir',
      startingStack: 2_500,
      turnTimerSec: 20,
      allowedGames: ['blackjack', 'slots'],
    });
    expect(isRejected(created)).toBe(false);
    const state = await host.waitFor('lobby_state', (s) => s.lobbyType === 'private', since);
    expect(state).toMatchObject({ isHost: true, lobbyName: 'Back Room', yourChips: 2_500 });
    expect(state.tables.map((t) => t.gameType).sort()).toEqual(['blackjack', 'slots']);
    const code = state.roomCode;

    const guest = await client();
    const join = (password?: string) =>
      guest.request('join_lobby', {
        playerId: 'priv-guest',
        displayName: 'Guest',
        avatarPreset: 'trench',
        lobbyType: 'private',
        roomCode: code,
        ...(password !== undefined ? { password } : {}),
      });
    expect(await join()).toMatchObject({ code: 'INVALID_PASSWORD' });
    expect(await join('wrong')).toMatchObject({ code: 'INVALID_PASSWORD' });
    expect(isRejected(await join('noir'))).toBe(false);
    expect((await guest.waitFor('lobby_state', (s) => s.roomCode === code)).isHost).toBe(false);

    const lookup = (await (await fetch(`${url}/api/lobbies?roomCode=${code}`)).json()) as { lobby: Record<string, unknown> };
    expect(lookup.lobby).toMatchObject({ roomCode: code, hasPassword: true, lobbyType: 'private' });
    const list = (await (await fetch(`${url}/api/lobbies`)).json()) as LobbiesResponse;
    expect(list.lobbies.map((l: { roomCode: string }) => l.roomCode)).not.toContain(code);

    // Tables in another lobby are not reachable from here.
    expect(await guest.request('sit_at_seat', { tableId: 'PUBLIC-1:poker-1', seatIndex: 0, buyInChips: 500, clientSeed: '' })).toMatchObject({
      code: 'TABLE_NOT_FOUND',
    });
    host.close();
    guest.close();
  });

  it('plays poker over sockets with fog-of-war, disconnect grace, reconnect restore and auto-check', async () => {
    const TABLE = 'PUBLIC-1:poker-1';
    const c1 = await client();
    const c2 = await client();
    const p1State = await joinPublic(c1, 'sock-p1');
    expect(p1State.sessionToken).toBeTruthy();
    await joinPublic(c2, 'sock-p2');
    expect(isRejected(await c1.request('sit_at_seat', { tableId: TABLE, seatIndex: 0, buyInChips: 1_000, clientSeed: 'c1' }))).toBe(false);
    expect(isRejected(await c2.request('sit_at_seat', { tableId: TABLE, seatIndex: 1, buyInChips: 1_000, clientSeed: 'c2' }))).toBe(false);
    expect(await c2.request('sit_at_seat', { tableId: TABLE, seatIndex: 2, buyInChips: 1_000, clientSeed: '' })).toMatchObject({
      code: 'ALREADY_SEATED',
    });

    const m1 = c1.mark();
    const m2 = c2.mark();
    const dealAck = await c1.request('deal_cards', { tableId: TABLE, clientSeed: 'fresh-seed' });
    expect(isRejected(dealAck)).toBe(false);
    const handId = (dealAck as ActionAckEvent).handId!;
    expect(handId).toBe('PUBLIC-1:poker-1-hand-1');

    const commit1 = await c1.waitFor('seed_commitment', () => true, m1);
    const commit2 = await c2.waitFor('seed_commitment', () => true, m2);
    expect(commit1.serverSeedHash).toBe(commit2.serverSeedHash);
    const dealt = await c1.waitFor('deal_cards', (d) => d.handId === handId, m1);
    expect(dealt.yourCards).toHaveLength(2);
    expect(dealt.yourCards!.every((c) => c.faceUp)).toBe(true);
    const c2View = await c2.waitFor('table_snapshot', (s) => s.handId === handId && s.phase === 'BETTING_LOOP', m2);
    expect(c2View.seats[0].cards.every((c) => !c.faceUp)).toBe(true); // opponent masked
    expect(c2View.seats[1].cards.every((c) => c.faceUp)).toBe(true); // own cards visible
    expect(c2View.activeSeatIndex).toBe(0);

    // --- p1 drops mid-betting-round on their own turn
    const m2b = c2.mark();
    const droppedAt = Date.now();
    c1.close();
    const disc = await c2.waitFor('player_disconnected', (d) => d.playerId === 'sock-p1', m2b);
    expect(disc).toMatchObject({ tableId: TABLE, seatIndex: 0 });
    expect(disc.graceExpiresAtMs).toBeGreaterThanOrEqual(droppedAt + GRACE_MS - 50);
    expect(disc.graceExpiresAtMs).toBeLessThanOrEqual(Date.now() + GRACE_MS);

    // --- an impersonator without p1's sessionToken is rejected
    const attacker = await client();
    const hijackAttempt = await attacker.request('join_lobby', {
      playerId: 'sock-p1',
      displayName: 'Mallory',
      avatarPreset: 'fedora',
      lobbyType: 'public',
      roomCode: 'PUBLIC-1',
    });
    expect(hijackAttempt).toMatchObject({ event: 'join_lobby', code: 'INVALID_SESSION' });
    attacker.close();

    // --- reconnect with the same playerId and valid sessionToken before grace expiry
    const c1b = await client();
    const m1b = c1b.mark();
    const m2c = c2.mark();
    const rejoin = await c1b.request('join_lobby', {
      playerId: 'sock-p1',
      sessionToken: p1State.sessionToken,
      displayName: 'N-sock-p1',
      avatarPreset: 'fedora',
      lobbyType: 'public',
      roomCode: 'PUBLIC-1',
    });
    expect(isRejected(rejoin)).toBe(false);
    expect(await c2.waitFor('player_reconnected', (r) => r.playerId === 'sock-p1', m2c)).toEqual({
      tableId: TABLE,
      seatIndex: 0,
      playerId: 'sock-p1',
    });
    const restored = await c1b.waitFor('table_snapshot', (s) => s.tableId === TABLE, m1b);
    expect(restored.seats[0].cards).toEqual(dealt.yourCards);
    expect(restored.seats[0].status).toBe('ACTIVE');
    expect(restored.seats[1].cards.every((c) => !c.faceUp)).toBe(true);

    // grace timer was cancelled: waiting past it must not fold p1
    await new Promise((r) => setTimeout(r, GRACE_MS + 150));
    const call = await c1b.request('player_action', { tableId: TABLE, handId, action: 'CALL' });
    expect(call).toMatchObject({ event: 'player_action', handId });

    // --- now p2 (BB, may check) drops and lets grace expire -> server auto-CHECKs
    const m1c = c1b.mark();
    c2.close();
    await c1b.waitFor('player_disconnected', (d) => d.playerId === 'sock-p2', m1c);
    const prompt = await c1b.waitFor('turn_prompt', (p) => p.seatIndex === 0 && p.validActions.includes('CHECK'), m1c, GRACE_MS + 2_000);
    expect(prompt.handId).toBe(handId);
    const flop = await c1b.waitFor('table_snapshot', (s) => s.street === 'FLOP' && s.activeSeatIndex === 0, m1c);
    expect(flop.communityCards).toHaveLength(3);
    expect(flop.seats[1].status).toBe('DISCONNECTED');
    expect(flop.seats[1].lastAction).toBe('CHECK');

    // p1 folds; the abandoned seat is vacated once the hand settles
    const m1d = c1b.mark();
    expect(isRejected(await c1b.request('player_action', { tableId: TABLE, handId, action: 'FOLD' }))).toBe(false);
    const settled = await c1b.waitFor('pot_settlement', (p) => p.handId === handId, m1d);
    expect(settled.awards[0].winnerSeats).toEqual([1]);
    const reveal = await c1b.waitFor('seed_reveal', (r) => r.handId === handId, m1d);
    expect(reveal.deckOrder).toHaveLength(52);
    const after = await c1b.waitFor(
      'lobby_state',
      (s) => s.tables.find((t) => t.tableId === TABLE)?.occupiedSeats === 1,
      m1d
    );
    expect(after.players.map((p) => p.playerId)).not.toContain('sock-p2');
    // Winning the hand also completes the one-time "First Blood at the Felt" mission.
    await server.progression.idle();
    const firstBlood = MISSION_CATALOG.find((m) => m.id === 'first-blood')!.rewardChips;
    expect(await server.store.getBalance('global', 'sock-p2')).toBe(9_000 + 1_020 + firstBlood);
  });

  it('spins slots over the socket and acknowledges with the spin id', async () => {
    const c = await client();
    await joinPublic(c, 'slot-fan');
    const since = c.mark();
    const ack = await c.request('slot_spin', { machineId: 'PUBLIC-1:slots-1', betAmount: 50, useFreeSpin: false, clientSeed: 'abc' });
    expect(isRejected(ack)).toBe(false);
    const result = await c.waitFor('slot_spin_result', () => true, since);
    expect((ack as ActionAckEvent).handId).toBe(result.spinId);
    expect(result.reels).toHaveLength(3);
    expect(result.newBalance).toBe(10_000 - 50 + result.payout);
    const free = await c.request('slot_spin', { machineId: 'PUBLIC-1:slots-1', betAmount: 0, useFreeSpin: true, clientSeed: '' });
    expect(isRejected(free)).toBe(false);
    expect(await c.request('slot_spin', { machineId: 'PUBLIC-1:slots-1', betAmount: 1, useFreeSpin: false, clientSeed: '' })).toMatchObject({
      code: 'INVALID_INPUT',
    });
  });

  it('sync_state re-sends lobby and table state; spectators get fog-of-war snapshots', async () => {
    const c = await client();
    await joinPublic(c, 'watcher');
    const since = c.mark();
    c.send('spectate_table', { tableId: 'PUBLIC-1:blackjack-1', active: true });
    expect(await c.waitFor('action_ack', (a) => a.event === 'spectate_table', since)).toBeTruthy();
    const snap = await c.waitFor('table_snapshot', (s) => s.tableId === 'PUBLIC-1:blackjack-1', since);
    expect(snap.isSpectator).toBe(true);
    const m = c.mark();
    c.send('sync_state', { roomCode: 'PUBLIC-1', tableId: 'PUBLIC-1:teen-patti-1' });
    expect((await c.waitFor('lobby_state', () => true, m)).yourPlayerId).toBe('watcher');
    expect((await c.waitFor('table_snapshot', (s) => s.tableId === 'PUBLIC-1:teen-patti-1', m)).isSpectator).toBe(true);
    c.send('sync_state', { roomCode: 'PUBLIC-9' });
    expect(await c.waitFor('action_rejected', (r) => r.event === 'sync_state', m)).toMatchObject({ code: 'ROOM_NOT_FOUND' });
  });
  it('POST /api/economy/:id/reload tops up a busted player (closed loop) and pushes fresh lobby_state', async () => {
    let token = '';
    const post = (id: string, t: string | null = token) =>
      fetch(`${url}/api/economy/${encodeURIComponent(id)}/reload`, {
        method: 'POST',
        headers: t === null ? {} : { 'x-session-token': t },
      });
    // No live session for this player -> no token can match.
    expect((await post('nobody-here', null)).status).toBe(401);

    const c = await client();
    const joined = await joinPublic(c, 'buster');
    token = joined.sessionToken!;
    expect(token.length).toBeGreaterThanOrEqual(16);
    await server.progression.idle();
    // Session token is mandatory and must match the player.
    expect((await post('buster', null)).status).toBe(401);
    expect((await post('buster', 'x'.repeat(48))).status).toBe(403);
    const healthy = await post('buster');
    expect(healthy.status).toBe(409);
    expect(await healthy.json()).toMatchObject({ error: 'NOT_ELIGIBLE', bankroll: 10_000, threshold: 500, target: 2_500 });

    await server.store.adjustBalance('global', 'buster', -9_900);
    const since = c.mark();
    const ok = await post('buster');
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ playerId: 'buster', granted: 2_400, bankroll: 2_500, threshold: 500, target: 2_500 });
    expect((await c.waitFor('progression_updated', (e) => e.reason === 'house-reload', since)).bankroll).toBe(2_500);
    expect((await c.waitFor('lobby_state', (st) => st.yourChips === 2_500, since)).yourPlayerId).toBe('buster');
    expect((await fetch(`${url}/api/economy/buster`)).status).toBe(401);
    expect((await fetch(`${url}/api/economy/buster?sessionToken=wrong-token-0123456789`)).status).toBe(403);
    const profile = (await (
      await fetch(`${url}/api/economy/buster`, { headers: { 'x-session-token': token } })
    ).json()) as { bankroll: number };
    expect(profile.bankroll).toBe(2_500);
    const viaQuery = await fetch(`${url}/api/economy/buster?sessionToken=${encodeURIComponent(token)}`);
    expect(viaQuery.status).toBe(200);
    expect((await post('buster')).status).toBe(409);
  });

  it('GET /api/leaderboard returns public-safe rows sorted by XP or bankroll', async () => {
    const byXp = (await (await fetch(`${url}/api/leaderboard?limit=5`)).json()) as {
      sortBy: string;
      entries: Array<Record<string, unknown>>;
    };
    expect(byXp.sortBy).toBe('xp');
    expect(byXp.entries.length).toBeGreaterThan(0);
    expect(byXp.entries.length).toBeLessThanOrEqual(5);
    for (const e of byXp.entries) {
      expect(Object.keys(e).sort()).toEqual(['avatarPreset', 'bankroll', 'displayName', 'rank', 'xpLevel']);
    }
    const byBankroll = (await (await fetch(`${url}/api/leaderboard?sortBy=bankroll&limit=50`)).json()) as {
      entries: Array<{ bankroll: number; rank: number }>;
    };
    const rolls = byBankroll.entries.map((e) => e.bankroll);
    expect(rolls).toEqual([...rolls].sort((a, b) => b - a));
    expect(byBankroll.entries.map((e) => e.rank)).toEqual(byBankroll.entries.map((_, i) => i + 1));
  });
});
