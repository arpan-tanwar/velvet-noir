import { describe, expect, it } from 'vitest';
import {
  InMemoryStateStore,
  InsufficientChipsError,
  MAX_MODERATION_REPORTS,
  RECORD_REPORT_LUA,
  RedisStateStore,
  WALLET_OPS_LUA,
  applyWalletOpsPure,
  createStateStore,
  type LobbyRecord,
  type ModerationReportRecord,
  type RedisLike,
  type StateStore,
  type WalletOp,
  type WalletOpRecord,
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
  readonly lists = new Map<string, string[]>();
  async lrange(key: string, start: number, stop: number) {
    return (this.lists.get(key) ?? []).slice(start, stop + 1);
  }
  /**
   * The real scripts run inside Redis; this fake executes the same documented semantics
   * (`applyWalletOpsPure`) in one synchronous step, exactly as atomic as EVAL. The Lua text
   * itself was cross-checked against `applyWalletOpsPure` in a Lua VM.
   */
  async eval(script: string, keys: readonly string[], args: ReadonlyArray<string | number>) {
    if (script === WALLET_OPS_LUA) {
      const [walletKey, scopeKey, ...opKeys] = keys as string[];
      const playerId = String(args[0]);
      const init = args[1] === '' ? undefined : Number(args[1]);
      const ops: WalletOp[] = opKeys.map((k, i) => ({
        key: k,
        kind: String(args[2 + i * 3]) as WalletOp['kind'],
        target: Number(args[3 + i * 3]),
        floor: Number(args[4 + i * 3]),
      }));
      const records = new Map<string, WalletOpRecord>();
      for (const k of opKeys) {
        const raw = this.kv.get(k);
        if (raw) {
          const [t, a] = raw.split(':').map(Number);
          records.set(k, { target: t!, applied: a! });
        }
      }
      const before = this.kv.has(walletKey!) ? Number(this.kv.get(walletKey!)) : null;
      const res = applyWalletOpsPure(before, records, ops, init);
      for (const [k, r] of records) this.kv.set(k, `${r.target}:${r.applied}`);
      if (before === null || res.deltas.some((d) => d !== 0)) {
        this.kv.set(walletKey!, String(res.balance));
        await this.sadd(scopeKey!, playerId);
      }
      return [res.initialised ? 1 : 0, res.balance, ...res.deltas];
    }
    if (script === RECORD_REPORT_LUA) {
      const [dedupKey, listKey] = keys as string[];
      if (this.kv.has(dedupKey!)) return 0;
      this.kv.set(dedupKey!, '1');
      const list = [String(args[0]), ...(this.lists.get(listKey!) ?? [])].slice(0, Number(args[1]));
      this.lists.set(listKey!, list);
      return 1;
    }
    throw new Error('FakeRedis: unknown script');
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

  it('applies a keyed wallet op exactly once, however often it is replayed', async () => {
    const store = make();
    await store.ensureBalance('global', 'p1', 1_000);
    const grant: WalletOp = { key: 'store-grant:cs_1', kind: 'credit', target: 500 };
    const first = await store.applyWalletOps('global', 'p1', [grant]);
    expect(first).toEqual({ balance: 1_500, initialised: false, deltas: [500] });
    for (let i = 0; i < 3; i++) {
      expect(await store.applyWalletOps('global', 'p1', [grant])).toEqual({ balance: 1_500, initialised: false, deltas: [0] });
    }
    expect(await store.getWalletOp('store-grant:cs_1')).toEqual({ target: 500, applied: 500 });
    expect(await store.getBalance('global', 'p1')).toBe(1_500);
  });

  it('moves only the missing part of a cumulative target (partial then full refund)', async () => {
    const store = make();
    await store.ensureBalance('global', 'p1', 1_000);
    const r = (target: number): WalletOp => ({ key: 'store-refund:cs_1:0', kind: 'debit', target });
    expect((await store.applyWalletOps('global', 'p1', [r(100)])).deltas).toEqual([-100]);
    expect((await store.applyWalletOps('global', 'p1', [r(100)])).deltas).toEqual([0]);
    expect((await store.applyWalletOps('global', 'p1', [r(400)])).deltas).toEqual([-300]);
    expect(await store.getBalance('global', 'p1')).toBe(600);
    expect(await store.getWalletOp('store-refund:cs_1:0')).toEqual({ target: 400, applied: -400 });
  });

  it('caps a debit at its floor and writes the rest off for that key', async () => {
    const store = make();
    await store.ensureBalance('global', 'p1', 300);
    // Default floor 0: only what the wallet holds is collected, the rest is never retried.
    expect((await store.applyWalletOps('global', 'p1', [{ key: 'k1', kind: 'debit', target: 500 }])).deltas).toEqual([-300]);
    expect((await store.applyWalletOps('global', 'p1', [{ key: 'k1', kind: 'debit', target: 500 }])).deltas).toEqual([0]);
    expect(await store.getBalance('global', 'p1')).toBe(0);
    // A negative floor carries a debt (chips still on a table), repaid by the next credit.
    await store.adjustBalance('global', 'p1', 100);
    expect((await store.applyWalletOps('global', 'p1', [{ key: 'k2', kind: 'debit', target: 500, floor: -250 }])).balance).toBe(-250);
    await expect(store.adjustBalance('global', 'p1', -1)).rejects.toBeInstanceOf(InsufficientChipsError);
    expect(await store.adjustBalance('global', 'p1', 1_000)).toBe(750);
  });

  it('creates a missing wallet from the ledger seed and marks the ops without moving chips', async () => {
    const store = make();
    const ops: WalletOp[] = [
      { key: 'g', kind: 'credit', target: 500 },
      { key: 'r', kind: 'debit', target: 200 },
    ];
    expect(await store.applyWalletOps('global', 'p1', ops, { initIfMissing: 1_300 })).toEqual({
      balance: 1_300,
      initialised: true,
      deltas: [0, 0],
    });
    // Replays (or a later reconcile) must not apply them on top of the seed.
    expect((await store.applyWalletOps('global', 'p1', ops, { initIfMissing: 9_999 })).balance).toBe(1_300);
    expect(await store.getBalance('global', 'p1')).toBe(1_300);
  });

  it('de-duplicates moderation reports per reporter + message and keeps the store bounded', async () => {
    const store = make();
    const report = (i: number, reporterId = 'r1', messageId = `m${i}`): ModerationReportRecord => ({
      id: `rep-${i}-${reporterId}`,
      reporterId,
      messageId,
      roomCode: 'PUBLIC-1',
      verified: true,
      ts: i,
    });
    expect(await store.recordModerationReport(report(0))).toBe(true);
    expect(await store.recordModerationReport(report(0))).toBe(false);
    expect(await store.recordModerationReport(report(0, 'r2', 'm0'))).toBe(true);
    for (let i = 1; i <= MAX_MODERATION_REPORTS + 20; i++) await store.recordModerationReport(report(i));
    const all = await store.listModerationReports();
    expect(all).toHaveLength(MAX_MODERATION_REPORTS);
    expect(all[0]!.ts).toBeLessThan(all.at(-1)!.ts);
    expect(all.at(-1)!.messageId).toBe(`m${MAX_MODERATION_REPORTS + 20}`);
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
