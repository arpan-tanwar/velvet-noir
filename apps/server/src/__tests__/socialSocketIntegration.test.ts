import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import type {
  ActionAckEvent,
  ActionRejectedEvent,
  ClientToServerEvents,
  ServerToClientEvents,
} from '@velvet-noir/shared-events';
import { startVelvetNoirServer, type ServerBundle } from '../index';
import { InMemoryStateStore } from '../state/stateStore';
import { silentLogger } from './helpers';

type Events = ServerToClientEvents;
type EventName = keyof Events;
type Payload<E extends EventName> = Parameters<Events[E]>[0];
type Reply = ActionAckEvent | ActionRejectedEvent;
const isRejected = (r: Reply): r is ActionRejectedEvent => 'code' in r;

class Client {
  readonly log: Array<{ event: string; payload: unknown }> = [];
  private waiters: Array<() => void> = [];
  constructor(readonly socket: ClientSocket<ServerToClientEvents, ClientToServerEvents>) {
    socket.onAny((event: string, payload: unknown) => {
      this.log.push({ event, payload });
      for (const w of this.waiters) w();
    });
  }
  static async connect(url: string): Promise<Client> {
    const socket: ClientSocket<ServerToClientEvents, ClientToServerEvents> = connectClient(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    return new Client(socket);
  }
  mark(): number {
    return this.log.length;
  }
  waitFor<E extends EventName>(event: E, pred: (p: Payload<E>) => boolean = () => true, since = 0, timeoutMs = 3_000): Promise<Payload<E>> {
    return new Promise((resolve, reject) => {
      const check = () => {
        for (let i = since; i < this.log.length; i++) {
          const e = this.log[i];
          if (e.event === event && pred(e.payload as Payload<E>)) {
            cleanup();
            resolve(e.payload as Payload<E>);
            return;
          }
        }
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`timed out waiting for ${event}`));
      }, timeoutMs);
      const waiter = () => check();
      const cleanup = () => {
        clearTimeout(timer);
        this.waiters = this.waiters.filter((w) => w !== waiter);
      };
      this.waiters.push(waiter);
      check();
    });
  }
  seen(event: EventName, since = 0): unknown[] {
    return this.log.slice(since).filter((e) => e.event === event).map((e) => e.payload);
  }
  request(event: keyof ClientToServerEvents, payload: unknown): Promise<Reply> {
    return new Promise((resolve) => {
      (this.socket.emit as unknown as (e: string, p: unknown, ack: (r: Reply) => void) => void)(event, payload, resolve);
    });
  }
  close(): void {
    this.socket.disconnect();
  }
}

describe('Socket.io: roulette, chat, toast, tips, cosmetics, sit-out, queue', () => {
  let server: ServerBundle & { port: number };
  let url: string;
  const clients: Client[] = [];

  const join = async (playerId: string) => {
    const c = await Client.connect(url);
    clients.push(c);
    const r = await c.request('join_lobby', { playerId, displayName: `N-${playerId}`, avatarPreset: 'fedora', lobbyType: 'public' });
    expect(isRejected(r)).toBe(false);
    await c.waitFor('lobby_state', (s) => s.yourPlayerId === playerId);
    return c;
  };

  beforeAll(async () => {
    server = await startVelvetNoirServer({
      port: 0,
      host: '127.0.0.1',
      store: new InMemoryStateStore(),
      logger: silentLogger,
      graceMs: 400,
      chatCooldownMs: 200,
      toastCooldownMs: 0,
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

  it('roulette_bet / roulette_spin over the wire', async () => {
    const a = await join('rl-a');
    const tableId = 'PUBLIC-1:roulette-1';
    expect(isRejected(await a.request('roulette_bet', { tableId, betType: 'STRAIGHT', numbers: [40], amount: 10 }))).toBe(true);
    const bet = await a.request('roulette_bet', { tableId, betType: 'RED', amount: 100 });
    expect(bet).toMatchObject({ event: 'roulette_bet', handId: expect.stringContaining('roulette-1-rl-') });
    await a.waitFor('table_snapshot', (s) => s.tableId === tableId && (s.rouletteBets?.length ?? 0) === 1);
    await a.waitFor('table_chip_event', (c) => c.tableId === tableId && c.amount === 100);
    const since = a.mark();
    expect(isRejected(await a.request('roulette_spin', { tableId, clientSeed: 'lucky' }))).toBe(false);
    const result = await a.waitFor('roulette_result', (r) => r.tableId === tableId, since);
    expect(result.bets).toHaveLength(1);
    expect(result.newBalances['rl-a']).toBe(10_000 - 100 + result.totalPayouts['rl-a']!);
    // lobby_state refreshes the wallet (a win may also complete First Blood, adding mission chips).
    const nb = result.newBalances['rl-a']!;
    const won = result.totalPayouts['rl-a']! > 0;
    await a.waitFor('lobby_state', (s) => s.yourChips === nb || (won && s.yourChips > nb), since);
    // sync_state can target the roulette table.
    const s2 = a.mark();
    a.socket.emit('sync_state', { roomCode: 'PUBLIC-1', tableId });
    await a.waitFor('table_snapshot', (s) => s.tableId === tableId && (s.rouletteHistory?.length ?? 0) >= 1, s2);
  });

  it('floor chat is broadcast to the lobby, table chat to the table, and rate-limited', async () => {
    const a = await join('chat-a');
    const b = await join('chat-b');
    const sinceB = b.mark();
    expect(isRejected(await a.request('table_chat', { roomCode: 'PUBLIC-1', message: '  evening,\n detective ' }))).toBe(false);
    const msg = await b.waitFor('chat_message', (m) => m.playerId === 'chat-a', sinceB);
    expect(msg).toMatchObject({ roomCode: 'PUBLIC-1', displayName: 'N-chat-a', message: 'evening, detective' });
    expect(msg.tableId).toBeUndefined();
    expect(msg.isBot).toBeUndefined();

    // Too fast.
    expect(await a.request('table_chat', { roomCode: 'PUBLIC-1', message: 'again' })).toMatchObject({ code: 'RATE_LIMITED' });
    await new Promise((r) => setTimeout(r, 220));

    // Table chat: only the table audience (a spectates poker; b does not).
    expect(isRejected(await a.request('spectate_table', { tableId: 'PUBLIC-1:poker-1', active: true }))).toBe(false);
    const sinceA = a.mark();
    const sinceB2 = b.mark();
    expect(isRejected(await a.request('table_chat', { roomCode: 'PUBLIC-1', tableId: 'PUBLIC-1:poker-1', message: 'gl all' }))).toBe(false);
    await a.waitFor('chat_message', (m) => m.tableId === 'PUBLIC-1:poker-1', sinceA);
    await new Promise((r) => setTimeout(r, 50));
    expect(b.seen('chat_message', sinceB2)).toHaveLength(0);

    expect(await a.request('table_chat', { roomCode: 'PUBLIC-1', message: 'x'.repeat(161) })).toMatchObject({ code: 'INVALID_INPUT' });
    expect(await a.request('table_chat', { roomCode: 'PUBLIC-2', message: 'hi' })).toMatchObject({ code: 'ROOM_NOT_FOUND' });
  });

  it('order_bar_drink + toast_glass + tip_dealer broadcast to the floor', async () => {
    const a = await join('bar-a');
    const b = await join('bar-b');
    expect(isRejected(await a.request('order_bar_drink', { roomCode: 'PUBLIC-1', drinkId: 'velvet-negroni' }))).toBe(false);
    const since = b.mark();
    expect(isRejected(await a.request('toast_glass', { roomCode: 'PUBLIC-1' }))).toBe(false);
    const toast = await b.waitFor('glass_toasted', (t) => t.playerId === 'bar-a', since);
    expect(toast.drinkName).toBe('Velvet Negroni');

    // Tip XP scales with the tip (>= 25 chips earns XP), so tip 50.
    const tip = await a.request('tip_dealer', { tableId: 'PUBLIC-1:blackjack-1', amount: 50 });
    expect(isRejected(tip)).toBe(false);
    const tipped = await b.waitFor('dealer_tipped', (t) => t.playerId === 'bar-a', since);
    expect(tipped).toMatchObject({ amount: 50, newBalance: 10_000 - 50 - 50 });
    await a.waitFor('progression_updated', (p) => p.reason === 'dealer-tip');
    expect(await a.request('tip_dealer', { tableId: 'PUBLIC-1:blackjack-1', amount: 5_000 })).toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('equip_cosmetic validates ownership and broadcasts cosmetics_equipped', async () => {
    const a = await join('eq-a');
    expect(await a.request('equip_cosmetic', { slot: 'cuffs', itemId: 'crimson-cuffs' })).toMatchObject({ code: 'INVALID_ACTION' });
    await server.economy.grantCosmetics('eq-a', ['crimson-cuffs']);
    const since = a.mark();
    expect(isRejected(await a.request('equip_cosmetic', { slot: 'cuffs', itemId: 'crimson-cuffs' }))).toBe(false);
    await a.waitFor('cosmetics_equipped', (e) => e.playerId === 'eq-a' && e.equippedCosmetics.cuffs === 'crimson-cuffs', since);
    const state = await a.waitFor('lobby_state', (s) => s.equippedCosmetics?.cuffs === 'crimson-cuffs', since);
    expect(state.players.find((p) => p.playerId === 'eq-a')?.equippedCosmetics).toEqual({ cuffs: 'crimson-cuffs' });
    expect(await a.request('equip_cosmetic', { slot: 'hat', itemId: 'crimson-cuffs' })).toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('toggle_sit_out and queue_for_seat over the wire', async () => {
    const a = await join('so-a');
    const tableId = 'PUBLIC-1:blackjack-1';
    expect(await a.request('toggle_sit_out', { tableId, sitOut: true })).toMatchObject({ code: 'NOT_SEATED' });
    expect(isRejected(await a.request('sit_at_seat', { tableId, seatIndex: 4, buyInChips: 500, clientSeed: 's' }))).toBe(false);
    const since = a.mark();
    expect(isRejected(await a.request('toggle_sit_out', { tableId, sitOut: true }))).toBe(false);
    await a.waitFor('table_snapshot', (s) => s.tableId === tableId && s.seats[4]?.isSittingOut === true, since);

    const b = await join('so-b');
    const sinceB = b.mark();
    expect(isRejected(await b.request('queue_for_seat', { tableId, join: true }))).toBe(false);
    // Blackjack has free seats: the offer arrives straight away.
    const offer = await b.waitFor('seat_open_offer', (o) => o.tableId === tableId, sinceB);
    expect(offer.expiresAtMs).toBeGreaterThan(Date.now() - 1_000);
    expect(await b.request('queue_for_seat', { tableId: 'PUBLIC-1:slots-1', join: true })).toMatchObject({ code: 'INVALID_ACTION' });
  });
});
