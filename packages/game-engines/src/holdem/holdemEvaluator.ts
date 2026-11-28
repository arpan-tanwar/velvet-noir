import { CardRank, CardSuit, ProtoCard } from '@velvet-noir/shared-protocol';

export enum HoldemHandCategory {
  HIGH_CARD = 1,
  ONE_PAIR = 2,
  TWO_PAIR = 3,
  THREE_OF_A_KIND = 4,
  STRAIGHT = 5,
  FLUSH = 6,
  FULL_HOUSE = 7,
  FOUR_OF_A_KIND = 8,
  STRAIGHT_FLUSH = 9,
}

export interface EvaluatedHoldemHand {
  category: HoldemHandCategory;
  categoryLabel: string;
  /** Comparable integer score (< 2^24): strictly higher beats lower; equal means exact tie. */
  score: number;
  /** Best 5 cards from the evaluated 5..7 card set in descending significance. */
  bestFiveCards: ProtoCard[];
}

const RANK_MASK_SIZE = 1 << 13; // 8192
const POPCOUNT = new Uint8Array(RANK_MASK_SIZE);
const HIGH_BIT_RANK = new Uint8Array(RANK_MASK_SIZE);
const STRAIGHT_HIGH = new Uint8Array(RANK_MASK_SIZE);
const TOP5_PACKED = new Uint32Array(RANK_MASK_SIZE);

const RANK_NAMES: Record<number, string> = {
  [CardRank.RANK_2]: 'Twos',
  [CardRank.RANK_3]: 'Threes',
  [CardRank.RANK_4]: 'Fours',
  [CardRank.RANK_5]: 'Fives',
  [CardRank.RANK_6]: 'Sixes',
  [CardRank.RANK_7]: 'Sevens',
  [CardRank.RANK_8]: 'Eights',
  [CardRank.RANK_9]: 'Nines',
  [CardRank.RANK_10]: 'Tens',
  [CardRank.RANK_J]: 'Jacks',
  [CardRank.RANK_Q]: 'Queens',
  [CardRank.RANK_K]: 'Kings',
  [CardRank.RANK_A]: 'Aces',
};

const RANK_SINGULAR: Record<number, string> = {
  [CardRank.RANK_2]: '2',
  [CardRank.RANK_3]: '3',
  [CardRank.RANK_4]: '4',
  [CardRank.RANK_5]: '5',
  [CardRank.RANK_6]: '6',
  [CardRank.RANK_7]: '7',
  [CardRank.RANK_8]: '8',
  [CardRank.RANK_9]: '9',
  [CardRank.RANK_10]: '10',
  [CardRank.RANK_J]: 'J',
  [CardRank.RANK_Q]: 'Q',
  [CardRank.RANK_K]: 'K',
  [CardRank.RANK_A]: 'A',
};

// Precompute 13-bit bitboard lookup tables once at module load
(() => {
  const WHEEL_MASK = (1 << 12) | 0b1111; // A-5-4-3-2
  for (let mask = 1; mask < RANK_MASK_SIZE; mask++) {
    let count = 0;
    let highRank = 0;
    let top5 = 0;
    let shifts = 16;

    for (let bit = 12; bit >= 0; bit--) {
      if ((mask & (1 << bit)) !== 0) {
        count += 1;
        const rank = bit + 2;
        if (highRank === 0) highRank = rank;
        if (shifts >= 0) {
          top5 |= rank << shifts;
          shifts -= 4;
        }
      }
    }

    POPCOUNT[mask] = count;
    HIGH_BIT_RANK[mask] = highRank;
    TOP5_PACKED[mask] = top5;

    let straight = 0;
    for (let highBit = 12; highBit >= 4; highBit--) {
      const pattern = 0b11111 << (highBit - 4);
      if ((mask & pattern) === pattern) {
        straight = highBit + 2;
        break;
      }
    }
    if (straight === 0 && (mask & WHEEL_MASK) === WHEEL_MASK) {
      straight = 5;
    }
    STRAIGHT_HIGH[mask] = straight;
  }
})();

function packScore(
  category: HoldemHandCategory,
  t1 = 0,
  t2 = 0,
  t3 = 0,
  t4 = 0,
  t5 = 0
): number {
  return (category << 20) | (t1 << 16) | (t2 << 12) | (t3 << 8) | (t4 << 4) | t5;
}

function suitToIndex(suit: CardSuit): number {
  switch (suit) {
    case CardSuit.SPADES:
      return 0;
    case CardSuit.HEARTS:
      return 1;
    case CardSuit.DIAMONDS:
      return 2;
    case CardSuit.CLUBS:
      return 3;
    default:
      throw new Error(`Invalid card suit for evaluation: ${suit}`);
  }
}

function pickStraightRanks(highRank: number): number[] {
  if (highRank === 5) {
    return [5, 4, 3, 2, 14];
  }
  return [highRank, highRank - 1, highRank - 2, highRank - 3, highRank - 4];
}

function extractTopCardsByRanks(
  cards: readonly ProtoCard[],
  ranksInOrder: readonly number[],
  requiredSuit?: CardSuit
): ProtoCard[] {
  const used = new Uint8Array(cards.length);
  const picked: ProtoCard[] = [];

  for (const r of ranksInOrder) {
    for (let i = 0; i < cards.length; i++) {
      if (used[i]) continue;
      if (cards[i].rank === r && (requiredSuit === undefined || cards[i].suit === requiredSuit)) {
        used[i] = 1;
        picked.push(cards[i]);
        break;
      }
    }
  }
  return picked;
}

/**
 * Evaluates a 5-, 6-, or 7-card Texas Hold'em hand using 13-bit suit bitboards
 * and precomputed equivalence-class lookup tables.
 */
export function evaluateHoldem7Cards(cards: readonly ProtoCard[]): EvaluatedHoldemHand {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`Texas Hold'em evaluation requires 5..7 cards, received ${cards.length}`);
  }

  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  let s3 = 0;

  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    if (c.rank < CardRank.RANK_2 || c.rank > CardRank.RANK_A) {
      throw new Error(`Invalid card rank for evaluation: ${c.rank}`);
    }
    const bit = 1 << (c.rank - 2);
    const si = suitToIndex(c.suit);
    if (si === 0) s0 |= bit;
    else if (si === 1) s1 |= bit;
    else if (si === 2) s2 |= bit;
    else s3 |= bit;
  }

  const allMask = s0 | s1 | s2 | s3;
  const suitMasks = [s0, s1, s2, s3];
  const suitIds = [CardSuit.SPADES, CardSuit.HEARTS, CardSuit.DIAMONDS, CardSuit.CLUBS];

  // Check for Flush / Straight Flush (at most one suit can have >= 5 cards in <= 7 cards)
  let flushSuitIdx = -1;
  for (let i = 0; i < 4; i++) {
    if (POPCOUNT[suitMasks[i]] >= 5) {
      flushSuitIdx = i;
      break;
    }
  }

  if (flushSuitIdx !== -1) {
    const fm = suitMasks[flushSuitIdx];
    const sfHigh = STRAIGHT_HIGH[fm];
    if (sfHigh > 0) {
      const targetRanks = pickStraightRanks(sfHigh);
      const label =
        sfHigh === CardRank.RANK_A
          ? 'Royal Flush'
          : `Straight Flush (${RANK_SINGULAR[sfHigh]} High)`;
      return {
        category: HoldemHandCategory.STRAIGHT_FLUSH,
        categoryLabel: label,
        score: packScore(HoldemHandCategory.STRAIGHT_FLUSH, sfHigh),
        bestFiveCards: extractTopCardsByRanks(cards, targetRanks, suitIds[flushSuitIdx]),
      };
    }
  }

  // Bitwise rank multiplicity masks
  const c0 = s0 ^ s1;
  const c1 = s2 ^ s3;
  const four = s0 & s1 & s2 & s3;
  const atLeastTwo = (s0 & s1) | (s0 & s2) | (s0 & s3) | (s1 & s2) | (s1 & s3) | (s2 & s3);
  const three = ((s0 & s1) & c1) | ((s2 & s3) & c0);
  const two = atLeastTwo & ~three & ~four;
  const one = allMask & ~atLeastTwo;

  // 8. Four of a Kind
  if (four !== 0) {
    const quadRank = HIGH_BIT_RANK[four];
    const kicker = HIGH_BIT_RANK[allMask ^ (1 << (quadRank - 2))];
    return {
      category: HoldemHandCategory.FOUR_OF_A_KIND,
      categoryLabel: `Four of a Kind (${RANK_NAMES[quadRank]})`,
      score: packScore(HoldemHandCategory.FOUR_OF_A_KIND, quadRank, kicker),
      bestFiveCards: extractTopCardsByRanks(cards, [
        quadRank,
        quadRank,
        quadRank,
        quadRank,
        kicker,
      ]),
    };
  }

  // 7. Full House (supports double-trips where second trips supplies the pair)
  if (three !== 0) {
    const tripRank = HIGH_BIT_RANK[three];
    const pairPool = two | (three ^ (1 << (tripRank - 2)));
    if (pairPool !== 0) {
      const pairRank = HIGH_BIT_RANK[pairPool];
      return {
        category: HoldemHandCategory.FULL_HOUSE,
        categoryLabel: `Full House (${RANK_NAMES[tripRank]} full of ${RANK_NAMES[pairRank]})`,
        score: packScore(HoldemHandCategory.FULL_HOUSE, tripRank, pairRank),
        bestFiveCards: extractTopCardsByRanks(cards, [
          tripRank,
          tripRank,
          tripRank,
          pairRank,
          pairRank,
        ]),
      };
    }
  }

  // 6. Flush
  if (flushSuitIdx !== -1) {
    const fm = suitMasks[flushSuitIdx];
    const packed = TOP5_PACKED[fm];
    const r1 = (packed >> 16) & 0xf;
    const r2 = (packed >> 12) & 0xf;
    const r3 = (packed >> 8) & 0xf;
    const r4 = (packed >> 4) & 0xf;
    const r5 = packed & 0xf;
    return {
      category: HoldemHandCategory.FLUSH,
      categoryLabel: `Flush (${RANK_SINGULAR[r1]} High)`,
      score: (HoldemHandCategory.FLUSH << 20) | packed,
      bestFiveCards: extractTopCardsByRanks(cards, [r1, r2, r3, r4, r5], suitIds[flushSuitIdx]),
    };
  }

  // 5. Straight
  const stHigh = STRAIGHT_HIGH[allMask];
  if (stHigh > 0) {
    return {
      category: HoldemHandCategory.STRAIGHT,
      categoryLabel: `Straight (${RANK_SINGULAR[stHigh]} High)`,
      score: packScore(HoldemHandCategory.STRAIGHT, stHigh),
      bestFiveCards: extractTopCardsByRanks(cards, pickStraightRanks(stHigh)),
    };
  }

  // 4. Three of a Kind
  if (three !== 0) {
    const tripRank = HIGH_BIT_RANK[three];
    const k1 = HIGH_BIT_RANK[one];
    const k2 = HIGH_BIT_RANK[one ^ (1 << (k1 - 2))];
    return {
      category: HoldemHandCategory.THREE_OF_A_KIND,
      categoryLabel: `Three of a Kind (${RANK_NAMES[tripRank]})`,
      score: packScore(HoldemHandCategory.THREE_OF_A_KIND, tripRank, k1, k2),
      bestFiveCards: extractTopCardsByRanks(cards, [tripRank, tripRank, tripRank, k1, k2]),
    };
  }

  // 3. Two Pair (handles 3-pair 7-card hands by choosing highest remaining rank as kicker)
  if (POPCOUNT[two] >= 2) {
    const p1 = HIGH_BIT_RANK[two];
    const remTwo = two ^ (1 << (p1 - 2));
    const p2 = HIGH_BIT_RANK[remTwo];
    const kickerMask = allMask ^ (1 << (p1 - 2)) ^ (1 << (p2 - 2));
    const k = HIGH_BIT_RANK[kickerMask];
    return {
      category: HoldemHandCategory.TWO_PAIR,
      categoryLabel: `Two Pair (${RANK_NAMES[p1]} & ${RANK_NAMES[p2]})`,
      score: packScore(HoldemHandCategory.TWO_PAIR, p1, p2, k),
      bestFiveCards: extractTopCardsByRanks(cards, [p1, p1, p2, p2, k]),
    };
  }

  // 2. One Pair
  if (two !== 0) {
    const p = HIGH_BIT_RANK[two];
    const k1 = HIGH_BIT_RANK[one];
    const one2 = one ^ (1 << (k1 - 2));
    const k2 = HIGH_BIT_RANK[one2];
    const k3 = HIGH_BIT_RANK[one2 ^ (1 << (k2 - 2))];
    return {
      category: HoldemHandCategory.ONE_PAIR,
      categoryLabel: `Pair of ${RANK_NAMES[p]}`,
      score: packScore(HoldemHandCategory.ONE_PAIR, p, k1, k2, k3),
      bestFiveCards: extractTopCardsByRanks(cards, [p, p, k1, k2, k3]),
    };
  }

  // 1. High Card
  const packed = TOP5_PACKED[allMask];
  const r1 = (packed >> 16) & 0xf;
  const r2 = (packed >> 12) & 0xf;
  const r3 = (packed >> 8) & 0xf;
  const r4 = (packed >> 4) & 0xf;
  const r5 = packed & 0xf;
  return {
    category: HoldemHandCategory.HIGH_CARD,
    categoryLabel: `High Card (${RANK_SINGULAR[r1]})`,
    score: (HoldemHandCategory.HIGH_CARD << 20) | packed,
    bestFiveCards: extractTopCardsByRanks(cards, [r1, r2, r3, r4, r5]),
  };
}

export function compareHoldemHands(
  a: readonly ProtoCard[],
  b: readonly ProtoCard[]
): number {
  return evaluateHoldem7Cards(a).score - evaluateHoldem7Cards(b).score;
}
