import { describe, expect, it } from 'vitest';
import { CardRank, CardSuit, RejectionCode, TableActionType } from '@velvet-noir/shared-protocol';
import {
  BlackjackTableState,
  applyBlackjackAction,
  createInitialBlackjackTable,
  dealBlackjackRound,
  placeBlackjackBet,
  sitAtBlackjackSeat,
} from '../index';

const card = (rank: CardRank, suit: CardSuit = CardSuit.SPADES) => ({ rank, suit, faceUp: true });

/** Seats p1 with 5,000 chips, bets `bet`, deals, then forces a deterministic player/dealer layout. */
function forcedTable(
  playerCards: ReturnType<typeof card>[],
  dealerCards: ReturnType<typeof card>[],
  nextShoeCards: ReturnType<typeof card>[],
  bet = 100
): BlackjackTableState {
  let t = createInitialBlackjackTable();
  t = (sitAtBlackjackSeat(t, 0, 'p1', 'Ace', 5000, 's1') as { ok: true; state: BlackjackTableState }).state;
  t = (placeBlackjackBet(t, 'p1', bet) as { ok: true; state: BlackjackTableState }).state;
  t = (dealBlackjackRound(t) as { ok: true; state: BlackjackTableState }).state;
  // Undo any settlement that may have happened on the random deal.
  t.houseNetChips = 0;
  t.seats[0].chips = 5000 - bet;
  t.phase = 'PLAYER_TURN';
  t.activeSeatIndex = 0;
  t.insuranceOffered = false;
  t.dealerHoleRevealed = false;
  t.dealerCards = dealerCards;
  t.seats[0].activeHandIndex = 0;
  t.seats[0].hands = [
    { handIndex: 0, cards: playerCards, bet, isDoubled: false, isStood: false, isFromSplit: false, payout: 0 },
  ];
  nextShoeCards.forEach((c, i) => {
    t.shoe[t.shoeCursor + i] = c;
  });
  return t;
}

const total = (t: BlackjackTableState) => t.seats.reduce((a, s) => a + s.chips, 0) + t.houseNetChips;

describe('Blackjack split rules', () => {
  it('auto-stands a split hand whose second card makes 21 and moves to the next hand', () => {
    const t = forcedTable(
      [card(CardRank.RANK_K), card(CardRank.RANK_K, CardSuit.HEARTS)],
      [card(CardRank.RANK_10), card(CardRank.RANK_7)],
      [card(CardRank.RANK_A), card(CardRank.RANK_5)]
    );
    const res = applyBlackjackAction(t, 'p1', TableActionType.BJ_SPLIT);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const seat = res.state.seats[0];
    expect(seat.hands.map((h) => h.cards.map((c) => c.rank))).toEqual([
      [CardRank.RANK_K, CardRank.RANK_A],
      [CardRank.RANK_K, CardRank.RANK_5],
    ]);
    expect(seat.hands[0].isStood).toBe(true);
    expect(res.state.phase).toBe('PLAYER_TURN');
    expect(seat.activeHandIndex).toBe(1);

    // Cannot act on the auto-stood hand: the next action applies to hand #1.
    const stand = applyBlackjackAction(res.state, 'p1', TableActionType.BJ_STAND);
    expect(stand.ok).toBe(true);
    if (!stand.ok) return;
    expect(stand.state.phase).toBe('SETTLEMENT');
    // 21 (non-natural) beats 17 at 1:1, 15 loses
    expect(stand.state.seats[0].hands[0].payout).toBe(200);
    expect(stand.state.seats[0].hands[1].payout).toBe(0);
    expect(total(stand.state)).toBe(5000);
  });

  it('auto-stands the second split hand on 21 too', () => {
    const t = forcedTable(
      [card(CardRank.RANK_Q), card(CardRank.RANK_Q, CardSuit.HEARTS)],
      [card(CardRank.RANK_10), card(CardRank.RANK_8)],
      [card(CardRank.RANK_4), card(CardRank.RANK_A)]
    );
    const res = applyBlackjackAction(t, 'p1', TableActionType.BJ_SPLIT);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.seats[0].hands[1].isStood).toBe(true);
    expect(res.state.seats[0].activeHandIndex).toBe(0);
    const stand = applyBlackjackAction(res.state, 'p1', TableActionType.BJ_STAND);
    expect(stand.ok && stand.state.phase).toBe('SETTLEMENT');
  });

  it('split aces receive exactly one card each, auto-stand, and settle without prompting', () => {
    const t = forcedTable(
      [card(CardRank.RANK_A), card(CardRank.RANK_A, CardSuit.HEARTS)],
      [card(CardRank.RANK_10), card(CardRank.RANK_7)],
      [card(CardRank.RANK_9), card(CardRank.RANK_K)]
    );
    const res = applyBlackjackAction(t, 'p1', TableActionType.BJ_SPLIT);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const hands = res.state.seats[0].hands;
    expect(hands).toHaveLength(2);
    for (const h of hands) {
      expect(h.cards).toHaveLength(2);
      expect(h.isStood).toBe(true);
      expect(h.isSplitAces).toBe(true);
    }
    expect(res.state.phase).toBe('SETTLEMENT');
    // A+9 = 20 and A+K = 21 (not a natural after split) both beat 17 at 1:1
    expect(hands[0].payout).toBe(200);
    expect(hands[1].payout).toBe(200);
    expect(res.state.seats[0].chips).toBe(5000 - 200 + 400);
    expect(total(res.state)).toBe(5000);
  });

  it('cannot hit or re-split split aces', () => {
    // Two seats so the round is still in PLAYER_TURN after p1 splits aces.
    let t = forcedTable(
      [card(CardRank.RANK_A), card(CardRank.RANK_A, CardSuit.HEARTS)],
      [card(CardRank.RANK_10), card(CardRank.RANK_7)],
      [card(CardRank.RANK_A, CardSuit.CLUBS), card(CardRank.RANK_3)]
    );
    t.seats[1] = {
      ...t.seats[1],
      playerId: 'p2',
      displayName: 'Clara',
      chips: 1000,
      hands: [
        { handIndex: 0, cards: [card(CardRank.RANK_9), card(CardRank.RANK_5)], bet: 50, isDoubled: false, isStood: false, isFromSplit: false, payout: 0 },
      ],
    };
    const res = applyBlackjackAction(t, 'p1', TableActionType.BJ_SPLIT);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    t = res.state;
    // Hand 0 is A + A (drawn) but is auto-stood: no re-split, no hit, turn passed to p2.
    expect(t.seats[0].hands[0].cards.map((c) => c.rank)).toEqual([CardRank.RANK_A, CardRank.RANK_A]);
    expect(t.activeSeatIndex).toBe(1);
    const hit = applyBlackjackAction(t, 'p1', TableActionType.BJ_HIT);
    expect(hit.ok).toBe(false);
    if (!hit.ok) expect(hit.code).toBe(RejectionCode.NOT_YOUR_TURN);

    // Even if a client forces the turn back, a split-ace hand cannot be re-split.
    const forced = structuredClone(t);
    forced.activeSeatIndex = 0;
    forced.seats[0].activeHandIndex = 0;
    forced.seats[0].hands[0].isStood = false;
    const resplit = applyBlackjackAction(forced, 'p1', TableActionType.BJ_SPLIT);
    expect(resplit.ok).toBe(false);
    if (!resplit.ok) expect(resplit.code).toBe(RejectionCode.INVALID_ACTION);
  });
});

describe('Blackjack surrender', () => {
  it('refunds half the bet (odd chip to the player) and resolves the hand', () => {
    const t = forcedTable(
      [card(CardRank.RANK_10), card(CardRank.RANK_6)],
      [card(CardRank.RANK_10), card(CardRank.RANK_7)],
      [],
      101
    );
    const res = applyBlackjackAction(t, 'p1', TableActionType.BJ_SURRENDER);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const hand = res.state.seats[0].hands[0];
    expect(hand.isSurrendered).toBe(true);
    expect(hand.isStood).toBe(true);
    expect(hand.payout).toBe(51);
    expect(res.state.phase).toBe('SETTLEMENT');
    expect(res.state.seats[0].chips).toBe(5000 - 101 + 51);
    expect(res.state.houseNetChips).toBe(50);
    // Dealer does not draw for a table with only surrendered hands
    expect(res.state.dealerCards).toHaveLength(2);
    expect(total(res.state)).toBe(5000);
  });

  it('is rejected after a hit', () => {
    const t = forcedTable(
      [card(CardRank.RANK_2), card(CardRank.RANK_3)],
      [card(CardRank.RANK_10), card(CardRank.RANK_7)],
      [card(CardRank.RANK_4)]
    );
    const hit = applyBlackjackAction(t, 'p1', TableActionType.BJ_HIT);
    expect(hit.ok).toBe(true);
    if (!hit.ok) return;
    const sur = applyBlackjackAction(hit.state, 'p1', TableActionType.BJ_SURRENDER);
    expect(sur.ok).toBe(false);
    if (!sur.ok) expect(sur.code).toBe(RejectionCode.INVALID_ACTION);
  });

  it('is rejected after a split', () => {
    const t = forcedTable(
      [card(CardRank.RANK_8), card(CardRank.RANK_8, CardSuit.HEARTS)],
      [card(CardRank.RANK_10), card(CardRank.RANK_7)],
      [card(CardRank.RANK_2), card(CardRank.RANK_3)]
    );
    const split = applyBlackjackAction(t, 'p1', TableActionType.BJ_SPLIT);
    expect(split.ok).toBe(true);
    if (!split.ok) return;
    const sur = applyBlackjackAction(split.state, 'p1', TableActionType.BJ_SURRENDER);
    expect(sur.ok).toBe(false);
    if (!sur.ok) expect(sur.code).toBe(RejectionCode.INVALID_ACTION);
  });

  it('is rejected outside of the player turn', () => {
    const t = forcedTable(
      [card(CardRank.RANK_10), card(CardRank.RANK_6)],
      [card(CardRank.RANK_10), card(CardRank.RANK_7)],
      []
    );
    t.phase = 'SETTLEMENT';
    const sur = applyBlackjackAction(t, 'p1', TableActionType.BJ_SURRENDER);
    expect(sur.ok).toBe(false);
    if (!sur.ok) expect(sur.code).toBe(RejectionCode.INVALID_STATE);
  });
});
