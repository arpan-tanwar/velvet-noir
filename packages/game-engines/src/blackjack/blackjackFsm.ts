import {
  BlackjackHandSnapshot,
  BlackjackSeatSnapshot,
  CardRank,
  CardSuit,
  EvtBlackjackSnapshot,
  ProtoCard,
  RejectionCode,
  TableActionType,
} from '@velvet-noir/shared-protocol';
import {
  SeatClientSeedInput,
  generateServerSeed,
  provablyFairShuffleShoe,
  sanitizeClientSeed,
} from '../crypto/provablyFairShuffle';

export interface BlackjackTableConfig {
  tableId: string;
  maxSeats: number;
  numDecks: number;
  minBet: number;
  maxBet: number;
  minBuyIn: number;
  maxBuyIn: number;
  maxHandsPerSeat: number;
  reshuffleThresholdCards: number;
  /** Dealer stands on soft 17 (S17) when true. */
  dealerStandsOnSoft17: boolean;
}

export const DEFAULT_BLACKJACK_CONFIG: BlackjackTableConfig = {
  tableId: 'blackjack-1',
  maxSeats: 5,
  numDecks: 6,
  minBet: 20,
  maxBet: 2000,
  minBuyIn: 200,
  maxBuyIn: 50000,
  maxHandsPerSeat: 3,
  reshuffleThresholdCards: 52,
  dealerStandsOnSoft17: true,
};

export type BlackjackPhase =
  | 'BETTING'
  | 'INSURANCE'
  | 'PLAYER_TURN'
  | 'DEALER_TURN'
  | 'SETTLEMENT';

export interface BlackjackHandState {
  handIndex: number;
  cards: ProtoCard[];
  bet: number;
  isDoubled: boolean;
  isStood: boolean;
  isFromSplit: boolean;
  payout: number;
  /** True for hands created by splitting a pair of Aces: one card each, auto-stand, no re-split. */
  isSplitAces?: boolean;
  /** True once the player has surrendered this hand (half the bet refunded, hand resolved). */
  isSurrendered?: boolean;
}

export interface BlackjackSeatState {
  seatIndex: number;
  playerId: string;
  displayName: string;
  chips: number;
  clientSeed: string;
  pendingBet: number;
  insuranceBet: number;
  insuranceDecided: boolean;
  activeHandIndex: number;
  hands: BlackjackHandState[];
}

export interface BlackjackTableState {
  config: BlackjackTableConfig;
  phase: BlackjackPhase;
  handId: string;
  nonce: number;
  shoe: ProtoCard[];
  shoeCursor: number;
  serverSeedHex: string;
  serverSeedHash: string;
  nextShoeSeedHex?: string;
  nextShoeSeedHash?: string;
  dealerCards: ProtoCard[];
  dealerHoleRevealed: boolean;
  activeSeatIndex: number;
  insuranceOffered: boolean;
  seats: BlackjackSeatState[];
  houseNetChips: number;
  updatedAtMs: number;
}

export type BlackjackResult<T = void> =
  | { ok: true; state: BlackjackTableState; value: T }
  | { ok: false; code: RejectionCode; message: string };

export interface EvaluatedBlackjackHand {
  bestTotal: number;
  isSoft: boolean;
  isBlackjack: boolean;
  isBusted: boolean;
}

const MASKED_CARD: ProtoCard = {
  rank: CardRank.RANK_UNSPECIFIED,
  suit: CardSuit.SUIT_UNSPECIFIED,
  faceUp: false,
};

export function blackjackCardBaseValue(rank: CardRank): number {
  if (rank >= CardRank.RANK_10 && rank <= CardRank.RANK_K) return 10;
  if (rank === CardRank.RANK_A) return 11;
  if (rank >= CardRank.RANK_2 && rank <= CardRank.RANK_9) return rank;
  return 0;
}

export function evaluateBlackjackHand(
  cards: readonly ProtoCard[],
  isFromSplit = false
): EvaluatedBlackjackHand {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === CardRank.RANK_A) {
      total += 11;
      aces += 1;
    } else {
      total += blackjackCardBaseValue(c.rank);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  const isSoft = aces > 0 && total <= 21;
  const isBusted = total > 21;
  const isBlackjack = !isFromSplit && cards.length === 2 && total === 21;
  return { bestTotal: total, isSoft, isBlackjack, isBusted };
}

function createEmptySeat(seatIndex: number): BlackjackSeatState {
  return {
    seatIndex,
    playerId: '',
    displayName: '',
    chips: 0,
    clientSeed: '',
    pendingBet: 0,
    insuranceBet: 0,
    insuranceDecided: false,
    activeHandIndex: 0,
    hands: [],
  };
}

function cloneBj(s: BlackjackTableState): BlackjackTableState {
  return structuredClone(s);
}

export function createInitialBlackjackTable(
  partialConfig: Partial<BlackjackTableConfig> = {},
  nowMs = Date.now()
): BlackjackTableState {
  const config: BlackjackTableConfig = {
    ...DEFAULT_BLACKJACK_CONFIG,
    ...partialConfig,
  };
  const seats: BlackjackSeatState[] = [];
  for (let i = 0; i < config.maxSeats; i++) {
    seats.push(createEmptySeat(i));
  }
  const seed = generateServerSeed();
  const nextSeed = generateServerSeed();
  const shuffle = provablyFairShuffleShoe(seed.serverSeedHex, [], 0, config.numDecks);

  return {
    config,
    phase: 'BETTING',
    handId: '',
    nonce: 0,
    shoe: shuffle.deck,
    shoeCursor: 0,
    serverSeedHex: seed.serverSeedHex,
    serverSeedHash: seed.serverSeedHash,
    nextShoeSeedHex: nextSeed.serverSeedHex,
    nextShoeSeedHash: nextSeed.serverSeedHash,
    dealerCards: [],
    dealerHoleRevealed: false,
    activeSeatIndex: -1,
    insuranceOffered: false,
    seats,
    houseNetChips: 0,
    updatedAtMs: nowMs,
  };
}

export function sitAtBlackjackSeat(
  current: BlackjackTableState,
  seatIndex: number,
  playerId: string,
  displayName: string,
  buyInChips: number,
  clientSeed = '',
  nowMs = Date.now()
): BlackjackResult {
  if (seatIndex < 0 || seatIndex >= current.config.maxSeats) {
    return { ok: false, code: RejectionCode.SEAT_OUT_OF_RANGE, message: 'Seat out of range' };
  }
  if (current.seats.some((s) => s.playerId === playerId)) {
    return { ok: false, code: RejectionCode.ALREADY_SEATED, message: 'Player already seated' };
  }
  if (current.seats[seatIndex].playerId !== '') {
    return { ok: false, code: RejectionCode.SEAT_OCCUPIED, message: 'Seat occupied' };
  }
  if (
    !Number.isInteger(buyInChips) ||
    buyInChips < current.config.minBuyIn ||
    buyInChips > current.config.maxBuyIn
  ) {
    return { ok: false, code: RejectionCode.INVALID_INPUT, message: 'Invalid buy-in amount' };
  }

  const next = cloneBj(current);
  next.seats[seatIndex] = {
    ...createEmptySeat(seatIndex),
    playerId,
    displayName,
    chips: buyInChips,
    clientSeed: sanitizeClientSeed(clientSeed, `bj-seat-${seatIndex}`),
  };
  next.updatedAtMs = nowMs;
  return { ok: true, state: next, value: undefined };
}

export function leaveBlackjackSeat(
  current: BlackjackTableState,
  playerId: string,
  nowMs = Date.now()
): BlackjackResult<number> {
  const seat = current.seats.find((s) => s.playerId === playerId);
  if (!seat) {
    return { ok: false, code: RejectionCode.NOT_SEATED, message: 'Not seated' };
  }
  if (
    current.phase !== 'BETTING' &&
    current.phase !== 'SETTLEMENT' &&
    seat.hands.length > 0
  ) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: 'Cannot leave mid-hand with active cards',
    };
  }
  const next = cloneBj(current);
  const cashOut = next.seats[seat.seatIndex].chips + next.seats[seat.seatIndex].pendingBet;
  next.seats[seat.seatIndex] = createEmptySeat(seat.seatIndex);
  next.updatedAtMs = nowMs;
  return { ok: true, state: next, value: cashOut };
}

function drawShoeCard(state: BlackjackTableState, faceUp = true): ProtoCard {
  if (state.shoeCursor >= state.shoe.length) {
    const seed = generateServerSeed();
    const clientSeeds: SeatClientSeedInput[] = state.seats
      .filter((s) => s.playerId !== '')
      .map((s) => ({
        seatIndex: s.seatIndex,
        playerId: s.playerId,
        clientSeed: s.clientSeed,
      }));
    const shuffle = provablyFairShuffleShoe(
      seed.serverSeedHex,
      clientSeeds,
      state.nonce + 1,
      state.config.numDecks
    );
    state.shoe = shuffle.deck;
    state.shoeCursor = 0;
    state.serverSeedHex = seed.serverSeedHex;
    state.serverSeedHash = seed.serverSeedHash;
  }
  const card = state.shoe[state.shoeCursor];
  state.shoeCursor += 1;
  return { ...card, faceUp };
}

export function placeBlackjackBet(
  current: BlackjackTableState,
  playerId: string,
  amount: number,
  nowMs = Date.now()
): BlackjackResult {
  if (current.phase !== 'BETTING' && current.phase !== 'SETTLEMENT') {
    return { ok: false, code: RejectionCode.INVALID_STATE, message: 'Betting is closed' };
  }
  const seat = current.seats.find((s) => s.playerId === playerId);
  if (!seat) {
    return { ok: false, code: RejectionCode.NOT_SEATED, message: 'Player not seated' };
  }
  if (
    !Number.isInteger(amount) ||
    amount < current.config.minBet ||
    amount > current.config.maxBet
  ) {
    return { ok: false, code: RejectionCode.INVALID_INPUT, message: 'Bet out of table limits' };
  }
  if (seat.chips + seat.pendingBet < amount) {
    return { ok: false, code: RejectionCode.INSUFFICIENT_CHIPS, message: 'Insufficient chips' };
  }

  const next = cloneBj(current);
  if (next.phase === 'SETTLEMENT') {
    next.phase = 'BETTING';
    next.dealerCards = [];
    next.dealerHoleRevealed = false;
    for (const s of next.seats) {
      s.hands = [];
      s.insuranceBet = 0;
      s.insuranceDecided = false;
      s.activeHandIndex = 0;
    }
  }
  const target = next.seats[seat.seatIndex];
  target.chips += target.pendingBet;
  target.chips -= amount;
  target.pendingBet = amount;
  next.updatedAtMs = nowMs;
  return { ok: true, state: next, value: undefined };
}

export function dealBlackjackRound(
  current: BlackjackTableState,
  nowMs = Date.now()
): BlackjackResult {
  if (current.phase !== 'BETTING' && current.phase !== 'SETTLEMENT') {
    return { ok: false, code: RejectionCode.INVALID_STATE, message: 'Cannot deal in current phase' };
  }
  const next = cloneBj(current);
  const bettors = next.seats.filter((s) => s.playerId !== '' && s.pendingBet > 0);
  if (bettors.length === 0) {
    return { ok: false, code: RejectionCode.INVALID_STATE, message: 'No bets placed' };
  }

  next.nonce += 1;
  next.handId = `${next.config.tableId}-bj-${next.nonce}`;

  // Reshuffle shoe if below penetration threshold using pre-committed seed
  if (next.shoe.length - next.shoeCursor < next.config.reshuffleThresholdCards) {
    const seed =
      next.nextShoeSeedHex && next.nextShoeSeedHash
        ? { serverSeedHex: next.nextShoeSeedHex, serverSeedHash: next.nextShoeSeedHash }
        : generateServerSeed();
    const upcoming = generateServerSeed();
    next.nextShoeSeedHex = upcoming.serverSeedHex;
    next.nextShoeSeedHash = upcoming.serverSeedHash;
    const clientSeeds: SeatClientSeedInput[] = bettors.map((s) => ({
      seatIndex: s.seatIndex,
      playerId: s.playerId,
      clientSeed: s.clientSeed,
    }));
    const shuffle = provablyFairShuffleShoe(
      seed.serverSeedHex,
      clientSeeds,
      next.nonce,
      next.config.numDecks
    );
    next.shoe = shuffle.deck;
    next.shoeCursor = 0;
    next.serverSeedHex = seed.serverSeedHex;
    next.serverSeedHash = seed.serverSeedHash;
  }

  next.dealerCards = [];
  next.dealerHoleRevealed = false;
  next.insuranceOffered = false;

  for (const s of next.seats) {
    s.insuranceBet = 0;
    s.insuranceDecided = false;
    s.activeHandIndex = 0;
    if (s.playerId !== '' && s.pendingBet > 0) {
      s.hands = [
        {
          handIndex: 0,
          cards: [],
          bet: s.pendingBet,
          isDoubled: false,
          isStood: false,
          isFromSplit: false,
          payout: 0,
        },
      ];
      s.pendingBet = 0;
    } else {
      s.hands = [];
    }
  }

  // Deal 2 cards to each bettor and dealer (upcard faceUp, hole card faceDown)
  for (let round = 0; round < 2; round++) {
    for (const s of bettors) {
      s.hands[0].cards.push(drawShoeCard(next, true));
    }
    next.dealerCards.push(drawShoeCard(next, round === 0));
  }

  const dealerUpcard = next.dealerCards[0];
  if (dealerUpcard.rank === CardRank.RANK_A) {
    next.phase = 'INSURANCE';
    next.insuranceOffered = true;
    next.activeSeatIndex = bettors[0].seatIndex;
    next.updatedAtMs = nowMs;
    return { ok: true, state: next, value: undefined };
  }

  // Check if dealer has natural blackjack with 10-value upcard
  const dealerEval = evaluateBlackjackHand(next.dealerCards);
  if (dealerEval.isBlackjack) {
    return settleBlackjackRound(next, nowMs);
  }

  return advanceToFirstActionableHand(next, nowMs);
}

function advanceToFirstActionableHand(
  next: BlackjackTableState,
  nowMs: number
): BlackjackResult {
  for (const s of next.seats) {
    if (s.hands.length === 0) continue;
    for (let h = 0; h < s.hands.length; h++) {
      const ev = evaluateBlackjackHand(s.hands[h].cards, s.hands[h].isFromSplit);
      if (!ev.isBlackjack && !ev.isBusted && !s.hands[h].isStood && !s.hands[h].isDoubled) {
        next.phase = 'PLAYER_TURN';
        next.activeSeatIndex = s.seatIndex;
        s.activeHandIndex = h;
        next.updatedAtMs = nowMs;
        return { ok: true, state: next, value: undefined };
      }
    }
  }
  return runDealerAndSettle(next, nowMs);
}

function advanceTurnOrSettle(next: BlackjackTableState, nowMs: number): BlackjackResult {
  const currentSeat = next.seats[next.activeSeatIndex];
  if (currentSeat) {
    for (let h = currentSeat.activeHandIndex; h < currentSeat.hands.length; h++) {
      const hand = currentSeat.hands[h];
      const ev = evaluateBlackjackHand(hand.cards, hand.isFromSplit);
      if (!hand.isStood && !hand.isDoubled && !ev.isBusted && !ev.isBlackjack && ev.bestTotal < 21) {
        currentSeat.activeHandIndex = h;
        next.phase = 'PLAYER_TURN';
        next.updatedAtMs = nowMs;
        return { ok: true, state: next, value: undefined };
      }
    }
  }

  for (let sIdx = next.activeSeatIndex + 1; sIdx < next.seats.length; sIdx++) {
    const s = next.seats[sIdx];
    if (s.hands.length === 0) continue;
    for (let h = 0; h < s.hands.length; h++) {
      const hand = s.hands[h];
      const ev = evaluateBlackjackHand(hand.cards, hand.isFromSplit);
      if (!hand.isStood && !hand.isDoubled && !ev.isBusted && !ev.isBlackjack && ev.bestTotal < 21) {
        next.activeSeatIndex = sIdx;
        s.activeHandIndex = h;
        next.phase = 'PLAYER_TURN';
        next.updatedAtMs = nowMs;
        return { ok: true, state: next, value: undefined };
      }
    }
  }

  return runDealerAndSettle(next, nowMs);
}

function runDealerAndSettle(next: BlackjackTableState, nowMs: number): BlackjackResult {
  next.phase = 'DEALER_TURN';
  next.dealerHoleRevealed = true;
  next.dealerCards = next.dealerCards.map((c) => ({ ...c, faceUp: true }));

  const hasLiveHand = next.seats.some((s) =>
    s.hands.some((h) => {
      if (h.isSurrendered) return false;
      const ev = evaluateBlackjackHand(h.cards, h.isFromSplit);
      return !ev.isBusted && !ev.isBlackjack;
    })
  );

  if (hasLiveHand) {
    let dEval = evaluateBlackjackHand(next.dealerCards);
    while (
      dEval.bestTotal < 17 ||
      (!next.config.dealerStandsOnSoft17 && dEval.bestTotal === 17 && dEval.isSoft)
    ) {
      next.dealerCards.push(drawShoeCard(next, true));
      dEval = evaluateBlackjackHand(next.dealerCards);
    }
  }

  return settleBlackjackRound(next, nowMs);
}

function settleBlackjackRound(next: BlackjackTableState, nowMs: number): BlackjackResult {
  next.phase = 'SETTLEMENT';
  next.dealerHoleRevealed = true;
  next.dealerCards = next.dealerCards.map((c) => ({ ...c, faceUp: true }));
  next.activeSeatIndex = -1;

  const dEval = evaluateBlackjackHand(next.dealerCards);

  for (const s of next.seats) {
    if (s.hands.length === 0) continue;

    // Insurance resolution: pays 2:1 (3x total return including stake) if dealer has natural blackjack
    if (s.insuranceBet > 0) {
      if (dEval.isBlackjack) {
        const insReturn = s.insuranceBet * 3;
        s.chips += insReturn;
        next.houseNetChips += s.insuranceBet - insReturn;
      } else {
        next.houseNetChips += s.insuranceBet;
      }
    }

    for (const hand of s.hands) {
      // Surrendered hands were already refunded & accounted for at surrender time.
      if (hand.isSurrendered) continue;
      const pEval = evaluateBlackjackHand(hand.cards, hand.isFromSplit);
      let payout = 0;

      if (pEval.isBusted) {
        payout = 0;
      } else if (pEval.isBlackjack && !dEval.isBlackjack) {
        // 3:2 Blackjack payout: stake + 1.5 * stake
        // Odd stakes round in the player's favour.
        payout = hand.bet + Math.ceil((hand.bet * 3) / 2);
      } else if (dEval.isBlackjack && !pEval.isBlackjack) {
        payout = 0;
      } else if (pEval.isBlackjack && dEval.isBlackjack) {
        payout = hand.bet; // push
      } else if (dEval.isBusted) {
        payout = hand.bet * 2;
      } else if (pEval.bestTotal > dEval.bestTotal) {
        payout = hand.bet * 2;
      } else if (pEval.bestTotal === dEval.bestTotal) {
        payout = hand.bet; // push
      } else {
        payout = 0;
      }

      hand.payout = payout;
      s.chips += payout;
      next.houseNetChips += hand.bet - payout;
    }
  }

  next.updatedAtMs = nowMs;
  return { ok: true, state: next, value: undefined };
}

export function applyBlackjackAction(
  current: BlackjackTableState,
  playerId: string,
  action: TableActionType,
  amount = 0,
  nowMs = Date.now()
): BlackjackResult {
  if (action === TableActionType.BJ_PLACE_BET) {
    return placeBlackjackBet(current, playerId, amount, nowMs);
  }

  const seat = current.seats.find((s) => s.playerId === playerId);
  if (!seat) {
    return { ok: false, code: RejectionCode.NOT_SEATED, message: 'Player not seated' };
  }

  if (current.phase === 'INSURANCE') {
    if (
      action !== TableActionType.BJ_INSURANCE &&
      action !== TableActionType.BJ_DECLINE_INSURANCE
    ) {
      return {
        ok: false,
        code: RejectionCode.INVALID_ACTION,
        message: 'Must decide on insurance first',
      };
    }
    if (seat.hands.length === 0 || seat.insuranceDecided) {
      return {
        ok: false,
        code: RejectionCode.INSURANCE_NOT_AVAILABLE,
        message: 'Insurance not available for this seat',
      };
    }

    const next = cloneBj(current);
    const target = next.seats[seat.seatIndex];
    if (action === TableActionType.BJ_INSURANCE) {
      const insCost = Math.floor(target.hands[0].bet / 2);
      if (insCost <= 0 || target.chips < insCost) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: 'Insufficient chips for insurance',
        };
      }
      target.chips -= insCost;
      target.insuranceBet = insCost;
    }
    target.insuranceDecided = true;

    const allDecided = next.seats.every(
      (s) => s.hands.length === 0 || s.insuranceDecided
    );
    if (!allDecided) {
      const nextSeat = next.seats.find((s) => s.hands.length > 0 && !s.insuranceDecided);
      next.activeSeatIndex = nextSeat ? nextSeat.seatIndex : -1;
      next.updatedAtMs = nowMs;
      return { ok: true, state: next, value: undefined };
    }

    const dEval = evaluateBlackjackHand(next.dealerCards);
    if (dEval.isBlackjack) {
      return settleBlackjackRound(next, nowMs);
    }
    return advanceToFirstActionableHand(next, nowMs);
  }

  if (current.phase !== 'PLAYER_TURN') {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot perform action in phase ${current.phase}`,
    };
  }
  if (seat.seatIndex !== current.activeSeatIndex) {
    return { ok: false, code: RejectionCode.NOT_YOUR_TURN, message: 'Not your turn' };
  }

  const next = cloneBj(current);
  const activeSeat = next.seats[seat.seatIndex];
  const hand = activeSeat.hands[activeSeat.activeHandIndex];
  if (!hand) {
    return { ok: false, code: RejectionCode.INVALID_STATE, message: 'No active hand' };
  }

  if (hand.isStood || hand.isSurrendered) {
    return { ok: false, code: RejectionCode.INVALID_STATE, message: 'Active hand is already resolved' };
  }

  switch (action) {
    case TableActionType.BJ_SURRENDER: {
      if (
        activeSeat.hands.length !== 1 ||
        hand.isFromSplit ||
        hand.isDoubled ||
        hand.cards.length !== 2
      ) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Surrender only allowed on the initial 2-card hand before hit, double or split',
        };
      }
      const refund = Math.ceil(hand.bet / 2);
      hand.isSurrendered = true;
      hand.isStood = true;
      hand.payout = refund;
      activeSeat.chips += refund;
      next.houseNetChips += hand.bet - refund;
      return advanceTurnOrSettle(next, nowMs);
    }

    case TableActionType.BJ_HIT: {
      hand.cards.push(drawShoeCard(next, true));
      const ev = evaluateBlackjackHand(hand.cards, hand.isFromSplit);
      if (ev.isBusted || ev.bestTotal === 21) {
        hand.isStood = true;
      }
      return advanceTurnOrSettle(next, nowMs);
    }

    case TableActionType.BJ_STAND: {
      hand.isStood = true;
      return advanceTurnOrSettle(next, nowMs);
    }

    case TableActionType.BJ_DOUBLE_DOWN: {
      if (hand.cards.length !== 2) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Double Down only allowed on 2-card hand',
        };
      }
      if (activeSeat.chips < hand.bet) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: 'Insufficient chips to Double Down',
        };
      }
      activeSeat.chips -= hand.bet;
      hand.bet *= 2;
      hand.isDoubled = true;
      hand.isStood = true;
      hand.cards.push(drawShoeCard(next, true));
      return advanceTurnOrSettle(next, nowMs);
    }

    case TableActionType.BJ_SPLIT: {
      if (activeSeat.hands.length >= next.config.maxHandsPerSeat) {
        return {
          ok: false,
          code: RejectionCode.SPLIT_LIMIT_REACHED,
          message: `Cannot split beyond ${next.config.maxHandsPerSeat} hands`,
        };
      }
      if (
        hand.cards.length !== 2 ||
        blackjackCardBaseValue(hand.cards[0].rank) !==
          blackjackCardBaseValue(hand.cards[1].rank)
      ) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Split requires two cards of equal value',
        };
      }
      if (hand.isSplitAces) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Split Aces cannot be re-split',
        };
      }
      if (activeSeat.chips < hand.bet) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: 'Insufficient chips to Split',
        };
      }

      const splittingAces = hand.cards[0].rank === CardRank.RANK_A;
      activeSeat.chips -= hand.bet;
      const splitCard = hand.cards.pop()!;
      hand.isFromSplit = true;
      hand.cards.push(drawShoeCard(next, true));

      const newHand: BlackjackHandState = {
        handIndex: activeSeat.hands.length,
        cards: [splitCard, drawShoeCard(next, true)],
        bet: hand.bet,
        isDoubled: false,
        isStood: false,
        isFromSplit: true,
        payout: 0,
      };

      for (const h of [hand, newHand]) {
        if (splittingAces) {
          // Split Aces: exactly one card each, then auto-stand (no hit, no re-split).
          h.isSplitAces = true;
          h.isStood = true;
        } else if (evaluateBlackjackHand(h.cards, true).bestTotal === 21) {
          // Never prompt Hit/Stand on a split hand that already totals 21.
          h.isStood = true;
        }
      }

      activeSeat.hands.splice(activeSeat.activeHandIndex + 1, 0, newHand);
      activeSeat.hands.forEach((h, idx) => {
        h.handIndex = idx;
      });
      return advanceTurnOrSettle(next, nowMs);
    }

    default:
      return {
        ok: false,
        code: RejectionCode.INVALID_ACTION,
        message: `Unsupported Blackjack action: ${TableActionType[action]}`,
      };
  }
}

export function projectBlackjackSnapshotForViewer(
  state: BlackjackTableState
): EvtBlackjackSnapshot {
  const visibleDealerCards = state.dealerCards.map((c, idx) =>
    idx === 1 && !state.dealerHoleRevealed ? { ...MASKED_CARD } : { ...c, faceUp: true }
  );
  const dealerEval = state.dealerHoleRevealed
    ? evaluateBlackjackHand(state.dealerCards)
    : state.dealerCards.length > 0
    ? evaluateBlackjackHand([state.dealerCards[0]])
    : { bestTotal: 0 };

  const seats: BlackjackSeatSnapshot[] = state.seats
    .filter((s) => s.playerId !== '')
    .map((s) => ({
      seatIndex: s.seatIndex,
      playerId: s.playerId,
      displayName: s.displayName,
      chips: s.chips,
      insuranceBet: s.insuranceBet,
      activeHandIndex: s.activeHandIndex,
      hands: s.hands.map((h): BlackjackHandSnapshot => {
        const ev = evaluateBlackjackHand(h.cards, h.isFromSplit);
        return {
          handIndex: h.handIndex,
          cards: h.cards.map((c) => ({ ...c, faceUp: true })),
          bestTotal: ev.bestTotal,
          isSoft: ev.isSoft,
          isBlackjack: ev.isBlackjack,
          isBusted: ev.isBusted,
          isStood: h.isStood,
          isDoubled: h.isDoubled,
          bet: h.bet,
          payout: h.payout,
        };
      }),
    }));

  const activeSeat = state.seats[state.activeSeatIndex];
  return {
    handId: state.handId,
    phase: state.phase,
    activeSeatIndex: state.activeSeatIndex,
    activeHandIndex: activeSeat ? activeSeat.activeHandIndex : 0,
    dealerCards: visibleDealerCards,
    dealerTotal: dealerEval.bestTotal,
    insuranceOffered: state.insuranceOffered,
    shoeCardsRemaining: state.shoe.length - state.shoeCursor,
    serverSeedHash: state.serverSeedHash,
    seats,
  };
}
