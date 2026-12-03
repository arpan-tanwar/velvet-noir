import { beforeEach, describe, expect, it } from 'vitest';
import { hashServerSeed, verifyFairShuffle, type TeenPattiTableState } from '@velvet-noir/game-engines';
import { TeenPattiState } from '@velvet-noir/shared-protocol';
import type { PokerLikeTableController } from '../state/tables/pokerLikeTable';
import { fromCardView } from '../state/protocolMapping';
import { CardRank, CardSuit, card, createHarness, type Harness } from './helpers';

type TPTable = PokerLikeTableController<TeenPattiTableState>;
const TABLE = 'PUBLIC-1:teen-patti-1';

describe('Teen Patti table controller', () => {
  let h: Harness;
  let t: TPTable;

  beforeEach(async () => {
    h = await createHarness();
    for (const id of ['p1', 'p2', 'p3', 'spec']) await h.join(id);
    t = h.table<TPTable>('teen-patti');
  });

  const act = (playerId: string, action: Parameters<TPTable['action']>[1]['action'], amount?: number) =>
    t.action(playerId, { tableId: TABLE, handId: t.currentHandId(), action, ...(amount !== undefined ? { amount } : {}) });

  it('deals 3 cards per seat with fog-of-war and a verifiable seed commitment/reveal', async () => {
    await h.sit('p1', 'teen-patti', 0, 1_000);
    await h.sit('p2', 'teen-patti', 1, 1_000);
    expect(h.tableManager.spectate('spec', { tableId: TABLE, active: true }, 'PUBLIC-1').ok).toBe(true);
    // The spectator was sent the next hand's hash before any seed for it could be submitted.
    const preCommit = h.broadcaster.lastForPlayer('spec', 'seed_commitment')!;
    expect(preCommit.handId).toContain('-next:');
    expect(h.tableManager.getTable(TABLE)!.snapshotFor('spec').nextServerSeedHash).toBe(preCommit.serverSeedHash);
    h.broadcaster.clear();

    expect(t.deal('p1', { tableId: TABLE, clientSeed: 'line\nbreak' }).ok).toBe(true);
    expect(t.state.state).toBe(TeenPattiState.BETTING_LOOP);

    const all = h.broadcaster.ofEvent('seed_commitment');
    const commitments = all.filter((c) => !c.handId.includes('-next:'));
    expect(commitments).toHaveLength(3); // p1, p2, spectator
    const commitment = commitments[0];
    expect(commitment.serverSeedHash).toMatch(/^[0-9a-f]{64}$/);
    // The live hand uses exactly the hash published before the deal ...
    expect(commitment.nonce).toBe(preCommit.nonce);
    expect(commitment.serverSeedHash).toBe(preCommit.serverSeedHash);
    // ... and the following hand is sealed at once.
    const following = all.filter((c) => c.handId.includes('-next:'));
    expect(following).toHaveLength(3);
    expect(following[0]!.nonce).toBe(commitment.nonce + 1);
    expect(following[0]!.serverSeedHash).not.toBe(commitment.serverSeedHash);

    const dealt = h.broadcaster.lastForPlayer('p1', 'deal_cards')!;
    expect(dealt.seatsDealt).toEqual([
      { seatIndex: 0, cardCount: 3 },
      { seatIndex: 1, cardCount: 3 },
    ]);
    // Blind player: own cards are dealt face-down until PEEK.
    expect(dealt.yourCards).toHaveLength(3);
    expect(dealt.yourCards!.every((c) => !c.faceUp)).toBe(true);
    expect(h.broadcaster.lastForPlayer('spec', 'deal_cards')!.yourCards).toBeUndefined();

    expect(act('p1', 'PEEK').ok).toBe(true);
    const mine = t.snapshotFor('p1');
    expect(mine.seats[0].cards.every((c) => c.faceUp)).toBe(true);
    expect(mine.seats[1].cards.every((c) => !c.faceUp && c.rank === 2 && c.suit === 'spades')).toBe(true);
    const spectatorView = t.snapshotFor('spec');
    expect(spectatorView.isSpectator).toBe(true);
    expect(spectatorView.seats.flatMap((s) => s.cards).every((c) => !c.faceUp)).toBe(true);
    // Nothing secret is exposed via the public projection
    expect(JSON.stringify(spectatorView)).not.toContain(t.state.serverSeedHex);

    const p1Cards = mine.seats[0].cards.map(fromCardView);
    // Seat 1 (p2) folds -> p1 wins uncontested -> seed revealed
    expect(act('p2', 'FOLD').ok).toBe(true);
    const reveal = h.broadcaster.lastForPlayer('spec', 'seed_reveal')!;
    expect(hashServerSeed(reveal.serverSeed)).toBe(commitment.serverSeedHash);
    // The newline in p1's seed was stripped server-side; the reveal carries the exact seed.
    expect(reveal.seatClientSeeds).toEqual([
      { seatIndex: 0, playerId: 'p1', clientSeed: 'line break' },
      { seatIndex: 1, playerId: 'p2', clientSeed: 'seed-p2' },
    ]);
    const verified = verifyFairShuffle({
      serverSeedHex: reveal.serverSeed,
      expectedServerSeedHash: preCommit.serverSeedHash,
      seatedClientSeeds: reveal.seatClientSeeds!,
      nonce: reveal.nonce,
      observedDeck: reveal.deckOrder.map(fromCardView),
    });
    expect(verified.valid).toBe(true);
    // Dealer is seat 0, so seat 1 is dealt first: seat 0 gets deck[1], deck[3], deck[5].
    const deck = reveal.deckOrder.map(fromCardView);
    expect(p1Cards.map((c) => [c.rank, c.suit])).toEqual([deck[1], deck[3], deck[5]].map((c) => [c.rank, c.suit]));
  });

  it('runs the blind/seen betting loop, settles a fold win and conserves chips', async () => {
    await h.sit('p1', 'teen-patti', 0, 1_000);
    await h.sit('p2', 'teen-patti', 1, 1_000);
    const before = await h.totalChips(['p1', 'p2'], t);
    expect(await h.wallet('p1')).toBe(9_000);

    t.deal('p1', { tableId: TABLE });
    expect(t.state.pot).toBe(40); // 2 x boot 20
    const prompt = h.broadcaster.lastForPlayer('p2', 'turn_prompt')!;
    expect(prompt.seatIndex).toBe(1);
    expect(prompt.validActions).toEqual(expect.arrayContaining(['FOLD', 'PEEK', 'CALL_BLIND', 'RAISE_BLIND', 'SHOW']));

    expect(act('p1', 'CALL_BLIND').ok).toBe(false); // not p1's turn
    expect(act('p2', 'CALL_BLIND').ok).toBe(true); // blind stake 20
    expect(act('p1', 'PEEK').ok).toBe(true);
    expect(act('p1', 'CHAAL').ok).toBe(true); // seen: 2 x 20 = 40
    expect(t.state.pot).toBe(100);
    expect(await h.totalChips(['p1', 'p2'], t)).toBe(before);

    expect(act('p2', 'FOLD').ok).toBe(true);
    const settlement = h.broadcaster.lastForPlayer('p1', 'pot_settlement')!;
    expect(settlement.wonByFold).toBe(true);
    expect(settlement.awards).toEqual([{ potIndex: 0, amount: 100, winnerSeats: [0], winningRankName: 'Uncontested' }]);
    // p1 paid boot 20 + chaal 40 and won the 100 pot; p2 paid boot 20 + blind 20
    expect(settlement.updatedBalances).toEqual({ p1: 1_040, p2: 960 });
    expect(await h.totalChips(['p1', 'p2'], t)).toBe(before);

    h.scheduler.advance(1_000); // settlement display -> IDLE
    expect(t.state.state).toBe(TeenPattiState.IDLE);
    expect((await t.leave('p1')).ok).toBe(true);
    await h.tableManager.idle();
    expect(await h.wallet('p1')).toBe(9_000 + 1_040);
    expect(await h.totalChips(['p1', 'p2'], t)).toBe(before);
  });

  it('computes the exact winning hand at showdown (Trail beats Pure Sequence)', async () => {
    await h.sit('p1', 'teen-patti', 0, 1_000);
    await h.sit('p2', 'teen-patti', 1, 1_000);
    const before = await h.totalChips(['p1', 'p2'], t);
    t.deal('p1', { tableId: TABLE });

    const rigged = structuredClone(t.state);
    rigged.seats[0].holeCards = [
      card(CardRank.RANK_3, CardSuit.SPADES),
      card(CardRank.RANK_3, CardSuit.HEARTS),
      card(CardRank.RANK_3, CardSuit.CLUBS),
    ];
    rigged.seats[1].holeCards = [
      card(CardRank.RANK_A, CardSuit.HEARTS),
      card(CardRank.RANK_K, CardSuit.HEARTS),
      card(CardRank.RANK_Q, CardSuit.HEARTS),
    ];
    t.state = rigged;

    expect(act('p2', 'PEEK').ok).toBe(true);
    expect(act('p2', 'SHOW').ok).toBe(true); // heads-up show (seen fee 40)

    const settlement = h.broadcaster.lastForPlayer('spec', 'pot_settlement') ?? h.broadcaster.lastForPlayer('p2', 'pot_settlement')!;
    expect(settlement.wonByFold).toBe(false);
    expect(settlement.awards).toHaveLength(1);
    expect(settlement.awards[0]).toMatchObject({ amount: 80, winnerSeats: [0] });
    expect(settlement.awards[0].winningRankName).toMatch(/Trail/);
    expect(settlement.showdownHands.map((s) => s.seatIndex).sort()).toEqual([0, 1]);
    const loser = settlement.showdownHands.find((s) => s.seatIndex === 1)!;
    expect(loser.category).toMatch(/Pure Sequence/);
    expect(settlement.showdownHands.find((s) => s.seatIndex === 0)!.score).toBeGreaterThan(loser.score);

    // Showdown cards are public to everyone now
    const view = t.snapshotFor(null);
    expect(view.phase).toBe('POT_SETTLEMENT');
    expect(view.seats[1].cards.every((c) => c.faceUp)).toBe(true);
    expect(await h.totalChips(['p1', 'p2'], t)).toBe(before);
  });

  it('resolves a sideshow and only reveals cards to the two participants', async () => {
    await h.sit('p1', 'teen-patti', 0, 1_000);
    await h.sit('p2', 'teen-patti', 1, 1_000);
    await h.sit('p3', 'teen-patti', 2, 1_000);
    const before = await h.totalChips(['p1', 'p2', 'p3'], t);
    t.deal('p1', { tableId: TABLE });

    const rigged = structuredClone(t.state);
    rigged.seats[1].holeCards = [
      card(CardRank.RANK_2, CardSuit.SPADES),
      card(CardRank.RANK_7, CardSuit.HEARTS),
      card(CardRank.RANK_9, CardSuit.CLUBS),
    ];
    rigged.seats[2].holeCards = [
      card(CardRank.RANK_K, CardSuit.SPADES),
      card(CardRank.RANK_K, CardSuit.HEARTS),
      card(CardRank.RANK_K, CardSuit.CLUBS),
    ];
    t.state = rigged;

    expect(act('p2', 'PEEK').ok).toBe(true);
    expect(act('p2', 'CHAAL').ok).toBe(true);
    expect(act('p3', 'PEEK').ok).toBe(true);
    expect(act('p3', 'REQUEST_SIDESHOW').ok).toBe(true);
    const prompt = h.broadcaster.lastForPlayer('p1', 'sideshow_prompt')!;
    expect(prompt).toMatchObject({ requesterSeat: 2, targetSeat: 1 });
    expect(t.snapshotFor(null).phase).toBe('SIDESHOW_PENDING');

    // Only the target may answer
    expect(t.sideshowRespond('p1', { tableId: TABLE, handId: t.currentHandId(), accept: true }).ok).toBe(false);
    expect(t.sideshowRespond('p2', { tableId: TABLE, handId: t.currentHandId(), accept: true }).ok).toBe(true);

    const forRequester = h.broadcaster.lastForPlayer('p3', 'sideshow_resolved')!;
    const forTarget = h.broadcaster.lastForPlayer('p2', 'sideshow_resolved')!;
    const forOutsider = h.broadcaster.lastForPlayer('p1', 'sideshow_resolved')!;
    expect(forRequester).toMatchObject({ accepted: true, winnerSeat: 2, loserSeat: 1 });
    expect(Object.keys(forRequester.revealedCards ?? {}).sort()).toEqual(['1', '2']);
    expect(forTarget.revealedCards?.[2]?.map((c) => c.rank)).toEqual([13, 13, 13]);
    expect(forOutsider.revealedCards).toBeUndefined();
    expect(t.state.seats[1].status).toBe(3 /* SEAT_FOLDED */);
    expect(await h.totalChips(['p1', 'p2', 'p3'], t)).toBe(before);
  });

  it('auto-folds the active player when the turn timer expires (Teen Patti has no CHECK)', async () => {
    await h.sit('p1', 'teen-patti', 0, 1_000);
    await h.sit('p2', 'teen-patti', 1, 1_000);
    t.deal('p1', { tableId: TABLE });
    expect(t.state.activeSeatIndex).toBe(1);
    h.scheduler.advance(19_999);
    expect(t.state.state).toBe(TeenPattiState.BETTING_LOOP);
    h.scheduler.advance(1);
    expect(t.state.seats[1].lastAction).toBe('FOLD');
    expect(h.broadcaster.lastForPlayer('p1', 'pot_settlement')?.awards[0].winnerSeats).toEqual([0]);
  });

  it('rejects stale hands, wrong-game actions and out-of-turn moves', async () => {
    await h.sit('p1', 'teen-patti', 0, 1_000);
    await h.sit('p2', 'teen-patti', 1, 1_000);
    expect(t.deal('spec', { tableId: TABLE })).toMatchObject({ ok: false, code: 'NOT_SEATED' });
    t.deal('p1', { tableId: TABLE });
    expect(t.deal('p1', { tableId: TABLE })).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    expect(t.action('p2', { tableId: TABLE, handId: 'old-hand', action: 'CALL_BLIND' })).toMatchObject({ ok: false, code: 'STALE_HAND' });
    expect(act('p2', 'BJ_HIT')).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
    expect(act('p2', 'CHAAL')).toMatchObject({ ok: false, code: 'INVALID_ACTION' }); // blind can't chaal
    expect(act('p1', 'FOLD')).toMatchObject({ ok: false, code: 'NOT_YOUR_TURN' });
    expect(t.sideshowRespond('p2', { tableId: TABLE, handId: '', accept: true }).ok).toBe(false);
  });

  it('leaving mid-hand folds immediately and cashes out after the round', async () => {
    await h.sit('p1', 'teen-patti', 0, 1_000);
    await h.sit('p2', 'teen-patti', 1, 1_000);
    await h.sit('p3', 'teen-patti', 2, 1_000);
    const before = await h.totalChips(['p1', 'p2', 'p3'], t);
    t.deal('p1', { tableId: TABLE });
    const r = t.leave('p3');
    expect(r).toMatchObject({ ok: true, value: { deferred: true } });
    expect(t.state.seats[2].status).toBe(3 /* folded */);
    expect(t.viewerIds()).not.toContain('p3');
    expect(await h.wallet('p3')).toBe(9_000);

    act('p2', 'FOLD'); // p1 wins
    h.scheduler.advance(1_000);
    await h.tableManager.idle();
    expect(t.isSeated('p3')).toBe(false);
    expect(await h.wallet('p3')).toBe(9_000 + 980);
    expect(await h.totalChips(['p1', 'p2', 'p3'], t)).toBe(before);
  });

  it('auto-starts the next hand when configured', async () => {
    const auto = await createHarness({ timings: { autoStartDelayMs: 3_000 } });
    await auto.join('a');
    await auto.join('b');
    await auto.sit('a', 'teen-patti', 0, 500);
    await auto.sit('b', 'teen-patti', 3, 500);
    const table = auto.table<TPTable>('teen-patti');
    expect(table.state.state).toBe(TeenPattiState.IDLE);
    auto.scheduler.advance(3_000);
    expect(table.state.state).toBe(TeenPattiState.BETTING_LOOP);
    expect(table.state.handId).toBe('PUBLIC-1:teen-patti-1-hand-1');
  });
});
