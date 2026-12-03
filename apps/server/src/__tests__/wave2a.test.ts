import { BAR_DRINK_MENU, COSMETIC_CATALOG, VIP_TIER_BY_ID } from '@velvet-noir/db';
import { DAILY_WHEEL_COOLDOWN_MS, hashServerSeed, sha256Hex } from '@velvet-noir/game-engines';
import type { CreatePrivateLobbyPayload } from '@velvet-noir/shared-events';
import { describe, expect, it } from 'vitest';
import { LOUNGE_SPOT_IDS } from '../state/lobbyManager';
import { MiniGameService } from '../state/miniGames';
import { MissionManager } from '../state/missionManager';
import { VIP_PASS_PRICES } from '../state/progressionService';
import { STAGE_ACTS } from '../state/showManager';
import { tableIdFor } from '../state/tableManager';
import type { BlackjackTableController } from '../state/tables/blackjackTable';
import { ROULETTE_CALL_COUNTDOWN_MS, ROULETTE_SETTLE_DELAY_MS } from '../state/tables/rouletteTable';
import { createHarness, type Harness } from './helpers';

const BJ = 'PUBLIC-1:blackjack-1';
const RL = 'PUBLIC-1:roulette-1';
const SLOTS = 'PUBLIC-1:slots-1';
const DAY = 24 * 60 * 60 * 1000;

const privatePayload = (over: Partial<CreatePrivateLobbyPayload> = {}): CreatePrivateLobbyPayload => ({
  playerId: 'host',
  displayName: 'Host',
  avatarPreset: 'fedora',
  lobbyName: 'Back Room',
  startingStack: 5_000,
  turnTimerSec: 30,
  allowedGames: ['poker', 'blackjack', 'slots', 'roulette', 'teen-patti'],
  ...over,
});

async function privateRoom(h: Harness, guests: string[] = []) {
  const created = await h.lobbyManager.createPrivateLobby(privatePayload());
  if (!created.ok) throw new Error(created.message);
  const code = created.value.roomCode;
  await h.join('host', 'private', { roomCode: code });
  for (const g of guests) await h.join(g, 'private', { roomCode: code });
  return code;
}

function miniGames(h: Harness) {
  return new MiniGameService({
    store: h.store,
    broadcaster: h.broadcaster,
    scheduler: h.scheduler,
    ...(h.progression ? { progression: h.progression } : {}),
    runWallet: (scope, playerId, fn) => h.tableManager.runWallet(scope, playerId, fn),
  });
}

// ---------------------------------------------------------------------------

describe('Economy security: tip XP, private lobbies', () => {
  it('dealer tip XP scales with chips (1-chip tips farm nothing)', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    for (let i = 0; i < 5; i++) {
      expect((await h.tableManager.tipDealer('p1', 'P1', { tableId: BJ, amount: 1 }, 'PUBLIC-1')).ok).toBe(true);
    }
    await h.settle();
    expect((await h.economy.getUser('p1'))!.xp).toBe(0);
    await h.tableManager.tipDealer('p1', 'P1', { tableId: BJ, amount: 100 }, 'PUBLIC-1');
    await h.settle();
    expect((await h.economy.getUser('p1'))!.xp).toBe(4);
  });

  it('private lobbies award zero XP and zero mission progress (hands, slots, bar, tips)', async () => {
    const h = await createHarness({ progression: true });
    const code = await privateRoom(h, ['guest']);
    await h.sit('host', 'poker', 0, 1_000, code);
    await h.sit('guest', 'poker', 1, 1_000, code);
    const poker = h.table('poker', code);
    poker.deal('host', { tableId: poker.tableId });
    const handId = poker.currentHandId();
    expect(poker.action('host', { tableId: poker.tableId, handId, action: 'FOLD' }).ok).toBe(true);
    const settlement = h.broadcaster.lastForPlayer('guest', 'pot_settlement')!;
    expect(settlement.xpAwarded ?? {}).toEqual({ host: 0, guest: 0 });

    const spin = await h.tableManager.slotSpin('guest', { machineId: tableIdFor(code, 'slots'), betAmount: 50, useFreeSpin: false, clientSeed: '' }, code);
    expect(spin.ok).toBe(true);
    expect((await h.lobbyManager.orderBarDrink('guest', { roomCode: code, drinkId: 'velvet-negroni' })).ok).toBe(true);
    await h.tableManager.tipDealer('guest', 'G', { tableId: tableIdFor(code, 'blackjack'), amount: 500 }, code);
    await h.settle();

    const guest = (await h.economy.getUser('guest'))!;
    expect(guest.xp).toBe(0);
    // Nothing but REACH_LEVEL (level 1) may have moved.
    for (const [id, m] of Object.entries(guest.missionProgress)) {
      if (id === 'onyx-ascendant' || id === 'apex-syndicate') continue;
      expect(m.current).toBe(0);
    }
    expect(h.broadcaster.forPlayer('guest', 'mission_updated').every((e) => e.newlyCompletedIds.length === 0)).toBe(true);
  });
});

describe('Slots: provably-fair pre-commitment', () => {
  it('publishes the next spin hash before the spin, spins with it, then commits a fresh one', async () => {
    const h = await createHarness();
    await h.join('p1');
    await h.tableManager.announceSlotCommitments('p1', 'PUBLIC-1');
    const commit = h.broadcaster.lastForPlayer('p1', 'seed_commitment')!;
    expect(commit).toMatchObject({ tableId: SLOTS, nonce: 1 });
    const r = await h.tableManager.slotSpin('p1', { machineId: SLOTS, betAmount: 50, useFreeSpin: false, clientSeed: 'mine' }, 'PUBLIC-1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.serverSeedHash).toBe(commit.serverSeedHash);
    expect(hashServerSeed(r.value.serverSeed)).toBe(commit.serverSeedHash);
    const next = h.broadcaster.lastForPlayer('p1', 'seed_commitment')!;
    expect(next.serverSeedHash).not.toBe(commit.serverSeedHash);
    expect(next.nonce).toBe(2);
    // A rejected spin does not burn the commitment.
    expect((await h.tableManager.slotSpin('p1', { machineId: SLOTS, betAmount: 5, useFreeSpin: false, clientSeed: '' }, 'PUBLIC-1')).ok).toBe(false);
    const r2 = await h.tableManager.slotSpin('p1', { machineId: SLOTS, betAmount: 50, useFreeSpin: false, clientSeed: '' }, 'PUBLIC-1');
    expect(r2.ok && r2.value.serverSeedHash).toBe(next.serverSeedHash);
  });
});

describe('table_rebuy', () => {
  it('tops a seated stack up from the wallet up to maxBuyIn, between hands only', async () => {
    const h = await createHarness();
    await h.join('p1');
    await h.join('p2');
    await h.sit('p1', 'blackjack', 0, 1_000);
    const bj = h.table<BlackjackTableController>('blackjack');
    const r = await h.tableManager.rebuy('p1', { tableId: BJ, amount: 500 }, 'PUBLIC-1');
    expect(r).toMatchObject({ ok: true, value: { stack: 1_500, newBalance: 8_500 } });
    expect(bj.state.seats[0].chips).toBe(1_500);
    expect(h.broadcaster.lastForPlayer('p1', 'table_snapshot')!.seats[0].chips).toBe(1_500);
    expect(await h.tableManager.rebuy('p1', { tableId: BJ, amount: bj.maxBuyIn }, 'PUBLIC-1')).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await h.tableManager.rebuy('p2', { tableId: BJ, amount: 100 }, 'PUBLIC-1')).toMatchObject({ ok: false, code: 'NOT_SEATED' });
    expect(await h.tableManager.rebuy('p1', { tableId: RL, amount: 100 }, 'PUBLIC-1')).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
    expect(await h.wallet('p1')).toBe(8_500);

    // Poker: no top-ups mid-hand (table stakes).
    await h.sit('p1', 'poker', 0, 1_000);
    await h.sit('p2', 'poker', 1, 1_000);
    const poker = h.table('poker');
    poker.deal('p1', { tableId: poker.tableId });
    expect(await h.tableManager.rebuy('p2', { tableId: poker.tableId, amount: 100 }, 'PUBLIC-1')).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    expect(await h.wallet('p2')).toBe(9_000);
    // Insufficient wallet.
    await h.store.adjustBalance('global', 'p1', -7_400);
    expect(await h.tableManager.rebuy('p1', { tableId: BJ, amount: 200 }, 'PUBLIC-1')).toMatchObject({ ok: false, code: 'INSUFFICIENT_CHIPS' });
  });
});

describe('Blackjack: deal guard, settlement guard, surrender', () => {
  const setup = async () => {
    const h = await createHarness();
    for (const id of ['p1', 'p2']) await h.join(id);
    await h.sit('p1', 'blackjack', 0, 2_000);
    await h.sit('p2', 'blackjack', 1, 2_000);
    return { h, t: h.table<BlackjackTableController>('blackjack') };
  };

  it('only a player with a live bet may call the deal', async () => {
    const { t } = await setup();
    expect(t.placeBet('p1', { tableId: BJ, handId: '', amount: 100 }).ok).toBe(true);
    expect(t.deal('p2', { tableId: BJ })).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    expect(t.state.phase).toBe('BETTING');
    expect(t.deal('p1', { tableId: BJ }).ok).toBe(true);
  });

  it('an invalid bet during settlement leaves the settled round on the felt', async () => {
    const { h, t } = await setup();
    for (let i = 0; i < 50 && t.state.phase !== 'SETTLEMENT'; i++) {
      t.placeBet('p1', { tableId: BJ, handId: '', amount: 100 });
      t.deal('p1', { tableId: BJ });
      while (t.state.phase === 'INSURANCE' || t.state.phase === 'PLAYER_TURN') {
        t.action(t.activePlayerId()!, { tableId: BJ, handId: t.currentHandId(), action: t.state.phase === 'INSURANCE' ? 'BJ_DECLINE_INSURANCE' : 'BJ_STAND' });
      }
    }
    expect(t.state.phase).toBe('SETTLEMENT');
    const dealerCards = t.state.dealerCards.length;
    expect(t.placeBet('p2', { tableId: BJ, handId: '', amount: 5 })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(t.state.phase).toBe('SETTLEMENT');
    expect(t.state.dealerCards).toHaveLength(dealerCards);
    // Nobody can re-deal a settled round without a fresh bet.
    expect(t.deal('p1', { tableId: BJ })).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    // A valid bet closes the display and opens the next round.
    expect(t.placeBet('p2', { tableId: BJ, handId: '', amount: 100 }).ok).toBe(true);
    expect(t.state.phase).toBe('BETTING');
    h.scheduler.advance(1_000);
  });

  it('BJ_SURRENDER returns half the bet and is offered on the opening hand', async () => {
    const { h, t } = await setup();
    await h.tableManager.leaveSeat('p2', BJ, 'PUBLIC-1');
    for (let i = 0; i < 100 && t.state.phase !== 'PLAYER_TURN'; i++) {
      h.scheduler.advance(1_000);
      t.placeBet('p1', { tableId: BJ, handId: '', amount: 100 });
      t.deal('p1', { tableId: BJ });
      if (t.state.phase === 'INSURANCE') t.action('p1', { tableId: BJ, handId: t.currentHandId(), action: 'BJ_DECLINE_INSURANCE' });
    }
    expect(t.state.phase).toBe('PLAYER_TURN');
    expect(h.broadcaster.lastForPlayer('p1', 'turn_prompt')!.validActions).toContain('BJ_SURRENDER');
    const chipsBefore = t.state.seats[0].chips;
    expect(t.action('p1', { tableId: BJ, handId: t.currentHandId(), action: 'BJ_SURRENDER' }).ok).toBe(true);
    expect(t.state.seats[0].chips).toBe(chipsBefore + 50);
    expect(t.state.phase).toBe('SETTLEMENT');
    const settlement = h.broadcaster.lastForPlayer('p1', 'pot_settlement')!;
    expect(settlement.awards.some((a) => a.amount === 50 && a.winningRankName.startsWith('Surrender'))).toBe(true);
  });
});

describe('Roulette QoL: clear / undo / rebet, shared countdown', () => {
  const bet = (betType: 'RED' | 'BLACK' | 'ODD', amount: number) => ({ tableId: RL, betType, numbers: [], amount });

  it('undo, clear and rebet move chips exactly', async () => {
    const h = await createHarness();
    await h.join('p1');
    const tm = h.tableManager;
    expect((await tm.rouletteBet('p1', 'P1', bet('RED', 100), 'PUBLIC-1')).ok).toBe(true);
    expect((await tm.rouletteBet('p1', 'P1', bet('ODD', 50), 'PUBLIC-1')).ok).toBe(true);
    expect(await tm.rouletteUndoBet('p1', RL, 'PUBLIC-1')).toMatchObject({ ok: true, value: { refunded: 50, newBalance: 9_900 } });
    expect(tm.getRouletteTable(RL)!.state.bets.map((b) => b.amount)).toEqual([100]);
    expect(await tm.rouletteClearBets('p1', RL, 'PUBLIC-1')).toMatchObject({ ok: true, value: { refunded: 100, newBalance: 10_000 } });
    expect(await tm.rouletteClearBets('p1', RL, 'PUBLIC-1')).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    expect(await tm.rouletteRebet('p1', 'P1', { tableId: RL }, 'PUBLIC-1')).toMatchObject({ ok: false, code: 'INVALID_STATE' });

    await tm.rouletteBet('p1', 'P1', bet('RED', 100), 'PUBLIC-1');
    await tm.rouletteBet('p1', 'P1', bet('ODD', 40), 'PUBLIC-1');
    const spun = await tm.rouletteSpin('p1', { tableId: RL }, 'PUBLIC-1');
    expect(spun).toMatchObject({ ok: true, value: { scheduled: false } });
    await h.settle();
    const afterSpin = await h.wallet('p1');
    h.scheduler.advance(ROULETTE_SETTLE_DELAY_MS);
    const re = await tm.rouletteRebet('p1', 'P1', { tableId: RL }, 'PUBLIC-1');
    expect(re).toMatchObject({ ok: true, value: { newBalance: afterSpin - 140 } });
    expect(tm.getRouletteTable(RL)!.state.bets.map((b) => b.amount)).toEqual([100, 40]);
  });

  it('a lone bettor spins instantly; with company the call opens a shared countdown and late bets still land', async () => {
    const h = await createHarness();
    await h.join('p1');
    await h.join('p2');
    const tm = h.tableManager;
    await tm.rouletteBet('p1', 'P1', bet('RED', 100), 'PUBLIC-1');
    await tm.rouletteBet('p2', 'P2', bet('BLACK', 100), 'PUBLIC-1');
    const called = await tm.rouletteSpin('p1', { tableId: RL }, 'PUBLIC-1');
    expect(called).toMatchObject({ ok: true, value: { scheduled: true } });
    h.scheduler.advance(ROULETTE_CALL_COUNTDOWN_MS - 1);
    // p2 still gets to add chips inside the countdown.
    expect((await tm.rouletteBet('p2', 'P2', bet('ODD', 30), 'PUBLIC-1')).ok).toBe(true);
    expect(h.broadcaster.lastForPlayer('p2', 'roulette_result')).toBeUndefined();
    h.scheduler.advance(1);
    await h.settle();
    const result = h.broadcaster.lastForPlayer('p2', 'roulette_result')!;
    expect(result.bets.filter((b) => b.playerId === 'p2').map((b) => b.amount)).toEqual([100, 30]);
  });
});

describe('Live Jazz Stage', () => {
  const phaseMs = { OPENING: 1_000, SOLO: 1_000, ENCORE: 1_000, INTERMISSION: 1_000 };

  it('cycles acts through OPENING -> SOLO -> ENCORE -> INTERMISSION with per-act tallies', async () => {
    const h = await createHarness({ progression: true, lobby: { stagePhaseMs: phaseMs } });
    await h.join('p1');
    const s0 = h.lobbyManager.stageState('PUBLIC-1')!;
    expect(s0).toMatchObject({ actId: STAGE_ACTS[0].actId, title: 'Velvet Midnight Quartet', phase: 'OPENING', applauseCount: 0, totalTips: 0, topTipperName: null });
    expect(s0.bpm).toBe(STAGE_ACTS[0].bpm);
    h.scheduler.advance(1_000);
    const solo = h.broadcaster.ofEvent('stage_show_state').pop()!;
    expect(solo).toMatchObject({ phase: 'SOLO', soloInstrument: 'piano' });
    expect(solo.bpm).toBeGreaterThan(s0.bpm);
    h.scheduler.advance(2_000);
    expect(h.lobbyManager.stageState('PUBLIC-1')!.phase).toBe('INTERMISSION');
    h.scheduler.advance(1_000);
    expect(h.lobbyManager.stageState('PUBLIC-1')).toMatchObject({ title: 'Scarlet Brass Ensemble', phase: 'OPENING' });
    const titles = new Set<string>();
    for (let i = 0; i < 4; i++) {
      titles.add(h.lobbyManager.stageState('PUBLIC-1')!.title);
      h.scheduler.advance(4_000);
    }
    expect([...titles].sort()).toEqual(['Golden Hour Solo', 'Onyx Moon Trio', 'Scarlet Brass Ensemble', 'Velvet Midnight Quartet']);
  });

  it('stage_tip debits, crowns the top tipper, awards fan XP; applause counts; the jar closes at intermission', async () => {
    const h = await createHarness({ progression: true, lobby: { stagePhaseMs: phaseMs } });
    await h.join('p1');
    await h.join('p2');
    h.lobbyManager.stageState('PUBLIC-1');
    const t1 = await h.lobbyManager.stageTip('p1', 'PUBLIC-1', 100);
    expect(t1).toMatchObject({ ok: true, value: { amount: 100, totalTips: 100, topTipperName: 'Name-p1', newBalance: 9_900 } });
    const t2 = await h.lobbyManager.stageTip('p2', 'PUBLIC-1', 250);
    expect(t2).toMatchObject({ ok: true, value: { totalTips: 350, topTipperName: 'Name-p2' } });
    expect(h.broadcaster.ofEvent('stage_tipped')).toHaveLength(2);
    expect(h.broadcaster.ofEvent('stage_show_state').pop()).toMatchObject({ totalTips: 350, topTipperName: 'Name-p2' });
    expect(h.lobbyManager.stageApplaud('p1', 'PUBLIC-1')).toMatchObject({ ok: true, value: { applauseCount: 1 } });
    expect(h.lobbyManager.stageApplaud('p2', 'PUBLIC-1')).toMatchObject({ ok: true, value: { applauseCount: 2 } });
    await h.settle();
    expect((await h.economy.getUser('p1'))!.xp).toBe(4);
    expect((await h.economy.getUser('p2'))!.xp).toBe(10);
    h.scheduler.advance(3_000); // OPENING -> SOLO -> ENCORE -> INTERMISSION
    expect(h.lobbyManager.stageState('PUBLIC-1')!.phase).toBe('INTERMISSION');
    expect(await h.lobbyManager.stageTip('p1', 'PUBLIC-1', 100)).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    expect(await h.wallet('p1')).toBe(9_900);
  });
});

describe('Velvet Bar ritual', () => {
  it('serves Midnight Absinthe into the hand; sips count down and finish the drink', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    const r = await h.lobbyManager.orderBarDrink('p1', { roomCode: 'PUBLIC-1', drinkId: 'midnight-absinthe' });
    expect(r).toMatchObject({ ok: true, value: { drinkName: 'Midnight Absinthe', cost: 200, newBalance: 9_800 } });
    const sips = BAR_DRINK_MENU['midnight-absinthe'].sips;
    expect(h.lobbyManager.heldDrinkOf('p1')).toMatchObject({ drinkId: 'midnight-absinthe', sipsLeft: sips });
    expect(h.lobbyManager.floorPlayers('PUBLIC-1')[0].heldDrinkId).toBe('midnight-absinthe');
    for (let i = 1; i <= sips; i++) {
      const sip = h.lobbyManager.sipDrink('p1', 'PUBLIC-1');
      expect(sip).toMatchObject({ ok: true, value: { sipsLeft: sips - i, finished: i === sips } });
    }
    expect(h.lobbyManager.heldDrinkOf('p1')).toBeUndefined();
    expect(h.tableManager.activeDrinkOf('p1')).toBeUndefined();
    expect(h.lobbyManager.sipDrink('p1', 'PUBLIC-1')).toMatchObject({ ok: false, code: 'INVALID_STATE' });
  });

  it('held drinks expire after their duration', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    await h.lobbyManager.orderBarDrink('p1', { roomCode: 'PUBLIC-1', drinkId: 'onyx-espresso' });
    h.scheduler.advance(BAR_DRINK_MENU['onyx-espresso'].durationMs);
    expect(h.lobbyManager.heldDrinkOf('p1')).toBeUndefined();
    expect(h.lobbyManager.floorPlayers('PUBLIC-1')[0].heldDrinkId).toBeNull();
  });

  it('order_bar_round debits the buyer once for every guest and serves them all', async () => {
    const h = await createHarness({ progression: true });
    for (const id of ['buyer', 'a', 'b', 'far']) await h.join(id);
    h.lobbyManager.movePlayer('far', 'PUBLIC-1', 0, 0, 'N');
    const cost = BAR_DRINK_MENU['velvet-negroni'].cost;
    // Floor round: everyone within the radius (spawn point) but not "far".
    const r = await h.lobbyManager.orderBarRound('buyer', { roomCode: 'PUBLIC-1', drinkId: 'velvet-negroni' });
    expect(r).toMatchObject({ ok: true, value: { totalCost: cost * 3, newBalance: 10_000 - cost * 3 } });
    if (!r.ok) return;
    expect([...r.value.recipientPlayerIds].sort()).toEqual(['a', 'b', 'buyer']);
    expect(r.value.toastLine).toBe(BAR_DRINK_MENU['velvet-negroni'].toastLine);
    for (const id of ['buyer', 'a', 'b']) expect(h.lobbyManager.heldDrinkOf(id)?.drinkId).toBe('velvet-negroni');
    expect(h.lobbyManager.heldDrinkOf('far')).toBeUndefined();
    expect(await h.wallet('a')).toBe(10_000);
    expect(h.broadcaster.ofEvent('bar_round_served')).toHaveLength(1);

    // Explicit recipients (buyer always included).
    const r2 = await h.lobbyManager.orderBarRound('buyer', { roomCode: 'PUBLIC-1', drinkId: 'onyx-espresso', recipientPlayerIds: ['far'] });
    expect(r2.ok && [...r2.value.recipientPlayerIds].sort()).toEqual(['buyer', 'far']);
    expect(await h.lobbyManager.orderBarRound('buyer', { roomCode: 'PUBLIC-1', drinkId: 'onyx-espresso', recipientPlayerIds: ['ghost'] })).toMatchObject({
      ok: false,
      code: 'INVALID_INPUT',
    });

    // Table round: everyone watching / seated at the table.
    await h.sit('a', 'blackjack', 0, 500);
    h.tableManager.spectate('b', { tableId: BJ, active: true }, 'PUBLIC-1');
    const r3 = await h.lobbyManager.orderBarRound('buyer', { roomCode: 'PUBLIC-1', drinkId: 'gold-champagne', tableId: BJ });
    expect(r3.ok && [...r3.value.recipientPlayerIds].sort()).toEqual(['a', 'b', 'buyer']);
    expect(h.tableManager.activeDrinkOf('a')).toBe('gold-champagne');

    // One BAR_DRINKS_ORDERED step per order, never per guest.
    await h.settle();
    const buyer = (await h.economy.getUser('buyer'))!;
    expect(buyer.missionProgress['velvet-regular']).toMatchObject({ completed: true });
    const a = (await h.economy.getUser('a'))!;
    expect(a.missionProgress['velvet-regular']?.current ?? 0).toBe(0);
  });
});

describe('Lounge seating', () => {
  it('tracks occupancy, refuses double-booking, and clears on leave / table seat / disconnect', async () => {
    const h = await createHarness();
    for (const id of ['p1', 'p2']) await h.join(id);
    const lm = h.lobbyManager;
    expect(lm.loungeOccupancy('PUBLIC-1').spots.map((s) => s.spotId)).toEqual(LOUNGE_SPOT_IDS);
    expect(lm.sitLounge('p1', 'PUBLIC-1', 'bar-stool-2').ok).toBe(true);
    expect(lm.sitLounge('p2', 'PUBLIC-1', 'bar-stool-2')).toMatchObject({ ok: false, code: 'SEAT_OCCUPIED' });
    expect(lm.sitLounge('p2', 'PUBLIC-1', 'throne')).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(lm.sitLounge('p2', 'PUBLIC-1', 'show-seat-5').ok).toBe(true);
    expect(h.broadcaster.ofEvent('lounge_occupancy').pop()!.spots.filter((s) => s.playerId).map((s) => [s.spotId, s.playerId])).toEqual([
      ['bar-stool-2', 'p1'],
      ['show-seat-5', 'p2'],
    ]);
    expect(lm.floorPlayers('PUBLIC-1').find((p) => p.playerId === 'p1')?.loungeSpotId).toBe('bar-stool-2');
    // Moving seats frees the old one.
    expect(lm.sitLounge('p1', 'PUBLIC-1', 'lounge-booth-east').ok).toBe(true);
    expect(lm.loungeOccupancy('PUBLIC-1').spots.find((s) => s.spotId === 'bar-stool-2')?.playerId).toBeNull();
    expect(lm.leaveLounge('p1', 'PUBLIC-1').ok).toBe(true);
    expect(lm.leaveLounge('p1', 'PUBLIC-1')).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    // Disconnect clears.
    lm.handleDisconnect('p2');
    expect(lm.loungeOccupancy('PUBLIC-1').spots.every((s) => s.playerId === null)).toBe(true);
    // Seated at a table -> no lounge seat; clearLounge (called on sit_at_seat) frees it.
    expect(lm.sitLounge('p1', 'PUBLIC-1', 'lounge-bistro-0').ok).toBe(true);
    await h.sit('p1', 'blackjack', 0, 500);
    expect(lm.clearLounge('p1')).toBe('PUBLIC-1');
    expect(lm.sitLounge('p1', 'PUBLIC-1', 'lounge-bistro-0')).toMatchObject({ ok: false, code: 'ALREADY_SEATED' });
  });
});

describe('Baccarat & Noir Dice', () => {
  it('plays wallet-direct rounds with pre-committed seeds, limits and XP', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    const games = miniGames(h);
    const ctx = h.lobbyManager.contextOf('PUBLIC-1')!;
    await games.announce('p1', 'PUBLIC-1');
    const commit = h.broadcaster.forPlayer('p1', 'seed_commitment').find((c) => c.tableId === 'PUBLIC-1:baccarat-1')!;
    const r = await games.playBaccarat('p1', ctx, { bets: [{ type: 'BANKER', amount: 100 }, { type: 'TIE', amount: 10 }], clientSeed: 'lucky' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.serverSeedHash).toBe(commit.serverSeedHash);
    expect(sha256Hex(r.value.serverSeed)).toBe(commit.serverSeedHash);
    expect(r.value.clientSeed).toBe('lucky');
    expect(r.value.totalWagered).toBe(110);
    expect(r.value.newBalance).toBe(10_000 + r.value.netChipDelta);
    expect(await h.wallet('p1')).toBe(r.value.newBalance);
    expect(h.broadcaster.lastForPlayer('p1', 'baccarat_result')?.roundId).toBe(r.value.roundId);

    expect(await games.playBaccarat('p1', ctx, { bets: [{ type: 'PLAYER', amount: 5 }] })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await games.playDice('p1', ctx, { bets: [{ type: 'LUCKY_7', amount: 5_000 }] })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });

    const d = await games.playDice('p1', ctx, { bets: [{ type: 'DOUBLES', amount: 100 }, { type: 'FIELD', amount: 50 }] });
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.value.sum).toBe(d.value.dice[0] + d.value.dice[1]);
    const doubles = d.value.bets.find((b) => b.type === 'DOUBLES')!;
    expect(doubles.payout).toBe(d.value.isDoubles ? 570 : 0); // 4.7:1 + stake
    expect(h.broadcaster.lastForPlayer('p1', 'dice_result')?.roundId).toBe(d.value.roundId);
    await h.settle();
    const user = (await h.economy.getUser('p1'))!;
    expect(user.xp).toBeGreaterThan(0);
    expect(user.bankroll).toBe(await h.wallet('p1'));

    await h.store.adjustBalance('global', 'p1', -(await h.wallet('p1')) + 50);
    expect(await games.playDice('p1', ctx, { bets: [{ type: 'OVER_7', amount: 100 }] })).toMatchObject({ ok: false, code: 'INSUFFICIENT_CHIPS' });
    expect(await h.wallet('p1')).toBe(50);
  });

  it('private lobby rounds use the private stack and award no XP', async () => {
    const h = await createHarness({ progression: true });
    const code = await privateRoom(h);
    const games = miniGames(h);
    const r = await games.playDice('host', h.lobbyManager.contextOf(code)!, { bets: [{ type: 'UNDER_7', amount: 100 }] });
    expect(r.ok && r.value.newBalance).toBe(5_000 + (r.ok ? r.value.netChipDelta : 0));
    await h.settle();
    expect((await h.economy.getUser('host'))!.xp).toBe(0);
    expect(await h.wallet('host')).toBe(10_000);
  });
});

describe('Daily wheel, shop, VIP, mission claims', () => {
  it('daily wheel: one spin per 24h, streaks, prizes land', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    const prog = h.progression!;
    const r = await prog.spinDailyWheel('p1', 'seed');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.dailyStreak).toBe(1);
    expect(r.value.nextSpinAvailableAt).toBe(h.scheduler.now() + DAILY_WHEEL_COOLDOWN_MS);
    expect(hashServerSeed(r.value.serverSeed)).toBe(r.value.serverSeedHash);
    expect(await h.wallet('p1')).toBe(10_000 + r.value.chips);
    expect(h.broadcaster.lastForPlayer('p1', 'daily_wheel_result')?.segmentId).toBe(r.value.segmentId);
    expect(await prog.spinDailyWheel('p1')).toMatchObject({ ok: false, code: 'RATE_LIMITED' });
    h.scheduler.advance(DAILY_WHEEL_COOLDOWN_MS);
    const r2 = await prog.spinDailyWheel('p1');
    expect(r2).toMatchObject({ ok: true, value: { dailyStreak: 2 } });
    // Skipping more than a day resets the streak.
    h.scheduler.advance(3 * DAY);
    expect(await prog.spinDailyWheel('p1')).toMatchObject({ ok: true, value: { dailyStreak: 1 } });
    const profile = (await h.store.getPlayer('p1'))!;
    expect(profile.lastWheelSpinAt).toBe(h.scheduler.now());
  });

  it('an active wheel XP boost multiplies earned XP', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    const p = (await h.store.getPlayer('p1'))!;
    await h.store.savePlayer({ ...p, xpBoost: { multiplier: 3, expiresAt: h.scheduler.now() + 60_000 } });
    await h.tableManager.tipDealer('p1', 'P1', { tableId: BJ, amount: 100 }, 'PUBLIC-1');
    await h.settle();
    expect((await h.economy.getUser('p1'))!.xp).toBe(12);
    h.scheduler.advance(60_000);
    await h.tableManager.tipDealer('p1', 'P1', { tableId: BJ, amount: 100 }, 'PUBLIC-1');
    await h.settle();
    expect((await h.economy.getUser('p1'))!.xp).toBe(16);
  });

  it('shop: validates, debits, unlocks and equips', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    const prog = h.progression!;
    const item = COSMETIC_CATALOG['pinstripe-charcoal-suit'];
    const r = await prog.buyCosmetic('p1', item.id, true);
    expect(r).toMatchObject({ ok: true, value: { newBalance: 10_000 - item.price, equippedCosmetics: { suit: item.id } } });
    expect(r.ok && r.value.unlockedCosmetics).toContain(item.id);
    expect(prog.equippedOf('p1')).toEqual({ suit: item.id });
    expect(await prog.buyCosmetic('p1', item.id)).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
    expect(await prog.buyCosmetic('p1', 'crimson-cuffs')).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
    expect(await prog.buyCosmetic('p1', 'no-such-thing')).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await prog.buyCosmetic('p1', 'obsidian-tourbillon')).toMatchObject({ ok: false, code: 'LEVEL_TOO_LOW' });
    expect(await prog.buyCosmetic('p1', 'brass-pocket-watch')).toMatchObject({ ok: false, code: 'LEVEL_TOO_LOW' });
    await h.settle();
    expect((await h.economy.getUser('p1'))!.bankroll).toBe(10_000 - item.price);
    await h.store.adjustBalance('global', 'p1', -7_000);
    expect(await prog.buyCosmetic('p1', 'havana-cigar')).toMatchObject({ ok: false, code: 'INSUFFICIENT_CHIPS' });
  });

  it('VIP: reports the tier and sells club passes one tier at a time', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    const prog = h.progression!;
    expect(await prog.vipUpgrade('p1')).toMatchObject({ ok: true, value: { vipTier: 'bronze' } });
    expect(await prog.vipUpgrade('p1', 'gold')).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
    expect(await prog.vipUpgrade('p1', 'bronze')).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
    const up = await prog.vipUpgrade('p1', 'silver');
    expect(up).toMatchObject({ ok: true, value: { vipTier: 'silver', previousTier: 'bronze' } });
    expect(await h.wallet('p1')).toBe(10_000 - VIP_PASS_PRICES.silver);
    expect(await prog.vipTierOf('p1')).toBe('silver');
    expect(h.broadcaster.lastForPlayer('p1', 'vip_status')?.vipTier).toBe('silver');
    expect(await prog.vipUpgrade('p1', 'gold')).toMatchObject({ ok: false, code: 'INSUFFICIENT_CHIPS' });
    // Silver perk: bar discount.
    await h.store.adjustBalance('global', 'p1', 1_000);
    const drink = await h.lobbyManager.orderBarDrink('p1', { roomCode: 'PUBLIC-1', drinkId: 'gold-champagne' });
    const pct = VIP_TIER_BY_ID.silver.barDiscountPct;
    expect(drink.ok && drink.value.cost).toBe(Math.round((150 * (100 - pct)) / 100));
  });

  it('daily missions rotate per UTC day and pay only on an explicit claim', async () => {
    const h = await createHarness({ progression: true });
    const mm = new MissionManager();
    // Find a day whose rotation includes the one-drink "Nightcap".
    for (let i = 0; i < 7 && !mm.dailyMissions(h.scheduler.now()).some((m) => m.id.endsWith(':nightcap')); i++) {
      h.scheduler.advance(DAY);
    }
    const today = mm.dailyMissions(h.scheduler.now());
    expect(today).toHaveLength(3);
    expect(new Set(today.map((m) => m.id)).size).toBe(3);
    const nightcap = today.find((m) => m.id.endsWith(':nightcap'))!;
    expect(nightcap).toBeDefined();
    expect(mm.dailyMissions(h.scheduler.now() + DAY).map((m) => m.id)).not.toEqual(today.map((m) => m.id));

    await h.join('p1');
    const prog = h.progression!;
    expect(await prog.claimMission('p1', nightcap.id)).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    await h.lobbyManager.orderBarDrink('p1', { roomCode: 'PUBLIC-1', drinkId: 'onyx-espresso' });
    await h.settle();
    const before = await h.wallet('p1');
    let user = (await h.economy.getUser('p1'))!;
    expect(user.missionProgress[nightcap.id]).toMatchObject({ completed: true, claimed: false });
    const claimed = await prog.claimMission('p1', nightcap.id);
    expect(claimed).toMatchObject({ ok: true, value: { missionId: nightcap.id, rewardChips: nightcap.rewardChips, newBalance: before + nightcap.rewardChips } });
    expect(h.broadcaster.lastForPlayer('p1', 'mission_claimed')?.missionId).toBe(nightcap.id);
    await h.settle();
    user = (await h.economy.getUser('p1'))!;
    expect(user.missionProgress[nightcap.id]).toMatchObject({ claimed: true });
    expect(user.bankroll).toBe(await h.wallet('p1'));
    expect(await prog.claimMission('p1', nightcap.id)).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
    expect(await prog.claimMission('p1', 'daily:1999-01-01:nightcap')).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    // One-time missions still auto-pay, so an explicit claim has nothing left to pay.
    await h.lobbyManager.orderBarDrink('p1', { roomCode: 'PUBLIC-1', drinkId: 'onyx-espresso' });
    await h.settle();
    expect(await prog.claimMission('p1', 'velvet-regular')).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
    // Yesterday's daily progress is dropped the next day.
    h.scheduler.advance(DAY);
    await h.lobbyManager.orderBarDrink('p1', { roomCode: 'PUBLIC-1', drinkId: 'onyx-espresso' });
    await h.settle();
    user = (await h.economy.getUser('p1'))!;
    expect(user.missionProgress[nightcap.id]).toBeUndefined();
  });
});

describe('Shutdown refund', () => {
  it('returns seated stacks, pending bets and open roulette stakes to wallets', async () => {
    const h = await createHarness();
    await h.join('p1');
    await h.join('p2');
    await h.sit('p1', 'blackjack', 0, 1_000);
    const bj = h.table<BlackjackTableController>('blackjack');
    bj.placeBet('p1', { tableId: BJ, handId: '', amount: 200 });
    await h.sit('p2', 'poker', 0, 800);
    await h.tableManager.rouletteBet('p2', 'P2', { tableId: RL, betType: 'RED', numbers: [], amount: 150 }, 'PUBLIC-1');
    expect(await h.wallet('p1')).toBe(9_000);
    expect(await h.wallet('p2')).toBe(10_000 - 800 - 150);
    const r = await h.tableManager.shutdownAndRefund();
    expect(r.refunded).toBe(1_000 + 800 + 150);
    expect(await h.wallet('p1')).toBe(10_000);
    expect(await h.wallet('p2')).toBe(10_000);
    // Idempotent, and nothing is left to act on.
    expect((await h.tableManager.shutdownAndRefund()).refunded).toBe(0);
    expect(h.tableManager.getTable(BJ)).toBeUndefined();
    expect(await h.tableManager.rouletteBet('p1', 'P1', { tableId: RL, betType: 'RED', numbers: [], amount: 10 }, 'PUBLIC-1')).toMatchObject({
      ok: false,
      code: 'TABLE_NOT_FOUND',
    });
  });
});

describe('Wave 2A payload validation', () => {
  it('accepts the new events and rejects malformed ones', async () => {
    const v = await import('../socket/validation');
    expect(v.parseOrderBarDrink({ roomCode: 'public-1', drinkId: 'midnight-absinthe' })).toMatchObject({ ok: true, value: { roomCode: 'PUBLIC-1' } });
    expect(v.parsePlayerAction({ tableId: BJ, handId: '', action: 'BJ_SURRENDER' }).ok).toBe(true);
    expect(v.parseTableRebuy({ tableId: BJ, amount: 0 }).ok).toBe(false);
    expect(v.parseRouletteRebet({ tableId: RL, clientSeed: 'x' })).toMatchObject({ ok: true, value: { clientSeed: 'x' } });
    expect(v.parseOrderBarRound({ roomCode: 'PUBLIC-1', drinkId: 'velvet-negroni', recipientPlayerIds: Array.from({ length: 13 }, (_, i) => `p${i}`) }).ok).toBe(false);
    expect(v.parseOrderBarRound({ roomCode: 'PUBLIC-1', drinkId: 'velvet-negroni', recipientPlayerIds: ['a', 'a'] })).toMatchObject({
      ok: true,
      value: { recipientPlayerIds: ['a'] },
    });
    expect(v.parseSitLounge({ roomCode: 'PUBLIC-1', spotId: 'Bar Stool' }).ok).toBe(false);
    expect(v.parseStageTip({ roomCode: 'PUBLIC-1', amount: v.STAGE_TIP_LIMITS.max + 1 }).ok).toBe(false);
    expect(v.parseDicePlay({ bets: [{ type: 'DOUBLES', amount: 10 }] }).ok).toBe(true);
    expect(v.parseDicePlay({ bets: [] }).ok).toBe(false);
    expect(v.parseBaccaratPlay({ bets: [{ type: 'BANKER', amount: 1.5 }] }).ok).toBe(false);
    expect(v.parseDailyWheelSpin(undefined)).toMatchObject({ ok: true, value: {} });
    expect(v.parseShopBuyCosmetic({ itemId: 'havana-cigar', equip: 'yes' }).ok).toBe(false);
    expect(v.parseVipUpgrade({ targetTier: 'gold' })).toMatchObject({ ok: true, value: { targetTier: 'gold' } });
    expect(v.parseClaimMission({ missionId: 'daily:2026-11-30:nightcap' }).ok).toBe(true);
  });
});
