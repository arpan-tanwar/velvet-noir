import { beforeEach, describe, expect, it } from 'vitest';
import { evaluateHoldem7Cards, hashServerSeed, type HoldemTableState } from '@velvet-noir/game-engines';
import { HoldemStreet, TeenPattiState } from '@velvet-noir/shared-protocol';
import { computeSidePots, fromCardView } from '../state/protocolMapping';
import type { PokerLikeTableController } from '../state/tables/pokerLikeTable';
import { CardRank, CardSuit, card, createHarness, type Harness } from './helpers';

type HoldemTable = PokerLikeTableController<HoldemTableState>;
const TABLE = 'PUBLIC-1:poker-1';

describe("Texas Hold'em table controller", () => {
  let h: Harness;
  let t: HoldemTable;

  beforeEach(async () => {
    h = await createHarness();
    for (const id of ['p1', 'p2', 'p3', 'spec']) await h.join(id);
    t = h.table<HoldemTable>('poker');
  });

  const act = (playerId: string, action: Parameters<HoldemTable['action']>[1]['action'], amount?: number) =>
    t.action(playerId, { tableId: TABLE, handId: t.currentHandId(), action, ...(amount !== undefined ? { amount } : {}) });

  it('deals 2 private hole cards: owner sees them, opponents and spectators do not', async () => {
    await h.sit('p1', 'poker', 0, 1_000);
    await h.sit('p2', 'poker', 1, 1_000);
    h.tableManager.spectate('spec', { tableId: TABLE, active: true }, 'PUBLIC-1');
    t.deal('p2', { tableId: TABLE, clientSeed: 'lucky-p2' });

    expect(t.state.state).toBe(TeenPattiState.BETTING_LOOP);
    expect(t.state.street).toBe(HoldemStreet.PREFLOP);
    expect(t.state.pot).toBe(30); // SB 10 + BB 20

    const p1Deal = h.broadcaster.lastForPlayer('p1', 'deal_cards')!;
    expect(p1Deal.yourCards).toHaveLength(2);
    expect(p1Deal.yourCards!.every((c) => c.faceUp)).toBe(true);
    expect(h.broadcaster.lastForPlayer('spec', 'deal_cards')!.yourCards).toBeUndefined();

    const p1View = t.snapshotFor('p1');
    expect(p1View.seats[0].cards.map(fromCardView)).toEqual(t.state.seats[0].holeCards.map((c) => ({ ...c, faceUp: true })));
    expect(p1View.seats[1].cards.every((c) => !c.faceUp)).toBe(true);
    expect(p1View.street).toBe('PREFLOP');
    expect(p1View.communityCards).toEqual([]);
    const specView = t.snapshotFor('spec');
    expect(specView.seats.flatMap((s) => s.cards).every((c) => !c.faceUp)).toBe(true);
    // Masked cards carry no rank/suit information at all
    expect(new Set(specView.seats.flatMap((s) => s.cards).map((c) => `${c.rank}${c.suit}`))).toEqual(new Set(['2spades']));

    // Heads-up: dealer (seat 0) is SB and acts first pre-flop
    const prompt = h.broadcaster.lastForPlayer('p1', 'turn_prompt')!;
    expect(prompt).toMatchObject({ seatIndex: 0, minBet: 40, maxBet: 1_000 });
    expect(prompt.validActions).toEqual(['FOLD', 'CALL', 'RAISE', 'ALL_IN']);
  });

  it('plays a check-down through every street and awards the exact best 7-card hand', async () => {
    await h.sit('p1', 'poker', 0, 1_000);
    await h.sit('p2', 'poker', 1, 1_000);
    const before = await h.totalChips(['p1', 'p2'], t);
    t.deal('p1', { tableId: TABLE });
    const commitment = h.broadcaster.ofEvent('seed_commitment').filter((c) => !c.handId.includes('-next:')).at(-1)!;

    expect(act('p1', 'CALL').ok).toBe(true);
    expect(act('p2', 'CHECK').ok).toBe(true);
    expect(t.state.street).toBe(HoldemStreet.FLOP);
    expect(t.snapshotFor('p1').communityCards).toHaveLength(3);
    for (const street of [HoldemStreet.TURN, HoldemStreet.RIVER]) {
      expect(act('p2', 'CHECK').ok).toBe(true); // post-flop: first to act is left of dealer
      expect(act('p1', 'CHECK').ok).toBe(true);
      expect(t.state.street).toBe(street);
    }
    const board = t.state.communityCards;
    expect(board).toHaveLength(5);
    act('p2', 'CHECK');
    act('p1', 'CHECK');

    const settlement = h.broadcaster.lastForPlayer('p1', 'pot_settlement')!;
    expect(settlement.wonByFold).toBe(false);
    expect(settlement.showdownHands).toHaveLength(2);
    const scored = settlement.showdownHands.map((sh) => ({
      seat: sh.seatIndex,
      ev: evaluateHoldem7Cards([...sh.cards.map(fromCardView), ...board]),
      reported: sh,
    }));
    for (const s of scored) {
      expect(s.reported.score).toBe(s.ev.score);
      expect(s.reported.category).toBe(s.ev.categoryLabel);
    }
    const best = Math.max(...scored.map((s) => s.ev.score));
    const expectedWinners = scored.filter((s) => s.ev.score === best).map((s) => s.seat).sort();
    const awardedSeats = [...new Set(settlement.awards.flatMap((a) => a.winnerSeats))].sort();
    expect(awardedSeats).toEqual(expectedWinners);
    expect(settlement.awards.reduce((sum, a) => sum + a.amount, 0)).toBe(40);
    expect(await h.totalChips(['p1', 'p2'], t)).toBe(before);

    const reveal = h.broadcaster.lastForPlayer('p2', 'seed_reveal')!;
    expect(hashServerSeed(reveal.serverSeed)).toBe(commitment.serverSeedHash);
    expect(reveal.deckOrder).toHaveLength(52);
  });

  it('builds side pots for uneven all-ins and pays each pot to the right player', async () => {
    await h.sit('p1', 'poker', 0, 400);
    await h.sit('p2', 'poker', 1, 1_000);
    await h.sit('p3', 'poker', 2, 2_000);
    const before = await h.totalChips(['p1', 'p2', 'p3'], t);
    t.deal('p1', { tableId: TABLE });
    // dealer seat 0, SB seat 1, BB seat 2 -> seat 0 (UTG) acts first

    const rigged = structuredClone(t.state);
    rigged.seats[0].holeCards = [card(CardRank.RANK_A, CardSuit.SPADES), card(CardRank.RANK_A, CardSuit.HEARTS)];
    rigged.seats[1].holeCards = [card(CardRank.RANK_K, CardSuit.SPADES), card(CardRank.RANK_K, CardSuit.HEARTS)];
    rigged.seats[2].holeCards = [card(CardRank.RANK_Q, CardSuit.SPADES), card(CardRank.RANK_Q, CardSuit.HEARTS)];
    const board = [
      card(CardRank.RANK_3, CardSuit.DIAMONDS), // burn
      card(CardRank.RANK_2, CardSuit.CLUBS),
      card(CardRank.RANK_7, CardSuit.DIAMONDS),
      card(CardRank.RANK_9, CardSuit.HEARTS),
      card(CardRank.RANK_5, CardSuit.SPADES), // burn
      card(CardRank.RANK_J, CardSuit.CLUBS),
      card(CardRank.RANK_6, CardSuit.HEARTS), // burn
      card(CardRank.RANK_4, CardSuit.DIAMONDS),
    ];
    board.forEach((c, i) => (rigged.shuffledDeck[rigged.deckCursor + i] = c));
    t.state = rigged;

    expect(act('p1', 'ALL_IN').ok).toBe(true); // 400
    expect(act('p2', 'ALL_IN').ok).toBe(true); // 1000
    const live = t.snapshotFor('spec');
    // Provisional (mid-street) breakdown of what is committed so far: BB has only posted 20.
    expect(live.sidePots).toEqual([
      { potIndex: 0, amount: 60, eligibleSeatIndices: [0, 1, 2] },
      { potIndex: 1, amount: 760, eligibleSeatIndices: [0, 1] },
      { potIndex: 2, amount: 600, eligibleSeatIndices: [1] },
    ]);
    expect(act('p3', 'CALL').ok).toBe(true); // calls 1000 total, keeps 1000

    const settlement = h.broadcaster.lastForPlayer('p3', 'pot_settlement')!;
    expect(settlement.awards).toEqual([
      { potIndex: 0, amount: 1_200, winnerSeats: [0], winningRankName: expect.stringMatching(/Pair/) },
      { potIndex: 1, amount: 1_200, winnerSeats: [1], winningRankName: expect.stringMatching(/Pair/) },
    ]);
    expect(settlement.updatedBalances).toEqual({ p1: 1_200, p2: 1_200, p3: 1_000 });
    expect(await h.totalChips(['p1', 'p2', 'p3'], t)).toBe(before);
  });

  it('auto-folds on timeout when facing a bet and auto-checks when checking is free', async () => {
    await h.sit('p1', 'poker', 0, 1_000);
    await h.sit('p2', 'poker', 1, 1_000);
    t.deal('p1', { tableId: TABLE });
    h.scheduler.advance(20_000); // p1 (SB) faces 10 to call -> FOLD
    expect(t.state.seats[0].lastAction).toBe('FOLD');
    expect(h.broadcaster.lastForPlayer('p2', 'pot_settlement')!.wonByFold).toBe(true);

    h.scheduler.advance(1_000); // settlement -> idle
    t.deal('p1', { tableId: TABLE }); // dealer rotates to seat 1 (SB, acts first)
    expect(t.state.activeSeatIndex).toBe(1);
    act('p2', 'CALL');
    expect(t.state.activeSeatIndex).toBe(0); // BB option
    h.scheduler.advance(20_000);
    expect(t.state.seats[0].lastAction).toBe('');
    expect(t.state.street).toBe(HoldemStreet.FLOP); // auto-CHECK closed pre-flop
  });

  it('validates raise sizing and maps place_bet to BET/RAISE', async () => {
    await h.sit('p1', 'poker', 0, 1_000);
    await h.sit('p2', 'poker', 1, 1_000);
    t.deal('p1', { tableId: TABLE });
    expect(act('p1', 'RAISE', 30)).toMatchObject({ ok: false, code: 'INVALID_INPUT' }); // min raise-to is 40
    expect(act('p1', 'CHECK')).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
    expect(act('p1', 'CHAAL')).toMatchObject({ ok: false, code: 'INVALID_ACTION' });
    expect(t.placeBet('p1', { tableId: TABLE, handId: t.currentHandId(), amount: 60 }).ok).toBe(true);
    expect(t.state.currentStreetBet).toBe(60);
    expect(t.state.pot).toBe(80);
  });
});

describe('computeSidePots (display)', () => {
  it('splits by contribution level and excludes folded seats from eligibility', () => {
    expect(
      computeSidePots([
        { seatIndex: 0, totalBet: 100, eligible: true },
        { seatIndex: 1, totalBet: 300, eligible: true },
        { seatIndex: 2, totalBet: 300, eligible: false },
        { seatIndex: 3, totalBet: 500, eligible: true },
      ])
    ).toEqual([
      { potIndex: 0, amount: 400, eligibleSeatIndices: [0, 1, 3] },
      { potIndex: 1, amount: 600, eligibleSeatIndices: [1, 3] },
      { potIndex: 2, amount: 200, eligibleSeatIndices: [3] },
    ]);
  });
});
