import { describe, expect, it } from 'vitest';
import { CardRank, CardSuit, RejectionCode, TableActionType } from '@velvet-noir/shared-protocol';
import {
  applyBlackjackAction,
  createInitialBlackjackTable,
  dealBlackjackRound,
  evaluateBlackjackHand,
  placeBlackjackBet,
  projectBlackjackSnapshotForViewer,
  sitAtBlackjackSeat,
} from '../index';

const card = (rank: CardRank, suit: CardSuit = CardSuit.SPADES) => ({
  rank,
  suit,
  faceUp: true,
});

describe('Blackjack Engine (6-Deck Shoe, S17, 3:2, Split/Double/Insurance)', () => {
  it('evaluates soft/hard hands and natural blackjack accurately', () => {
    const soft17 = evaluateBlackjackHand([card(CardRank.RANK_A), card(CardRank.RANK_6)]);
    expect(soft17.bestTotal).toBe(17);
    expect(soft17.isSoft).toBe(true);
    expect(soft17.isBlackjack).toBe(false);

    const bj = evaluateBlackjackHand([card(CardRank.RANK_A), card(CardRank.RANK_K)]);
    expect(bj.bestTotal).toBe(21);
    expect(bj.isBlackjack).toBe(true);

    const split21 = evaluateBlackjackHand([card(CardRank.RANK_A), card(CardRank.RANK_K)], true);
    expect(split21.bestTotal).toBe(21);
    expect(split21.isBlackjack).toBe(false);
  });

  it('initializes a 6-deck shoe (312 cards) and masks dealer hole card until settlement', () => {
    let t = createInitialBlackjackTable();
    expect(t.shoe.length).toBe(312);

    t = (sitAtBlackjackSeat(t, 0, 'p1', 'Ace', 2000, 'seed-1') as { ok: true; state: typeof t }).state;
    t = (placeBlackjackBet(t, 'p1', 100) as { ok: true; state: typeof t }).state;
    const dealt = dealBlackjackRound(t);
    expect(dealt.ok).toBe(true);
    if (!dealt.ok) return;
    t = dealt.state;

    const snap = projectBlackjackSnapshotForViewer(t);
    if (t.phase !== 'SETTLEMENT') {
      expect(snap.dealerCards[1].rank).toBe(CardRank.RANK_UNSPECIFIED);
      expect(snap.dealerCards[1].faceUp).toBe(false);
    }
  });

  it('supports Split up to 3 hands and rejects a 4th split', () => {
    let t = createInitialBlackjackTable();
    t = (sitAtBlackjackSeat(t, 0, 'p1', 'Ace', 5000, 's1') as { ok: true; state: typeof t }).state;
    t = (placeBlackjackBet(t, 'p1', 100) as { ok: true; state: typeof t }).state;
    t = (dealBlackjackRound(t) as { ok: true; state: typeof t }).state;

    // Force deterministic pair-of-8s scenario for Split test
    t.phase = 'PLAYER_TURN';
    t.activeSeatIndex = 0;
    t.dealerCards = [card(CardRank.RANK_6), card(CardRank.RANK_10)];
    t.seats[0].hands = [
      {
        handIndex: 0,
        cards: [card(CardRank.RANK_8, CardSuit.SPADES), card(CardRank.RANK_8, CardSuit.HEARTS)],
        bet: 100,
        isDoubled: false,
        isStood: false,
        isFromSplit: false,
        payout: 0,
      },
    ];
    t.shoe[t.shoeCursor] = card(CardRank.RANK_8, CardSuit.DIAMONDS);
    t.shoe[t.shoeCursor + 1] = card(CardRank.RANK_5, CardSuit.CLUBS);
    t.shoe[t.shoeCursor + 2] = card(CardRank.RANK_8, CardSuit.CLUBS);
    t.shoe[t.shoeCursor + 3] = card(CardRank.RANK_4, CardSuit.SPADES);

    const sp1 = applyBlackjackAction(t, 'p1', TableActionType.BJ_SPLIT);
    expect(sp1.ok).toBe(true);
    if (!sp1.ok) return;
    expect(sp1.state.seats[0].hands.length).toBe(2);

    const sp2 = applyBlackjackAction(sp1.state, 'p1', TableActionType.BJ_SPLIT);
    expect(sp2.ok).toBe(true);
    if (!sp2.ok) return;
    expect(sp2.state.seats[0].hands.length).toBe(3);

    const sp3 = applyBlackjackAction(sp2.state, 'p1', TableActionType.BJ_SPLIT);
    expect(sp3.ok).toBe(false);
    if (!sp3.ok) {
      expect(sp3.code).toBe(RejectionCode.SPLIT_LIMIT_REACHED);
    }
  });

  it('Monte Carlo: conserves total chips (players + houseNetChips) across 500 Blackjack hands', () => {
    let t = createInitialBlackjackTable({ minBuyIn: 100, maxBuyIn: 1000000 });
    t = (sitAtBlackjackSeat(t, 0, 'p1', 'Ace', 100000, 's1') as { ok: true; state: typeof t }).state;
    t = (sitAtBlackjackSeat(t, 1, 'p2', 'Clara', 100000, 's2') as { ok: true; state: typeof t }).state;

    for (let i = 0; i < 500; i++) {
      t = (placeBlackjackBet(t, 'p1', 100) as { ok: true; state: typeof t }).state;
      t = (placeBlackjackBet(t, 'p2', 100) as { ok: true; state: typeof t }).state;
      t = (dealBlackjackRound(t) as { ok: true; state: typeof t }).state;

      if (t.phase === 'INSURANCE') {
        for (const s of t.seats) {
          if (s.hands.length > 0 && !s.insuranceDecided) {
            const res = applyBlackjackAction(t, s.playerId, TableActionType.BJ_DECLINE_INSURANCE);
            if (res.ok) t = res.state;
          }
        }
      }

      let guard = 0;
      while (t.phase === 'PLAYER_TURN' && guard < 20) {
        guard++;
        const activeSeat = t.seats[t.activeSeatIndex];
        const hand = activeSeat.hands[activeSeat.activeHandIndex];
        const ev = evaluateBlackjackHand(hand.cards, hand.isFromSplit);
        const action = ev.bestTotal < 16 ? TableActionType.BJ_HIT : TableActionType.BJ_STAND;
        const res = applyBlackjackAction(t, activeSeat.playerId, action);
        if (!res.ok) break;
        t = res.state;
      }

      expect(t.phase).toBe('SETTLEMENT');
      const sumPlayers = t.seats.reduce((acc, s) => acc + s.chips, 0);
      expect(sumPlayers + t.houseNetChips).toBe(200000);
    }
  }, 30_000);
});
