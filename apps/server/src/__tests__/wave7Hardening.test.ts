import crypto from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import { InMemoryEconomyRepository, STORE_BUNDLE_BY_ID } from '@velvet-noir/db';
import type {
  ActionAckEvent,
  ActionRejectedEvent,
  ChatMessageEvent,
  LobbyStateEvent,
  SeedCommitmentEvent,
  SeedRevealEvent,
} from '@velvet-noir/shared-events';
import { startVelvetNoirServer, type StartOptions } from '../index';
import { GLOBAL_WALLET_SCOPE, InMemoryStateStore } from '../state/stateStore';
import { silentLogger } from './helpers';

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
  async waitFor<T>(event: string, pred: (p: T) => boolean = () => true, timeoutMs = 4_000): Promise<T> {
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

const cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanups.length > 0) await cleanups.pop()!();
});

async function boot(opts: StartOptions = {}): Promise<{ server: Server; url: string }> {
  const server = await startVelvetNoirServer({ port: 0, logger: silentLogger, ...opts });
  cleanups.push(() => server.close());
  return { server, url: `http://127.0.0.1:${server.port}` };
}

async function join(url: string, playerId: string, sessionToken?: string): Promise<{ c: Client; state: LobbyStateEvent }> {
  const c = await Client.connect(url);
  cleanups.push(() => c.close());
  c.socket.emit('join_lobby', {
    playerId,
    displayName: playerId,
    avatarPreset: 'regular',
    lobbyType: 'public',
    ...(sessionToken ? { sessionToken } : {}),
  });
  const state = await c.waitFor<LobbyStateEvent>('lobby_state', (s) => s.yourPlayerId === playerId);
  return { c, state };
}

describe('Wave 7 hardening: Velvet Cash cashier durability, PIN lockout, chat moderation, seed reveals', () => {
  it('exposes /api/store/config (Velvet Cash only) and HTTP security headers', async () => {
    const { url } = await boot({});
    const res = await fetch(`${url}/api/store/config`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    const config = (await res.json()) as { currency: string; realMoney: boolean; bundles: Array<{ priceCash: number }> };
    expect(config).toMatchObject({ currency: 'velvet-cash', symbol: 'N$', realMoney: false });
    expect(config.bundles.map((b) => b.priceCash)).toEqual([50, 150, 300]);
    expect(JSON.stringify(config)).not.toMatch(/stripe|sandbox|usd|cents/i);
  });

  it('socket store_purchase: one charge per requestId across socket + REST replays and double-clicks', async () => {
    const economy = new InMemoryEconomyRepository();
    const { server, url } = await boot({ economy });
    const { c, state } = await join(url, 'buyer-1');
    const initial = state.yourChips;
    const bundle = Object.values(STORE_BUNDLE_BY_ID)[0]!;
    await server.progression.grantCash('buyer-1', 100); // N$125

    const payload = { bundleId: bundle.id, mode: 'cash', requestId: 'sock-req-0001' };
    const [a, b] = await Promise.all([c.request('store_purchase', payload), c.request('store_purchase', payload)]);
    const replies = [a, b];
    expect(replies.filter((r) => !('code' in r))).not.toHaveLength(0);
    // A concurrent double-click either replays or is told the first is still running.
    for (const r of replies) if ('code' in r) expect(r.code).toBe('IN_PROGRESS');
    expect(await c.request('store_purchase', payload)).not.toHaveProperty('code');
    await server.progression.idle();

    const user = (await economy.getUser('buyer-1'))!;
    expect(user.cashBalance).toBe(125 - bundle.priceCash);
    expect(user.bankroll).toBe(initial + bundle.bonusChips);
    expect(await server.store.getBalance('global', 'buyer-1')).toBe(initial + bundle.bonusChips);
    expect(economy.getLedgerEntries('buyer-1').filter((e) => e.reason === 'STORE_BUNDLE')).toHaveLength(1);
    const granted = await c.waitFor<{ cashSpent: number; cashBalance: number; granted: boolean }>('store_purchased', (e) => e.cashSpent > 0);
    expect(granted).toMatchObject({ granted: true, cashSpent: bundle.priceCash, cashBalance: 125 - bundle.priceCash });
  });

  it('escalates PIN failure lockout on account recovery', async () => {
    let now = 1_750_000_000_000;
    const scheduler = {
      now: () => now,
      setTimeout: (fn: () => void, ms: number) => globalThis.setTimeout(fn, ms) as unknown as ReturnType<typeof setTimeout>,
      clearTimeout: (id: ReturnType<typeof setTimeout> | null | undefined) => {
        if (id) globalThis.clearTimeout(id);
      },
      setInterval: (fn: () => void, ms: number) => globalThis.setInterval(fn, ms) as unknown as ReturnType<typeof setInterval>,
      clearInterval: (id: ReturnType<typeof setInterval> | null | undefined) => {
        if (id) globalThis.clearInterval(id);
      },
    };
    const { server, url } = await boot({
      scheduler: scheduler as unknown as StartOptions['scheduler'],
      recoverLimit: { maxAttempts: 2, windowMs: 10_000 },
    });
    await join(url, 'pin-victim');
    const linked = await server.account.link('pin-victim', 'victim_pin', '4829');
    expect(linked.ok).toBe(true);

    // 2 wrong attempts trigger escalating lockout beyond windowMs on repeated misses
    expect(await server.account.recover('ip-a', 'victim_pin', '0000')).toMatchObject({ ok: false, status: 401 });
    expect(await server.account.recover('ip-a', 'victim_pin', '0001')).toMatchObject({ ok: false, status: 401 });
    const locked = await server.account.recover('ip-a', 'victim_pin', '0002');
    expect(locked).toMatchObject({ ok: false, status: 429, code: 'RATE_LIMITED' });

    // Even after 12s (> windowMs), still locked or on 3rd miss locks for 2x windowMs
    now += 11_000;
    expect(await server.account.recover('ip-a', 'victim_pin', '0003')).toMatchObject({ ok: false, status: 401 });
    const locked2 = await server.account.recover('ip-a', 'victim_pin', '0004');
    expect(locked2.ok).toBe(false);
    if (!locked2.ok) expect(locked2.retryAfterMs ?? 0).toBeGreaterThanOrEqual(15_000);
  });

  it('verifies chat reports against server-recorded messages, persists to store, and emits pre-committed wheel seed', async () => {
    const { server, url } = await boot({ actionCooldownsMs: { report_chat_message: 0 } });
    const reporter = await join(url, 'reporter-1');
    const speaker = await join(url, 'speaker-1');
    // Server pre-committed wheel-1 on join
    const wheelCommit = reporter.c.log.find(
      (e) => e.event === 'seed_commitment' && (e.payload as { tableId: string }).tableId === 'wheel-1'
    );
    expect(wheelCommit).toBeDefined();

    // Unknown / fabricated messageIds must be rejected
    const fakeAck = await reporter.c.request('report_chat_message', {
      messageId: 'chat-fabricated-99',
      targetPlayerId: 'innocent-player',
      snippet: 'fabricated text',
    });
    expect('code' in fakeAck).toBe(true);

    // Emit a real chat line from speaker-1
    await speaker.c.request('table_chat', { roomCode: speaker.state.roomCode, message: 'actual message here' });
    const received = await reporter.c.waitFor<ChatMessageEvent>('chat_message', (m) => m.playerId === 'speaker-1');

    // Even if reporter tries to spoof targetPlayerId/snippet, server records authoritative author + text
    const ack = await reporter.c.request('report_chat_message', {
      messageId: received.id,
      targetPlayerId: 'spoofed-target',
      snippet: 'spoofed text',
    });
    expect('code' in ack).toBe(false);
    expect(server.gateway.moderationReports).toMatchObject([
      {
        reporterId: reporter.state.yourPlayerId,
        messageId: received.id,
        targetPlayerId: 'speaker-1',
        snippet: 'actual message here',
        verified: true,
        roomCode: reporter.state.roomCode,
      },
    ]);
    expect(await server.store.listModerationReports()).toHaveLength(1);

    // Same reporter cannot spam duplicate reports for the same message
    const dupAck = await reporter.c.request('report_chat_message', { messageId: received.id });
    expect('code' in dupAck).toBe(true);
  });

  it('a cold StateStore after a restart never re-credits a pack or refunds its Velvet Cash', async () => {
    const economy = new InMemoryEconomyRepository();
    const bundle = STORE_BUNDLE_BY_ID['noir-syndicate-edition'];
    const b1 = await boot({ economy });
    const j1 = await join(b1.url, 'whale-1');
    const initial = j1.state.yourChips;
    await b1.server.progression.grantCash('whale-1', 400); // N$425
    const unlocked = await b1.server.account.checkout('whale-1', { bundleId: bundle.id, mode: 'cash', requestId: 'whale-req-0001' });
    expect(unlocked).toMatchObject({ ok: true, value: { cashSpent: 300, cashBalance: 125 } });
    await economy.equipCosmetic('whale-1', 'deck', 'gilded-noir-deck');
    await b1.server.close();
    cleanups.pop();

    // Boot 2: fresh cold StateStore (think: Redis flushed) on the same durable economy.
    const coldStore = new InMemoryStateStore();
    const b2 = await boot({ store: coldStore, economy });
    expect(await coldStore.getBalance(GLOBAL_WALLET_SCOPE, 'whale-1')).toBeNull();
    const j2 = await join(b2.url, 'whale-1', j1.state.sessionToken);
    expect(j2.state.yourChips).toBe(initial + bundle.bonusChips);
    expect(j2.state.yourCash).toBe(125);
    expect(j2.state.vipPassTier).toBe('velvet');
    expect(await coldStore.getBalance(GLOBAL_WALLET_SCOPE, 'whale-1')).toBe(initial + bundle.bonusChips);
    const user = (await economy.getUser('whale-1'))!;
    expect(user.equippedCosmetics.deck).toBe('gilded-noir-deck');
    expect(user.cashBalance).toBe(125);
  });

  it('keys socket IP limits on rightmost proxy hop instead of spoofable leftmost X-Forwarded-For', async () => {
    let blockedIp = false;
    const { url } = await boot({ trustProxy: 1 });
    for (let i = 0; i < 28; i += 1) {
      const sock = connectClient(url, {
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
        extraHeaders: { 'x-forwarded-for': `203.0.113.${i}, 198.51.100.77` },
      });
      cleanups.push(() => {
        sock.disconnect();
      });
      await new Promise<void>((res, rej) => {
        sock.once('connect', () => res());
        sock.once('connect_error', rej);
      });
      const ack = await new Promise<Reply>((resolve) =>
        sock.emit(
          'join_lobby',
          { playerId: `xff-${i}`, displayName: `xff-${i}`, avatarPreset: 'regular', lobbyType: 'public' },
          resolve
        )
      );
      if ('code' in ack && ack.code === 'RATE_LIMITED') {
        blockedIp = true;
        break;
      }
    }
    expect(blockedIp).toBe(true);
  });

  // Wallet failure / crash / out-of-order refund healing lives in storePayments.test.ts.

  it('pre-commits Holdem seed hash before deal_cards clientSeed, strips newlines, and publishes all seatClientSeeds', async () => {
    const { url } = await boot();
    const a = await join(url, 'fair-a');
    const b = await join(url, 'fair-b');
    const poker = a.state.tables.find((t) => t.gameType === 'poker')!;
    expect('code' in (await a.c.request('sit_at_seat', { tableId: poker.tableId, seatIndex: 0, buyInChips: 2000, clientSeed: 'seed-a' }))).toBe(false);
    const preCommit = await a.c.waitFor<SeedCommitmentEvent>(
      'seed_commitment',
      (c) => c.tableId === poker.tableId && c.handId.includes('-next:')
    );
    expect('code' in (await b.c.request('sit_at_seat', { tableId: poker.tableId, seatIndex: 1, buyInChips: 2000, clientSeed: 'seed-b' }))).toBe(false);
    const turnPromise = Promise.race([
      a.c.waitFor<{ tableId: string; handId: string }>('turn_prompt', (t) => t.tableId === poker.tableId).then((t) => ({ player: a.c, handId: t.handId })),
      b.c.waitFor<{ tableId: string; handId: string }>('turn_prompt', (t) => t.tableId === poker.tableId).then((t) => ({ player: b.c, handId: t.handId })),
    ]);
    // Pass a newline in clientSeed to confirm control characters are stripped server-side
    expect('code' in (await a.c.request('deal_cards', { tableId: poker.tableId, clientSeed: 'seed-a\ninjected' }))).toBe(false);
    const liveCommit = await a.c.waitFor<SeedCommitmentEvent>(
      'seed_commitment',
      (c) => c.tableId === poker.tableId && !c.handId.includes('-next:')
    );
    expect(liveCommit.serverSeedHash).toBe(preCommit.serverSeedHash);
    const turn = await turnPromise;
    await turn.player.request('player_action', { tableId: poker.tableId, handId: turn.handId, action: 'FOLD' });
    const reveal = await a.c.waitFor<SeedRevealEvent>('seed_reveal', (r) => r.tableId === poker.tableId);
    const revealHash = crypto.createHash('sha256').update(reveal.serverSeed, 'utf8').digest('hex');
    expect(revealHash).toBe(preCommit.serverSeedHash);
    expect(reveal.seatClientSeeds).toEqual([
      { seatIndex: 0, playerId: 'fair-a', clientSeed: 'seed-a injected' },
      { seatIndex: 1, playerId: 'fair-b', clientSeed: 'seed-b' },
    ]);
  });
});
