import { CardRank, CardSuit, ProtoCard, TeenPattiVariant } from '@velvet-noir/shared-protocol';

export enum TeenPattiHandCategory {
  HIGH_CARD = 1,
  PAIR = 2,
  COLOR = 3,
  SEQUENCE = 4,
  PURE_SEQUENCE = 5,
  TRAIL = 6,
}

export interface EvaluatedTeenPattiHand {
  category: TeenPattiHandCategory;
  categoryLabel: string;
  /** Comparable integer score: higher strictly beats lower; equal means exact tie. */
  score: number;
  sortedRanksDesc: [number, number, number];
}

const CATEGORY_LABELS: Record<TeenPattiHandCategory, string> = {
  [TeenPattiHandCategory.TRAIL]: 'Trail (Three of a Kind)',
  [TeenPattiHandCategory.PURE_SEQUENCE]: 'Pure Sequence (Straight Flush)',
  [TeenPattiHandCategory.SEQUENCE]: 'Sequence (Straight)',
  [TeenPattiHandCategory.COLOR]: 'Color (Flush)',
  [TeenPattiHandCategory.PAIR]: 'Pair',
  [TeenPattiHandCategory.HIGH_CARD]: 'High Card',
};

function packScore(
  category: TeenPattiHandCategory,
  t1: number,
  t2 = 0,
  t3 = 0
): number {
  return (category << 12) | (t1 << 8) | (t2 << 4) | t3;
}

/**
 * Evaluates a Classic 3-card Teen Patti hand in O(1) time.
 *
 * Classic Teen Patti rules:
 *  1. Trail (Three of a Kind): A-A-A highest down to 2-2-2.
 *  2. Pure Sequence (Straight Flush): A-K-Q (15) > A-2-3 (14) > K-Q-J (13) > ... > 4-3-2 (4).
 *  3. Sequence (Straight): same ranking order, non-flush.
 *  4. Color (Flush): compared lexicographically by sorted ranks.
 *  5. Pair: compared by (pairRank, kickerRank).
 *  6. High Card: compared lexicographically by sorted ranks.
 * Suits never break ties.
 */
export function evaluateTeenPattiHand(
  cards: readonly ProtoCard[]
): EvaluatedTeenPattiHand {
  if (cards.length !== 3) {
    throw new Error(`Teen Patti requires exactly 3 cards, received ${cards.length}`);
  }

  for (const c of cards) {
    if (c.rank < CardRank.RANK_2 || c.rank > CardRank.RANK_A) {
      throw new Error(`Invalid card rank for evaluation: ${c.rank}`);
    }
  }

  const ranks = [cards[0].rank, cards[1].rank, cards[2].rank].sort((a, b) => b - a) as [
    number,
    number,
    number,
  ];
  const [r1, r2, r3] = ranks;

  const isFlush =
    cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;

  // 1. Trail / Trio
  if (r1 === r2 && r2 === r3) {
    return {
      category: TeenPattiHandCategory.TRAIL,
      categoryLabel: CATEGORY_LABELS[TeenPattiHandCategory.TRAIL],
      score: packScore(TeenPattiHandCategory.TRAIL, r1, r2, r3),
      sortedRanksDesc: ranks,
    };
  }

  // Sequence detection:
  // Standard contiguous descending: r1 === r2 + 1 && r2 === r3 + 1
  // Special Classic Teen Patti A-2-3 sequence: [14, 3, 2] ranks second highest (14), right below A-K-Q (15)
  let sequenceStrength = 0;
  if (r1 === CardRank.RANK_A && r2 === CardRank.RANK_K && r3 === CardRank.RANK_Q) {
    sequenceStrength = 15;
  } else if (
    r1 === CardRank.RANK_A &&
    r2 === CardRank.RANK_3 &&
    r3 === CardRank.RANK_2
  ) {
    sequenceStrength = 14;
  } else if (r1 === r2 + 1 && r2 === r3 + 1) {
    sequenceStrength = r1; // 13 (K-Q-J) down to 4 (4-3-2)
  }

  if (sequenceStrength > 0) {
    const category = isFlush
      ? TeenPattiHandCategory.PURE_SEQUENCE
      : TeenPattiHandCategory.SEQUENCE;
    return {
      category,
      categoryLabel: CATEGORY_LABELS[category],
      score: packScore(category, sequenceStrength),
      sortedRanksDesc: ranks,
    };
  }

  if (isFlush) {
    return {
      category: TeenPattiHandCategory.COLOR,
      categoryLabel: CATEGORY_LABELS[TeenPattiHandCategory.COLOR],
      score: packScore(TeenPattiHandCategory.COLOR, r1, r2, r3),
      sortedRanksDesc: ranks,
    };
  }

  if (r1 === r2) {
    return {
      category: TeenPattiHandCategory.PAIR,
      categoryLabel: CATEGORY_LABELS[TeenPattiHandCategory.PAIR],
      score: packScore(TeenPattiHandCategory.PAIR, r1, r3),
      sortedRanksDesc: ranks,
    };
  }

  if (r2 === r3) {
    return {
      category: TeenPattiHandCategory.PAIR,
      categoryLabel: CATEGORY_LABELS[TeenPattiHandCategory.PAIR],
      score: packScore(TeenPattiHandCategory.PAIR, r2, r1),
      sortedRanksDesc: ranks,
    };
  }

  return {
    category: TeenPattiHandCategory.HIGH_CARD,
    categoryLabel: CATEGORY_LABELS[TeenPattiHandCategory.HIGH_CARD],
    score: packScore(TeenPattiHandCategory.HIGH_CARD, r1, r2, r3),
    sortedRanksDesc: ranks,
  };
}

export function compareTeenPattiHands(
  a: readonly ProtoCard[],
  b: readonly ProtoCard[],
  options?: EvaluateTeenPattiVariantOptions
): number {
  return evaluateTeenPattiVariantHand(a, options).score - evaluateTeenPattiVariantHand(b, options).score;
}

export interface EvaluateTeenPattiVariantOptions {
  variant?: TeenPattiVariant;
  hukamRank?: CardRank;
}

const ALL_RANKS: readonly CardRank[] = [
  CardRank.RANK_2,
  CardRank.RANK_3,
  CardRank.RANK_4,
  CardRank.RANK_5,
  CardRank.RANK_6,
  CardRank.RANK_7,
  CardRank.RANK_8,
  CardRank.RANK_9,
  CardRank.RANK_10,
  CardRank.RANK_J,
  CardRank.RANK_Q,
  CardRank.RANK_K,
  CardRank.RANK_A,
];

const ALL_SUITS: readonly CardSuit[] = [
  CardSuit.SPADES,
  CardSuit.HEARTS,
  CardSuit.DIAMONDS,
  CardSuit.CLUBS,
];

const AK47_WILD_RANKS = new Set<CardRank>([
  CardRank.RANK_A,
  CardRank.RANK_K,
  CardRank.RANK_4,
  CardRank.RANK_7,
]);

// Max classic score is (6 << 12) | (14 << 8) | (14 << 4) | 14 = 28398.
const MUFLIS_SCORE_CEILING = 30_000;

function evaluateWildTeenPatti(
  cards: readonly ProtoCard[],
  isWild: (c: ProtoCard) => boolean,
  variantLabel: string
): EvaluatedTeenPattiHand {
  const fixed: ProtoCard[] = [];
  let wildCount = 0;
  for (const c of cards) {
    if (isWild(c)) {
      wildCount += 1;
    } else {
      fixed.push(c);
    }
  }

  if (wildCount === 0) {
    const res = evaluateTeenPattiHand(cards);
    return { ...res, categoryLabel: `${variantLabel}: ${res.categoryLabel}` };
  }

  // 3 wilds -> unbeatable A-A-A Trail
  if (wildCount === 3) {
    const best = evaluateTeenPattiHand([
      { rank: CardRank.RANK_A, suit: CardSuit.SPADES, faceUp: true },
      { rank: CardRank.RANK_A, suit: CardSuit.HEARTS, faceUp: true },
      { rank: CardRank.RANK_A, suit: CardSuit.DIAMONDS, faceUp: true },
    ]);
    return { ...best, categoryLabel: `${variantLabel}: ${best.categoryLabel}` };
  }

  // 2 wilds + 1 fixed card -> Trail of fixed card's rank (Trail strictly beats all other categories)
  if (wildCount === 2) {
    const r = fixed[0].rank;
    const best = evaluateTeenPattiHand([
      fixed[0],
      { rank: r, suit: CardSuit.SPADES, faceUp: true },
      { rank: r, suit: CardSuit.HEARTS, faceUp: true },
    ]);
    return { ...best, categoryLabel: `${variantLabel}: ${best.categoryLabel}` };
  }

  // 1 wild + 2 fixed cards -> exhaustively test all 52 (rank, suit) substitutions
  let best: EvaluatedTeenPattiHand | null = null;
  for (const rank of ALL_RANKS) {
    for (const suit of ALL_SUITS) {
      const candidate = evaluateTeenPattiHand([
        fixed[0],
        fixed[1],
        { rank, suit, faceUp: true },
      ]);
      if (!best || candidate.score > best.score) {
        best = candidate;
      }
    }
  }
  const resolved = best!;
  return { ...resolved, categoryLabel: `${variantLabel}: ${resolved.categoryLabel}` };
}

function cardTo999Digit(rank: CardRank): number {
  if (rank === CardRank.RANK_A) return 1;
  if (rank >= CardRank.RANK_10) return 0; // 10, J, Q, K -> 0
  return rank; // 2..9
}

function evaluate999Hand(cards: readonly ProtoCard[]): EvaluatedTeenPattiHand {
  const digits = cards
    .map((c) => cardTo999Digit(c.rank))
    .sort((a, b) => b - a) as [number, number, number];
  const value = digits[0] * 100 + digits[1] * 10 + digits[2];
  return {
    category: value === 999 ? TeenPattiHandCategory.TRAIL : TeenPattiHandCategory.HIGH_CARD,
    categoryLabel: value === 999 ? '999 (Unbeatable)' : `999 (${value})`,
    score: value,
    sortedRanksDesc: digits,
  };
}

/**
 * Evaluates a 3-card Teen Patti hand under the specified variant:
 * - CLASSIC: Standard Teen Patti
 * - MUFLIS: Inverted lowball (lowest classic hand wins)
 * - AK47: A, K, 4, 7 are wild jokers
 * - NINE_NINE_NINE: Closest 3-digit value to 999 (A=1, 10/J/Q/K=0)
 * - HUKAM: All cards matching hukamRank are wild jokers
 */
export function evaluateTeenPattiVariantHand(
  cards: readonly ProtoCard[],
  options: EvaluateTeenPattiVariantOptions = {}
): EvaluatedTeenPattiHand {
  if (cards.length !== 3) {
    throw new Error(`Teen Patti requires exactly 3 cards, received ${cards.length}`);
  }
  for (const c of cards) {
    if (c.rank < CardRank.RANK_2 || c.rank > CardRank.RANK_A) {
      throw new Error(`Invalid card rank for evaluation: ${c.rank}`);
    }
  }

  const variant = options.variant ?? TeenPattiVariant.CLASSIC;
  switch (variant) {
    case TeenPattiVariant.MUFLIS: {
      const classic = evaluateTeenPattiHand(cards);
      return {
        ...classic,
        categoryLabel: `Muflis: ${classic.categoryLabel}`,
        score: MUFLIS_SCORE_CEILING - classic.score,
      };
    }
    case TeenPattiVariant.AK47:
      return evaluateWildTeenPatti(cards, (c) => AK47_WILD_RANKS.has(c.rank), 'AK47');
    case TeenPattiVariant.HUKAM: {
      const hukamRank = options.hukamRank;
      if (!hukamRank) {
        return evaluateTeenPattiHand(cards);
      }
      return evaluateWildTeenPatti(cards, (c) => c.rank === hukamRank, 'Hukam');
    }
    case TeenPattiVariant.NINE_NINE_NINE:
      return evaluate999Hand(cards);
    case TeenPattiVariant.CLASSIC:
    case TeenPattiVariant.TEEN_PATTI_VARIANT_UNSPECIFIED:
    default:
      return evaluateTeenPattiHand(cards);
  }
}

/** Wire-format Teen Patti variant ids (private-lobby setting). */
export const TEEN_PATTI_VARIANT_NAMES = ['CLASSIC', 'MUFLIS', 'AK47', '999', 'HUKAM'] as const;
export type TeenPattiVariantName = (typeof TEEN_PATTI_VARIANT_NAMES)[number];

const VARIANT_BY_NAME: Record<TeenPattiVariantName, TeenPattiVariant> = {
  CLASSIC: TeenPattiVariant.CLASSIC,
  MUFLIS: TeenPattiVariant.MUFLIS,
  AK47: TeenPattiVariant.AK47,
  '999': TeenPattiVariant.NINE_NINE_NINE,
  HUKAM: TeenPattiVariant.HUKAM,
};

/** Maps a wire variant id onto the protocol enum (CLASSIC for anything unknown). */
export function teenPattiVariantFromName(name: string | undefined | null): TeenPattiVariant {
  return name && Object.prototype.hasOwnProperty.call(VARIANT_BY_NAME, name)
    ? VARIANT_BY_NAME[name as TeenPattiVariantName]
    : TeenPattiVariant.CLASSIC;
}

/** Inverse of `teenPattiVariantFromName`. */
export function teenPattiVariantName(variant: TeenPattiVariant): TeenPattiVariantName {
  const hit = (Object.keys(VARIANT_BY_NAME) as TeenPattiVariantName[]).find((k) => VARIANT_BY_NAME[k] === variant);
  return hit ?? 'CLASSIC';
}
