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

const TIMINGS = {
  turnTimeoutMs: 10_000,
  autoStartDelayMs: null,
  settlementDelayMs: 100,
  bettingWindowMs: null,
  autopilotActDelayMs: 0,
  rouletteSettlementDelayMs: 100,
};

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

describe('Socket.io: Wave 2A (stage, bar, lounge, mini-games, wheel, shop, VIP, rebuy, roulette QoL)', () => {
  let server: ServerBundle & { port: number };
  let url: string;
  const clients: Client[] = [];

  const join = async (playerId: string, u = url) => {
    const c = await Client.connect(u);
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
      timings: TIMINGS,
      // Default cooldowns stay on (rate limiting is under test) except where a test chains calls.
      actionCooldownsMs: { stage_applaud: 0, sit_lounge: 0 },
    });
    url = `http://127.0.0.1:${server.port}`;
  });

  afterAll(async () => {
    for (const c of clients) c.close();
    await server.close();
  });

  it('join_lobby delivers the live stage, lounge occupancy and next-round seed commitments', async () => {
    const a = await join('w-join');
    const stage = await a.waitFor('stage_show_state');
    expect(stage).toMatchObject({ roomCode: 'PUBLIC-1', phase: 'OPENING', title: 'Velvet Midnight Quartet' });
    const lounge = await a.waitFor('lounge_occupancy');
    expect(lounge.spots.length).toBe(15);
    for (const t of ['PUBLIC-1:slots-1', 'PUBLIC-1:baccarat-1', 'PUBLIC-1:dice-1']) {
      expect((await a.waitFor('seed_commitment', (c) => c.tableId === t)).serverSeedHash).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('rate limits slot_spin, tip_dealer and stage_tip per player', async () => {
    const a = await join('w-rate');
    const spin = { machineId: 'PUBLIC-1:slots-1', betAmount: 50, useFreeSpin: false, clientSeed: '' };
    expect(isRejected(await a.request('slot_spin', spin))).toBe(false);
    expect(await a.request('slot_spin', spin)).toMatchObject({ code: 'RATE_LIMITED' });
    expect(isRejected(await a.request('tip_dealer', { tableId: 'PUBLIC-1:blackjack-1', amount: 25 }))).toBe(false);
    expect(await a.request('tip_dealer', { tableId: 'PUBLIC-1:blackjack-1', amount: 25 })).toMatchObject({ code: 'RATE_LIMITED' });
    expect(isRejected(await a.request('stage_tip', { roomCode: 'PUBLIC-1', amount: 50 }))).toBe(false);
    expect(await a.request('stage_tip', { roomCode: 'PUBLIC-1', amount: 50 })).toMatchObject({ code: 'RATE_LIMITED' });
    // Invalid payloads are rejected before (and without consuming) the cooldown.
    expect(await a.request('stage_tip', { roomCode: 'PUBLIC-1', amount: 1 })).toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('stage_tip / stage_applaud reach the whole floor', async () => {
    const a = await join('w-fan');
    const b = await join('w-crowd');
    const since = b.mark();
    expect(isRejected(await a.request('stage_tip', { roomCode: 'PUBLIC-1', amount: 75 }))).toBe(false);
    const tipped = await b.waitFor('stage_tipped', (t) => t.playerId === 'w-fan', since);
    expect(tipped).toMatchObject({ amount: 75, newBalance: 10_000 - 75 });
    await b.waitFor('stage_show_state', (s) => s.topTipperName !== null, since);
    expect(isRejected(await a.request('stage_applaud', { roomCode: 'PUBLIC-1' }))).toBe(false);
    expect((await b.waitFor('stage_applauded', (e) => e.playerId === 'w-fan', since)).applauseCount).toBeGreaterThanOrEqual(1);
  });

  it('bar ritual: absinthe, sips, rounds', async () => {
    const a = await join('w-bar-a');
    const b = await join('w-bar-b');
    expect(isRejected(await a.request('order_bar_drink', { roomCode: 'PUBLIC-1', drinkId: 'midnight-absinthe' }))).toBe(false);
    const since = b.mark();
    expect(isRejected(await a.request('sip_drink', { roomCode: 'PUBLIC-1' }))).toBe(false);
    expect(await b.waitFor('drink_sipped', (e) => e.playerId === 'w-bar-a', since)).toMatchObject({ drinkId: 'midnight-absinthe', sipsLeft: 2, finished: false });
    expect(await a.request('sip_drink', { roomCode: 'PUBLIC-1' })).toMatchObject({ code: 'RATE_LIMITED' });
    const round = await b.request('order_bar_round', { roomCode: 'PUBLIC-1', drinkId: 'velvet-negroni', recipientPlayerIds: ['w-bar-a'] });
    expect(isRejected(round)).toBe(false);
    const served = await a.waitFor('bar_round_served', (e) => e.buyerPlayerId === 'w-bar-b');
    expect(served).toMatchObject({ recipientPlayerIds: ['w-bar-b', 'w-bar-a'], totalCost: 100, newBalance: 10_000 - 100 });
    const state = await a.waitFor('lobby_state', (s) => s.players.some((p) => p.playerId === 'w-bar-a' && p.heldDrinkId === 'velvet-negroni'));
    expect(state.players.find((p) => p.playerId === 'w-bar-b')?.heldDrinkId).toBe('velvet-negroni');
    expect(await b.request('order_bar_drink', { roomCode: 'PUBLIC-1', drinkId: 'moonshine' })).toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('lounge seating over the wire, cleared when the player sits at a table', async () => {
    const a = await join('w-lounge');
    const b = await join('w-lounge-2');
    const since = b.mark();
    expect(isRejected(await a.request('sit_lounge', { roomCode: 'PUBLIC-1', spotId: 'show-seat-3' }))).toBe(false);
    await b.waitFor('lounge_occupancy', (o) => o.spots.some((s) => s.spotId === 'show-seat-3' && s.playerId === 'w-lounge'), since);
    expect(await b.request('sit_lounge', { roomCode: 'PUBLIC-1', spotId: 'show-seat-3' })).toMatchObject({ code: 'SEAT_OCCUPIED' });
    await b.waitFor('lobby_state', (s) => s.players.some((p) => p.playerId === 'w-lounge' && p.loungeSpotId === 'show-seat-3'), since);
    const s2 = b.mark();
    expect(isRejected(await a.request('sit_at_seat', { tableId: 'PUBLIC-1:teen-patti-1', seatIndex: 4, buyInChips: 500 }))).toBe(false);
    await b.waitFor('lounge_occupancy', (o) => o.spots.every((s) => s.playerId !== 'w-lounge'), s2);
  });

  it('baccarat_play and dice_play settle wallet-direct with acks', async () => {
    const a = await join('w-games');
    const bac = await a.request('baccarat_play', { bets: [{ type: 'PLAYER', amount: 100 }], clientSeed: 'abc' });
    expect(isRejected(bac)).toBe(false);
    const br = await a.waitFor('baccarat_result');
    expect((bac as ActionAckEvent).handId).toBe(br.roundId);
    expect(br.newBalance).toBe(10_000 + br.netChipDelta);
    const dice = await a.request('dice_play', { bets: [{ type: 'OVER_7', amount: 50 }, { type: 'SNAKE_EYES', amount: 10 }] });
    expect(isRejected(dice)).toBe(false);
    const dr = await a.waitFor('dice_result');
    // A baccarat win may also complete First Blood (+2,500 mission chips) in between.
    const firstBlood = 2_500;
    expect([br.newBalance + dr.netChipDelta, br.newBalance + dr.netChipDelta + firstBlood]).toContain(dr.newBalance);
    expect(await a.request('dice_play', { bets: [{ type: 'SEVENS', amount: 50 }] })).toMatchObject({ code: 'INVALID_INPUT' });
    expect(await a.request('baccarat_play', { bets: [{ type: 'TIE', amount: 10 }, { type: 'TIE', amount: 10 }] })).toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('daily wheel, shop, VIP and mission claims over the wire', async () => {
    const a = await join('w-perks');
    expect(isRejected(await a.request('daily_wheel_spin', { clientSeed: 'spin' }))).toBe(false);
    const wheel = await a.waitFor('daily_wheel_result');
    expect(wheel.dailyStreak).toBe(1);
    await new Promise((r) => setTimeout(r, 1_050));
    expect(await a.request('daily_wheel_spin', {})).toMatchObject({ code: 'RATE_LIMITED' });

    expect(isRejected(await a.request('shop_buy_cosmetic', { itemId: 'havana-cigar', equip: true }))).toBe(false);
    const bought = await a.waitFor('cosmetic_purchased');
    expect(bought).toMatchObject({ item: { id: 'havana-cigar' }, equippedCosmetics: { prop: 'havana-cigar' } });
    await a.waitFor('cosmetics_equipped', (e) => e.playerId === 'w-perks' && e.equippedCosmetics.prop === 'havana-cigar');

    expect(isRejected(await a.request('vip_upgrade', {}))).toBe(false);
    expect((await a.waitFor('vip_status')).vipTier).toBe('bronze');
    expect(await a.request('vip_upgrade', { targetTier: 'platinum' })).toMatchObject({ code: 'INVALID_INPUT' });

    expect(await a.request('claim_mission', { missionId: 'first-blood' })).toMatchObject({ code: 'INVALID_STATE' });
    expect(await a.request('claim_mission', { missionId: 'Bad Id!' })).toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('table_rebuy and roulette clear / undo / rebet over the wire', async () => {
    const a = await join('w-qol');
    expect(isRejected(await a.request('sit_at_seat', { tableId: 'PUBLIC-1:blackjack-1', seatIndex: 2, buyInChips: 500 }))).toBe(false);
    expect(isRejected(await a.request('table_rebuy', { tableId: 'PUBLIC-1:blackjack-1', amount: 250 }))).toBe(false);
    await a.waitFor('table_snapshot', (s) => s.tableId === 'PUBLIC-1:blackjack-1' && s.seats[2]?.chips === 750);
    expect(await a.request('table_rebuy', { tableId: 'PUBLIC-1:blackjack-1', amount: 0 })).toMatchObject({ code: 'INVALID_INPUT' });

    const tableId = 'PUBLIC-1:roulette-1';
    await a.request('roulette_bet', { tableId, betType: 'RED', amount: 100 });
    await a.request('roulette_bet', { tableId, betType: 'ODD', amount: 20 });
    expect(isRejected(await a.request('roulette_undo_bet', { tableId }))).toBe(false);
    await a.waitFor('table_snapshot', (s) => s.tableId === tableId && s.rouletteBets?.length === 1 && s.pot === 100);
    expect(isRejected(await a.request('roulette_clear_bets', { tableId }))).toBe(false);
    await a.waitFor('table_snapshot', (s) => s.tableId === tableId && s.pot === 0);
    expect(await a.request('roulette_rebet', { tableId })).toMatchObject({ code: 'INVALID_STATE' });
    await a.request('roulette_bet', { tableId, betType: 'BLACK', amount: 30 });
    const since = a.mark();
    expect(isRejected(await a.request('roulette_spin', { tableId }))).toBe(false);
    await a.waitFor('roulette_result', (r) => r.tableId === tableId, since);
    await a.waitFor('table_snapshot', (s) => s.tableId === tableId && s.phase === 'BETTING', since);
    expect(isRejected(await a.request('roulette_rebet', { tableId }))).toBe(false);
    await a.waitFor('table_snapshot', (s) => s.tableId === tableId && s.pot === 30);
  });

  it('player_action accepts BJ_SURRENDER', async () => {
    const a = await join('w-surrender');
    // Not seated -> rejected by the table, not by validation.
    expect(await a.request('player_action', { tableId: 'PUBLIC-1:blackjack-1', handId: '', action: 'BJ_SURRENDER' })).toMatchObject({
      code: 'NOT_SEATED',
    });
  });
});

describe('Server shutdown', () => {
  it('cashes seated stacks and open bets back to wallets (and the economy) on close()', async () => {
    const store = new InMemoryStateStore();
    const srv = await startVelvetNoirServer({ port: 0, host: '127.0.0.1', store, logger: silentLogger, graceMs: 400, timings: TIMINGS });
    const c = await Client.connect(`http://127.0.0.1:${srv.port}`);
    await c.request('join_lobby', { playerId: 'sd-1', displayName: 'SD', avatarPreset: 'fedora', lobbyType: 'public' });
    await c.waitFor('lobby_state');
    expect(isRejected(await c.request('sit_at_seat', { tableId: 'PUBLIC-1:poker-1', seatIndex: 0, buyInChips: 1_000 }))).toBe(false);
    expect(isRejected(await c.request('roulette_bet', { tableId: 'PUBLIC-1:roulette-1', betType: 'RED', amount: 200 }))).toBe(false);
    expect(await store.getBalance('global', 'sd-1')).toBe(8_800);
    c.close();
    const economy = srv.economy;
    await srv.close();
    expect(await store.getBalance('global', 'sd-1')).toBe(10_000);
    expect((await economy.getUser('sd-1'))?.bankroll).toBe(10_000);
  });
});
