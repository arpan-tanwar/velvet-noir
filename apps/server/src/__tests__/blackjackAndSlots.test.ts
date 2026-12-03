import { beforeEach, describe, expect, it } from 'vitest';
import {
  HmacSha512DigestStream,
  NOIR_REEL_STRIP,
  hashServerSeed,
  provablyFairShuffleShoe,
} from '@velvet-noir/game-engines';
import { fromCardView } from '../state/protocolMapping';
import type { BlackjackTableController } from '../state/tables/blackjackTable';
import { CardRank, CardSuit, card, createHarness, type Harness } from './helpers';

const BJ = 'PUBLIC-1:blackjack-1';
const SLOTS = 'PUBLIC-1:slots-1';

describe('Blackjack table controller', () => {
  let h: Harness;
  let t: BlackjackTableController;

  beforeEach(async () => {
    h = await createHarness();
    for (const id of ['p1', 'p2', 'spec']) await h.join(id);
    t = h.table<BlackjackTableController>('blackjack');
  });

  /** Bets and deals until the round lands on a player decision (skipping naturals / insurance). */
  const dealUntilPlayerTurn = (players: string[], bet = 100) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      for (const p of players) expect(t.placeBet(p, { tableId: BJ, handId: '', amount: bet }).ok).toBe(true);
      expect(t.deal(players[0], { tableId: BJ }).ok).toBe(true);
      if (t.state.phase === 'INSURANCE') {
        for (const p of players) t.action(p, { tableId: BJ, handId: t.currentHandId(), action: 'BJ_DECLINE_INSURANCE' });
      }
      if (t.state.phase === 'PLAYER_TURN') return;
      h.scheduler.advance(1_000); // let a settled round clear
    }
    throw new Error('never reached PLAYER_TURN');
  };

  /** Closed loop incl. the house: player chips + house net winnings never changes. */
  const total = async () => (await h.totalChips(['p1', 'p2'], t)) + t.houseNetChips;

  it('publishes each round\'s shoe hash before client seeds are accepted and reveals against it', async () => {
    h.tableManager.spectate('spec', { tableId: BJ, active: true }, 'PUBLIC-1');
    const sealed = h.broadcaster.lastForPlayer('spec', 'seed_commitment')!;
    expect(sealed.handId).toContain('-next:');
    expect(t.snapshotFor('spec').nextServerSeedHash).toBe(sealed.serverSeedHash);
    expect(t.snapshotFor('spec').nextNonce).toBe(sealed.nonce);

    await h.sit('p1', 'blackjack', 0, 1_000);
    expect(t.placeBet('p1', { tableId: BJ, handId: '', amount: 100 }).ok).toBe(true);
    expect(t.deal('p1', { tableId: BJ, clientSeed: 'mine\r\nsecond line' }).ok).toBe(true);
    const handId = t.currentHandId();
    expect(t.state.nonce).toBe(sealed.nonce);
    expect(t.state.serverSeedHash).toBe(sealed.serverSeedHash);
    // The round consumed the sealed seed; the next one is published at once.
    const next = h.broadcaster.ofEvent('seed_commitment').filter((c) => c.handId.includes('-next:')).at(-1)!;
    expect(next.nonce).toBe(sealed.nonce + 1);
    expect(next.serverSeedHash).not.toBe(sealed.serverSeedHash);

    for (let i = 0; i < 6 && t.state.phase !== 'SETTLEMENT'; i++) {
      if (t.state.phase === 'INSURANCE') t.action('p1', { tableId: BJ, handId, action: 'BJ_DECLINE_INSURANCE' });
      else if (t.state.phase === 'PLAYER_TURN') t.action('p1', { tableId: BJ, handId, action: 'BJ_STAND' });
    }
    const reveal = h.broadcaster.ofEvent('seed_reveal').filter((r) => r.handId === handId)[0]!;
    expect(hashServerSeed(reveal.serverSeed)).toBe(sealed.serverSeedHash);
    expect(reveal.seatClientSeeds).toEqual([{ seatIndex: 0, playerId: 'p1', clientSeed: 'mine second line' }]);
    const replay = provablyFairShuffleShoe(reveal.serverSeed, reveal.seatClientSeeds!, reveal.nonce, 6);
    expect(replay.deck.map((c) => [c.rank, c.suit])).toEqual(reveal.deckOrder.map(fromCardView).map((c) => [c.rank, c.suit]));
  });

  it('masks the dealer hole card and commits/reveals a verifiable per-round shoe seed', async () => {
    await h.sit('p1', 'blackjack', 0, 1_000);
    h.tableManager.spectate('spec', { tableId: BJ, active: true }, 'PUBLIC-1');
    dealUntilPlayerTurn(['p1']);
    const handId = t.currentHandId();

    const commitment = h.broadcaster.ofEvent('seed_commitment').filter((c) => c.handId === handId)[0];
    expect(commitment.tableId).toBe(BJ);
    const view = t.snapshotFor('spec');
    expect(view.phase).toBe('BETTING_LOOP');
    expect(view.dealerCards).toHaveLength(2);
    expect(view.dealerCards![0].faceUp).toBe(true);
    expect(view.dealerCards![1]).toEqual({ suit: 'spades', rank: 2, faceUp: false });
    expect(view.seats[0].blackjackHands?.[0].cards).toHaveLength(2);
    const deal = h.broadcaster.forPlayer('p1', 'deal_cards').filter((d) => d.handId === handId)[0];
    expect(deal.dealerUpCard).toEqual(view.dealerCards![0]);

    expect(t.action('p1', { tableId: BJ, handId, action: 'BJ_STAND' }).ok).toBe(true);
    expect(t.state.phase).toBe('SETTLEMENT');
    const reveal = h.broadcaster.forPlayer('spec', 'seed_reveal').filter((r) => r.handId === handId)[0];
    expect(hashServerSeed(reveal.serverSeed)).toBe(commitment.serverSeedHash);
    const recomputed = provablyFairShuffleShoe(
      reveal.serverSeed,
      [{ seatIndex: 0, playerId: 'p1', clientSeed: 'seed-p1' }],
      reveal.nonce,
      6
    ).deck;
    expect(reveal.deckOrder.map(fromCardView).map((c) => [c.rank, c.suit])).toEqual(recomputed.map((c) => [c.rank, c.suit]));
    // Deal order: player, dealer, player, dealer
    const hand = t.state.seats[0].hands[0].cards;
    expect([hand[0], hand[1]].map((c) => [c.rank, c.suit])).toEqual([recomputed[0], recomputed[2]].map((c) => [c.rank, c.suit]));
    expect(t.state.dealerCards.slice(0, 2).map((c) => [c.rank, c.suit])).toEqual([recomputed[1], recomputed[3]].map((c) => [c.rank, c.suit]));
  });

  it('pays 1:1 wins and 3:2 blackjacks with house-inclusive chip conservation', async () => {
    await h.sit('p1', 'blackjack', 0, 1_000);
    const before = await total();
    dealUntilPlayerTurn(['p1']);
    const rigged = structuredClone(t.state);
    rigged.seats[0].hands[0].cards = [card(CardRank.RANK_10, CardSuit.SPADES, true), card(CardRank.RANK_Q, CardSuit.HEARTS, true)];
    rigged.dealerCards = [card(CardRank.RANK_9, CardSuit.CLUBS, true), card(CardRank.RANK_8, CardSuit.DIAMONDS, false)];
    t.state = rigged;
    t.action('p1', { tableId: BJ, handId: t.currentHandId(), action: 'BJ_STAND' });
    let settlement = h.broadcaster.lastForPlayer('p1', 'pot_settlement')!;
    expect(settlement.awards).toEqual([{ potIndex: 0, amount: 200, winnerSeats: [0], winningRankName: 'Win (20)' }]);
    expect(settlement.showdownHands.find((s) => s.playerId === 'dealer')!.score).toBe(17);
    expect(await total()).toBe(before);

    h.scheduler.advance(1_000);
    dealUntilPlayerTurn(['p1']);
    const bj = structuredClone(t.state);
    bj.seats[0].hands[0].cards = [card(CardRank.RANK_A, CardSuit.SPADES, true), card(CardRank.RANK_K, CardSuit.HEARTS, true)];
    bj.dealerCards = [card(CardRank.RANK_9, CardSuit.CLUBS, true), card(CardRank.RANK_8, CardSuit.DIAMONDS, false)];
    t.state = bj;
    t.action('p1', { tableId: BJ, handId: t.currentHandId(), action: 'BJ_STAND' });
    settlement = h.broadcaster.lastForPlayer('p1', 'pot_settlement')!;
    expect(settlement.awards[0]).toMatchObject({ amount: 250, winningRankName: 'Blackjack 3:2' });
    expect(await total()).toBe(before);
  });

  it('offers and performs splits on equal-value pairs', async () => {
    await h.sit('p1', 'blackjack', 0, 1_000);
    dealUntilPlayerTurn(['p1']);
    const rigged = structuredClone(t.state);
    rigged.seats[0].hands[0].cards = [card(CardRank.RANK_8, CardSuit.SPADES, true), card(CardRank.RANK_8, CardSuit.HEARTS, true)];
    t.state = rigged;
    const stackBefore = t.state.seats[0].chips;
    expect(t.action('p1', { tableId: BJ, handId: t.currentHandId(), action: 'BJ_SPLIT', handIndex: 0 }).ok).toBe(true);
    const prompt = h.broadcaster.lastForPlayer('p1', 'turn_prompt')!;
    expect(prompt.validActions).toContain('BJ_HIT');
    expect(t.state.seats[0].hands).toHaveLength(2);
    expect(t.snapshotFor('p1').seats[0].blackjackHands).toHaveLength(2);
    expect(t.state.seats[0].chips).toBe(stackBefore - 100);
    expect(t.action('p1', { tableId: BJ, handId: t.currentHandId(), action: 'BJ_STAND', handIndex: 1 })).toMatchObject({
      ok: false,
      code: 'INVALID_ACTION',
    });
  });

  it('auto-stands when the turn timer expires', async () => {
    await h.sit('p1', 'blackjack', 0, 1_000);
    dealUntilPlayerTurn(['p1']);
    const expires = t.snapshotFor('p1').turnExpiresAtMs;
    expect(expires).toBe(h.scheduler.now() + 20_000);
    h.scheduler.advance(20_000);
    expect(t.state.seats[0].hands[0].isStood).toBe(true);
    expect(t.state.phase).toBe('SETTLEMENT');
  });

  it('defers a mid-round leave: auto-stands, settles, then cashes out', async () => {
    await h.sit('p1', 'blackjack', 0, 1_000);
    const before = await total();
    dealUntilPlayerTurn(['p1']);
    expect(t.leave('p1')).toMatchObject({ ok: true, value: { deferred: true } });
    h.scheduler.flush(); // autopilot acts
    expect(t.state.phase).toBe('SETTLEMENT');
    h.scheduler.advance(1_000);
    await h.tableManager.idle();
    expect(t.isSeated('p1')).toBe(false);
    expect(await total()).toBe(before);
  });

  it('enforces bet limits, seating and hand ids', async () => {
    await h.sit('p1', 'blackjack', 0, 1_000);
    expect(t.placeBet('p1', { tableId: BJ, handId: '', amount: 5 })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(t.placeBet('p2', { tableId: BJ, handId: '', amount: 100 })).toMatchObject({ ok: false, code: 'NOT_SEATED' });
    expect(t.deal('p1', { tableId: BJ })).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    dealUntilPlayerTurn(['p1']);
    expect(t.action('p1', { tableId: BJ, handId: 'nope', action: 'BJ_HIT' })).toMatchObject({ ok: false, code: 'STALE_HAND' });
    expect(t.action('p1', { tableId: BJ, handId: t.currentHandId(), action: 'CHAAL' })).toMatchObject({
      ok: false,
      code: 'INVALID_ACTION',
    });
  });
});

describe('Slots (wallet-direct, provably fair)', () => {
  let h: Harness;
  beforeEach(async () => {
    h = await createHarness();
    await h.join('p1');
  });

  const spin = (betAmount: number, useFreeSpin = false, clientSeed = 'my-seed') =>
    h.tableManager.slotSpin('p1', { machineId: SLOTS, betAmount, useFreeSpin, clientSeed }, 'PUBLIC-1');

  it('debits the bet, credits the payout and produces reproducible reels', async () => {
    const before = await h.wallet('p1');
    const r = await spin(100);
    if (!r.ok) throw new Error(r.message);
    expect(r.value.newBalance).toBe(before - 100 + r.value.payout);
    expect(await h.wallet('p1')).toBe(r.value.newBalance);
    expect(hashServerSeed(r.value.serverSeed)).toBe(r.value.serverSeedHash);
    expect(h.broadcaster.lastForPlayer('p1', 'slot_spin_result')).toEqual(r.value);

    const stream = new HmacSha512DigestStream(r.value.serverSeed, 'my-seed', 1);
    const limit = 256 - (256 % NOIR_REEL_STRIP.length);
    const pick = () => {
      let b = stream.nextByte();
      while (b >= limit) b = stream.nextByte();
      return NOIR_REEL_STRIP[b % NOIR_REEL_STRIP.length];
    };
    expect(r.value.reels).toEqual([pick(), pick(), pick()]);
  });

  it('grants 3 free daily spins that cost nothing, then refills on the next UTC day', async () => {
    let expected = await h.wallet('p1');
    for (let i = 0; i < 3; i++) {
      const r = await spin(0, true);
      if (!r.ok) throw new Error(r.message);
      expect(r.value.usedFreeSpin).toBe(true);
      expect(r.value.freeSpinsRemaining).toBe(2 - i);
      expected += r.value.payout;
      expect(await h.wallet('p1')).toBe(expected);
    }
    expect(await spin(0, true)).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    const state = await h.lobbyManager.buildLobbyState('PUBLIC-1', 'p1');
    expect(state?.freeSpinsRemaining).toBe(0);

    h.scheduler.advance(24 * 60 * 60 * 1000);
    expect((await h.lobbyManager.buildLobbyState('PUBLIC-1', 'p1'))?.freeSpinsRemaining).toBe(3);
    expect((await spin(0, true)).ok).toBe(true);
  });

  it('enforces machine limits, wallet balance and lobby scoping', async () => {
    expect(await spin(5)).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await spin(5_000)).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(
      await h.tableManager.slotSpin('p1', { machineId: 'PUBLIC-9:slots-1', betAmount: 100, useFreeSpin: false, clientSeed: '' }, 'PUBLIC-1')
    ).toMatchObject({ ok: false, code: 'TABLE_NOT_FOUND' });
    await h.store.adjustBalance('global', 'p1', -(await h.wallet('p1')) + 50);
    expect(await spin(100)).toMatchObject({ ok: false, code: 'INSUFFICIENT_CHIPS' });
    expect(await h.wallet('p1')).toBe(50);
    expect(
      (await h.tableManager.sit('p1', { displayName: 'x', avatarPreset: 'y' }, { tableId: SLOTS, seatIndex: 0, buyInChips: 10, clientSeed: '' }, 'PUBLIC-1'))
    ).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
  });
});
