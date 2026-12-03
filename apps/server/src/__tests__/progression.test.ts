import { computeBarDrinkXp, totalXpForLevel } from '@velvet-noir/db';
import { describe, expect, it } from 'vitest';
import { MISSION_CATALOG, MissionManager } from '../state/missionManager';
import { GLOBAL_WALLET_SCOPE } from '../state/stateStore';
import { tableIdFor } from '../state/tableManager';
import { createHarness, type Harness } from './helpers';

const reward = (id: string) => MISSION_CATALOG.find((m) => m.id === id)!;

async function walletMatchesEconomy(h: Harness, playerId: string): Promise<void> {
  await h.settle();
  const wallet = await h.store.getBalance(GLOBAL_WALLET_SCOPE, playerId);
  const user = await h.economy.getUser(playerId);
  expect(user?.bankroll).toBe(wallet);
}

describe('Room tiers & level gating', () => {
  it('lobby_state carries room tier, XP, unlocks and the mission board', async () => {
    const h = await createHarness({ progression: true });
    const r = await h.join('alice');
    expect(r.roomCode).toBe('PUBLIC-1');
    const state = (await h.lobbyManager.buildLobbyState('PUBLIC-1', 'alice'))!;
    expect(state).toMatchObject({
      roomTier: 'bronze-floor',
      yourChips: 10_000,
      yourXp: 0,
      yourXpLevel: 1,
      xpToNextLevel: 100,
      unlockedRooms: ['bronze-floor'],
      unlockedCosmetics: [],
    });
    // One-time catalog first, then today's three rotating daily missions.
    expect(state.missions!.slice(0, MISSION_CATALOG.length).map((m) => m.id)).toEqual(MISSION_CATALOG.map((m) => m.id));
    expect(state.missions!.slice(MISSION_CATALOG.length).every((m) => m.id.startsWith('daily:'))).toBe(true);
    expect(state.missions).toHaveLength(MISSION_CATALOG.length + 3);
    expect(state.missions!.every((m) => m.current === 0 && !m.completed)).toBe(true);
    await walletMatchesEconomy(h, 'alice');
  });

  it('rejects Onyx with LEVEL_TOO_LOW, then BANKROLL_TOO_LOW, then admits once both are met', async () => {
    const h = await createHarness({ progression: true });
    await h.join('bob');
    const low = await h.lobbyManager.joinLobby({
      playerId: 'bob', displayName: 'Bob', avatarPreset: 'fedora', lobbyType: 'public', roomTier: 'onyx-lounge',
    });
    expect(low).toMatchObject({ ok: false, code: 'LEVEL_TOO_LOW' });
    expect(h.lobbyManager.roomOf('bob')).toBe('PUBLIC-1'); // still on the Bronze Floor

    await h.progression!.awardXp('bob', totalXpForLevel(5));
    expect(h.progression!.levelOf('bob')).toBeGreaterThanOrEqual(5);
    // Drain the wallet below Onyx's 5,000 minimum.
    const bal = (await h.store.getBalance(GLOBAL_WALLET_SCOPE, 'bob'))!;
    await h.store.adjustBalance(GLOBAL_WALLET_SCOPE, 'bob', -(bal - 1_000));
    expect(await h.lobbyManager.enterRoomTier('bob', 'onyx-lounge')).toMatchObject({ ok: false, code: 'BANKROLL_TOO_LOW' });

    await h.store.adjustBalance(GLOBAL_WALLET_SCOPE, 'bob', 9_000);
    const ok = await h.lobbyManager.enterRoomTier('bob', 'onyx-lounge');
    expect(ok).toMatchObject({ ok: true, value: { roomCode: 'PUBLIC-ONYX-1', previousRoomCode: 'PUBLIC-1' } });
    expect(h.lobbyManager.memberIds('PUBLIC-1')).not.toContain('bob');
    expect(h.lobbyManager.roomTierOf('PUBLIC-ONYX-1')).toBe('onyx-lounge');

    // Apex still locked (Level 15).
    expect(await h.lobbyManager.enterRoomTier('bob', 'apex-penthouse')).toMatchObject({ ok: false, code: 'LEVEL_TOO_LOW' });
    // A public room code implies its tier and is gated the same way.
    await h.join('carol');
    const viaCode = await h.lobbyManager.joinLobby({
      playerId: 'carol', displayName: 'Carol', avatarPreset: 'fedora', lobbyType: 'public', roomCode: 'PUBLIC-ONYX-1',
    });
    expect(viaCode).toMatchObject({ ok: false, code: 'LEVEL_TOO_LOW' });
    expect(h.lobbyManager.listPublicLobbies().map((l) => [l.roomCode, l.roomTier])).toEqual([
      ['PUBLIC-1', 'bronze-floor'],
      ['PUBLIC-ONYX-1', 'onyx-lounge'],
    ]);
  });

  it('scales stakes and buy-ins by ROOM_TIER_BY_ID (Onyx 10x)', async () => {
    const h = await createHarness({ progression: true });
    await h.join('dana');
    await h.progression!.awardXp('dana', totalXpForLevel(5));
    expect((await h.lobbyManager.enterRoomTier('dana', 'onyx-lounge')).ok).toBe(true);
    const byGame = Object.fromEntries(h.tableManager.tableSummaries('PUBLIC-ONYX-1').map((t) => [t.gameType, t]));
    expect(byGame['teen-patti']).toMatchObject({ minBet: 200 });
    expect(byGame.poker).toMatchObject({ minBet: 200 });
    expect(byGame.blackjack).toMatchObject({ minBet: 200, maxBet: 20_000 });
    expect(byGame.slots).toMatchObject({ minBet: 100, maxBet: 10_000 });
    const bj = h.tableManager.getTable(tableIdFor('PUBLIC-ONYX-1', 'blackjack'))!;
    expect([bj.minBuyIn, bj.maxBuyIn]).toEqual([2_000, 500_000]);
    // Bronze untouched.
    expect(h.tableManager.tableSummaries('PUBLIC-1').find((t) => t.gameType === 'blackjack')).toMatchObject({ minBet: 20 });
  });
});

describe('Missions, XP & cosmetic unlocks', () => {
  it('MissionManager applies cumulative and REACH_LEVEL metrics exactly once', () => {
    // One-time catalog only (the rotating daily pool is covered in wave2a.test.ts).
    const mm = new MissionManager(MISSION_CATALOG, []);
    let r = mm.apply({}, [{ metric: 'CHIPS_WON_TOTAL', value: 9_000 }], 1);
    expect(r.newlyCompleted).toEqual([]);
    r = mm.apply(r.progress, [{ metric: 'CHIPS_WON_TOTAL', value: 9_000 }, { metric: 'REACH_LEVEL', value: 6 }], 2);
    expect(r.newlyCompleted.map((m) => m.id)).toEqual(['high-roller-appetite', 'onyx-ascendant']);
    expect(r.progress['high-roller-appetite']).toMatchObject({ current: 15_000, completed: true, claimed: false });
    const again = mm.apply(r.progress, [{ metric: 'CHIPS_WON_TOTAL', value: 50_000 }], 3);
    expect(again.changed).toBe(false);
    expect(mm.unclaimed(r.progress).map((m) => m.id)).toEqual(['high-roller-appetite', 'onyx-ascendant']);
    const claimed = mm.markClaimed(r.progress, 'onyx-ascendant');
    expect(mm.views(claimed).find((v) => v.id === 'onyx-ascendant')).toMatchObject({ completed: true, claimed: true, rewardUnlock: 'onyx-tuxedo' });
  });

  it('First Blood: winning a real hand awards XP on pot_settlement, mission chips and crimson-cuffs', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    await h.join('p2');
    await h.sit('p1', 'poker', 0, 1_000);
    await h.sit('p2', 'poker', 1, 1_000);
    const t = h.table('poker');
    t.deal('p1', { tableId: t.tableId });
    const handId = t.currentHandId();
    expect(t.action('p1', { tableId: t.tableId, handId, action: 'FOLD' }).ok).toBe(true);

    const settlement = h.broadcaster.lastForPlayer('p2', 'pot_settlement')!;
    // Winner: participation 15 + win 60; loser: participation only.
    expect(settlement.xpAwarded).toEqual({ p1: 15, p2: 75 });
    await h.settle();

    const missionEvt = h.broadcaster.lastForPlayer('p2', 'mission_updated')!;
    expect(missionEvt.newlyCompletedIds).toEqual(['first-blood']);
    expect(missionEvt.missions.find((m) => m.id === 'first-blood')).toMatchObject({ completed: true, claimed: true });
    const prog = h.broadcaster.lastForPlayer('p2', 'progression_updated')!;
    expect(prog).toMatchObject({ xp: 75 + reward('first-blood').rewardXp, newlyUnlockedCosmetics: ['crimson-cuffs'] });
    expect(prog.unlockedCosmetics).toEqual(['crimson-cuffs']);
    expect(h.broadcaster.lastForPlayer('p1', 'mission_updated')).toMatchObject({
      newlyCompletedIds: [],
    });
    expect(h.broadcaster.lastForPlayer('p1', 'progression_updated')).toMatchObject({ xp: 15 });

    // 9,000 wallet after buy-in + mission reward; the 1,010 table stack stays at the table.
    expect(await h.wallet('p2')).toBe(9_000 + reward('first-blood').rewardChips);
    await walletMatchesEconomy(h, 'p2');
    await walletMatchesEconomy(h, 'p1');
    expect(h.economy.getHandHistory(handId)).toMatchObject({ roomTier: 'bronze-floor', gameType: 'poker', winners: [{ playerId: 'p2', xpAwarded: 75 }] });

    // Mission completes only once.
    t.deal('p1', { tableId: t.tableId });
    t.action('p1', { tableId: t.tableId, handId: t.currentHandId(), action: 'FOLD' });
    await h.settle();
    expect(await h.wallet('p2')).toBe(9_000 + reward('first-blood').rewardChips);
  });

  it('Velvet Regular: order_bar_drink deducts chips, price-scaled XP, broadcasts and unlocks champagne-flute', async () => {
    const h = await createHarness({ progression: true });
    await h.join('eve');
    await h.join('watcher');
    const first = await h.lobbyManager.orderBarDrink('eve', { roomCode: 'PUBLIC-1', drinkId: 'velvet-negroni' });
    expect(first).toMatchObject({ ok: true, value: { drinkName: 'Velvet Negroni', cost: 50, newBalance: 9_950, displayName: 'Name-eve' } });
    const served = h.broadcaster.events.filter((e) => e.event === 'bar_drink_served');
    expect(served).toHaveLength(1);
    expect(served[0]!.target).toEqual({ kind: 'lobby', roomCode: 'PUBLIC-1' });
    // Drink XP scales with price (1 XP / 25 chips): the 50-chip Negroni earns 2 XP, not a flat 25.
    expect(computeBarDrinkXp(50)).toBe(2);
    expect(h.broadcaster.lastForPlayer('eve', 'progression_updated')).toMatchObject({ xp: computeBarDrinkXp(50), reason: 'bar-drink' });

    await h.lobbyManager.orderBarDrink('eve', { roomCode: 'PUBLIC-1', drinkId: 'onyx-espresso' });
    await h.settle();
    const m = reward('velvet-regular');
    expect(await h.wallet('eve')).toBe(10_000 - 50 - 25 + m.rewardChips);
    const view = (await h.progression!.view('eve'))!;
    expect(view.xp).toBe(computeBarDrinkXp(50) + computeBarDrinkXp(25) + m.rewardXp);
    expect(view.unlockedCosmetics).toEqual(['champagne-flute']);
    expect(view.missions.find((x) => x.id === 'velvet-regular')).toMatchObject({ current: 2, completed: true, claimed: true });
    await walletMatchesEconomy(h, 'eve');
    const ledger = h.economy.getLedgerEntries('eve').map((e) => e.reason);
    expect(ledger).toContain('BAR_DRINK');
    expect(ledger).toContain('MISSION_REWARD');

    // Can't afford: rejected and nothing changes.
    const bal = await h.wallet('eve');
    await h.store.adjustBalance(GLOBAL_WALLET_SCOPE, 'eve', -(bal - 10));
    expect(await h.lobbyManager.orderBarDrink('eve', { roomCode: 'PUBLIC-1', drinkId: 'gold-champagne' })).toMatchObject({
      ok: false,
      code: 'INSUFFICIENT_CHIPS',
    });
    expect(await h.wallet('eve')).toBe(10);
    expect(await h.lobbyManager.orderBarDrink('eve', { roomCode: 'PUBLIC-9', drinkId: 'gold-champagne' })).toMatchObject({
      ok: false,
      code: 'ROOM_NOT_FOUND',
    });
  });

  it('Spin the Midnight Reels: 5 slot spins complete the mission and stay wallet-consistent', async () => {
    const h = await createHarness({ progression: true });
    await h.join('sam');
    const machineId = tableIdFor('PUBLIC-1', 'slots');
    for (let i = 0; i < 5; i++) {
      const r = await h.tableManager.slotSpin('sam', { machineId, betAmount: 10, useFreeSpin: false, clientSeed: `s${i}` }, 'PUBLIC-1');
      expect(r.ok).toBe(true);
    }
    await h.settle();
    const view = (await h.progression!.view('sam'))!;
    expect(view.missions.find((x) => x.id === 'midnight-reels')).toMatchObject({ current: 5, completed: true });
    expect(view.unlockedCosmetics).toContain('emerald-signet');
    expect(view.xp).toBeGreaterThanOrEqual(5 * 5 + reward('midnight-reels').rewardXp);
    await walletMatchesEconomy(h, 'sam');
  });

  it('levelling to 5 and 15 completes Onyx Ascendant / Apex Syndicate and unlocks rooms', async () => {
    const h = await createHarness({ progression: true });
    await h.join('max');
    await h.progression!.awardXp('max', totalXpForLevel(5));
    await h.settle();
    const lvl5 = h.broadcaster.lastForPlayer('max', 'progression_updated')!;
    expect(lvl5.newlyUnlockedRooms).toEqual(['onyx-lounge']);
    expect(lvl5.unlockedCosmetics).toContain('onyx-tuxedo');
    expect(lvl5.reason).toContain('onyx-ascendant');
    expect(await h.wallet('max')).toBe(10_000 + reward('onyx-ascendant').rewardChips);

    await h.progression!.awardXp('max', totalXpForLevel(15));
    await h.settle();
    const view = (await h.progression!.view('max'))!;
    expect(view.xpLevel).toBeGreaterThanOrEqual(15);
    expect(view.unlockedRooms).toEqual(['bronze-floor', 'onyx-lounge', 'apex-penthouse']);
    expect(view.unlockedCosmetics).toEqual(expect.arrayContaining(['onyx-tuxedo', 'apex-crown-deck']));
    expect(await h.wallet('max')).toBe(10_000 + reward('onyx-ascendant').rewardChips + reward('apex-syndicate').rewardChips);
    expect((await h.lobbyManager.enterRoomTier('max', 'apex-penthouse')).ok).toBe(true);
    expect(h.lobbyManager.roomOf('max')).toBe('PUBLIC-APEX-1');
    await walletMatchesEconomy(h, 'max');
  });

  it('seeds a fresh wallet from the persisted economy bankroll (e.g. after a Redis flush)', async () => {
    const h = await createHarness({ progression: true });
    await h.economy.ensureUser({ id: 'vet', displayName: 'Vet', avatarPreset: 'fedora', initialBankroll: 77_000 });
    await h.join('vet');
    expect(await h.wallet('vet')).toBe(77_000);
  });
});
