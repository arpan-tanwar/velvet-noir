import { describe, expect, it } from 'vitest';
import { SeatStatus, TeenPattiState, TeenPattiVariant } from '@velvet-noir/shared-protocol';
import type { TeenPattiTableState } from '@velvet-noir/game-engines';
import type { BotRiskProfile, ChatMessageEvent, CreatePrivateLobbyPayload, GameKind } from '@velvet-noir/shared-events';
import { HOUSE_BANTER, pickBanter } from '../ai/banter';
import { BotDirector, DEFAULT_BOT_CONFIG } from '../ai/botDirector';
import { ManualScheduler } from '../state/runtime';
import type { BaseTableController } from '../state/tables/baseTable';
import { seededRng } from '../ai/npcEngine';
import { tableIdFor } from '../state/tableManager';
import type { PokerLikeTableController } from '../state/tables/pokerLikeTable';
import { createHarness, type Harness } from './helpers';

type TPTable = PokerLikeTableController<TeenPattiTableState>;
const TP = 'PUBLIC-1:teen-patti-1';

describe('Equipped cosmetics', () => {
  it('equips owned items, syncs them to lobby_state / floor / seats and broadcasts cosmetics_equipped', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    await h.join('p2');
    await h.sit('p1', 'poker', 0, 1_000);

    // Not owned yet.
    expect(await h.lobbyManager.equipCosmetic('p1', { slot: 'cuffs', itemId: 'crimson-cuffs' })).toMatchObject({
      ok: false,
      code: 'INVALID_ACTION',
    });
    await h.economy.grantCosmetics('p1', ['crimson-cuffs', 'onyx-tuxedo']);
    // Owned, but the wrong slot for a catalog item.
    expect(await h.lobbyManager.equipCosmetic('p1', { slot: 'watch', itemId: 'crimson-cuffs' })).toMatchObject({
      ok: false,
      code: 'INVALID_ACTION',
    });

    h.broadcaster.clear();
    const r = await h.lobbyManager.equipCosmetic('p1', { slot: 'cuffs', itemId: 'crimson-cuffs' });
    expect(r).toMatchObject({ ok: true, value: { playerId: 'p1', equippedCosmetics: { cuffs: 'crimson-cuffs' } } });
    await h.lobbyManager.equipCosmetic('p1', { slot: 'suit', itemId: 'onyx-tuxedo' });

    const lobbyEvents = h.broadcaster.events.filter((e) => e.event === 'cosmetics_equipped');
    expect(lobbyEvents.map((e) => e.target)).toEqual([
      { kind: 'lobby', roomCode: 'PUBLIC-1' },
      { kind: 'lobby', roomCode: 'PUBLIC-1' },
    ]);
    const seat = h.broadcaster.lastForPlayer('p1', 'table_snapshot')!.seats[0];
    expect(seat.equippedCosmetics).toEqual({ cuffs: 'crimson-cuffs', suit: 'onyx-tuxedo' });

    const state = (await h.lobbyManager.buildLobbyState('PUBLIC-1', 'p2'))!;
    expect(state.players.find((p) => p.playerId === 'p1')?.equippedCosmetics).toEqual({ cuffs: 'crimson-cuffs', suit: 'onyx-tuxedo' });
    expect(state.players.find((p) => p.playerId === 'p2')?.equippedCosmetics).toBeUndefined();
    const mine = (await h.lobbyManager.buildLobbyState('PUBLIC-1', 'p1'))!;
    expect(mine.equippedCosmetics).toEqual({ cuffs: 'crimson-cuffs', suit: 'onyx-tuxedo' });

    // Unequip with null; persisted in the economy profile.
    await h.lobbyManager.equipCosmetic('p1', { slot: 'cuffs', itemId: null });
    expect((await h.economy.getUser('p1'))!.equippedCosmetics).toEqual({ suit: 'onyx-tuxedo' });
  });
});

describe('Velvet Bar drink prop, toast & dealer tips', () => {
  it('a served drink shows on the seat and is named in the toast', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    await h.sit('p1', 'blackjack', 0, 1_000);
    // Toast with an empty hand: no drink name.
    expect(h.lobbyManager.toastGlass('p1', { roomCode: 'PUBLIC-1' })).toMatchObject({ ok: true, value: { playerId: 'p1' } });
    expect(h.broadcaster.ofEvent('glass_toasted')[0]!.drinkName).toBeUndefined();

    const served = await h.lobbyManager.orderBarDrink('p1', { roomCode: 'PUBLIC-1', drinkId: 'gold-champagne' });
    expect(served.ok).toBe(true);
    expect(h.broadcaster.lastForPlayer('p1', 'table_snapshot')!.seats[0].activeDrink).toBe('gold-champagne');

    h.broadcaster.clear();
    const toast = h.lobbyManager.toastGlass('p1', { roomCode: 'PUBLIC-1', tableId: 'PUBLIC-1:blackjack-1' });
    expect(toast).toMatchObject({ ok: true, value: { drinkName: 'Gold Leaf Champagne', tableId: 'PUBLIC-1:blackjack-1' } });
    expect(h.broadcaster.events.find((e) => e.event === 'glass_toasted')?.target).toEqual({ kind: 'lobby', roomCode: 'PUBLIC-1' });
    expect(h.lobbyManager.toastGlass('p1', { roomCode: 'PUBLIC-1', tableId: 'PUBLIC-9:poker-1' })).toMatchObject({
      ok: false,
      code: 'TABLE_NOT_FOUND',
    });
    expect(h.lobbyManager.toastGlass('ghost', { roomCode: 'PUBLIC-1' })).toMatchObject({ ok: false, code: 'ROOM_NOT_FOUND' });
  });

  it('tip_dealer debits the wallet, grants tip-scaled XP (1 per 25 chips) and broadcasts dealer_tipped', async () => {
    const h = await createHarness({ progression: true });
    await h.join('p1');
    h.broadcaster.clear();
    const r = await h.tableManager.tipDealer('p1', 'Name-p1', { tableId: 'PUBLIC-1:roulette-1', amount: 25 }, 'PUBLIC-1');
    expect(r).toMatchObject({ ok: true, value: { amount: 25, newBalance: 9_975, tableId: 'PUBLIC-1:roulette-1' } });
    await h.settle();
    expect(await h.wallet('p1')).toBe(9_975);
    const user = (await h.economy.getUser('p1'))!;
    expect(user.xp).toBe(1); // computeDealerTipXp(25)
    expect(user.bankroll).toBe(9_975);
    expect(h.economy.getLedgerEntries('p1').some((e) => e.reason === 'DEALER_TIP' && e.chipDelta === -25)).toBe(true);
    expect(h.broadcaster.events.find((e) => e.event === 'dealer_tipped')?.target).toEqual({ kind: 'lobby', roomCode: 'PUBLIC-1' });
    expect(h.broadcaster.lastForPlayer('p1', 'progression_updated')?.reason).toBe('dealer-tip');

    const tip = (tableId: string, amount: number) => h.tableManager.tipDealer('p1', 'P1', { tableId, amount }, 'PUBLIC-1');
    expect(await tip(TP, 0)).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await tip(TP, 1_001)).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await tip('PUBLIC-1:slots-1', 10)).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
    expect(await tip('PUBLIC-2:poker-1', 10)).toMatchObject({ ok: false, code: 'TABLE_NOT_FOUND' });
    await h.store.adjustBalance('global', 'p1', -9_970);
    expect(await tip(TP, 10)).toMatchObject({ ok: false, code: 'INSUFFICIENT_CHIPS' });
    expect(await h.wallet('p1')).toBe(5);
  });
});

describe('Sit-out', () => {
  it('keeps the chair, skips the boot / deal, and rejoins the next hand', async () => {
    const h = await createHarness();
    for (const id of ['p1', 'p2', 'p3']) await h.join(id);
    await h.sit('p1', 'teen-patti', 0, 1_000);
    await h.sit('p2', 'teen-patti', 1, 1_000);
    await h.sit('p3', 'teen-patti', 2, 1_000);
    const t = h.table<TPTable>('teen-patti');

    expect(h.tableManager.toggleSitOut('p3', { tableId: TP, sitOut: true }, 'PUBLIC-1').ok).toBe(true);
    expect(h.broadcaster.lastForPlayer('p1', 'table_snapshot')!.seats[2].isSittingOut).toBe(true);
    expect(t.deal('p1', { tableId: TP }).ok).toBe(true);
    expect(t.state.seats[2].status).toBe(SeatStatus.SEAT_WAITING);
    expect(t.state.seats[2].chips).toBe(1_000);
    expect(t.state.seats[2].pendingLeave).toBe(false);
    expect(t.state.seats[2].holeCards).toHaveLength(0);
    expect(t.state.pot).toBe(40);

    // Finish the hand; p3 still holds the chair.
    const active = t.activePlayerId()!;
    expect(t.action(active, { tableId: TP, handId: t.currentHandId(), action: 'FOLD' }).ok).toBe(true);
    h.scheduler.advance(1_000);
    expect(t.state.state).toBe(TeenPattiState.IDLE);
    expect(t.seatIndexOf('p3')).toBe(2);

    // Two of three sitting out: not enough to start.
    h.tableManager.toggleSitOut('p2', { tableId: TP, sitOut: true }, 'PUBLIC-1');
    expect(t.deal('p1', { tableId: TP })).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    h.tableManager.toggleSitOut('p2', { tableId: TP, sitOut: false }, 'PUBLIC-1');
    h.tableManager.toggleSitOut('p3', { tableId: TP, sitOut: false }, 'PUBLIC-1');
    expect(t.deal('p1', { tableId: TP }).ok).toBe(true);
    expect(t.state.seats[2].status).toBe(SeatStatus.SEAT_ACTIVE);
    expect(t.snapshotFor('p1').seats[2].isSittingOut).toBeUndefined();
  });

  it('sitting out mid-hand auto-folds on your turn; unseated players are rejected', async () => {
    const h = await createHarness();
    for (const id of ['p1', 'p2', 'p3']) await h.join(id);
    await h.sit('p1', 'teen-patti', 0, 1_000);
    await h.sit('p2', 'teen-patti', 1, 1_000);
    await h.sit('p3', 'teen-patti', 2, 1_000);
    const t = h.table<TPTable>('teen-patti');
    expect(t.deal('p1', { tableId: TP }).ok).toBe(true);
    const active = t.activePlayerId()!;
    expect(h.tableManager.toggleSitOut(active, { tableId: TP, sitOut: true }, 'PUBLIC-1').ok).toBe(true);
    h.scheduler.advance(0);
    const idx = t.seatIndexOf(active);
    expect(t.state.seats[idx].status).toBe(SeatStatus.SEAT_FOLDED);
    expect(t.activePlayerId()).not.toBe(active);

    expect(h.tableManager.toggleSitOut('ghost', { tableId: TP, sitOut: true }, 'PUBLIC-1')).toMatchObject({ ok: false, code: 'NOT_SEATED' });
  });

  it('blackjack: a sitting-out seat cannot bet', async () => {
    const h = await createHarness();
    await h.join('p1');
    await h.sit('p1', 'blackjack', 0, 1_000);
    const BJ = 'PUBLIC-1:blackjack-1';
    h.tableManager.toggleSitOut('p1', { tableId: BJ, sitOut: true }, 'PUBLIC-1');
    expect(h.tableManager.placeBet('p1', { tableId: BJ, handId: '', amount: 20 }, 'PUBLIC-1')).toMatchObject({
      ok: false,
      code: 'INVALID_STATE',
    });
    h.tableManager.toggleSitOut('p1', { tableId: BJ, sitOut: false }, 'PUBLIC-1');
    expect(h.tableManager.placeBet('p1', { tableId: BJ, handId: '', amount: 20 }, 'PUBLIC-1').ok).toBe(true);
  });
});

describe('Waitlist queue', () => {
  async function fullTable(h: Harness) {
    for (let i = 1; i <= 7; i++) await h.join(`p${i}`);
    for (let i = 0; i < 5; i++) await h.sit(`p${i + 1}`, 'teen-patti', i, 500);
    return h.table<TPTable>('teen-patti');
  }

  it('FIFO queue exposes waitlistCount and offers the next open seat in order', async () => {
    const h = await createHarness({ tableOptions: { seatOfferTtlMs: 5_000 } });
    const t = await fullTable(h);
    const tm = h.tableManager;
    expect(tm.queueForSeat('p1', { tableId: TP, join: true }, 'PUBLIC-1')).toMatchObject({ ok: false, code: 'ALREADY_SEATED' });
    expect(tm.queueForSeat('p6', { tableId: TP, join: true }, 'PUBLIC-1')).toMatchObject({ ok: true, value: { position: 1 } });
    expect(tm.queueForSeat('p7', { tableId: TP, join: true }, 'PUBLIC-1')).toMatchObject({ ok: true, value: { position: 2 } });
    expect(tm.queueForSeat('p6', { tableId: TP, join: true }, 'PUBLIC-1')).toMatchObject({ ok: true, value: { position: 1 } });
    expect(t.snapshotFor('p1').waitlistCount).toBe(2);
    expect(h.broadcaster.ofEvent('seat_open_offer')).toHaveLength(0);

    // A seat opens: the head of the queue is offered it.
    await tm.leaveSeat('p3', TP, 'PUBLIC-1');
    const offer = h.broadcaster.lastForPlayer('p6', 'seat_open_offer')!;
    expect(offer).toEqual({ tableId: TP, seatIndex: 2, expiresAtMs: h.scheduler.now() + 5_000 });
    expect(h.broadcaster.lastForPlayer('p7', 'seat_open_offer')).toBeUndefined();

    // p6 lets the offer lapse: dropped, p7 is asked next.
    h.scheduler.advance(5_000);
    expect(tm.waitlistOf(TP)).toEqual(['p7']);
    expect(h.broadcaster.lastForPlayer('p7', 'seat_open_offer')?.seatIndex).toBe(2);

    // p7 takes the seat: the queue empties and waitlistCount disappears.
    await h.sit('p7', 'teen-patti', 2, 500);
    expect(tm.waitlistOf(TP)).toEqual([]);
    expect(t.snapshotFor('p1').waitlistCount).toBeUndefined();
  });

  it('leaving the queue (or the lobby) removes you; slots / roulette have no queue', async () => {
    const h = await createHarness();
    await fullTable(h);
    const tm = h.tableManager;
    tm.queueForSeat('p6', { tableId: TP, join: true }, 'PUBLIC-1');
    tm.queueForSeat('p7', { tableId: TP, join: true }, 'PUBLIC-1');
    expect(tm.queueForSeat('p6', { tableId: TP, join: false }, 'PUBLIC-1')).toMatchObject({ ok: true, value: { position: 0 } });
    expect(tm.waitlistOf(TP)).toEqual(['p7']);
    await h.lobbyManager.leaveLobby('p7', 'PUBLIC-1');
    expect(tm.waitlistOf(TP)).toEqual([]);
    expect(tm.queueForSeat('p6', { tableId: 'PUBLIC-1:roulette-1', join: true }, 'PUBLIC-1')).toMatchObject({
      ok: false,
      code: 'INVALID_ACTION',
    });
    expect(tm.queueForSeat('p6', { tableId: 'PUBLIC-1:slots-1', join: true }, 'PUBLIC-1')).toMatchObject({
      ok: false,
      code: 'INVALID_ACTION',
    });
  });

  it('offers immediately when a seat is already open', async () => {
    const h = await createHarness();
    await h.join('p1');
    await h.join('p2');
    await h.sit('p1', 'poker', 0, 1_000);
    h.tableManager.queueForSeat('p2', { tableId: 'PUBLIC-1:poker-1', join: true }, 'PUBLIC-1');
    expect(h.broadcaster.lastForPlayer('p2', 'seat_open_offer')?.seatIndex).toBe(1);
  });
});

describe('Private Teen Patti variants', () => {
  const create = (variant?: CreatePrivateLobbyPayload['teenPattiVariant']): CreatePrivateLobbyPayload => ({
    playerId: 'host',
    displayName: 'Host',
    avatarPreset: 'fedora',
    lobbyName: 'Variant Night',
    startingStack: 5_000,
    turnTimerSec: 15,
    allowedGames: ['teen-patti'],
    ...(variant ? { teenPattiVariant: variant } : {}),
  });

  const cases: Array<[NonNullable<CreatePrivateLobbyPayload['teenPattiVariant']>, TeenPattiVariant]> = [
    ['CLASSIC', TeenPattiVariant.CLASSIC],
    ['MUFLIS', TeenPattiVariant.MUFLIS],
    ['AK47', TeenPattiVariant.AK47],
    ['999', TeenPattiVariant.NINE_NINE_NINE],
    ['HUKAM', TeenPattiVariant.HUKAM],
  ];
  for (const [id, engine] of cases) {
    it(`${id}: stored on the lobby, wired into the engine, summary and snapshot`, async () => {
      const h = await createHarness();
      const r = await h.lobbyManager.createPrivateLobby(create(id));
      if (!r.ok) throw new Error(r.message);
      const code = r.value.roomCode;
      expect(h.lobbyManager.getLobby(code)?.teenPattiVariant).toBe(id);
      expect((await h.store.getLobby(code))?.teenPattiVariant).toBe(id);
      expect(h.lobbyManager.lookupPrivateLobby(code)?.teenPattiVariant).toBe(id);
      const t = h.table<TPTable>('teen-patti', code);
      expect(t.state.config.variant).toBe(engine);
      expect(t.summary().teenPattiVariant).toBe(id);
      expect(t.snapshotFor(null).teenPattiVariant).toBe(id);
    });
  }

  it('public tables and variant-less private lobbies stay classic (no variant field)', async () => {
    const h = await createHarness();
    const r = await h.lobbyManager.createPrivateLobby(create());
    if (!r.ok) throw new Error(r.message);
    const t = h.table<TPTable>('teen-patti', r.value.roomCode);
    expect(t.state.config.variant).toBe(TeenPattiVariant.CLASSIC);
    expect(t.summary().teenPattiVariant).toBeUndefined();
    expect(h.table<TPTable>('teen-patti').snapshotFor(null).teenPattiVariant).toBeUndefined();
  });
});

describe('House Regular banter', () => {
  it('every profile has lines for every trigger, all within the chat limit', () => {
    for (const profile of ['AGGRESSIVE', 'CONSERVATIVE', 'BLUFFER'] as BotRiskProfile[]) {
      for (const trigger of ['BIG_RAISE', 'FOLD', 'POT_WIN'] as const) {
        const lines = HOUSE_BANTER[profile][trigger];
        expect(lines.length).toBeGreaterThan(0);
        for (const l of lines) expect(l.length).toBeLessThanOrEqual(160);
      }
    }
    expect(pickBanter('BLUFFER', 'FOLD', seededRng(1), 0)).toBeNull();
    expect(HOUSE_BANTER.BLUFFER.FOLD).toContain(pickBanter('BLUFFER', 'FOLD', seededRng(1), 1));
    // Same seed, same line.
    expect(pickBanter('AGGRESSIVE', 'POT_WIN', seededRng(9), 1)).toBe(pickBanter('AGGRESSIVE', 'POT_WIN', seededRng(9), 1));
  });

  async function playBotHands(banter: { chance: number; cooldownMs?: number }, game: GameKind) {
    const h = await createHarness({ bots: { enabled: true, perTable: 3, seed: 11 }, banter, timings: { settlementDelayMs: 500 } });
    await h.join('p1');
    await h.sit('p1', game, 0, 2_000);
    h.scheduler.advance(600);
    const t = h.table(game);
    for (let hand = 0; hand < 4; hand++) {
      if (!t.isHandInProgress()) t.deal('p1', { tableId: tableIdFor('PUBLIC-1', game) });
      for (let i = 0; i < 200 && t.isHandInProgress(); i++) {
        if (t.activePlayerId() === 'p1') {
          t.action('p1', { tableId: t.tableId, handId: t.currentHandId(), action: 'FOLD' });
        }
        h.scheduler.advance(250);
      }
    }
    await h.settle();
    return h;
  }

  for (const game of ['teen-patti', 'poker'] as GameKind[]) {
    it(`${game}: bots chat on raises / folds / wins without changing their decisions`, async () => {
      const chatty = await playBotHands({ chance: 1, cooldownMs: 0 }, game);
      const quiet = await playBotHands({ chance: 0 }, game);
      const chat = chatty.broadcaster.forPlayer('p1', 'chat_message') as ChatMessageEvent[];
      expect(chat.length).toBeGreaterThan(0);
      for (const m of chat) {
        expect(m).toMatchObject({ isBot: true, roomCode: 'PUBLIC-1', tableId: tableIdFor('PUBLIC-1', game) });
        expect(m.playerId.startsWith('npc:')).toBe(true);
        expect(m.message.length).toBeLessThanOrEqual(160);
      }
      expect(quiet.broadcaster.ofEvent('chat_message')).toHaveLength(0);
      expect(quiet.broadcaster.ofEvent('table_chip_event').length).toBeGreaterThan(0);
      // Bots never receive chat lines themselves.
      expect(chatty.broadcaster.events.some((e) => e.event === 'chat_message' && e.target.kind === 'player' && e.target.playerId.startsWith('npc:'))).toBe(false);
    });
  }

  it('banter never draws from the NPC decision RNG (bot play stays deterministic)', () => {
    let decisionDraws = 0;
    const decisionRng = () => {
      decisionDraws++;
      return 0.5;
    };
    const said: string[] = [];
    const director = new BotDirector({
      scheduler: new ManualScheduler(),
      getTable: () => undefined,
      config: DEFAULT_BOT_CONFIG,
      rng: decisionRng,
      banter: { chance: 1, cooldownMs: 0, rng: seededRng(3) },
      emitChat: (_t, _bot, line) => said.push(line),
    });
    const fakeTable = { tableId: 'T', getProfile: () => ({ botProfile: 'BLUFFER' }) } as unknown as BaseTableController;
    for (const trigger of ['BIG_RAISE', 'FOLD', 'POT_WIN'] as const) director.maybeBanter(fakeTable, 'npc:x:1', trigger);
    expect(said).toHaveLength(3);
    expect(HOUSE_BANTER.BLUFFER.POT_WIN).toContain(said[2]);
    expect(decisionDraws).toBe(0);
  });

  it('rate-limits banter per table', async () => {
    const h = await playBotHands({ chance: 1, cooldownMs: 60 * 60_000 }, 'teen-patti');
    expect(h.broadcaster.forPlayer('p1', 'chat_message')).toHaveLength(1);
  });
});
