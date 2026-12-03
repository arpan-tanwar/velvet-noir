import {
  CardRank,
  CardSuit,
  EvtPotSettlement,
  EvtSeedCommitment,
  EvtSeedReveal,
  EvtTableSnapshot,
  GameType,
  HoldemStreet,
  PotAward,
  ProtoCard,
  RejectionCode,
  SeatSnapshot,
  SeatStatus,
  ShowdownHand,
  TableActionType,
  TeenPattiState,
} from '@velvet-noir/shared-protocol';
import {
  SeatClientSeedInput,
  generateServerSeed,
  provablyFairShuffle,
  sanitizeClientSeed,
} from '../crypto/provablyFairShuffle';
import { TransitionSideEffects } from '../teen-patti/teenPattiFsm';
import { evaluateHoldem7Cards } from './holdemEvaluator';

export interface HoldemTableConfig {
  tableId: string;
  maxSeats: number;
  minPlayers: number;
  smallBlind: number;
  bigBlind: number;
  minBuyIn: number;
  maxBuyIn: number;
  turnTimeoutMs: number;
}

export const DEFAULT_HOLDEM_CONFIG: HoldemTableConfig = {
  tableId: 'holdem-1',
  maxSeats: 6,
  minPlayers: 2,
  smallBlind: 10,
  bigBlind: 20,
  minBuyIn: 200,
  maxBuyIn: 20000,
  turnTimeoutMs: 30_000,
};

export interface HoldemSeatState {
  seatIndex: number;
  playerId: string;
  displayName: string;
  status: SeatStatus;
  chips: number;
  totalBet: number;
  roundBet: number;
  actedThisStreet: boolean;
  lastFullBetAtAct: number;
  isSeen: boolean;
  clientSeed: string;
  holeCards: ProtoCard[];
  pendingLeave: boolean;
  showdownRevealed: boolean;
  handCategory: string;
  handScore: number;
  lastAction: string;
}

export interface HoldemTableState {
  config: HoldemTableConfig;
  state: TeenPattiState;
  street: HoldemStreet;
  handId: string;
  nonce: number;
  pot: number;
  currentStreetBet: number;
  minRaise: number;
  lastFullBetLevel: number;
  dealerSeatIndex: number;
  smallBlindSeatIndex: number;
  bigBlindSeatIndex: number;
  activeSeatIndex: number;
  turnStartedAtMs: number;
  turnExpiresAtMs: number;
  serverSeedHex: string;
  serverSeedHash: string;
  /** Pre-committed seed/hash published before client seeds arrive for the next deal. */
  nextServerSeedHex?: string;
  nextServerSeedHash?: string;
  concatenatedClientSeeds: string;
  shuffledDeck: ProtoCard[];
  deckCursor: number;
  communityCards: ProtoCard[];
  seats: HoldemSeatState[];
  spectatorIds: string[];
  lastSettlement: EvtPotSettlement | null;
  lastSeedReveal: EvtSeedReveal | null;
  dealerStatus: string;
  updatedAtMs: number;
}

export type HoldemFsmResult<T = void> =
  | {
      ok: true;
      state: HoldemTableState;
      effects: TransitionSideEffects;
      value: T;
    }
  | {
      ok: false;
      code: RejectionCode;
      message: string;
    };

const MASKED_CARD: ProtoCard = {
  rank: CardRank.RANK_UNSPECIFIED,
  suit: CardSuit.SUIT_UNSPECIFIED,
  faceUp: false,
};

function cloneState(s: HoldemTableState): HoldemTableState {
  return structuredClone(s);
}

function createEmptySeat(seatIndex: number): HoldemSeatState {
  return {
    seatIndex,
    playerId: '',
    displayName: '',
    status: SeatStatus.SEAT_EMPTY,
    chips: 0,
    totalBet: 0,
    roundBet: 0,
    actedThisStreet: false,
    lastFullBetAtAct: -1,
    isSeen: false,
    clientSeed: '',
    holeCards: [],
    pendingLeave: false,
    showdownRevealed: false,
    handCategory: '',
    handScore: 0,
    lastAction: '',
  };
}

export function createInitialHoldemTable(
  partialConfig: Partial<HoldemTableConfig> = {},
  nowMs = Date.now()
): HoldemTableState {
  const config: HoldemTableConfig = {
    ...DEFAULT_HOLDEM_CONFIG,
    ...partialConfig,
  };
  const seats: HoldemSeatState[] = [];
  for (let i = 0; i < config.maxSeats; i++) {
    seats.push(createEmptySeat(i));
  }
  const initialNext = generateServerSeed();

  return {
    config,
    state: TeenPattiState.IDLE,
    street: HoldemStreet.STREET_UNSPECIFIED,
    handId: '',
    nonce: 0,
    pot: 0,
    currentStreetBet: 0,
    minRaise: config.bigBlind,
    lastFullBetLevel: 0,
    dealerSeatIndex: -1,
    smallBlindSeatIndex: -1,
    bigBlindSeatIndex: -1,
    activeSeatIndex: -1,
    turnStartedAtMs: 0,
    turnExpiresAtMs: 0,
    serverSeedHex: '',
    serverSeedHash: initialNext.serverSeedHash,
    nextServerSeedHex: initialNext.serverSeedHex,
    nextServerSeedHash: initialNext.serverSeedHash,
    concatenatedClientSeeds: '',
    shuffledDeck: [],
    deckCursor: 0,
    communityCards: [],
    seats,
    spectatorIds: [],
    lastSettlement: null,
    lastSeedReveal: null,
    dealerStatus: 'Waiting for players',
    updatedAtMs: nowMs,
  };
}

function isHandParticipant(seat: HoldemSeatState): boolean {
  return (
    seat.status === SeatStatus.SEAT_ACTIVE ||
    seat.status === SeatStatus.SEAT_ALL_IN
  );
}

function getParticipantSeats(state: HoldemTableState): HoldemSeatState[] {
  return state.seats.filter(isHandParticipant);
}

function getBettingSeats(state: HoldemTableState): HoldemSeatState[] {
  return state.seats.filter((s) => s.status === SeatStatus.SEAT_ACTIVE);
}

function findNextSeatClockwise(
  seats: readonly HoldemSeatState[],
  fromSeatIndex: number,
  predicate: (s: HoldemSeatState) => boolean
): HoldemSeatState | null {
  const n = seats.length;
  for (let offset = 1; offset <= n; offset++) {
    const idx = (fromSeatIndex + offset + n) % n;
    const candidate = seats[idx];
    if (predicate(candidate)) {
      return candidate;
    }
  }
  return null;
}

function getEligibleIdleSeats(state: HoldemTableState): HoldemSeatState[] {
  return state.seats.filter(
    (s) =>
      s.status !== SeatStatus.SEAT_EMPTY &&
      !s.pendingLeave &&
      s.chips >= state.config.bigBlind
  );
}

export function canStartHoldemHand(state: HoldemTableState): boolean {
  return (
    state.state === TeenPattiState.IDLE &&
    getEligibleIdleSeats(state).length >= state.config.minPlayers
  );
}

export function sitHoldemPlayerAtSeat(
  current: HoldemTableState,
  playerId: string,
  displayName: string,
  seatIndex: number,
  buyInChips: number,
  clientSeed: string,
  nowMs = Date.now()
): HoldemFsmResult {
  if (!playerId) {
    return {
      ok: false,
      code: RejectionCode.UNAUTHENTICATED,
      message: 'Authenticated player identity required',
    };
  }
  if (
    !Number.isInteger(seatIndex) ||
    seatIndex < 0 ||
    seatIndex >= current.config.maxSeats
  ) {
    return {
      ok: false,
      code: RejectionCode.SEAT_OUT_OF_RANGE,
      message: `Seat index ${seatIndex} out of range [0..${current.config.maxSeats - 1}]`,
    };
  }
  if (
    !Number.isInteger(buyInChips) ||
    buyInChips < current.config.minBuyIn ||
    buyInChips > current.config.maxBuyIn
  ) {
    return {
      ok: false,
      code: RejectionCode.INVALID_INPUT,
      message: `Buy-in ${buyInChips} must be integer within [${current.config.minBuyIn}, ${current.config.maxBuyIn}]`,
    };
  }

  const alreadySeated = current.seats.find(
    (s) => s.status !== SeatStatus.SEAT_EMPTY && s.playerId === playerId
  );
  if (alreadySeated) {
    return {
      ok: false,
      code: RejectionCode.ALREADY_SEATED,
      message: `Player already seated at seat ${alreadySeated.seatIndex}`,
    };
  }

  const target = current.seats[seatIndex];
  if (target.status !== SeatStatus.SEAT_EMPTY) {
    return {
      ok: false,
      code: RejectionCode.SEAT_OCCUPIED,
      message: `Seat ${seatIndex} is already occupied`,
    };
  }

  const next = cloneState(current);
  const nextSeat = next.seats[seatIndex];
  nextSeat.playerId = playerId;
  nextSeat.displayName = displayName || `Player-${playerId}`;
  nextSeat.status = SeatStatus.SEAT_WAITING;
  nextSeat.chips = buyInChips;
  nextSeat.totalBet = 0;
  nextSeat.roundBet = 0;
  nextSeat.actedThisStreet = false;
  nextSeat.lastFullBetAtAct = -1;
  nextSeat.isSeen = false;
  nextSeat.clientSeed = sanitizeClientSeed(clientSeed, `seat-${seatIndex}-${playerId}`);
  nextSeat.holeCards = [];
  nextSeat.pendingLeave = false;
  nextSeat.showdownRevealed = false;
  nextSeat.handCategory = '';
  nextSeat.handScore = 0;
  nextSeat.lastAction = 'WAIT';
  next.spectatorIds = next.spectatorIds.filter((id) => id !== playerId);
  next.updatedAtMs = nowMs;

  return { ok: true, state: next, effects: {}, value: undefined };
}

export function addHoldemSpectator(
  current: HoldemTableState,
  playerId: string,
  nowMs = Date.now()
): HoldemTableState {
  const next = cloneState(current);
  const isSeated = next.seats.some(
    (s) => s.status !== SeatStatus.SEAT_EMPTY && s.playerId === playerId
  );
  if (!isSeated && !next.spectatorIds.includes(playerId)) {
    next.spectatorIds.push(playerId);
    next.updatedAtMs = nowMs;
  }
  return next;
}

export function removeHoldemSpectator(
  current: HoldemTableState,
  playerId: string,
  nowMs = Date.now()
): HoldemTableState {
  if (!current.spectatorIds.includes(playerId)) return current;
  const next = cloneState(current);
  next.spectatorIds = next.spectatorIds.filter((id) => id !== playerId);
  next.updatedAtMs = nowMs;
  return next;
}

export function leaveHoldemPlayerSeat(
  current: HoldemTableState,
  playerId: string,
  nowMs = Date.now()
): HoldemFsmResult<{ refundedChips: number }> {
  const seat = current.seats.find(
    (s) => s.status !== SeatStatus.SEAT_EMPTY && s.playerId === playerId
  );
  if (!seat) {
    return {
      ok: false,
      code: RejectionCode.NOT_SEATED,
      message: 'Player is not seated at this table',
    };
  }

  if (
    current.state === TeenPattiState.IDLE ||
    seat.status === SeatStatus.SEAT_WAITING ||
    seat.status === SeatStatus.SEAT_FOLDED
  ) {
    const next = cloneState(current);
    const refundedChips = next.seats[seat.seatIndex].chips;
    next.seats[seat.seatIndex] = createEmptySeat(seat.seatIndex);
    next.updatedAtMs = nowMs;
    return { ok: true, state: next, effects: {}, value: { refundedChips } };
  }

  const next = cloneState(current);
  const target = next.seats[seat.seatIndex];
  target.pendingLeave = true;

  if (target.status === SeatStatus.SEAT_ACTIVE) {
    const wasActor = next.activeSeatIndex === target.seatIndex;
    target.status = SeatStatus.SEAT_FOLDED;
    target.actedThisStreet = true;
    target.lastAction = 'FOLD';
    const post = advanceAfterAction(next, target.seatIndex, wasActor, nowMs);
    return {
      ok: true,
      state: post.state,
      effects: post.effects,
      value: { refundedChips: 0 },
    };
  }

  next.updatedAtMs = nowMs;
  return { ok: true, state: next, effects: {}, value: { refundedChips: 0 } };
}

/**
 * IDLE -> BOOT_COLLECTION:
 * Posts Small Blind + Big Blind (handling heads-up Dealer = SB rule), generates 256-bit server_seed
 * and SHA-256 commitment.
 */
export function startHoldemBlindCollection(
  current: HoldemTableState,
  nowMs = Date.now()
): HoldemFsmResult {
  if (current.state !== TeenPattiState.IDLE) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot post blinds from state ${TeenPattiState[current.state]}`,
    };
  }

  const eligible = getEligibleIdleSeats(current);
  if (eligible.length < current.config.minPlayers) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Need at least ${current.config.minPlayers} eligible seated players`,
    };
  }

  const next = cloneState(current);
  next.nonce += 1;
  next.handId = `${next.config.tableId}-hand-${next.nonce}`;
  next.pot = 0;
  next.communityCards = [];
  next.deckCursor = 0;
  next.street = HoldemStreet.PREFLOP;
  next.lastSettlement = null;
  next.lastSeedReveal = null;

  const committed =
    current.nextServerSeedHex && current.nextServerSeedHash
      ? { serverSeedHex: current.nextServerSeedHex, serverSeedHash: current.nextServerSeedHash }
      : generateServerSeed();
  next.serverSeedHex = committed.serverSeedHex;
  next.serverSeedHash = committed.serverSeedHash;
  const upcoming = generateServerSeed();
  next.nextServerSeedHex = upcoming.serverSeedHex;
  next.nextServerSeedHash = upcoming.serverSeedHash;

  const prevDealer = next.dealerSeatIndex;
  const nextDealer =
    prevDealer >= 0
      ? findNextSeatClockwise(
          next.seats,
          prevDealer,
          (s) =>
            s.status !== SeatStatus.SEAT_EMPTY &&
            !s.pendingLeave &&
            s.chips >= next.config.bigBlind
        )
      : eligible[0];
  next.dealerSeatIndex = nextDealer ? nextDealer.seatIndex : eligible[0].seatIndex;

  const seatedClientSeeds: SeatClientSeedInput[] = [];
  for (const seat of next.seats) {
    if (seat.status === SeatStatus.SEAT_EMPTY) continue;
    seat.totalBet = 0;
    seat.roundBet = 0;
    seat.actedThisStreet = false;
    seat.lastFullBetAtAct = -1;
    seat.isSeen = false;
    seat.holeCards = [];
    seat.showdownRevealed = false;
    seat.handCategory = '';
    seat.handScore = 0;
    seat.lastAction = '';

    if (!seat.pendingLeave && seat.chips >= next.config.bigBlind) {
      seat.status = SeatStatus.SEAT_ACTIVE;
      seat.clientSeed = sanitizeClientSeed(
        seat.clientSeed,
        `seat-${seat.seatIndex}-${seat.playerId}`
      );
      seatedClientSeeds.push({
        seatIndex: seat.seatIndex,
        playerId: seat.playerId,
        clientSeed: seat.clientSeed,
      });
    } else {
      seat.status = SeatStatus.SEAT_WAITING;
      seat.lastAction = 'WAIT';
    }
  }

  const participants = getParticipantSeats(next);
  const sbSeat =
    participants.length === 2
      ? next.seats[next.dealerSeatIndex]
      : findNextSeatClockwise(
          next.seats,
          next.dealerSeatIndex,
          (s) => s.status === SeatStatus.SEAT_ACTIVE
        )!;
  const bbSeat = findNextSeatClockwise(
    next.seats,
    sbSeat.seatIndex,
    (s) => s.status === SeatStatus.SEAT_ACTIVE
  )!;

  next.smallBlindSeatIndex = sbSeat.seatIndex;
  next.bigBlindSeatIndex = bbSeat.seatIndex;

  const sbAmount = Math.min(sbSeat.chips, next.config.smallBlind);
  sbSeat.chips -= sbAmount;
  sbSeat.totalBet += sbAmount;
  sbSeat.roundBet += sbAmount;
  sbSeat.lastAction = `SB ${sbAmount}`;
  if (sbSeat.chips === 0) sbSeat.status = SeatStatus.SEAT_ALL_IN;
  next.pot += sbAmount;

  const bbAmount = Math.min(bbSeat.chips, next.config.bigBlind);
  bbSeat.chips -= bbAmount;
  bbSeat.totalBet += bbAmount;
  bbSeat.roundBet += bbAmount;
  bbSeat.lastAction = `BB ${bbAmount}`;
  if (bbSeat.chips === 0) bbSeat.status = SeatStatus.SEAT_ALL_IN;
  next.pot += bbAmount;

  next.currentStreetBet = Math.max(sbSeat.roundBet, bbSeat.roundBet);
  next.minRaise = next.config.bigBlind;
  next.lastFullBetLevel = next.currentStreetBet;
  next.state = TeenPattiState.BOOT_COLLECTION;
  next.activeSeatIndex = -1;
  next.turnStartedAtMs = 0;
  next.turnExpiresAtMs = 0;
  next.dealerStatus = `Blinds Posted (${next.config.smallBlind}/${next.config.bigBlind})`;
  next.updatedAtMs = nowMs;

  const seedCommitment: EvtSeedCommitment = {
    handId: next.handId,
    nonce: next.nonce,
    serverSeedHash: next.serverSeedHash,
    seatedClientSeeds,
  };

  return {
    ok: true,
    state: next,
    effects: { seedCommitment },
    value: undefined,
  };
}

/**
 * BOOT_COLLECTION -> DEAL_3_CARDS (Hold'em 2 hole cards deal phase):
 * Runs HMAC-SHA512 Fisher-Yates shuffle and deals 2 hole cards clockwise from SB.
 */
export function dealHoldemHoleCards(
  current: HoldemTableState,
  nowMs = Date.now()
): HoldemFsmResult {
  if (current.state !== TeenPattiState.BOOT_COLLECTION) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot deal Hold'em hole cards from state ${TeenPattiState[current.state]}`,
    };
  }

  const active = getParticipantSeats(current);
  if (active.length < current.config.minPlayers) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: 'Insufficient active players after blind posting',
    };
  }

  const next = cloneState(current);
  const seatedSeeds: SeatClientSeedInput[] = active.map((s) => ({
    seatIndex: s.seatIndex,
    playerId: s.playerId,
    clientSeed: s.clientSeed,
  }));

  const shuffleResult = provablyFairShuffle(
    next.serverSeedHex,
    seatedSeeds,
    next.nonce
  );
  next.shuffledDeck = shuffleResult.deck;
  next.concatenatedClientSeeds = shuffleResult.concatenatedClientSeeds;

  const dealOrder: HoldemSeatState[] = [];
  let cursor = next.dealerSeatIndex;
  for (let i = 0; i < next.config.maxSeats; i++) {
    const nxt = findNextSeatClockwise(next.seats, cursor, isHandParticipant);
    if (!nxt || dealOrder.some((s) => s.seatIndex === nxt.seatIndex)) break;
    dealOrder.push(nxt);
    cursor = nxt.seatIndex;
  }

  let deckIdx = 0;
  for (let round = 0; round < 2; round++) {
    for (const seat of dealOrder) {
      seat.holeCards.push({ ...next.shuffledDeck[deckIdx], faceUp: false });
      deckIdx += 1;
    }
  }
  next.deckCursor = deckIdx;
  next.state = TeenPattiState.DEAL_3_CARDS;
  next.dealerStatus = 'Dealing Hole Cards';
  next.updatedAtMs = nowMs;

  return { ok: true, state: next, effects: {}, value: undefined };
}

/**
 * DEAL_3_CARDS -> BETTING_LOOP (Pre-flop):
 * First actor is UTG (clockwise left of Big Blind; or Dealer/SB in Heads-Up).
 */
export function startHoldemBettingLoop(
  current: HoldemTableState,
  nowMs = Date.now()
): HoldemFsmResult {
  if (current.state !== TeenPattiState.DEAL_3_CARDS) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot enter Hold'em BETTING_LOOP from state ${TeenPattiState[current.state]}`,
    };
  }

  const next = cloneState(current);
  next.state = TeenPattiState.BETTING_LOOP;
  next.street = HoldemStreet.PREFLOP;

  const bettingSeats = getBettingSeats(next);
  if (bettingSeats.length <= 1) {
    const sole = bettingSeats[0];
    if (!sole || sole.roundBet >= next.currentStreetBet) {
      runOutCommunityCards(next);
      return {
        ok: true,
        state: enterHoldemShowdownInternal(next, nowMs),
        effects: {},
        value: undefined,
      };
    }
  }

  const participants = getParticipantSeats(next);
  const anchorSeat =
    participants.length === 2
      ? findNextSeatClockwise(
          next.seats,
          next.dealerSeatIndex - 1,
          (s) => s.status === SeatStatus.SEAT_ACTIVE
        )
      : findNextSeatClockwise(
          next.seats,
          next.bigBlindSeatIndex,
          (s) => s.status === SeatStatus.SEAT_ACTIVE
        );

  const firstActor =
    anchorSeat ??
    findNextSeatClockwise(
      next.seats,
      next.dealerSeatIndex,
      (s) => s.status === SeatStatus.SEAT_ACTIVE
    );

  if (!firstActor) {
    runOutCommunityCards(next);
    return {
      ok: true,
      state: enterHoldemShowdownInternal(next, nowMs),
      effects: {},
      value: undefined,
    };
  }

  next.activeSeatIndex = firstActor.seatIndex;
  next.turnStartedAtMs = nowMs;
  next.turnExpiresAtMs = nowMs + next.config.turnTimeoutMs;
  next.dealerStatus = `Pre-Flop · ${firstActor.displayName}'s turn`;
  next.updatedAtMs = nowMs;

  return { ok: true, state: next, effects: {}, value: undefined };
}

function dealNextCommunityStreet(next: HoldemTableState): void {
  if (next.street === HoldemStreet.PREFLOP) {
    next.deckCursor += 1; // burn 1
    for (let i = 0; i < 3; i++) {
      next.communityCards.push({ ...next.shuffledDeck[next.deckCursor++], faceUp: true });
    }
    next.street = HoldemStreet.FLOP;
    next.dealerStatus = 'Flop Dealt';
  } else if (next.street === HoldemStreet.FLOP) {
    next.deckCursor += 1; // burn 1
    next.communityCards.push({ ...next.shuffledDeck[next.deckCursor++], faceUp: true });
    next.street = HoldemStreet.TURN;
    next.dealerStatus = 'Turn Dealt';
  } else if (next.street === HoldemStreet.TURN) {
    next.deckCursor += 1; // burn 1
    next.communityCards.push({ ...next.shuffledDeck[next.deckCursor++], faceUp: true });
    next.street = HoldemStreet.RIVER;
    next.dealerStatus = 'River Dealt';
  }

  next.currentStreetBet = 0;
  next.minRaise = next.config.bigBlind;
  next.lastFullBetLevel = 0;
  for (const s of next.seats) {
    s.roundBet = 0;
    s.actedThisStreet = false;
    s.lastFullBetAtAct = -1;
    if (s.status === SeatStatus.SEAT_ACTIVE) {
      s.lastAction = '';
    }
  }
}

function runOutCommunityCards(next: HoldemTableState): void {
  while (next.communityCards.length < 5 && next.deckCursor < next.shuffledDeck.length) {
    dealNextCommunityStreet(next);
  }
}

function isStreetBettingComplete(next: HoldemTableState): boolean {
  const active = getBettingSeats(next);
  if (active.length === 0) return true;
  if (active.length === 1) {
    return active[0].roundBet >= next.currentStreetBet;
  }
  return active.every(
    (s) => s.actedThisStreet && s.roundBet === next.currentStreetBet
  );
}

function advanceAfterAction(
  next: HoldemTableState,
  actingSeatIndex: number,
  wasActiveActor: boolean,
  nowMs: number
): { state: HoldemTableState; effects: TransitionSideEffects } {
  const participants = getParticipantSeats(next);
  if (participants.length <= 1) {
    return settleHoldemPotInternal(next, true, nowMs);
  }

  if (isStreetBettingComplete(next)) {
    const bettingSeats = getBettingSeats(next);
    if (next.street === HoldemStreet.RIVER || bettingSeats.length <= 1) {
      runOutCommunityCards(next);
      return { state: enterHoldemShowdownInternal(next, nowMs), effects: {} };
    }

    dealNextCommunityStreet(next);
    const firstPostFlop = findNextSeatClockwise(
      next.seats,
      next.dealerSeatIndex,
      (s) => s.status === SeatStatus.SEAT_ACTIVE
    );
    if (!firstPostFlop) {
      runOutCommunityCards(next);
      return { state: enterHoldemShowdownInternal(next, nowMs), effects: {} };
    }

    next.state = TeenPattiState.BETTING_LOOP;
    next.activeSeatIndex = firstPostFlop.seatIndex;
    next.turnStartedAtMs = nowMs;
    next.turnExpiresAtMs = nowMs + next.config.turnTimeoutMs;
    next.dealerStatus = `${HoldemStreet[next.street]} · ${firstPostFlop.displayName}'s turn`;
    next.updatedAtMs = nowMs;
    return { state: next, effects: {} };
  }

  if (!wasActiveActor && next.activeSeatIndex >= 0) {
    const currentActor = next.seats[next.activeSeatIndex];
    if (currentActor && currentActor.status === SeatStatus.SEAT_ACTIVE) {
      next.updatedAtMs = nowMs;
      return { state: next, effects: {} };
    }
  }

  const nextActor = findNextSeatClockwise(
    next.seats,
    actingSeatIndex,
    (s) => s.status === SeatStatus.SEAT_ACTIVE
  );
  if (!nextActor) {
    runOutCommunityCards(next);
    return { state: enterHoldemShowdownInternal(next, nowMs), effects: {} };
  }

  next.state = TeenPattiState.BETTING_LOOP;
  next.activeSeatIndex = nextActor.seatIndex;
  next.turnStartedAtMs = nowMs;
  next.turnExpiresAtMs = nowMs + next.config.turnTimeoutMs;
  next.dealerStatus = `${HoldemStreet[next.street]} · ${nextActor.displayName}'s turn`;
  next.updatedAtMs = nowMs;
  return { state: next, effects: {} };
}

function enterHoldemShowdownInternal(
  next: HoldemTableState,
  nowMs: number
): HoldemTableState {
  next.state = TeenPattiState.SHOWDOWN;
  next.activeSeatIndex = -1;
  next.turnStartedAtMs = 0;
  next.turnExpiresAtMs = 0;
  next.dealerStatus = 'Showdown';

  for (const seat of next.seats) {
    if (isHandParticipant(seat) && seat.holeCards.length === 2 && next.communityCards.length === 5) {
      seat.showdownRevealed = true;
      seat.holeCards = seat.holeCards.map((c) => ({ ...c, faceUp: true }));
      const evalRes = evaluateHoldem7Cards([...seat.holeCards, ...next.communityCards]);
      seat.handCategory = evalRes.categoryLabel;
      seat.handScore = evalRes.score;
    }
  }

  next.updatedAtMs = nowMs;
  return next;
}

export function enterHoldemShowdown(
  current: HoldemTableState,
  nowMs = Date.now()
): HoldemFsmResult {
  if (current.state !== TeenPattiState.BETTING_LOOP) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot enter SHOWDOWN from state ${TeenPattiState[current.state]}`,
    };
  }
  const next = cloneState(current);
  runOutCommunityCards(next);
  return {
    ok: true,
    state: enterHoldemShowdownInternal(next, nowMs),
    effects: {},
    value: undefined,
  };
}

function computeHoldemSidePotAwards(state: HoldemTableState): PotAward[] {
  const uniqueLevels = Array.from(
    new Set(state.seats.filter((s) => s.totalBet > 0).map((s) => s.totalBet))
  ).sort((a, b) => a - b);

  interface RawSlice {
    amount: number;
    eligibleSeatIndices: number[];
  }

  const slices: RawSlice[] = [];
  let prevLevel = 0;

  for (const level of uniqueLevels) {
    const delta = level - prevLevel;
    const contributors = state.seats.filter((s) => s.totalBet >= level);
    const sliceAmount = delta * contributors.length;
    const eligibleSeatIndices = contributors
      .filter(isHandParticipant)
      .map((s) => s.seatIndex);

    if (sliceAmount > 0) {
      if (eligibleSeatIndices.length === 0 && slices.length > 0) {
        slices[slices.length - 1].amount += sliceAmount;
      } else {
        const last = slices[slices.length - 1];
        if (
          last &&
          last.eligibleSeatIndices.length === eligibleSeatIndices.length &&
          last.eligibleSeatIndices.every((idx, i) => idx === eligibleSeatIndices[i])
        ) {
          last.amount += sliceAmount;
        } else {
          slices.push({ amount: sliceAmount, eligibleSeatIndices });
        }
      }
    }
    prevLevel = level;
  }

  if (slices.length === 0 && state.pot > 0) {
    const remaining = getParticipantSeats(state).map((s) => s.seatIndex);
    slices.push({ amount: state.pot, eligibleSeatIndices: remaining });
  }

  const awards: PotAward[] = [];
  slices.forEach((slice, potIndex) => {
    const contenders = slice.eligibleSeatIndices
      .map((idx) => state.seats[idx])
      .filter(Boolean);

    if (contenders.length === 0) return;

    if (contenders.length === 1) {
      awards.push({
        potIndex,
        amount: slice.amount,
        winnerSeatIndices: [contenders[0].seatIndex],
      });
      return;
    }

    let bestScore = -1;
    let winners: number[] = [];
    for (const c of contenders) {
      const score =
        c.handScore > 0
          ? c.handScore
          : evaluateHoldem7Cards([...c.holeCards, ...state.communityCards]).score;
      if (score > bestScore) {
        bestScore = score;
        winners = [c.seatIndex];
      } else if (score === bestScore) {
        winners.push(c.seatIndex);
      }
    }

    const orderedWinners = [...winners].sort((a, b) => {
      const n = state.config.maxSeats;
      const da = (a - state.dealerSeatIndex - 1 + n) % n;
      const db = (b - state.dealerSeatIndex - 1 + n) % n;
      return da - db;
    });

    awards.push({
      potIndex,
      amount: slice.amount,
      winnerSeatIndices: orderedWinners,
    });
  });

  return awards;
}

function settleHoldemPotInternal(
  next: HoldemTableState,
  wonByFold: boolean,
  nowMs: number
): { state: HoldemTableState; effects: TransitionSideEffects } {
  next.state = TeenPattiState.POT_SETTLEMENT;
  next.activeSeatIndex = -1;
  next.turnStartedAtMs = 0;
  next.turnExpiresAtMs = 0;

  const participants = getParticipantSeats(next);
  const showdownHands: ShowdownHand[] = [];

  if (!wonByFold) {
    runOutCommunityCards(next);
    for (const seat of participants) {
      if (seat.holeCards.length === 2 && next.communityCards.length === 5) {
        const evalRes = evaluateHoldem7Cards([...seat.holeCards, ...next.communityCards]);
        seat.handCategory = evalRes.categoryLabel;
        seat.handScore = evalRes.score;
        seat.showdownRevealed = true;
        showdownHands.push({
          seatIndex: seat.seatIndex,
          playerId: seat.playerId,
          cards: seat.holeCards.map((c) => ({ ...c, faceUp: true })),
          handCategory: evalRes.categoryLabel,
          handScore: evalRes.score,
        });
      }
    }
  }

  const awards = wonByFold
    ? [
        {
          potIndex: 0,
          amount: next.pot,
          winnerSeatIndices: participants.map((p) => p.seatIndex),
        },
      ]
    : computeHoldemSidePotAwards(next);

  for (const award of awards) {
    const count = award.winnerSeatIndices.length;
    if (count === 0) continue;
    const share = Math.floor(award.amount / count);
    let remainder = award.amount % count;
    for (const seatIdx of award.winnerSeatIndices) {
      const bonus = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      next.seats[seatIdx].chips += share + bonus;
    }
  }

  const potSettlement: EvtPotSettlement = {
    handId: next.handId,
    awards,
    showdownHands,
    wonByFold,
  };

  const seedReveal: EvtSeedReveal = {
    handId: next.handId,
    nonce: next.nonce,
    serverSeed: next.serverSeedHex,
    serverSeedHash: next.serverSeedHash,
    concatenatedClientSeeds: next.concatenatedClientSeeds,
    deckOrder: next.shuffledDeck.map((c) => ({ ...c, faceUp: true })),
  };

  const primaryWinnerIdx = awards[0]?.winnerSeatIndices[0];
  const winnerName =
    primaryWinnerIdx !== undefined ? next.seats[primaryWinnerIdx]?.displayName : '';
  next.dealerStatus = wonByFold
    ? `${winnerName} wins uncontested`
    : `${winnerName} wins (${next.seats[primaryWinnerIdx ?? 0]?.handCategory ?? 'Showdown'})`;

  next.pot = 0;
  next.lastSettlement = potSettlement;
  next.lastSeedReveal = seedReveal;
  next.updatedAtMs = nowMs;

  return {
    state: next,
    effects: {
      potSettlement,
      seedReveal,
    },
  };
}

export function settleHoldemPot(
  current: HoldemTableState,
  nowMs = Date.now()
): HoldemFsmResult {
  if (current.state !== TeenPattiState.SHOWDOWN) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot enter POT_SETTLEMENT from state ${TeenPattiState[current.state]}`,
    };
  }
  const settled = settleHoldemPotInternal(cloneState(current), false, nowMs);
  return {
    ok: true,
    state: settled.state,
    effects: settled.effects,
    value: undefined,
  };
}

export function finishHoldemHandToIdle(
  current: HoldemTableState,
  nowMs = Date.now()
): HoldemFsmResult<{ departedPlayers: Array<{ playerId: string; chips: number }> }> {
  if (current.state !== TeenPattiState.POT_SETTLEMENT) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot transition Hold'em to IDLE from state ${TeenPattiState[current.state]}`,
    };
  }

  const next = cloneState(current);
  const departedPlayers: Array<{ playerId: string; chips: number }> = [];

  for (let i = 0; i < next.seats.length; i++) {
    const s = next.seats[i];
    if (s.status === SeatStatus.SEAT_EMPTY) continue;
    if (s.pendingLeave) {
      departedPlayers.push({ playerId: s.playerId, chips: s.chips });
      next.seats[i] = createEmptySeat(i);
    } else {
      s.status = SeatStatus.SEAT_WAITING;
      s.totalBet = 0;
      s.roundBet = 0;
      s.actedThisStreet = false;
      s.lastFullBetAtAct = -1;
      s.isSeen = false;
      s.holeCards = [];
      s.showdownRevealed = false;
      s.handCategory = '';
      s.handScore = 0;
      s.lastAction = '';
    }
  }

  next.state = TeenPattiState.IDLE;
  next.street = HoldemStreet.STREET_UNSPECIFIED;
  next.handId = '';
  next.pot = 0;
  next.currentStreetBet = 0;
  next.minRaise = next.config.bigBlind;
  next.lastFullBetLevel = 0;
  next.smallBlindSeatIndex = -1;
  next.bigBlindSeatIndex = -1;
  next.activeSeatIndex = -1;
  next.turnStartedAtMs = 0;
  next.turnExpiresAtMs = 0;
  next.serverSeedHex = '';
  next.serverSeedHash = '';
  next.concatenatedClientSeeds = '';
  next.shuffledDeck = [];
  next.deckCursor = 0;
  next.communityCards = [];
  next.dealerStatus = 'Next hand ready';
  next.updatedAtMs = nowMs;

  return {
    ok: true,
    state: next,
    effects: {},
    value: { departedPlayers },
  };
}

/**
 * Authoritatively processes zero-trust Texas Hold'em actions:
 * CHECK, CALL, BET, RAISE, ALL_IN, PACK_FOLD, PEEK_CARDS, SET_CLIENT_SEED.
 * Note: For BET and RAISE, `amount` represents the target total street bet (`roundBet` target).
 */
export function applyHoldemAction(
  current: HoldemTableState,
  playerId: string,
  params: {
    handId: string;
    action: TableActionType;
    amount?: number;
    clientSeed?: string;
  },
  nowMs = Date.now()
): HoldemFsmResult {
  const seat = current.seats.find(
    (s) => s.status !== SeatStatus.SEAT_EMPTY && s.playerId === playerId
  );
  if (!seat) {
    return {
      ok: false,
      code: RejectionCode.NOT_SEATED,
      message: 'Only seated players can issue table actions',
    };
  }

  const amount = params.amount ?? 0;
  if (!Number.isFinite(amount) || amount < 0 || !Number.isInteger(amount)) {
    return {
      ok: false,
      code: RejectionCode.INVALID_INPUT,
      message: 'Action amount must be a non-negative integer',
    };
  }

  if (params.action === TableActionType.SET_CLIENT_SEED) {
    if (current.state !== TeenPattiState.IDLE) {
      return {
        ok: false,
        code: RejectionCode.INVALID_STATE,
        message: 'client_seed can only be updated while table is IDLE',
      };
    }
    const next = cloneState(current);
    next.seats[seat.seatIndex].clientSeed = sanitizeClientSeed(
      params.clientSeed,
      `seat-${seat.seatIndex}-${playerId}`
    );
    next.updatedAtMs = nowMs;
    return { ok: true, state: next, effects: {}, value: undefined };
  }

  if (params.handId && params.handId !== current.handId) {
    return {
      ok: false,
      code: RejectionCode.STALE_HAND,
      message: `Stale hand_id '${params.handId}', active hand is '${current.handId}'`,
    };
  }

  if (current.state !== TeenPattiState.BETTING_LOOP) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Hold'em action rejected in state ${TeenPattiState[current.state]}`,
    };
  }

  // Visual Card Squeeze acknowledgement in Hold'em (without altering betting math)
  if (params.action === TableActionType.PEEK_CARDS) {
    if (!isHandParticipant(seat)) {
      return {
        ok: false,
        code: RejectionCode.INVALID_ACTION,
        message: 'Only active hand participants can peek cards',
      };
    }
    if (seat.isSeen) {
      return { ok: true, state: current, effects: {}, value: undefined };
    }
    const next = cloneState(current);
    next.seats[seat.seatIndex].isSeen = true;
    next.updatedAtMs = nowMs;
    return { ok: true, state: next, effects: {}, value: undefined };
  }

  if (seat.seatIndex !== current.activeSeatIndex || seat.status !== SeatStatus.SEAT_ACTIVE) {
    return {
      ok: false,
      code: RejectionCode.NOT_YOUR_TURN,
      message: `Not your turn; active seat is ${current.activeSeatIndex}`,
    };
  }

  const next = cloneState(current);
  const actor = next.seats[seat.seatIndex];
  const toCall = Math.max(0, next.currentStreetBet - actor.roundBet);

  switch (params.action) {
    case TableActionType.PACK_FOLD: {
      actor.status = SeatStatus.SEAT_FOLDED;
      actor.actedThisStreet = true;
      actor.lastAction = 'FOLD';
      const res = advanceAfterAction(next, actor.seatIndex, true, nowMs);
      return { ok: true, state: res.state, effects: res.effects, value: undefined };
    }

    case TableActionType.CHECK: {
      if (toCall > 0) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: `Cannot CHECK facing a bet of ${toCall}`,
        };
      }
      actor.actedThisStreet = true;
      actor.lastFullBetAtAct = next.lastFullBetLevel;
      actor.lastAction = 'CHECK';
      const res = advanceAfterAction(next, actor.seatIndex, true, nowMs);
      return { ok: true, state: res.state, effects: res.effects, value: undefined };
    }

    case TableActionType.CALL: {
      if (toCall <= 0) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Nothing to CALL; use CHECK',
        };
      }
      const debit = Math.min(actor.chips, toCall);
      actor.chips -= debit;
      actor.totalBet += debit;
      actor.roundBet += debit;
      next.pot += debit;
      actor.actedThisStreet = true;
      actor.lastFullBetAtAct = next.lastFullBetLevel;
      if (actor.chips === 0) {
        actor.status = SeatStatus.SEAT_ALL_IN;
        actor.lastAction = `ALL-IN ${actor.roundBet}`;
      } else {
        actor.lastAction = `CALL ${actor.roundBet}`;
      }
      const res = advanceAfterAction(next, actor.seatIndex, true, nowMs);
      return { ok: true, state: res.state, effects: res.effects, value: undefined };
    }

    case TableActionType.BET: {
      if (next.currentStreetBet > 0) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Cannot BET when a street bet already exists; use RAISE',
        };
      }
      if (actor.chips <= 0) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: 'No chips left to BET',
        };
      }
      const targetBet = amount > 0 ? amount : next.config.bigBlind;
      const maxPossible = actor.roundBet + actor.chips;
      const minLegal = Math.min(maxPossible, next.config.bigBlind);
      if (targetBet < minLegal || targetBet > maxPossible) {
        return {
          ok: false,
          code: RejectionCode.INVALID_INPUT,
          message: `BET must be within [${minLegal}, ${maxPossible}]`,
        };
      }
      const debit = targetBet - actor.roundBet;
      actor.chips -= debit;
      actor.totalBet += debit;
      actor.roundBet = targetBet;
      next.pot += debit;
      next.currentStreetBet = targetBet;
      next.minRaise = Math.max(next.config.bigBlind, targetBet);
      next.lastFullBetLevel = targetBet;

      for (const s of next.seats) {
        if (s.status === SeatStatus.SEAT_ACTIVE) {
          s.actedThisStreet = s.seatIndex === actor.seatIndex;
        }
      }
      actor.lastFullBetAtAct = next.lastFullBetLevel;
      if (actor.chips === 0) {
        actor.status = SeatStatus.SEAT_ALL_IN;
        actor.lastAction = `ALL-IN ${targetBet}`;
      } else {
        actor.lastAction = `BET ${targetBet}`;
      }
      const res = advanceAfterAction(next, actor.seatIndex, true, nowMs);
      return { ok: true, state: res.state, effects: res.effects, value: undefined };
    }

    case TableActionType.RAISE: {
      if (next.currentStreetBet === 0) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Use BET when current street bet is 0',
        };
      }
      if (
        actor.actedThisStreet &&
        actor.lastFullBetAtAct === next.lastFullBetLevel &&
        actor.roundBet >= next.lastFullBetLevel
      ) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Betting was not reopened by a full raise; only CALL or FOLD allowed',
        };
      }

      const maxPossible = actor.roundBet + actor.chips;
      if (maxPossible <= next.currentStreetBet) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: 'Not enough chips to raise; use CALL/ALL_IN',
        };
      }

      const minFullRaiseTo = next.currentStreetBet + next.minRaise;
      const defaultRaiseTo = Math.min(maxPossible, minFullRaiseTo);
      const targetRaiseTo = amount > 0 ? amount : defaultRaiseTo;

      if (targetRaiseTo > maxPossible) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: `Cannot raise to ${targetRaiseTo} with max possible ${maxPossible}`,
        };
      }
      if (targetRaiseTo < minFullRaiseTo && targetRaiseTo !== maxPossible) {
        return {
          ok: false,
          code: RejectionCode.INVALID_INPUT,
          message: `Minimum raise is to ${minFullRaiseTo} (or all-in ${maxPossible})`,
        };
      }

      const debit = targetRaiseTo - actor.roundBet;
      const raiseIncrement = targetRaiseTo - next.currentStreetBet;
      const isFullRaise = raiseIncrement >= next.minRaise;

      actor.chips -= debit;
      actor.totalBet += debit;
      actor.roundBet = targetRaiseTo;
      next.pot += debit;
      next.currentStreetBet = targetRaiseTo;

      if (isFullRaise) {
        next.minRaise = raiseIncrement;
        next.lastFullBetLevel = targetRaiseTo;
        for (const s of next.seats) {
          if (s.status === SeatStatus.SEAT_ACTIVE) {
            s.actedThisStreet = s.seatIndex === actor.seatIndex;
          }
        }
      } else {
        // Short all-in does not reopen for players who already acted at lastFullBetLevel
        actor.actedThisStreet = true;
      }

      actor.lastFullBetAtAct = next.lastFullBetLevel;
      if (actor.chips === 0) {
        actor.status = SeatStatus.SEAT_ALL_IN;
        actor.lastAction = `ALL-IN ${targetRaiseTo}`;
      } else {
        actor.lastAction = `RAISE ${targetRaiseTo}`;
      }
      const res = advanceAfterAction(next, actor.seatIndex, true, nowMs);
      return { ok: true, state: res.state, effects: res.effects, value: undefined };
    }

    case TableActionType.ALL_IN: {
      if (actor.chips <= 0) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: 'No chips left to go ALL_IN',
        };
      }
      const debit = actor.chips;
      const newRoundBet = actor.roundBet + debit;
      actor.chips = 0;
      actor.totalBet += debit;
      actor.roundBet = newRoundBet;
      next.pot += debit;
      actor.status = SeatStatus.SEAT_ALL_IN;
      actor.actedThisStreet = true;
      actor.lastAction = `ALL-IN ${newRoundBet}`;

      if (newRoundBet > next.currentStreetBet) {
        const increment = newRoundBet - next.currentStreetBet;
        const isFullRaise = increment >= next.minRaise;
        next.currentStreetBet = newRoundBet;
        if (isFullRaise) {
          next.minRaise = Math.max(next.config.bigBlind, increment);
          next.lastFullBetLevel = newRoundBet;
          for (const s of next.seats) {
            if (s.status === SeatStatus.SEAT_ACTIVE) {
              s.actedThisStreet = false;
            }
          }
        }
      }
      actor.lastFullBetAtAct = next.lastFullBetLevel;
      const res = advanceAfterAction(next, actor.seatIndex, true, nowMs);
      return { ok: true, state: res.state, effects: res.effects, value: undefined };
    }

    default:
      return {
        ok: false,
        code: RejectionCode.INVALID_ACTION,
        message: `Unsupported Hold'em table action: ${params.action}`,
      };
  }
}

export function handleHoldemTurnTimeout(
  current: HoldemTableState,
  nowMs = Date.now()
): HoldemFsmResult {
  if (current.state !== TeenPattiState.BETTING_LOOP) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `No active Hold'em timer expected in state ${TeenPattiState[current.state]}`,
    };
  }
  const active = current.seats[current.activeSeatIndex];
  if (!active || active.status !== SeatStatus.SEAT_ACTIVE) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: 'No active player to timeout in BETTING_LOOP',
    };
  }

  // If player can check for free on timeout, auto-check; otherwise fold
  const canCheck = active.roundBet >= current.currentStreetBet;
  return applyHoldemAction(
    current,
    active.playerId,
    {
      handId: current.handId,
      action: canCheck ? TableActionType.CHECK : TableActionType.PACK_FOLD,
    },
    nowMs
  );
}

/**
 * Strict Fog-of-War snapshot builder for Texas Hold'em:
 * - Owning seated player always sees their own 2 hole cards once dealt.
 * - Opponents & spectators NEVER receive unrevealed hole card ranks/suits until SHOWDOWN/POT_SETTLEMENT.
 */
export function projectHoldemSnapshotForViewer(
  state: HoldemTableState,
  viewerPlayerId: string | null,
  nowMs = Date.now()
): EvtTableSnapshot {
  const isShowdown =
    state.state === TeenPattiState.SHOWDOWN ||
    state.state === TeenPattiState.POT_SETTLEMENT;

  const seats: SeatSnapshot[] = state.seats.map((s) => {
    const isViewerSeat = viewerPlayerId !== null && s.playerId === viewerPlayerId;
    const canSeeCards =
      s.holeCards.length === 2 &&
      (isViewerSeat || (isShowdown && s.showdownRevealed));

    const cards: ProtoCard[] =
      s.holeCards.length === 0
        ? []
        : canSeeCards
        ? s.holeCards.map((c) => ({ ...c, faceUp: true }))
        : s.holeCards.map(() => ({ ...MASKED_CARD }));

    return {
      seatIndex: s.seatIndex,
      playerId: s.playerId,
      displayName: s.displayName,
      status: s.status,
      chips: s.chips,
      totalBet: s.totalBet,
      isSeen: s.isSeen,
      blindTurnsUsed: 0,
      clientSeed: s.clientSeed,
      cards,
      handCategory: isShowdown && s.showdownRevealed ? s.handCategory : '',
      roundBet: s.roundBet,
      lastAction: s.lastAction,
    };
  });

  const turnRemainingMs =
    state.turnExpiresAtMs > 0 ? Math.max(0, state.turnExpiresAtMs - nowMs) : 0;

  return {
    state: state.state,
    handId: state.handId,
    nonce: state.nonce,
    bootAmount: state.config.bigBlind,
    pot: state.pot,
    currentBlindStake: state.config.bigBlind,
    dealerSeatIndex: state.dealerSeatIndex,
    activeSeatIndex: state.activeSeatIndex,
    turnExpiresAtMs: state.turnExpiresAtMs,
    turnRemainingMs,
    serverSeedHash: state.serverSeedHash,
    seats,
    spectatorCount: state.spectatorIds.length,
    maxSeats: state.config.maxSeats,
    maxBlindTurns: 0,
    maxBlindStake: 0,
    gameType: GameType.TEXAS_HOLDEM,
    street: state.street,
    communityCards: state.communityCards.map((c) => ({ ...c, faceUp: true })),
    smallBlind: state.config.smallBlind,
    bigBlind: state.config.bigBlind,
    currentStreetBet: state.currentStreetBet,
    minRaise: state.minRaise,
    smallBlindSeatIndex: state.smallBlindSeatIndex,
    bigBlindSeatIndex: state.bigBlindSeatIndex,
    dealerStatus: state.dealerStatus,
  };
}
