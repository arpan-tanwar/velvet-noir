import { afterEach, describe, expect, it } from 'vitest';
import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import { DEFAULT_STARTING_CASH, InMemoryEconomyRepository, STORE_BUNDLES } from '@velvet-noir/db';
import type { ActionAckEvent, ActionRejectedEvent, LobbyStateEvent } from '@velvet-noir/shared-events';
import { startVelvetNoirServer, type StartOptions } from '../index';
import { InMemoryStateStore } from '../state/stateStore';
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

describe('account deletion', () => {
  const del = (url: string, playerId: string, token?: string, confirm = 'DELETE') =>
    post(url, '/api/account/delete', { playerId, confirm }, token);

  it('needs the session token and an explicit confirmation, then erases the player', async () => {
    const economy = new InMemoryEconomyRepository();
    const { server, url, client } = await boot(economy);
    const c = await client();
    await join(c, 'goner', TOKEN_A);

    expect((await del(url, 'goner')).status).toBe(401);
    expect((await del(url, 'goner', TOKEN_B)).status).toBe(403);
    expect((await del(url, 'goner', TOKEN_A, 'yes')).status).toBe(400);
    expect(await economy.getUser('goner')).not.toBeNull();

    const done = await del(url, 'goner', TOKEN_A);
    expect(done.status).toBe(200);
    expect(await done.json()).toEqual({ ok: true });
    expect(await economy.getUser('goner')).toBeNull();
    expect(await server.store.getBalance('global', 'goner')).toBeNull();
    expect(await server.store.getPlayer('goner')).toBeNull();
    expect(await economy.listLeaderboard()).toHaveLength(0);
  });

  it('cascades completely: Velvet Cash unlocks, ledger and profile are all erased', async () => {
    const economy = new InMemoryEconomyRepository();
    const { server, url, client } = await boot(economy);
    const c = await client();
    await join(c, 'buyer', TOKEN_A);
    await c.waitFor<LobbyStateEvent>('lobby_state');
    await economy.linkAccount('buyer', 'buyer_handle', 'a'.repeat(64), 'b'.repeat(64));
    await server.progression.grantCash('buyer', 100);
    const bought = await post(
      url,
      '/api/store/checkout',
      { playerId: 'buyer', bundleId: STORE_BUNDLES[0]!.id, mode: 'cash', requestId: 'request-0001' },
      TOKEN_A
    );
    expect(bought.status).toBe(200);
    await server.progression.idle();
    expect(await economy.listStorePurchases('buyer')).toHaveLength(1);

    c.close();
    expect(await (await del(url, 'buyer', TOKEN_A)).json()).toEqual({ ok: true });
    expect(await economy.getUser('buyer')).toBeNull();
    expect(await economy.listStorePurchases('buyer')).toEqual([]);
    expect(economy.getLedgerEntries('buyer')).toEqual([]);
    expect(await economy.listLeaderboard()).toHaveLength(0);
    expect(await server.store.getBalance('global', 'buyer')).toBeNull();
    // The handle is free again and nothing of the old account survives a rejoin.
    const again = await client();
    await join(again, 'buyer', TOKEN_B);
    const fresh = await again.waitFor<LobbyStateEvent>('lobby_state');
    expect(fresh.vipPassTier ?? 'bronze').toBe('bronze');
    expect(fresh.unlockedCosmetics ?? []).toEqual([]);
    expect(fresh.yourCash).toBe(DEFAULT_STARTING_CASH);
    expect(fresh.accountHandle).toBeUndefined();
  });
});
