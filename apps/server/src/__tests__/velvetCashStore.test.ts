import { afterEach, describe, expect, it } from 'vitest';
import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import {
  DEFAULT_STARTING_CASH,
  InMemoryEconomyRepository,
  STORE_BUNDLE_BY_ID,
  VELVET_CASH_RULES,
  velvetCashForWin,
} from '@velvet-noir/db';
import type {
  ActionAckEvent,
  ActionRejectedEvent,
  LobbyStateEvent,
  ProgressionUpdatedEvent,
  StorePurchasedEvent,
} from '@velvet-noir/shared-events';
import { startVelvetNoirServer, type StartOptions } from '../index';
import { GLOBAL_WALLET_SCOPE, InMemoryStateStore } from '../state/stateStore';
import { silentLogger } from './helpers';

/**
 * Velvet Cash (N$) Cashier integrity — zero real money anywhere. Every Collector Pack unlock
 * checks and debits Velvet Cash atomically, is charged and granted exactly once per
 * `requestId` (retries, double-clicks, socket + REST replays, wallet failures, process
 * death), and concurrent unlocks can never overdraw the balance.
 */

type Reply = ActionAckEvent | ActionRejectedEvent;
type Server = Awaited<ReturnType<typeof startVelvetNoirServer>>;

const cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanups.length > 0) await cleanups.pop()!();
});

class Client {
  readonly log: Array<{ event: string; payload: unknown }> = [];
  constructor(readonly socket: ClientSocket) {
    socket.onAny((event: string, payload: unknown) => this.log.push({ event, payload }));
  }
  request(event: string, payload: unknown): Promise<Reply> {
    return new Promise((resolve) => this.socket.emit(event, payload, resolve));
  }
  async waitFor<T>(event: string, pred: (p: T) => boolean = () => true, timeoutMs = 4_000): Promise<T> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const hit = this.log.find((e) => e.event === event && pred(e.payload as T));
      if (hit) return hit.payload as T;
      if (Date.now() > deadline) throw new Error(`timed out waiting for ${event}`);
      await new Promise((r) => setTimeout(r, 10));
    }
  }
}

async function boot(opts: StartOptions = {}): Promise<{ server: Server; url: string }> {
  const server = await startVelvetNoirServer({ port: 0, logger: silentLogger, ...opts });
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await server.close();
  };
  cleanups.push(close);
  return { server: { ...server, close } as Server, url: `http://127.0.0.1:${server.port}` };
}

async function join(url: string, playerId: string, sessionToken?: string): Promise<{ c: Client; state: LobbyStateEvent }> {
  const socket = connectClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
  cleanups.push(() => {
    socket.disconnect();
  });
  const c = new Client(socket);
  socket.emit('join_lobby', {
    playerId,
    displayName: playerId,
    avatarPreset: 'regular',
    lobbyType: 'public',
    ...(sessionToken ? { sessionToken } : {}),
  });
  const state = await c.waitFor<LobbyStateEvent>('lobby_state', (s) => s.yourPlayerId === playerId);
  return { c, state };
}

const PACK = STORE_BUNDLE_BY_ID['founders-velvet-pack'];
const VAULT = STORE_BUNDLE_BY_ID['high-roller-vault'];

/** A wallet store whose atomic op can be made to fail (transient outage / process death). */
function flakyStore(): InMemoryStateStore & { failNext: (n?: number) => void } {
  const store = new InMemoryStateStore() as InMemoryStateStore & { failNext: (n?: number) => void };
  const original = store.applyWalletOps.bind(store);
  let failures = 0;
  store.failNext = (n = 1) => {
    failures = n;
  };
  store.applyWalletOps = async (scope, playerId, ops, options) => {
    if (failures > 0) {
      failures -= 1;
      throw new Error('simulated wallet store outage');
    }
    return original(scope, playerId, ops, options);
  };
  return store;
}

describe('Cashier: Collector Packs unlocked with Velvet Cash (zero real money)', () => {
  it('every new account starts with N$25 and sees it in lobby_state', async () => {
    const economy = new InMemoryEconomyRepository();
    const { url } = await boot({ economy });
    const { state } = await join(url, 'rookie');
    expect(DEFAULT_STARTING_CASH).toBe(25);
    expect(state.yourCash).toBe(DEFAULT_STARTING_CASH);
    expect((await economy.getUser('rookie'))?.cashBalance).toBe(DEFAULT_STARTING_CASH);
  });

  it('rejects an unaffordable unlock with a clear message and changes nothing', async () => {
    const economy = new InMemoryEconomyRepository();
    const { server, url } = await boot({ economy });
    const { state } = await join(url, 'short');
    const r = await server.account.checkout('short', { bundleId: PACK.id, requestId: 'short-req-0001' });
    expect(r).toMatchObject({ ok: false, code: 'INSUFFICIENT_CASH' });
    if (!r.ok) expect(r.message).toMatch(/N\$50.*N\$25/);
    await server.progression.idle();
    const user = (await economy.getUser('short'))!;
    expect(user).toMatchObject({ cashBalance: 25, bankroll: state.yourChips, vipPassTier: 'bronze' });
    expect(await economy.listStorePurchases('short')).toEqual([]);
    // Nothing was charged, so the same requestId succeeds once the player has earned enough.
    await server.progression.grantCash('short', 25);
    expect(await server.account.checkout('short', { bundleId: PACK.id, requestId: 'short-req-0001' })).toMatchObject({
      ok: true,
      value: { cashSpent: 50, cashBalance: 0 },
    });
  });

  it('a requestId replay (REST or socket) never charges twice', async () => {
    const economy = new InMemoryEconomyRepository();
    const { server, url } = await boot({ economy });
    const { c, state } = await join(url, 'buyer');
    await server.progression.grantCash('buyer', 75); // N$100
    const input = { bundleId: PACK.id, mode: 'cash', requestId: 'buyer-req-0001' };
    const first = await server.account.checkout('buyer', input);
    expect(first).toMatchObject({ ok: true, value: { cashSpent: 50, cashBalance: 50, chipsGranted: PACK.bonusChips } });
    for (let i = 0; i < 3; i++) {
      expect(await server.account.checkout('buyer', input)).toMatchObject({ ok: true, value: { duplicate: true, cashSpent: 0 } });
    }
    expect(await c.request('store_purchase', input)).not.toHaveProperty('code');
    // The same id for a different pack is refused, not silently re-used.
    expect(await server.account.checkout('buyer', { ...input, bundleId: VAULT.id })).toMatchObject({ ok: false, code: 'REQUEST_ID_REUSED' });
    await server.progression.idle();
    expect((await economy.getUser('buyer'))!.cashBalance).toBe(50);
    expect(await server.store.getBalance(GLOBAL_WALLET_SCOPE, 'buyer')).toBe(state.yourChips + PACK.bonusChips);
    expect(economy.getLedgerEntries('buyer').filter((e) => e.reason === 'STORE_BUNDLE')).toEqual([
      expect.objectContaining({ chipDelta: PACK.bonusChips, cashDelta: -50, cashAfter: 50 }),
    ]);
    const purchased = await c.waitFor<StorePurchasedEvent>('store_purchased', (e) => e.cashSpent > 0);
    expect(purchased).toMatchObject({ mode: 'cash', granted: true, cashBalance: 50 });
  });

  it('concurrent unlocks with different requestIds can never overdraw the balance', async () => {
    const economy = new InMemoryEconomyRepository();
    const { server, url } = await boot({ economy });
    await join(url, 'racer');
    await server.progression.grantCash('racer', 155); // N$180: one Vault (150), never two
    const results = await Promise.all(
      ['race-req-000a', 'race-req-000b', 'race-req-000c'].map((requestId) =>
        server.account.checkout('racer', { bundleId: VAULT.id, requestId })
      )
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.code === 'INSUFFICIENT_CASH')).toHaveLength(2);
    await server.progression.idle();
    expect((await economy.getUser('racer'))!.cashBalance).toBe(30);
    expect(await economy.listStorePurchases('racer')).toHaveLength(1);
  });

  it('wallet write fails once during an unlock: retry credits chips exactly once and charges once', async () => {
    const economy = new InMemoryEconomyRepository();
    const store = flakyStore();
    const { server, url } = await boot({ economy, store });
    const { state } = await join(url, 'buyer');
    const initial = state.yourChips;
    await server.progression.grantCash('buyer', 75);
    const input = { bundleId: PACK.id, requestId: 'flaky-req-0001' };

    store.failNext();
    await expect(server.account.checkout('buyer', input)).rejects.toThrow(/outage/);
    // The repository committed (cash debited once, chips recorded); the hot wallet did not.
    expect((await economy.getUser('buyer'))).toMatchObject({ cashBalance: 50, bankroll: initial + PACK.bonusChips });
    expect(await store.getBalance(GLOBAL_WALLET_SCOPE, 'buyer')).toBe(initial);

    // A wallet -> DB mirror before the retry must not erase the grant: it reconciles first.
    server.progression.syncWallet('buyer');
    await server.progression.idle();
    expect(await store.getBalance(GLOBAL_WALLET_SCOPE, 'buyer')).toBe(initial + PACK.bonusChips);

    // The client's retry (same requestId) is a no-op for both currencies.
    for (let i = 0; i < 3; i++) {
      expect(await server.account.checkout('buyer', input)).toMatchObject({ ok: true, value: { duplicate: true, cashSpent: 0 } });
    }
    expect(await store.getBalance(GLOBAL_WALLET_SCOPE, 'buyer')).toBe(initial + PACK.bonusChips);
    expect((await economy.getUser('buyer'))).toMatchObject({ cashBalance: 50, bankroll: initial + PACK.bonusChips });
  });

  it('process dies between the DB write and the wallet write: restart reconciles on join, retry does not re-charge', async () => {
    const economy = new InMemoryEconomyRepository();
    const store = flakyStore(); // the Redis wallet store survives the restart
    const first = await boot({ economy, store });
    const { state } = await join(first.url, 'phoenix');
    const initial = state.yourChips;
    await first.server.progression.grantCash('phoenix', 75);
    const input = { bundleId: PACK.id, requestId: 'phoenix-req-01' };

    store.failNext(); // the wallet write never happens: the process "dies" here
    await expect(first.server.account.checkout('phoenix', input)).rejects.toThrow();
    await first.server.close();

    const second = await boot({ economy, store });
    const rejoin = await join(second.url, 'phoenix', state.sessionToken);
    expect(rejoin.state.yourChips).toBe(initial + PACK.bonusChips);
    expect(rejoin.state.yourCash).toBe(50);
    expect(await second.server.account.checkout('phoenix', input)).toMatchObject({ ok: true, value: { duplicate: true, cashSpent: 0 } });
    expect(await store.getBalance(GLOBAL_WALLET_SCOPE, 'phoenix')).toBe(initial + PACK.bonusChips);
    expect((await economy.getUser('phoenix'))).toMatchObject({ cashBalance: 50, bankroll: initial + PACK.bonusChips });
  });
});

describe('Earning Velvet Cash through play', () => {
  it('pays wins by size, N$15 per level, N$10 per mission and N$5-20 on the daily wheel', async () => {
    const economy = new InMemoryEconomyRepository();
    const { server, url } = await boot({ economy });
    const { c } = await join(url, 'earner');
    const cash = async () => (await economy.getUser('earner'))!.cashBalance;
    let expected = DEFAULT_STARTING_CASH;

    // A losing round pays nothing; a small win N$1; a 100+ win N$3; a 500+ win N$5.
    for (const [wagered, returned] of [
      [100, 0],
      [100, 150],
      [100, 250],
      [100, 900],
    ] as const) {
      server.progression.onMiniGameRound(
        'earner',
        { roomTier: 'bronze-floor', lobbyType: 'public', game: 'dice' },
        { handId: `dice-${wagered}-${returned}`, wagered, returned }
      );
      await server.progression.idle();
      expected += velvetCashForWin(returned - wagered);
    }
    // Hand XP may also have crossed a level or finished a mission: account for both.
    const user = (await economy.getUser('earner'))!;
    const levelCash = (user.xpLevel - 1) * VELVET_CASH_RULES.levelUp;
    const missionCash = economy.getLedgerEntries('earner').filter((e) => e.reason === 'MISSION_REWARD').length * VELVET_CASH_RULES.missionClaim;
    expect(await cash()).toBe(expected + levelCash + missionCash);
    expected = await cash();

    // Levelling: a big XP grant climbs several levels at N$15 each.
    const levelBefore = (await economy.getUser('earner'))!.xpLevel;
    await server.progression.awardXp('earner', 5_000);
    await server.progression.idle();
    const afterXp = (await economy.getUser('earner'))!;
    const missionsNow = economy.getLedgerEntries('earner').filter((e) => e.reason === 'MISSION_REWARD').length;
    expect(afterXp.xpLevel).toBeGreaterThan(levelBefore);
    expect(afterXp.cashBalance).toBe(
      expected +
        (afterXp.xpLevel - levelBefore) * VELVET_CASH_RULES.levelUp +
        (missionsNow - missionCash / VELVET_CASH_RULES.missionClaim) * VELVET_CASH_RULES.missionClaim
    );
    const update = await c.waitFor<ProgressionUpdatedEvent>('progression_updated', (e) => (e.cashEarned ?? 0) >= 15);
    expect(update.cashBalance).toBeGreaterThan(DEFAULT_STARTING_CASH);
    expected = afterXp.cashBalance;

    // Daily Lucky Wheel: N$5-20 on top of the regular prize.
    const spin = await server.progression.spinDailyWheel('earner');
    expect(spin.ok).toBe(true);
    if (spin.ok) {
      expect(spin.value.cash).toBeGreaterThanOrEqual(VELVET_CASH_RULES.wheelMin);
      expect(spin.value.cash).toBeLessThanOrEqual(VELVET_CASH_RULES.wheelMax);
      expect(spin.value.cashBalance).toBe(expected + spin.value.cash!);
      expected = spin.value.cashBalance!;
    }
    expect(await cash()).toBe(expected);
  });

  it('pays N$10 for an explicitly claimed mission', async () => {
    const economy = new InMemoryEconomyRepository();
    const first = await boot({ economy });
    const { state: firstState } = await join(first.url, 'claimer');
    const views = (await first.server.progression.view('claimer'))!.missions;
    const mission = views.find((m) => !m.claimed && m.metric !== 'REACH_LEVEL');
    expect(mission).toBeDefined();
    await first.server.close();

    // Mark it complete-but-unclaimed in the durable profile, then rejoin on a fresh server.
    const user = (await economy.getUser('claimer'))!;
    await economy.saveMissionProgress('claimer', {
      ...user.missionProgress,
      [mission!.id]: { current: mission!.target, completed: true, claimed: false },
    });
    const second = await boot({ economy });
    await join(second.url, 'claimer', firstState.sessionToken);
    const before = (await economy.getUser('claimer'))!;
    const res = await second.server.progression.claimMission('claimer', mission!.id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.rewardCash).toBe(
      VELVET_CASH_RULES.missionClaim +
        ((await economy.getUser('claimer'))!.xpLevel - before.xpLevel) * VELVET_CASH_RULES.levelUp
    );
    expect(res.value.cashBalance).toBe(before.cashBalance + res.value.rewardCash!);
    await second.server.progression.idle();
    expect((await economy.getUser('claimer'))!.cashBalance).toBeGreaterThanOrEqual(res.value.cashBalance!);
  });

  it('private rooms and bots earn no Velvet Cash', async () => {
    const economy = new InMemoryEconomyRepository();
    const { server, url } = await boot({ economy });
    await join(url, 'private-guy');
    server.progression.onMiniGameRound(
      'private-guy',
      { roomTier: 'bronze-floor', lobbyType: 'private', game: 'baccarat' },
      { handId: 'bacc-1', wagered: 100, returned: 1_000 }
    );
    await server.progression.idle();
    expect((await economy.getUser('private-guy'))!.cashBalance).toBe(DEFAULT_STARTING_CASH);
  });
});
