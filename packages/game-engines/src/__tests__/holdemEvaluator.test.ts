import { describe, expect, it } from 'vitest';
import { CardRank, CardSuit, ProtoCard } from '@velvet-noir/shared-protocol';
import { createOrderedDeck } from '../crypto/provablyFairShuffle';
import {
  HoldemHandCategory,
  compareHoldemHands,
  evaluateHoldem7Cards,
} from '../holdem/holdemEvaluator';

function c(rank: CardRank, suit: CardSuit): ProtoCard {
  return { rank, suit, faceUp: true };
}

describe('Texas Holdem 7-Card Bitboard Evaluator', () => {
  it('ranks all 9 poker categories accurately including wheel straights, double trips, and 3-pair 7-card hands', () => {
    const royal = [
      c(CardRank.RANK_A, CardSuit.SPADES),
      c(CardRank.RANK_K, CardSuit.SPADES),
      c(CardRank.RANK_Q, CardSuit.SPADES),
      c(CardRank.RANK_J, CardSuit.SPADES),
      c(CardRank.RANK_10, CardSuit.SPADES),
      c(CardRank.RANK_2, CardSuit.HEARTS),
      c(CardRank.RANK_3, CardSuit.CLUBS),
    ];
    const wheelSf = [
      c(CardRank.RANK_A, CardSuit.HEARTS),
      c(CardRank.RANK_2, CardSuit.HEARTS),
      c(CardRank.RANK_3, CardSuit.HEARTS),
      c(CardRank.RANK_4, CardSuit.HEARTS),
      c(CardRank.RANK_5, CardSuit.HEARTS),
      c(CardRank.RANK_K, CardSuit.SPADES),
      c(CardRank.RANK_Q, CardSuit.DIAMONDS),
    ];
    const quads = [
      c(CardRank.RANK_9, CardSuit.SPADES),
      c(CardRank.RANK_9, CardSuit.HEARTS),
      c(CardRank.RANK_9, CardSuit.DIAMONDS),
      c(CardRank.RANK_9, CardSuit.CLUBS),
      c(CardRank.RANK_A, CardSuit.SPADES),
      c(CardRank.RANK_2, CardSuit.HEARTS),
      c(CardRank.RANK_3, CardSuit.CLUBS),
    ];
    const doubleTripsFh = [
      c(CardRank.RANK_K, CardSuit.SPADES),
      c(CardRank.RANK_K, CardSuit.HEARTS),
      c(CardRank.RANK_K, CardSuit.DIAMONDS),
      c(CardRank.RANK_Q, CardSuit.SPADES),
      c(CardRank.RANK_Q, CardSuit.HEARTS),
      c(CardRank.RANK_Q, CardSuit.CLUBS),
      c(CardRank.RANK_2, CardSuit.CLUBS),
    ];
    const flush = [
      c(CardRank.RANK_A, CardSuit.CLUBS),
      c(CardRank.RANK_J, CardSuit.CLUBS),
      c(CardRank.RANK_9, CardSuit.CLUBS),
      c(CardRank.RANK_6, CardSuit.CLUBS),
      c(CardRank.RANK_3, CardSuit.CLUBS),
      c(CardRank.RANK_K, CardSuit.HEARTS),
      c(CardRank.RANK_Q, CardSuit.DIAMONDS),
    ];
    const wheelStraight = [
      c(CardRank.RANK_A, CardSuit.SPADES),
      c(CardRank.RANK_2, CardSuit.HEARTS),
      c(CardRank.RANK_3, CardSuit.DIAMONDS),
      c(CardRank.RANK_4, CardSuit.CLUBS),
      c(CardRank.RANK_5, CardSuit.SPADES),
      c(CardRank.RANK_K, CardSuit.HEARTS),
      c(CardRank.RANK_9, CardSuit.DIAMONDS),
    ];
    const trips = [
      c(CardRank.RANK_8, CardSuit.SPADES),
      c(CardRank.RANK_8, CardSuit.HEARTS),
      c(CardRank.RANK_8, CardSuit.DIAMONDS),
      c(CardRank.RANK_A, CardSuit.CLUBS),
      c(CardRank.RANK_K, CardSuit.SPADES),
      c(CardRank.RANK_4, CardSuit.HEARTS),
      c(CardRank.RANK_2, CardSuit.CLUBS),
    ];
    const threePairBest2 = [
      c(CardRank.RANK_A, CardSuit.SPADES),
      c(CardRank.RANK_A, CardSuit.HEARTS),
      c(CardRank.RANK_K, CardSuit.DIAMONDS),
      c(CardRank.RANK_K, CardSuit.CLUBS),
      c(CardRank.RANK_Q, CardSuit.SPADES),
      c(CardRank.RANK_Q, CardSuit.HEARTS),
      c(CardRank.RANK_2, CardSuit.CLUBS),
    ];
    const onePair = [
      c(CardRank.RANK_J, CardSuit.SPADES),
      c(CardRank.RANK_J, CardSuit.HEARTS),
      c(CardRank.RANK_A, CardSuit.DIAMONDS),
      c(CardRank.RANK_10, CardSuit.CLUBS),
      c(CardRank.RANK_7, CardSuit.SPADES),
      c(CardRank.RANK_4, CardSuit.HEARTS),
      c(CardRank.RANK_2, CardSuit.CLUBS),
    ];
    const highCard = [
      c(CardRank.RANK_A, CardSuit.SPADES),
      c(CardRank.RANK_K, CardSuit.HEARTS),
      c(CardRank.RANK_10, CardSuit.DIAMONDS),
      c(CardRank.RANK_7, CardSuit.CLUBS),
      c(CardRank.RANK_4, CardSuit.SPADES),
      c(CardRank.RANK_3, CardSuit.HEARTS),
      c(CardRank.RANK_2, CardSuit.CLUBS),
    ];

    expect(evaluateHoldem7Cards(royal).category).toBe(HoldemHandCategory.STRAIGHT_FLUSH);
    expect(evaluateHoldem7Cards(royal).categoryLabel).toBe('Royal Flush');
    expect(evaluateHoldem7Cards(doubleTripsFh).category).toBe(HoldemHandCategory.FULL_HOUSE);
    expect(evaluateHoldem7Cards(threePairBest2).category).toBe(HoldemHandCategory.TWO_PAIR);
    expect(evaluateHoldem7Cards(threePairBest2).bestFiveCards.map((x) => x.rank)).toEqual([
      CardRank.RANK_A,
      CardRank.RANK_A,
      CardRank.RANK_K,
      CardRank.RANK_K,
      CardRank.RANK_Q,
    ]);

    const ladder = [
      royal,
      wheelSf,
      quads,
      doubleTripsFh,
      flush,
      wheelStraight,
      trips,
      threePairBest2,
      onePair,
      highCard,
    ];

    for (let i = 0; i < ladder.length - 1; i++) {
      expect(compareHoldemHands(ladder[i], ladder[i + 1])).toBeGreaterThan(0);
    }
  });

  it('matches exact 2,598,960 5-card poker combinatorial distribution across all 9 hand classes', () => {
    const deck = createOrderedDeck();
    const counts: Record<HoldemHandCategory, number> = {
      [HoldemHandCategory.STRAIGHT_FLUSH]: 0,
      [HoldemHandCategory.FOUR_OF_A_KIND]: 0,
      [HoldemHandCategory.FULL_HOUSE]: 0,
      [HoldemHandCategory.FLUSH]: 0,
      [HoldemHandCategory.STRAIGHT]: 0,
      [HoldemHandCategory.THREE_OF_A_KIND]: 0,
      [HoldemHandCategory.TWO_PAIR]: 0,
      [HoldemHandCategory.ONE_PAIR]: 0,
      [HoldemHandCategory.HIGH_CARD]: 0,
    };

    const uniqueScores = new Set<number>();
    let total = 0;
    const hand: ProtoCard[] = [deck[0], deck[1], deck[2], deck[3], deck[4]];

    for (let a = 0; a < 48; a++) {
      hand[0] = deck[a];
      for (let b = a + 1; b < 49; b++) {
        hand[1] = deck[b];
        for (let c1 = b + 1; c1 < 50; c1++) {
          hand[2] = deck[c1];
          for (let d = c1 + 1; d < 51; d++) {
            hand[3] = deck[d];
            for (let e = d + 1; e < 52; e++) {
              hand[4] = deck[e];
              const ev = evaluateHoldem7Cards(hand);
              counts[ev.category] += 1;
              uniqueScores.add(ev.score);
              total += 1;
            }
          }
        }
      }
    }

    expect(total).toBe(2_598_960);
    expect(uniqueScores.size).toBe(7462);
    expect(counts[HoldemHandCategory.STRAIGHT_FLUSH]).toBe(40);
    expect(counts[HoldemHandCategory.FOUR_OF_A_KIND]).toBe(624);
    expect(counts[HoldemHandCategory.FULL_HOUSE]).toBe(3744);
    expect(counts[HoldemHandCategory.FLUSH]).toBe(5108);
    expect(counts[HoldemHandCategory.STRAIGHT]).toBe(10200);
    expect(counts[HoldemHandCategory.THREE_OF_A_KIND]).toBe(54912);
    expect(counts[HoldemHandCategory.TWO_PAIR]).toBe(123552);
    expect(counts[HoldemHandCategory.ONE_PAIR]).toBe(1_098_240);
    expect(counts[HoldemHandCategory.HIGH_CARD]).toBe(1_302_540);
    // Exhaustive (deterministic) enumeration: generous timeout so CPU contention under
    // parallel workers can never flake it.
  }, 60_000);
});
