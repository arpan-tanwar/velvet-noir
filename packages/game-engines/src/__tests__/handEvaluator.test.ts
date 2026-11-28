import { describe, expect, it } from 'vitest';
import { CardRank, CardSuit, ProtoCard } from '@velvet-noir/shared-protocol';
import { createOrderedDeck } from '../crypto/provablyFairShuffle';
import {
  TeenPattiHandCategory,
  compareTeenPattiHands,
  evaluateTeenPattiHand,
} from '../teen-patti/handEvaluator';

function c(rank: CardRank, suit: CardSuit): ProtoCard {
  return { rank, suit, faceUp: true };
}

describe('Classic Teen Patti Hand Evaluator', () => {
  it('ranks Trail > Pure Sequence (A-K-Q > A-2-3 > K-Q-J) > Sequence > Color > Pair > High Card', () => {
    const trail222 = [c(CardRank.RANK_2, CardSuit.SPADES), c(CardRank.RANK_2, CardSuit.HEARTS), c(CardRank.RANK_2, CardSuit.CLUBS)];
    const pureAKQ = [c(CardRank.RANK_A, CardSuit.SPADES), c(CardRank.RANK_K, CardSuit.SPADES), c(CardRank.RANK_Q, CardSuit.SPADES)];
    const pureA23 = [c(CardRank.RANK_A, CardSuit.HEARTS), c(CardRank.RANK_2, CardSuit.HEARTS), c(CardRank.RANK_3, CardSuit.HEARTS)];
    const pureKQJ = [c(CardRank.RANK_K, CardSuit.CLUBS), c(CardRank.RANK_Q, CardSuit.CLUBS), c(CardRank.RANK_J, CardSuit.CLUBS)];
    const seqA23 = [c(CardRank.RANK_A, CardSuit.SPADES), c(CardRank.RANK_2, CardSuit.HEARTS), c(CardRank.RANK_3, CardSuit.CLUBS)];
    const seq432 = [c(CardRank.RANK_4, CardSuit.SPADES), c(CardRank.RANK_3, CardSuit.HEARTS), c(CardRank.RANK_2, CardSuit.CLUBS)];
    const colorAKJ = [c(CardRank.RANK_A, CardSuit.DIAMONDS), c(CardRank.RANK_K, CardSuit.DIAMONDS), c(CardRank.RANK_J, CardSuit.DIAMONDS)];
    const pairAAK = [c(CardRank.RANK_A, CardSuit.SPADES), c(CardRank.RANK_A, CardSuit.HEARTS), c(CardRank.RANK_K, CardSuit.CLUBS)];
    const highAKJ = [c(CardRank.RANK_A, CardSuit.SPADES), c(CardRank.RANK_K, CardSuit.HEARTS), c(CardRank.RANK_J, CardSuit.CLUBS)];
    const nonWrapKA2 = [c(CardRank.RANK_K, CardSuit.SPADES), c(CardRank.RANK_A, CardSuit.HEARTS), c(CardRank.RANK_2, CardSuit.CLUBS)];

    expect(evaluateTeenPattiHand(trail222).category).toBe(TeenPattiHandCategory.TRAIL);
    expect(evaluateTeenPattiHand(pureAKQ).category).toBe(TeenPattiHandCategory.PURE_SEQUENCE);
    expect(evaluateTeenPattiHand(pureA23).category).toBe(TeenPattiHandCategory.PURE_SEQUENCE);
    expect(evaluateTeenPattiHand(nonWrapKA2).category).toBe(TeenPattiHandCategory.HIGH_CARD);

    const ladder = [
      trail222,
      pureAKQ,
      pureA23,
      pureKQJ,
      seqA23,
      seq432,
      colorAKJ,
      pairAAK,
      highAKJ,
      nonWrapKA2,
    ];

    for (let i = 0; i < ladder.length - 1; i++) {
      expect(compareTeenPattiHands(ladder[i], ladder[i + 1])).toBeGreaterThan(0);
    }

    // Suits never break ties in Teen Patti
    const tieA = [c(CardRank.RANK_A, CardSuit.SPADES), c(CardRank.RANK_2, CardSuit.SPADES), c(CardRank.RANK_3, CardSuit.SPADES)];
    const tieB = [c(CardRank.RANK_A, CardSuit.HEARTS), c(CardRank.RANK_2, CardSuit.HEARTS), c(CardRank.RANK_3, CardSuit.HEARTS)];
    expect(compareTeenPattiHands(tieA, tieB)).toBe(0);
  });

  it('matches exact Teen Patti combinatorial distribution across all 22,100 3-card hands', () => {
    const deck = createOrderedDeck();
    const counts: Record<TeenPattiHandCategory, number> = {
      [TeenPattiHandCategory.TRAIL]: 0,
      [TeenPattiHandCategory.PURE_SEQUENCE]: 0,
      [TeenPattiHandCategory.SEQUENCE]: 0,
      [TeenPattiHandCategory.COLOR]: 0,
      [TeenPattiHandCategory.PAIR]: 0,
      [TeenPattiHandCategory.HIGH_CARD]: 0,
    };

    let total = 0;
    for (let i = 0; i < 50; i++) {
      for (let j = i + 1; j < 51; j++) {
        for (let k = j + 1; k < 52; k++) {
          const ev = evaluateTeenPattiHand([deck[i], deck[j], deck[k]]);
          counts[ev.category] += 1;
          total += 1;
        }
      }
    }

    expect(total).toBe(22100);
    expect(counts[TeenPattiHandCategory.TRAIL]).toBe(52);
    expect(counts[TeenPattiHandCategory.PURE_SEQUENCE]).toBe(48);
    expect(counts[TeenPattiHandCategory.SEQUENCE]).toBe(720);
    expect(counts[TeenPattiHandCategory.COLOR]).toBe(1096);
    expect(counts[TeenPattiHandCategory.PAIR]).toBe(3744);
    expect(counts[TeenPattiHandCategory.HIGH_CARD]).toBe(16440);
  });
});
