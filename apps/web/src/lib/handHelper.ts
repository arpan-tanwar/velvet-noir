/** Reads my own made hand with the same evaluators the house uses. */
import {
  evaluateHoldem7Cards,
  evaluateTeenPattiVariantHand,
} from '@velvet-noir/game-engines/web';
import type {
  CardView,
  CardSuitName,
  GameKind,
  TeenPattiVariantId,
} from '@velvet-noir/shared-events';
import { CardRank, CardSuit, ProtoCard, TeenPattiVariant } from '@velvet-noir/shared-protocol';

const SUIT: Record<CardSuitName, CardSuit> = {
  spades: CardSuit.SPADES,
  hearts: CardSuit.HEARTS,
  diamonds: CardSuit.DIAMONDS,
  clubs: CardSuit.CLUBS,
};

const VARIANT: Record<TeenPattiVariantId, TeenPattiVariant> = {
  CLASSIC: TeenPattiVariant.CLASSIC,
  MUFLIS: TeenPattiVariant.MUFLIS,
  AK47: TeenPattiVariant.AK47,
  '999': TeenPattiVariant.NINE_NINE_NINE,
  HUKAM: TeenPattiVariant.HUKAM,
};

export const toProtoCard = (card: CardView): ProtoCard => ({
  suit: SUIT[card.suit],
  rank: card.rank as number as CardRank,
  faceUp: card.faceUp,
});

const RANK_WORD: Record<number, string> = { 11: 'Jacks', 12: 'Queens', 13: 'Kings', 14: 'Aces' };

export interface HandReadingInput {
  game: GameKind;
  holeCards: readonly CardView[];
  communityCards?: readonly CardView[];
  variant?: TeenPattiVariantId;
  hukamWildCard?: CardView | null;
}

/**
 * The made hand in words, or null when there is nothing honest to say (face-down
 * cards, or a game that shows its own totals). Never guesses at hidden cards.
 */
export function describeHand({
  game,
  holeCards,
  communityCards = [],
  variant = 'CLASSIC',
  hukamWildCard,
}: HandReadingInput): string | null {
  if (holeCards.length === 0 || holeCards.some((c) => !c.faceUp)) return null;
  const hole = holeCards.map(toProtoCard);

  if (game === 'teen-patti') {
    if (hole.length !== 3) return null;
    if (variant === 'HUKAM' && !hukamWildCard) {
      const label = evaluateTeenPattiVariantHand(hole, { variant: VARIANT[variant] }).categoryLabel;
      return `${label} (before Hukam wilds)`;
    }
    return evaluateTeenPattiVariantHand(hole, {
      variant: VARIANT[variant],
      hukamRank: hukamWildCard ? (hukamWildCard.rank as number as CardRank) : undefined,
    }).categoryLabel;
  }

  if (game === 'poker') {
    if (hole.length !== 2) return null;
    const board = communityCards.filter((c) => c.faceUp).map(toProtoCard);
    if (board.length >= 3) return evaluateHoldem7Cards([...hole, ...board]).categoryLabel;
    const [a, b] = hole;
    if (a.rank === b.rank) {
      return `Pocket ${RANK_WORD[a.rank] ?? `${a.rank}s`}`;
    }
    const high = Math.max(a.rank, b.rank);
    const name = ({ 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' } as Record<number, string>)[high];
    return `${name ?? high} high`;
  }
  return null;
}
