import { describe, expect, it } from 'vitest';
import {
  InMemoryStateStore,
  InsufficientChipsError,
  RedisStateStore,
  createStateStore,
  type LobbyRecord,
  type RedisLike,
  type StateStore,
} from '../state/stateStore';
import { silentLogger } from './helpers';

/** In-process fake of the Redis commands RedisStateStore relies on. */
class FakeRedis implements RedisLike {
  readonly kv = new Map<string, string>();
  readonly sets = new Map<string, Set<string>>();
  async get(key: string) {
    return this.kv.get(key) ?? null;
  }
  async set(key: string, value: string) {
    this.kv.set(key, value);
    return 'OK';
  }
  async setNx(key: string, value: string) {
    if (this.kv.has(key)) return false;
    this.kv.set(key, value);
    return true;
  }
  async del(...keys: string[]) {
    let n = 0;
    for (const k of keys) {
      if (this.kv.delete(k) || this.sets.delete(k)) n++;
    }
    return n;
  }
  async incrby(key: string, delta: number) {
    const next = Number(this.kv.get(key) ?? '0') + delta;
    this.kv.set(key, String(next));
    return next;
  }
  async sadd(key: string, member: string) {
    const s = this.sets.get(key) ?? new Set();
    const had = s.has(member);
    s.add(member);
    this.sets.set(key, s);
    return had ? 0 : 1;
  }
  async srem(key: string, member: string) {
    return this.sets.get(key)?.delete(member) ? 1 : 0;
  }
  async smembers(key: string) {
    return [...(this.sets.get(key) ?? [])];
  }
  async quit() {
    return 'OK';
  }
}

const lobby = (roomCode: string): LobbyRecord => ({
  roomCode,
  lobbyName: 'Test',
  lobbyType: 'private',
  hostPlayerId: 'host',
  passwordHash: null,
  startingStack: 5000,
  turnTimerSec: 15,
  allowedGames: ['poker', 'slots'],
  createdAtMs: 1,
});

describe.each<[string, () => StateStore]>([
  ['InMemoryStateStore', () => new InMemoryStateStore()],
  ['RedisStateStore (fake client)', () => new RedisStateStore(new FakeRedis(), 'test')],
])('%s contract', (_name, make) => {
  it('initialises a wallet exactly once and keeps closed-loop balances', async () => {
    const store = make();
    expect(await store.getBalance('global', 'p1')).toBeNull();
    expect(await store.ensureBalance('global', 'p1', 10_000)).toBe(10_000);
    await store.adjustBalance('global', 'p1', -2_500);
    // A second ensure must NOT reset the balance (prevents chip-refill exploits).
    expect(await store.ensureBalance('global', 'p1', 10_000)).toBe(7_500);
    expect(await store.adjustBalance('global', 'p1', 500)).toBe(8_000);
  });

  it('rejects debits that would go negative and leaves the balance untouched', async () => {
    const store = make();
    await store.ensureBalance('global', 'p1', 100);
    await expect(store.adjustBalance('global', 'p1', -101)).rejects.toBeInstanceOf(InsufficientChipsError);
    expect(await store.getBalance('global', 'p1')).toBe(100);
    await expect(store.adjustBalance('global', 'p1', 1.5)).rejects.toBeInstanceOf(RangeError);
  });

  it('isolates wallet scopes and can delete a private scope', async () => {
    const store = make();
    await store.ensureBalance('global', 'p1', 10_000);
    await store.ensureBalance('ROOM42', 'p1', 2_000);
    await store.adjustBalance('ROOM42', 'p1', -500);
    expect(await store.getBalance('global', 'p1')).toBe(10_000);
    expect(await store.getBalance('ROOM42', 'p1')).toBe(1_500);
    await store.deleteWalletScope('ROOM42');
    expect(await store.getBalance('ROOM42', 'p1')).toBeNull();
    expect(await store.getBalance('global', 'p1')).toBe(10_000);
  });

  it('stores players, lobbies and table snapshots', async () => {
    const store = make();
    await store.savePlayer({
      playerId: 'p1',
      displayName: 'Noir',
      avatarPreset: 'fedora',
      freeSpinsRemaining: 3,
      lastFreeSpinResetDayUtc: '2026-11-28',
      slotNonce: 0,
      createdAtMs: 1,
      lastSeenAtMs: 1,
    });
    expect((await store.getPlayer('p1'))?.displayName).toBe('Noir');

    await store.saveLobby(lobby('AAA111'));
    await store.saveLobby(lobby('BBB222'));
    expect((await store.listLobbies()).map((l) => l.roomCode).sort()).toEqual(['AAA111', 'BBB222']);
    await store.deleteLobby('AAA111');
    expect(await store.getLobby('AAA111')).toBeNull();
    expect((await store.getLobby('BBB222'))?.allowedGames).toEqual(['poker', 'slots']);

    await store.saveTableSnapshot({
      tableId: 't1',
      roomCode: 'BBB222',
      gameType: 'poker',
      phase: 'IDLE',
      handId: '',
      updatedAtMs: 5,
      publicSnapshot: { pot: 0 },
    });
    expect((await store.getTableSnapshot('t1'))?.publicSnapshot).toEqual({ pot: 0 });
    await store.deleteTableSnapshot('t1');
    expect(await store.getTableSnapshot('t1')).toBeNull();
    await store.close();
  });
});

describe('createStateStore', () => {
  it('uses the in-memory store when no Redis URL is configured', async () => {
    const { store, fallbackReason } = await createStateStore({ logger: silentLogger });
    expect(store.kind).toBe('memory');
    expect(fallbackReason).toBeUndefined();
  });

  it('falls back to memory when Redis is unreachable (dev mode)', async () => {
    const { store, fallbackReason } = await createStateStore({
      redisUrl: 'redis://127.0.0.1:1',
      connectTimeoutMs: 500,
      logger: silentLogger,
    });
    expect(store.kind).toBe('memory');
    expect(fallbackReason).toBeTruthy();
    await store.close();
  });
});
