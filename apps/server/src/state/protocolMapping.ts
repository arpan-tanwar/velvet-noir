import {
  CardRank,
  CardSuit,
  RejectionCode as ProtoRejection,
  SeatStatus,
  TableActionType,
  TeenPattiState,
  type ProtoCard,
} from '@velvet-noir/shared-protocol';
import type {
  CardRankValue,
  CardSuitName,
  CardView,
  RejectionCode,
  SeatStatusView,
  SidePot,
  TableActionKind,
  TablePhase,
} from '@velvet-noir/shared-events';

/**
 * Placeholder emitted for every hidden card. `faceUp: false` is the authoritative
 * "masked" flag; the suit/rank are a fixed constant so no information leaks.
 */
export const MASKED_CARD_VIEW: Readonly<CardView> = Object.freeze({
  suit: 'spades',
  rank: 2,
  faceUp: false,
});

const SUIT_NAMES: Record<number, CardSuitName> = {
  [CardSuit.SPADES]: 'spades',
  [CardSuit.HEARTS]: 'hearts',
  [CardSuit.DIAMONDS]: 'diamonds',
  [CardSuit.CLUBS]: 'clubs',
};

const SUIT_ENUM: Record<CardSuitName, CardSuit> = {
  spades: CardSuit.SPADES,
  hearts: CardSuit.HEARTS,
  diamonds: CardSuit.DIAMONDS,
  clubs: CardSuit.CLUBS,
};

export function isMaskedProtoCard(card: ProtoCard): boolean {
  return card.rank === CardRank.RANK_UNSPECIFIED || card.suit === CardSuit.SUIT_UNSPECIFIED;
}

/** Converts a protocol card into a Socket.io CardView. Hidden cards become MASKED_CARD_VIEW. */
export function toCardView(card: ProtoCard, forceFaceUp?: boolean): CardView {
  if (isMaskedProtoCard(card)) return { ...MASKED_CARD_VIEW };
  const faceUp = forceFaceUp ?? card.faceUp;
  if (!faceUp) return { ...MASKED_CARD_VIEW };
  return {
    suit: SUIT_NAMES[card.suit],
    rank: card.rank as number as CardRankValue,
    faceUp: true,
  };
}

/** Full card disclosure (used for seed reveals / showdown hands, which are public by design). */
export function toRevealedCardView(card: ProtoCard): CardView {
  return {
    suit: SUIT_NAMES[card.suit] ?? 'spades',
    rank: card.rank as number as CardRankValue,
    faceUp: true,
  };
}

export function fromCardView(card: CardView): ProtoCard {
  return { suit: SUIT_ENUM[card.suit], rank: card.rank as number as CardRank, faceUp: card.faceUp };
}

export function mapTeenPattiState(state: TeenPattiState): TablePhase {
  switch (state) {
    case TeenPattiState.BOOT_COLLECTION:
      return 'BOOT_COLLECTION';
    case TeenPattiState.DEAL_3_CARDS:
      return 'DEAL_CARDS';
    case TeenPattiState.BETTING_LOOP:
      return 'BETTING_LOOP';
    case TeenPattiState.SIDESHOW_PENDING:
      return 'SIDESHOW_PENDING';
    case TeenPattiState.SHOWDOWN:
      return 'SHOWDOWN';
    case TeenPattiState.POT_SETTLEMENT:
      return 'POT_SETTLEMENT';
    default:
      return 'IDLE';
  }
}

export function mapSeatStatus(status: SeatStatus, disconnected: boolean): SeatStatusView {
  if (status === SeatStatus.SEAT_EMPTY) return 'EMPTY';
  if (disconnected && (status === SeatStatus.SEAT_ACTIVE || status === SeatStatus.SEAT_WAITING)) {
    return 'DISCONNECTED';
  }
  switch (status) {
    case SeatStatus.SEAT_WAITING:
      return 'WAITING';
    case SeatStatus.SEAT_ACTIVE:
      return 'ACTIVE';
    case SeatStatus.SEAT_FOLDED:
      return 'FOLDED';
    case SeatStatus.SEAT_ALL_IN:
      return 'ALL_IN';
    default:
      return 'EMPTY';
  }
}

export function mapRejection(code: ProtoRejection): RejectionCode {
  switch (code) {
    case ProtoRejection.UNAUTHENTICATED:
      return 'UNAUTHENTICATED';
    case ProtoRejection.ROOM_NOT_FOUND:
      return 'ROOM_NOT_FOUND';
    case ProtoRejection.TABLE_NOT_FOUND:
      return 'TABLE_NOT_FOUND';
    case ProtoRejection.SEAT_OCCUPIED:
      return 'SEAT_OCCUPIED';
    case ProtoRejection.ALREADY_SEATED:
      return 'ALREADY_SEATED';
    case ProtoRejection.NOT_SEATED:
      return 'NOT_SEATED';
    case ProtoRejection.NOT_YOUR_TURN:
      return 'NOT_YOUR_TURN';
    case ProtoRejection.INVALID_STATE:
      return 'INVALID_STATE';
    case ProtoRejection.INSUFFICIENT_CHIPS:
      return 'INSUFFICIENT_CHIPS';
    case ProtoRejection.STALE_HAND:
      return 'STALE_HAND';
    case ProtoRejection.RATE_LIMITED:
      return 'RATE_LIMITED';
    case ProtoRejection.INVALID_ACTION:
    case ProtoRejection.BLIND_LIMIT_REACHED:
    case ProtoRejection.SIDESHOW_NOT_ALLOWED:
    case ProtoRejection.SHOW_NOT_ALLOWED:
    case ProtoRejection.SPLIT_LIMIT_REACHED:
    case ProtoRejection.INSURANCE_NOT_AVAILABLE:
      return 'INVALID_ACTION';
    default:
      return 'INVALID_INPUT';
  }
}

export const TEEN_PATTI_ACTIONS: Partial<Record<TableActionKind, TableActionType>> = {
  PEEK: TableActionType.PEEK_CARDS,
  CALL_BLIND: TableActionType.CALL_BLIND,
  RAISE_BLIND: TableActionType.RAISE_BLIND,
  CHAAL: TableActionType.CHAAL,
  RAISE_CHAAL: TableActionType.RAISE_CHAAL,
  REQUEST_SIDESHOW: TableActionType.REQUEST_SIDESHOW,
  SHOW: TableActionType.SHOW,
  FOLD: TableActionType.PACK_FOLD,
};

export const HOLDEM_ACTIONS: Partial<Record<TableActionKind, TableActionType>> = {
  PEEK: TableActionType.PEEK_CARDS,
  CHECK: TableActionType.CHECK,
  CALL: TableActionType.CALL,
  BET: TableActionType.BET,
  RAISE: TableActionType.RAISE,
  ALL_IN: TableActionType.ALL_IN,
  FOLD: TableActionType.PACK_FOLD,
};

export const BLACKJACK_ACTIONS: Partial<Record<TableActionKind, TableActionType>> = {
  BJ_HIT: TableActionType.BJ_HIT,
  BJ_STAND: TableActionType.BJ_STAND,
  BJ_DOUBLE: TableActionType.BJ_DOUBLE_DOWN,
  BJ_SPLIT: TableActionType.BJ_SPLIT,
  BJ_INSURANCE: TableActionType.BJ_INSURANCE,
  BJ_DECLINE_INSURANCE: TableActionType.BJ_DECLINE_INSURANCE,
  BJ_SURRENDER: TableActionType.BJ_SURRENDER,
};

/**
 * Display-only side-pot breakdown from per-seat committed totals.
 * `eligible` should return true for seats still contesting the pot (active / all-in).
 */
export function computeSidePots(
  seats: ReadonlyArray<{ seatIndex: number; totalBet: number; eligible: boolean }>
): SidePot[] {
  const levels = [...new Set(seats.filter((s) => s.totalBet > 0).map((s) => s.totalBet))].sort(
    (a, b) => a - b
  );
  const pots: SidePot[] = [];
  let prev = 0;
  for (const level of levels) {
    const contributors = seats.filter((s) => s.totalBet >= level);
    const amount = (level - prev) * contributors.length;
    const eligibleSeatIndices = contributors.filter((s) => s.eligible).map((s) => s.seatIndex);
    prev = level;
    if (amount <= 0) continue;
    const last = pots[pots.length - 1];
    if (
      eligibleSeatIndices.length === 0 ||
      (last &&
        last.eligibleSeatIndices.length === eligibleSeatIndices.length &&
        last.eligibleSeatIndices.every((v, i) => v === eligibleSeatIndices[i]))
    ) {
      if (last) {
        last.amount += amount;
        continue;
      }
    }
    pots.push({ potIndex: pots.length, amount, eligibleSeatIndices });
  }
  return pots;
}
