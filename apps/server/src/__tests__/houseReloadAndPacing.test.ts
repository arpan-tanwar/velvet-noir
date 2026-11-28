import { HOUSE_RELOAD_RULES } from '@velvet-noir/db';
import type { GameKind } from '@velvet-noir/shared-events';
import { describe, expect, it } from 'vitest';
import { DEFAULT_BOT_CONFIG, isBotId } from '../ai/botDirector';
import { SocketGateway } from '../socket/socketGateway';
import { GLOBAL_WALLET_SCOPE } from '../state/stateStore';
import { DEFAULT_TABLE_TIMINGS } from '../state/tableManager';
import type { BaseTableController } from '../state/tables/baseTable';
import { createHarness, type Harness } from './helpers';

const drainWalletTo = async (h: Harness, playerId: string, target: number) => {
  const current = await h.wallet(playerId);
  await h.store.adjustBalance(GLOBAL_WALLET_SCOPE, playerId, target - current);
};

describe('House Reload (closed-loop play-money safety net)', () => {
  it('tops a busted wallet back up to the target exactly once, with a HOUSE_RELOAD ledger row', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    await h.settle();
    await drainWalletTo(h, 'p1', 120);

    const [a, b] = await Promise.all([h.progression!.houseReload('p1'), h.progression!.houseReload('p1')]);
    const granted = [a, b].filter((r) => r.ok);
    expect(granted).toHaveLength(1); // per-player mutex: no double grant
    expect(granted[0]).toMatchObject({ ok: true, granted: HOUSE_RELOAD_RULES.target - 120, bankroll: HOUSE_RELOAD_RULES.target });
    expect([a, b].find((r) => !r.ok)).toMatchObject({ ok: false, code: 'NOT_ELIGIBLE', bankroll: HOUSE_RELOAD_RULES.target });

    await h.settle();
    expect(await h.wallet('p1')).toBe(HOUSE_RELOAD_RULES.target);
    expect((await h.economy.getUser('p1'))?.bankroll).toBe(HOUSE_RELOAD_RULES.target);
    expect(h.economy.getLedgerEntries('p1').filter((e) => e.reason === 'HOUSE_RELOAD')).toEqual([
      expect.objectContaining({ chipDelta: HOUSE_RELOAD_RULES.target - 120, bankrollAfter: HOUSE_RELOAD_RULES.target }),
    ]);
    expect(h.broadcaster.lastForPlayer('p1', 'progression_updated')).toMatchObject({
      reason: 'house-reload',
      bankroll: HOUSE_RELOAD_RULES.target,
    });
  });

  it('counts chips seated at tables, so buying in cannot farm reloads', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    await h.sit('p1', 'poker', 0, 1_000);
    await h.settle();
    await drainWalletTo(h, 'p1', 0);
    const seated = h.tableManager.globalChipsSeated('p1');
    expect(seated).toBe(1_000);
    expect(await h.progression!.houseReload('p1', { seatedChips: seated })).toMatchObject({
      ok: false,
      code: 'NOT_ELIGIBLE',
      seatedChips: 1_000,
    });

    // A short stack at the felt is topped up only to the combined target.
    expect(await h.progression!.houseReload('p1', { seatedChips: 300 })).toMatchObject({
      ok: true,
      granted: HOUSE_RELOAD_RULES.target - 300,
      bankroll: HOUSE_RELOAD_RULES.target - 300,
    });
  });

  it('refuses unknown players and healthy bankrolls', async () => {
    const h = await createHarness({ progression: true });
    expect(await h.progression!.houseReload('ghost')).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    await h.join('rich');
    await h.settle();
    expect(await h.progression!.houseReload('rich')).toMatchObject({ ok: false, code: 'NOT_ELIGIBLE', bankroll: 10_000 });
    expect(h.economy.getLedgerEntries('rich').some((e) => e.reason === 'HOUSE_RELOAD')).toBe(false);
  });
});

describe('House Regular pacing (live defaults)', () => {
  it('ships snappy live defaults', () => {
    expect(DEFAULT_BOT_CONFIG).toMatchObject({ seatDelayMs: 600, thinkMinMs: 650, thinkMaxMs: 1_400 });
    expect(DEFAULT_TABLE_TIMINGS).toMatchObject({ autoStartDelayMs: 3_500, settlementDelayMs: 4_000, bettingWindowMs: 8_000 });
  });

  const botsAt = (t: BaseTableController) => t.seatedPlayerIds().filter(isBotId);

  /** Bots enabled with default bot timings; settlement parked at 5s so bot timers are distinguishable. */
  const botHarness = async () => {
    const h = await createHarness({ bots: { enabled: true, perTable: 3, seed: 11 }, timings: { settlementDelayMs: 5_000 } });
    const delays: number[] = [];
    const original = h.scheduler.setTimeout.bind(h.scheduler);
    h.scheduler.setTimeout = (fn: () => void, ms: number) => {
      delays.push(ms);
      return original(fn, ms);
    };
    return { h, delays };
  };

  it('seats House Regulars ~600ms after a lone human sits', async () => {
    const { h } = await botHarness();
    await h.join('p1');
    await h.sit('p1', 'poker', 0, 2_000);
    const t = h.table('poker');
    h.scheduler.advance(DEFAULT_BOT_CONFIG.seatDelayMs - 1);
    expect(botsAt(t)).toHaveLength(0);
    h.scheduler.advance(1);
    expect(botsAt(t)).toHaveLength(3);
  });

  for (const game of ['poker', 'teen-patti'] as GameKind[]) {
    it(`${game}: bots act within 650–1400ms and the hand settles`, async () => {
      const { h, delays } = await botHarness();
      await h.join('p1');
      await h.sit('p1', game, 0, 2_000);
      const t = h.table(game);
      h.scheduler.advance(DEFAULT_BOT_CONFIG.seatDelayMs);
      expect(botsAt(t).length).toBeGreaterThanOrEqual(2);
      delays.length = 0;
      expect(t.deal('p1', { tableId: t.tableId }).ok).toBe(true);
      const handId = t.currentHandId();

      const settled = () => h.broadcaster.forPlayer('p1', 'pot_settlement').some((e) => e.handId === handId);
      let elapsed = 0;
      while (!settled() && elapsed < 30_000) {
        if (t.activePlayerId() === 'p1') {
          expect(t.action('p1', { tableId: t.tableId, handId, action: 'FOLD' }).ok).toBe(true);
          continue;
        }
        h.scheduler.advance(50);
        elapsed += 50;
      }
      expect(settled()).toBe(true);
      // Every bot timer is a crisp think delay (turn timeouts are armed but never reached).
      const thinkDelays = delays.filter((d) => d >= 100 && d < 5_000 && d !== DEFAULT_BOT_CONFIG.seatDelayMs);
      expect(thinkDelays.length).toBeGreaterThan(0);
      for (const d of thinkDelays) {
        expect(d).toBeGreaterThanOrEqual(DEFAULT_BOT_CONFIG.thinkMinMs);
        expect(d).toBeLessThanOrEqual(DEFAULT_BOT_CONFIG.thinkMaxMs);
      }
    });
  }

  it('blackjack: every seated bot places its bet during BETTING once the human bets', async () => {
    const { h } = await botHarness();
    await h.join('p1');
    await h.sit('p1', 'blackjack', 0, 2_000);
    const t = h.table('blackjack');
    h.scheduler.advance(DEFAULT_BOT_CONFIG.seatDelayMs);
    const bots = botsAt(t);
    expect(bots.length).toBe(3);
    expect(t.placeBet('p1', { tableId: t.tableId, handId: '', amount: 50 }).ok).toBe(true);
    h.scheduler.advance(DEFAULT_BOT_CONFIG.thinkMaxMs);
    const snap = t.snapshotFor(null);
    expect(snap.phase).toBe('BETTING');
    for (const bot of bots) expect(snap.seats.find((s) => s.playerId === bot)?.roundBet).toBeGreaterThan(0);
  });

  it('bots stand up as humans arrive, always leaving a seat open', async () => {
    const { h } = await botHarness();
    for (const id of ['p1', 'p2', 'p3']) await h.join(id);
    await h.sit('p1', 'teen-patti', 0, 2_000);
    const t = h.table('teen-patti'); // 5 seats
    h.scheduler.advance(DEFAULT_BOT_CONFIG.seatDelayMs);
    expect(botsAt(t)).toHaveLength(3);

    const freeSeat = () => t.snapshotFor(null).seats.find((s) => s.playerId === null)!.seatIndex;
    await h.sit('p2', 'teen-patti', freeSeat(), 2_000);
    h.scheduler.advance(DEFAULT_BOT_CONFIG.seatDelayMs);
    expect(botsAt(t)).toHaveLength(2);
    expect(t.seatedPlayerIds()).toHaveLength(4);

    await h.sit('p3', 'teen-patti', freeSeat(), 2_000);
    h.scheduler.advance(DEFAULT_BOT_CONFIG.seatDelayMs);
    expect(botsAt(t)).toHaveLength(1);
    expect(t.seatedPlayerIds()).toHaveLength(4);
  });
});

describe('SocketGateway lobby_state coalescing', () => {
  it('collapses a burst of seat events into one rebuild per room and serialises follow-up flushes', async () => {
    const calls: string[] = [];
    let release: () => void = () => {};
    let block = true;
    const lobbyManager = {
      broadcastLobbyState: async (room: string) => {
        calls.push(room);
        if (block) {
          block = false;
          await new Promise<void>((r) => (release = r));
        }
      },
    };
    const gateway = new SocketGateway({
      io: {} as never,
      lobbyManager: lobbyManager as never,
      tableManager: { idle: async () => undefined } as never,
      broadcaster: {} as never,
      logger: { warn: () => {}, error: () => {} },
    });

    for (let i = 0; i < 25; i++) gateway.scheduleLobbyBroadcast(i % 2 ? 'PUBLIC-1' : 'PUBLIC-2');
    await new Promise<void>((r) => setImmediate(r));
    await new Promise<void>((r) => setImmediate(r));
    expect(calls.sort()).toEqual(['PUBLIC-1', 'PUBLIC-2']);

    // While that flush is still in flight, a new burst waits and folds into one follow-up.
    for (let i = 0; i < 10; i++) gateway.scheduleLobbyBroadcast('PUBLIC-1');
    await new Promise<void>((r) => setImmediate(r));
    expect(calls).toHaveLength(2);
    release();
    await gateway.lobbyBroadcastIdle();
    expect(calls.filter((c) => c === 'PUBLIC-1')).toHaveLength(2);
    expect(calls).toHaveLength(3);
  });
});
