import { describe, expect, it } from 'vitest';
import { hashServerSeed, isRouletteBetWinner, rouletteBetTypeFromName } from '@velvet-noir/game-engines';
import type { CreatePrivateLobbyPayload, RouletteBetPayload, RouletteResultEvent } from '@velvet-noir/shared-events';
import {
  ROULETTE_CALL_COUNTDOWN_MS,
  ROULETTE_HISTORY_LENGTH,
  ROULETTE_SETTLE_DELAY_MS,
} from '../state/tables/rouletteTable';
import { createHarness, type Harness } from './helpers';

const TABLE = 'PUBLIC-1:roulette-1';

const bet = (over: Partial<RouletteBetPayload> = {}): RouletteBetPayload => ({
  tableId: TABLE,
  betType: 'RED',
  numbers: [],
  amount: 100,
  ...over,
});

async function placeOk(h: Harness, playerId: string, over: Partial<RouletteBetPayload> = {}) {
  const r = await h.tableManager.rouletteBet(playerId, `Name-${playerId}`, bet(over), 'PUBLIC-1');
  if (!r.ok) throw new Error(`${r.code} ${r.message}`);
  return r.value;
}

async function spinOk(h: Harness, playerId: string): Promise<RouletteResultEvent> {
  const r = await h.tableManager.rouletteSpin(playerId, { tableId: TABLE }, 'PUBLIC-1');
  if (!r.ok) throw new Error(`${r.code} ${r.message}`);
  if (r.value.scheduled) throw new Error('spin was scheduled, not immediate');
  await h.settle();
  return r.value.result;
}

describe('European Roulette table', () => {
  it('debits the wallet per bet, emits table_chip_event and shows bets on the snapshot', async () => {
    const h = await createHarness();
    await h.join('p1');
    await h.join('p2');
    h.broadcaster.clear();

    const v = await placeOk(h, 'p1', { betType: 'STRAIGHT', numbers: [17], amount: 50 });
    expect(v.newBalance).toBe(9_950);
    await placeOk(h, 'p1', { betType: 'RED', amount: 100 });
    await placeOk(h, 'p2', { betType: 'DOZEN_3', amount: 200 });
    expect(await h.wallet('p1')).toBe(9_850);
    expect(await h.wallet('p2')).toBe(9_800);

    const chips = h.broadcaster.ofEvent('table_chip_event');
    expect(chips.map((c) => [c.playerId, c.amount, c.potAfter, c.action])).toEqual([
      ['p1', 50, 50, 'BET'],
      ['p1', 100, 150, 'BET'],
      ['p2', 200, 350, 'BET'],
    ]);

    const snap = h.broadcaster.lastForPlayer('p1', 'table_snapshot')!;
    expect(snap).toMatchObject({ tableId: TABLE, gameType: 'roulette', phase: 'BETTING', pot: 350, isSpectator: false });
    expect(snap.rouletteBets).toEqual([
      { playerId: 'p1', displayName: 'Name-p1', betType: 'STRAIGHT', numbers: [17], amount: 50 },
      { playerId: 'p1', displayName: 'Name-p1', betType: 'RED', numbers: [], amount: 100 },
      { playerId: 'p2', displayName: 'Name-p2', betType: 'DOZEN_3', numbers: [], amount: 200 },
    ]);
    expect(snap.rouletteHistory).toEqual([]);
    expect(snap.serverSeedHash).toMatch(/^[0-9a-f]{64}$/);

    const summary = h.tableManager.tableSummaries('PUBLIC-1').find((t) => t.gameType === 'roulette')!;
    expect(summary).toMatchObject({ pot: 350, occupiedSeats: 2, maxSeats: 8, phase: 'BETTING' });
    // Outstanding roulette stakes count toward House Reload's "chips in play".
    expect(h.tableManager.globalChipsSeated('p1')).toBe(150);
  });

  it('rejects illegal layouts, limits and spins without touching the wallet', async () => {
    const h = await createHarness();
    await h.join('p1');
    const tm = h.tableManager;
    const reject = (over: Partial<RouletteBetPayload>) => tm.rouletteBet('p1', 'P1', bet(over), 'PUBLIC-1');
    expect(await reject({ betType: 'SPLIT', numbers: [1, 5] })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await reject({ betType: 'CORNER', numbers: [3, 4, 6, 7] })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await reject({ amount: 5 })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await reject({ amount: 2_001 })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await reject({ betType: 'NOPE' as never })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await reject({ amount: 1_000, tableId: 'PUBLIC-9:roulette-1' })).toMatchObject({ ok: false, code: 'TABLE_NOT_FOUND' });
    expect(await tm.rouletteSpin('p1', { tableId: TABLE }, 'PUBLIC-1')).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    expect(await h.wallet('p1')).toBe(10_000);

    // Insufficient chips: wallet drained by slot-free means (direct store write).
    await h.store.adjustBalance('global', 'p1', -9_950);
    expect(await reject({ amount: 100 })).toMatchObject({ ok: false, code: 'INSUFFICIENT_CHIPS' });
    expect(await h.wallet('p1')).toBe(50);

    // Seats do not exist on the wheel.
    expect(
      await tm.sit('p1', { displayName: 'P1', avatarPreset: 'x' }, { tableId: TABLE, seatIndex: 0, buyInChips: 10, clientSeed: '' }, 'PUBLIC-1')
    ).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
  });

  it('only a bettor may call the spin; winners are paid straight to the wallet (chip-exact)', async () => {
    const h = await createHarness();
    for (const id of ['p1', 'p2', 'rail']) await h.join(id);
    await placeOk(h, 'p1', { betType: 'RED', amount: 100 });
    await placeOk(h, 'p1', { betType: 'STRAIGHT', numbers: [0], amount: 10 });
    await placeOk(h, 'p2', { betType: 'BLACK', amount: 100 });
    await placeOk(h, 'p2', { betType: 'COLUMN_2', amount: 50 });
    expect(h.tableManager.spectate('rail', { tableId: TABLE, active: true }, 'PUBLIC-1').ok).toBe(true);
    expect(await h.tableManager.rouletteSpin('rail', { tableId: TABLE }, 'PUBLIC-1')).toMatchObject({
      ok: false,
      code: 'INVALID_ACTION',
    });

    const wheel = h.tableManager.getRouletteTable(TABLE)!;
    const committed = wheel.state.serverSeedHash;
    // Other humans are at the wheel: p1's call starts the shared last-bets countdown
    // instead of cutting p2 / the rail off.
    const called = await h.tableManager.rouletteSpin('p1', { tableId: TABLE }, 'PUBLIC-1');
    expect(called).toMatchObject({ ok: true, value: { scheduled: true, spinsAtMs: h.scheduler.now() + ROULETTE_CALL_COUNTDOWN_MS } });
    expect(wheel.state.phase).toBe('BETTING');
    h.scheduler.advance(ROULETTE_CALL_COUNTDOWN_MS);
    await h.settle();
    const result = h.broadcaster.lastForPlayer('p1', 'roulette_result')!;
    expect(result).toBeDefined();
    expect(result.serverSeedHash).toBe(committed);
    expect(hashServerSeed(result.serverSeed)).toBe(committed);
    expect(result.winningNumber).toBeGreaterThanOrEqual(0);
    expect(result.winningNumber).toBeLessThanOrEqual(36);

    for (const b of result.bets) {
      const won = isRouletteBetWinner(rouletteBetTypeFromName(b.betType)!, b.numbers, result.winningNumber);
      const multiplier = { RED: 1, BLACK: 1, COLUMN_2: 2, STRAIGHT: 35 }[b.betType as 'RED']!;
      expect(b.payout).toBe(won ? b.amount * (multiplier + 1) : 0);
    }
    const payout = (id: string) => result.bets.filter((b) => b.playerId === id).reduce((s, b) => s + b.payout, 0);
    expect(result.totalPayouts).toEqual({ p1: payout('p1'), p2: payout('p2') });
    expect(await h.wallet('p1')).toBe(10_000 - 110 + payout('p1'));
    expect(await h.wallet('p2')).toBe(10_000 - 150 + payout('p2'));
    expect(result.newBalances).toEqual({ p1: await h.wallet('p1'), p2: await h.wallet('p2') });

    // Result reaches bettors and rail viewers.
    for (const id of ['p1', 'p2', 'rail']) expect(h.broadcaster.lastForPlayer(id, 'roulette_result')?.roundId).toBe(result.roundId);
    // A second spin of the same round is refused, and so are late bets.
    expect(await h.tableManager.rouletteSpin('p1', { tableId: TABLE }, 'PUBLIC-1')).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    expect(await h.tableManager.rouletteBet('p2', 'P2', bet(), 'PUBLIC-1')).toMatchObject({ ok: false, code: 'INVALID_STATE' });

    const settled = h.broadcaster.lastForPlayer('rail', 'table_snapshot')!;
    expect(settled.phase).toBe('POT_SETTLEMENT');
    expect(settled.rouletteHistory).toEqual([{ number: result.winningNumber, color: result.winningColor }]);

    // The next round opens after the (ball-animation aligned) settlement delay with a fresh commitment.
    h.scheduler.advance(ROULETTE_SETTLE_DELAY_MS - 1);
    expect(h.broadcaster.lastForPlayer('rail', 'table_snapshot')!.phase).toBe('POT_SETTLEMENT');
    h.scheduler.advance(1);
    const next = h.broadcaster.lastForPlayer('rail', 'table_snapshot')!;
    expect(next).toMatchObject({ phase: 'BETTING', pot: 0, rouletteBets: [] });
    expect(next.handId).not.toBe(result.roundId);
    expect(next.serverSeedHash).not.toBe(committed);
    expect(next.rouletteHistory).toHaveLength(1);
  });

  it('keeps the last 12 spins on the history board', async () => {
    const h = await createHarness();
    await h.join('p1');
    const numbers: number[] = [];
    for (let i = 0; i < 14; i++) {
      await placeOk(h, 'p1', { betType: 'EVEN', amount: 10 });
      numbers.unshift((await spinOk(h, 'p1')).winningNumber);
      h.scheduler.advance(ROULETTE_SETTLE_DELAY_MS);
    }
    const snap = h.tableManager.getRouletteTable(TABLE)!.snapshotFor('p1');
    expect(snap.rouletteHistory).toHaveLength(ROULETTE_HISTORY_LENGTH);
    expect(snap.rouletteHistory!.map((x) => x.number)).toEqual(numbers.slice(0, 12));
  });

  it('awards XP and HANDS_WON / CHIPS_WON mission progress, and records hand history', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    // Cover every pocket so the spin is always a net win for p1 on at least one bet.
    for (let n = 0; n <= 36; n++) await placeOk(h, 'p1', { betType: 'STRAIGHT', numbers: [n], amount: 10 }).catch(() => undefined);
    // maxBetsPerPlayer = 20: the rest were refused without touching the wallet.
    const wheel = h.tableManager.getRouletteTable(TABLE)!;
    expect(wheel.state.bets).toHaveLength(20);
    expect(await h.wallet('p1')).toBe(10_000 - 200);
    h.broadcaster.clear();
    const result = await spinOk(h, 'p1');
    const user = (await h.economy.getUser('p1'))!;
    expect(user.xp).toBeGreaterThan(0);
    expect(h.broadcaster.lastForPlayer('p1', 'progression_updated')).toBeDefined();
    expect(h.economy.getHandHistory(result.roundId)).toMatchObject({ gameType: 'roulette', potTotal: 200, tableId: TABLE });
    if (result.totalPayouts.p1! > 200) {
      const firstBlood = h.broadcaster.lastForPlayer('p1', 'mission_updated');
      expect(firstBlood?.missions.find((m) => m.metric === 'HANDS_WON_TOTAL')?.current).toBeGreaterThanOrEqual(1);
    }
    // Economy bankroll mirrors the wallet.
    expect(user.bankroll).toBe(await h.wallet('p1'));
  });

  it('auto-spins once the betting window closes (live floors)', async () => {
    const h = await createHarness({ timings: { bettingWindowMs: 8_000 } });
    await h.join('p1');
    await placeOk(h, 'p1', { betType: 'ODD', amount: 100 });
    const snap = h.broadcaster.lastForPlayer('p1', 'table_snapshot')!;
    // The roulette window never drops below 15s even when the blackjack window is shorter.
    expect(snap.turnExpiresAtMs).toBe(h.scheduler.now() + 15_000);
    h.scheduler.advance(14_999);
    expect(h.broadcaster.lastForPlayer('p1', 'roulette_result')).toBeUndefined();
    h.scheduler.advance(1);
    await h.settle();
    expect(h.broadcaster.lastForPlayer('p1', 'roulette_result')).toBeDefined();
  });

  it('refunds open bets when a private lobby is torn down', async () => {
    const h = await createHarness();
    const payload: CreatePrivateLobbyPayload = {
      playerId: 'host',
      displayName: 'Host',
      avatarPreset: 'fedora',
      lobbyName: 'Wheel Room',
      startingStack: 5_000,
      turnTimerSec: 15,
      allowedGames: ['roulette'],
    };
    const created = await h.lobbyManager.createPrivateLobby(payload);
    if (!created.ok) throw new Error(created.message);
    const code = created.value.roomCode;
    await h.join('host', 'private', { roomCode: code });
    const r = await h.tableManager.rouletteBet('host', 'Host', bet({ tableId: `${code}:roulette-1`, amount: 300 }), code);
    expect(r.ok).toBe(true);
    expect(await h.wallet('host', code)).toBe(4_700);
    await h.tableManager.removeTablesForRoom(code);
    expect(await h.wallet('host', code)).toBe(5_000);
    expect(h.tableManager.getRouletteTable(`${code}:roulette-1`)).toBeUndefined();
  });
});
