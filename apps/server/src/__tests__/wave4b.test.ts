import { afterEach, describe, expect, it } from 'vitest';
import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import { DEFAULT_STARTING_CASH, InMemoryEconomyRepository, STORE_BUNDLE_BY_ID } from '@velvet-noir/db';
import { JAZZ_SHOW_ACTS, type ActionAckEvent, type ActionRejectedEvent, type LobbyStateEvent } from '@velvet-noir/shared-events';
import { assertPersistence, PersistenceRequiredError, startVelvetNoirServer, type StartOptions } from '../index';
import { maskProfanity, moderateChatMessage } from '../socket/validation';
import { MiniGameService } from '../state/miniGames';
import { RecordingBroadcaster } from '../state/runtime';
import { STAGE_ACTS } from '../state/showManager';
import { InMemoryStateStore } from '../state/stateStore';
import { createHarness, silentLogger } from './helpers';

type Reply = ActionAckEvent | ActionRejectedEvent;
type Server = Awaited<ReturnType<typeof startVelvetNoirServer>>;

class Client {
  readonly log: Array<{ event: string; payload: unknown }> = [];
  private constructor(readonly socket: ClientSocket) {
    socket.onAny((event: string, payload: unknown) => this.log.push({ event, payload }));
  }
  static async connect(url: string): Promise<Client> {
    const socket = connectClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', () => resolve());
      socket.once('connect_error', reject);
    });
    return new Client(socket);
  }
  request(event: string, payload: unknown): Promise<Reply> {
    return new Promise((resolve) => this.socket.emit(event, payload, resolve));
  }
  async waitFor<T>(event: string, pred: (p: T) => boolean = () => true, timeoutMs = 3_000): Promise<T> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const hit = this.log.find((e) => e.event === event && pred(e.payload as T));
      if (hit) return hit.payload as T;
      if (Date.now() > deadline) throw new Error(`timed out waiting for ${event}`);
      await new Promise((r) => setTimeout(r, 10));
    }
  }
  close(): void {
    this.socket.disconnect();
  }
}

const TOKEN_A = 'token-A-0123456789abcdef';
const TOKEN_B = 'token-B-0123456789abcdef';

const servers: Server[] = [];
const clients: Client[] = [];

async function boot(economy: InMemoryEconomyRepository, extra: Partial<StartOptions> = {}) {
  const server = await startVelvetNoirServer({
    port: 0,
    host: '127.0.0.1',
    store: new InMemoryStateStore(),
    economy,
    logger: silentLogger,
    strictPersistence: false,
    ...extra,
  });
  servers.push(server);
  const url = `http://127.0.0.1:${server.port}`;
  const client = async () => {
    const c = await Client.connect(url);
    clients.push(c);
    return c;
  };
  return { server, url, client };
}

async function join(c: Client, playerId: string, sessionToken?: string): Promise<Reply> {
  return c.request('join_lobby', {
    playerId,
    displayName: `N-${playerId}`,
    avatarPreset: 'fedora',
    lobbyType: 'public',
    ...(sessionToken ? { sessionToken } : {}),
  });
}

const post = (url: string, path: string, body: unknown, token?: string) =>
  fetch(`${url}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { 'x-session-token': token } : {}) },
    body: JSON.stringify(body),
  });

afterEach(async () => {
  for (const c of clients.splice(0)) c.close();
  for (const s of servers.splice(0)) await s.close();
});

describe('persistent session auth (no account takeover after restart)', () => {
  it('binds the session token hash durably and rejects a different token after a restart', async () => {
    const economy = new InMemoryEconomyRepository();
    const first = await boot(economy);
    const c1 = await first.client();
    expect('code' in (await join(c1, 'alice', TOKEN_A))).toBe(false);
    c1.close();
    await first.server.close();
    servers.splice(servers.indexOf(first.server), 1);

    // Fresh process, same database: the in-memory token map is empty.
    const second = await boot(economy);
    const attacker = await second.client();
    expect(await join(attacker, 'alice', TOKEN_B)).toMatchObject({ event: 'join_lobby', code: 'INVALID_SESSION' });
    expect(await join(attacker, 'alice')).toMatchObject({ code: 'INVALID_SESSION' });
    // The impersonator never even renamed the victim.
    expect((await economy.getUser('alice'))!.displayName).toBe('N-alice');

    // REST endpoints are enforced from the persisted hash too.
    expect((await fetch(`${second.url}/api/economy/alice`, { headers: { 'x-session-token': TOKEN_B } })).status).toBe(403);
    expect((await fetch(`${second.url}/api/economy/alice`, { headers: { 'x-session-token': TOKEN_A } })).status).toBe(200);

    const owner = await second.client();
    expect('code' in (await join(owner, 'alice', TOKEN_A))).toBe(false);
  });

  it('a token-less first join that fails (wrong lobby) can still retry and receives its token', async () => {
    const { client } = await boot(new InMemoryEconomyRepository());
    const c = await client();
    const r1 = await c.request('join_lobby', { playerId: 'newbie', displayName: 'New', avatarPreset: 'fedora', lobbyType: 'private', roomCode: 'NOPE42' });
    expect(r1).toMatchObject({ code: 'ROOM_NOT_FOUND' });
    expect('code' in (await join(c, 'newbie'))).toBe(false);
    const state = await c.waitFor<LobbyStateEvent>('lobby_state');
    expect(state.sessionToken!.length).toBeGreaterThanOrEqual(16);
  });
});

describe('persisted VIP pass / wheel / XP boost + walletChips', () => {
  it('survives a restart with a wiped state store and exposes walletChips in lobby_state', async () => {
    const economy = new InMemoryEconomyRepository();
    const first = await boot(economy);
    const c1 = await first.client();
    await join(c1, 'vip', TOKEN_A);
    await c1.waitFor<LobbyStateEvent>('lobby_state');
    const spin = await first.server.progression.spinDailyWheel('vip');
    expect(spin.ok).toBe(true);
    await first.server.progression.grantCash('vip', 200);
    const bought = await post(first.url, '/api/store/checkout', { playerId: 'vip', bundleId: 'high-roller-vault', mode: 'cash', requestId: 'req-vip-0001' }, TOKEN_A);
    expect(bought.status).toBe(200);
    await first.server.progression.idle();
    const spunAt = spin.ok ? spin.value.ts : 0;
    c1.close();
    await first.server.close();
    servers.splice(0);

    const second = await boot(economy); // brand-new InMemoryStateStore (think: Redis flushed)
    const c2 = await second.client();
    await join(c2, 'vip', TOKEN_A);
    const state = await c2.waitFor<LobbyStateEvent>('lobby_state');
    expect(state.vipPassTier).toBe('gold');
    expect(state.lastWheelSpinAt).toBe(spunAt);
    expect(state.dailyStreak).toBe(1);
    expect(state.walletChips).toBe(state.yourChips);
    expect(state.walletChips).toBe((await economy.getUser('vip'))!.bankroll);
    // Velvet Cash is durable too: starter + wheel bonus + grant - N$150 pack.
    expect(state.yourCash).toBe((await economy.getUser('vip'))!.cashBalance);
    expect(state.yourCash).toBe(DEFAULT_STARTING_CASH + (spin.ok ? spin.value.cash ?? 0 : 0) + 200 - 150);
    // Cooldown persisted: a second spin is refused.
    expect(await second.server.progression.spinDailyWheel('vip')).toMatchObject({ ok: false });
  });
});

describe('account link & recovery', () => {
  it('links handle + PIN, recovers by PIN and by one-time code, rotates the token', async () => {
    const { url, client } = await boot(new InMemoryEconomyRepository());
    const c = await client();
    await join(c, 'linker', TOKEN_A);
    await c.waitFor<LobbyStateEvent>('lobby_state');

    expect((await post(url, '/api/account/link', { playerId: 'linker', handle: 'Noir_Fan', pin: '1234' })).status).toBe(401);
    expect((await post(url, '/api/account/link', { playerId: 'linker', handle: 'x', pin: '1234' }, TOKEN_A)).status).toBe(400);
    expect((await post(url, '/api/account/link', { playerId: 'linker', handle: 'Noir_Fan', pin: '12' }, TOKEN_A)).status).toBe(400);
    const linked = await post(url, '/api/account/link', { playerId: 'linker', handle: 'Noir_Fan', pin: '1234' }, TOKEN_A);
    expect(linked.status).toBe(200);
    const { handle, recoveryCode } = (await linked.json()) as { handle: string; recoveryCode: string };
    expect(handle).toBe('noir_fan');
    expect(recoveryCode).toMatch(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/);

    expect((await post(url, '/api/account/recover', { handleOrRecoveryCode: 'noir_fan', pin: '9999' })).status).toBe(401);
    const byPin = await post(url, '/api/account/recover', { handleOrRecoveryCode: 'Noir_Fan', pin: '1234' });
    expect(byPin.status).toBe(200);
    const rec = (await byPin.json()) as { playerId: string; sessionToken: string };
    expect(rec.playerId).toBe('linker');
    // Old device token is revoked; the fresh one works.
    expect((await fetch(`${url}/api/economy/linker`, { headers: { 'x-session-token': TOKEN_A } })).status).toBe(403);
    expect((await fetch(`${url}/api/economy/linker`, { headers: { 'x-session-token': rec.sessionToken } })).status).toBe(200);

    const byCode = await post(url, '/api/account/recover', { handleOrRecoveryCode: recoveryCode.toLowerCase() });
    expect(byCode.status).toBe(200);
    // One-time: burned after use.
    expect((await post(url, '/api/account/recover', { handleOrRecoveryCode: recoveryCode })).status).toBe(401);
  });

  it('rate limits recovery attempts (PIN brute force)', async () => {
    const { url } = await boot(new InMemoryEconomyRepository(), { recoverLimit: { maxAttempts: 5, windowMs: 60_000 } });
    for (let i = 0; i < 5; i++) {
      expect((await post(url, '/api/account/recover', { handleOrRecoveryCode: 'victim', pin: String(1000 + i) })).status).toBe(401);
    }
    const blocked = await post(url, '/api/account/recover', { handleOrRecoveryCode: 'victim', pin: '1005' });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBeTruthy();
  });
});

describe('Cashier checkout (Velvet Cash only)', () => {
  it('unlocks with Velvet Cash: VIP, STORE_BUNDLE chips and cosmetics exactly once per requestId', async () => {
    const economy = new InMemoryEconomyRepository();
    const { url, server, client } = await boot(economy);
    const c = await client();
    await join(c, 'buyer', TOKEN_A);
    await c.waitFor<LobbyStateEvent>('lobby_state');
    await server.progression.idle();
    const before = (await economy.getUser('buyer'))!.bankroll;
    const bundle = STORE_BUNDLE_BY_ID['founders-velvet-pack'];
    const body = { playerId: 'buyer', bundleId: bundle.id, mode: 'cash', requestId: 'req-0000-0001' };

    expect((await post(url, '/api/store/checkout', body)).status).toBe(401);
    expect((await post(url, '/api/store/checkout', { ...body, bundleId: 'nope' }, TOKEN_A)).status).toBe(400);
    // N$25 starter < N$50: refused, nothing charged, and the same requestId may retry later.
    const poor = await post(url, '/api/store/checkout', body, TOKEN_A);
    expect(poor.status).toBe(409);
    expect(await poor.json()).toMatchObject({ ok: false, error: 'INSUFFICIENT_CASH' });
    expect((await economy.getUser('buyer'))!.cashBalance).toBe(DEFAULT_STARTING_CASH);

    await server.progression.grantCash('buyer', 75); // N$100
    const r1 = await post(url, '/api/store/checkout', body, TOKEN_A);
    expect(r1.status).toBe(200);
    expect(await r1.json()).toMatchObject({
      ok: true,
      mode: 'cash',
      granted: true,
      chipsGranted: bundle.bonusChips,
      vipPassTier: 'silver',
      newBalance: before + bundle.bonusChips,
      cashSpent: 50,
      cashBalance: 50,
    });
    const r2 = await post(url, '/api/store/checkout', body, TOKEN_A);
    expect(await r2.json()).toMatchObject({ ok: true, duplicate: true, cashSpent: 0, cashBalance: 50, newBalance: before + bundle.bonusChips });

    await server.progression.idle();
    const user = (await economy.getUser('buyer'))!;
    expect(user.bankroll).toBe(before + bundle.bonusChips);
    expect(user.cashBalance).toBe(50);
    expect(user.vipPassTier).toBe('silver');
    expect(user.unlockedCosmetics).toEqual(expect.arrayContaining([...bundle.cosmeticIds]));
    expect(economy.getLedgerEntries('buyer').filter((e) => e.reason === 'STORE_BUNDLE')).toHaveLength(1);
    expect(await c.waitFor<{ bundleId: string; cashBalance: number }>('store_purchased')).toMatchObject({ bundleId: bundle.id, cashBalance: 50 });
  });

  it('refuses any real-money mode and has no payment webhook', async () => {
    const { url, client } = await boot(new InMemoryEconomyRepository());
    const c = await client();
    await join(c, 'nokey', TOKEN_A);
    await c.waitFor<LobbyStateEvent>('lobby_state');
    for (const mode of ['stripe', 'sandbox', 'usd']) {
      const res = await post(url, '/api/store/checkout', { playerId: 'nokey', bundleId: 'founders-velvet-pack', mode, requestId: 'req-nokey-01' }, TOKEN_A);
      expect(res.status).toBe(400);
    }
    expect((await post(url, '/api/store/webhook', { type: 'checkout.session.completed' })).status).toBe(404);
    expect(await (await fetch(`${url}/api/store/config`)).json()).toMatchObject({ currency: 'velvet-cash', symbol: 'N$', realMoney: false });
  });
});

describe('chat moderation', () => {
  it('masks profanity, squeezes floods and rejects noise', () => {
    expect(maskProfanity('what the fuck')).toBe('what the f***');
    expect(maskProfanity('F.U.C.K this')).toBe('F****** this');
    expect(maskProfanity('spiced rum, cocktail, raccoon, Scunthorpe')).toBe('spiced rum, cocktail, raccoon, Scunthorpe');
    expect(moderateChatMessage('noooooooo way')).toEqual({ ok: true, message: 'nooo way' });
    expect(moderateChatMessage('!!!!!!')).toMatchObject({ ok: false });
    expect(moderateChatMessage('THIS IS A VERY LOUD MESSAGE FOR EVERYONE')).toMatchObject({ ok: false });
  });

  it('table_chat broadcasts the masked line and rejects repeats', async () => {
    const { client } = await boot(new InMemoryEconomyRepository(), { chatCooldownMs: 0 });
    const c = await client();
    await join(c, 'talker', TOKEN_A);
    const state = await c.waitFor<LobbyStateEvent>('lobby_state');
    expect('code' in (await c.request('table_chat', { roomCode: state.roomCode, message: 'nice shit hand' }))).toBe(false);
    expect((await c.waitFor<{ message: string }>('chat_message')).message).toBe('nice s*** hand');
    expect(await c.request('table_chat', { roomCode: state.roomCode, message: 'Nice  shit hand!' })).toMatchObject({ code: 'RATE_LIMITED' });
    expect(await c.request('table_chat', { roomCode: state.roomCode, message: '?!?!' })).toMatchObject({ code: 'INVALID_INPUT' });
  });
});

describe('mini-game seed commitments persist in the StateStore', () => {
  it('a new service instance on the same store publishes and plays the same commitment', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    const ctx = h.lobbyManager.contextOf('PUBLIC-1')!;
    const runWallet = <T,>(scope: string, playerId: string, fn: () => Promise<T>) => h.tableManager.runWallet(scope, playerId, fn);
    const a = new MiniGameService({ store: h.store, broadcaster: new RecordingBroadcaster(), scheduler: h.scheduler, runWallet });
    const committed = await a.commitmentFor('dice', 'p1');
    // "Restart": a fresh service with no process-local state.
    const b = new MiniGameService({ store: h.store, broadcaster: new RecordingBroadcaster(), scheduler: h.scheduler, runWallet });
    expect(await b.commitmentFor('dice', 'p1')).toEqual(committed);
    const r = await b.playDice('p1', ctx, { bets: [{ type: 'FIELD', amount: 50 }] });
    expect(r.ok && r.value.serverSeedHash).toBe(committed.serverSeedHash);
    const next = await a.commitmentFor('dice', 'p1');
    expect(next.nonce).toBe(committed.nonce + 1);
    expect(next.serverSeedHash).not.toBe(committed.serverSeedHash);
  });
});

describe('production guards & shared show lineup', () => {
  it('STRICT_PERSISTENCE refuses a memory economy; production warns', () => {
    const memory = new InMemoryEconomyRepository();
    const warns: string[] = [];
    const logger = { warn: (m: string) => warns.push(m), error: () => {} };
    expect(() => assertPersistence(memory, { strict: true, production: false, databaseUrlSet: false, logger })).toThrow(PersistenceRequiredError);
    assertPersistence(memory, { strict: false, production: true, databaseUrlSet: false, logger });
    expect(warns.join('\n')).toContain('DATABASE_URL is not set');
    expect(() =>
      assertPersistence({ kind: 'postgres', isPersistentBackend: () => true }, { strict: true, production: true, databaseUrlSet: true, logger })
    ).not.toThrow();
  });

  it('startVelvetNoirServer fails fast under strict persistence', async () => {
    await expect(
      startVelvetNoirServer({ port: 0, host: '127.0.0.1', economy: new InMemoryEconomyRepository(), logger: silentLogger, strictPersistence: true })
    ).rejects.toBeInstanceOf(PersistenceRequiredError);
  });

  it('the server show runs the shared JAZZ_SHOW_ACTS lineup', () => {
    expect(STAGE_ACTS).toBe(JAZZ_SHOW_ACTS);
    expect(STAGE_ACTS).toHaveLength(4);
  });
});
