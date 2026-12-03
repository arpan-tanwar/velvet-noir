import {
  CardRank,
  CardSuit,
  EvtPotSettlement,
  EvtSeedCommitment,
  EvtSeedReveal,
  EvtSideshowPrompt,
  EvtSideshowResolved,
  EvtTableSnapshot,
  GameType,
  PotAward,
  ProtoCard,
  RejectionCode,
  SeatSnapshot,
  SeatStatus,
  ShowdownHand,
  TableActionType,
  TeenPattiState,
  TeenPattiVariant,
} from '@velvet-noir/shared-protocol';
import {
  SeatClientSeedInput,
  generateServerSeed,
  provablyFairShuffle,
  sanitizeClientSeed,
} from '../crypto/provablyFairShuffle';
import { evaluateTeenPattiVariantHand } from './handEvaluator';

export interface TeenPattiTableConfig {
  tableId: string;
  variant: TeenPattiVariant;
  maxSeats: number;
  minPlayers: number;
  bootAmount: number;
  maxBlindTurns: number;
  maxBlindStake: number;
  potLimit: number;
  minBuyIn: number;
  maxBuyIn: number;
  turnTimeoutMs: number;
  sideshowTimeoutMs: number;
}

export const DEFAULT_TEEN_PATTI_CONFIG: TeenPattiTableConfig = {
  tableId: 'teen-patti-1',
  variant: TeenPattiVariant.CLASSIC,
  maxSeats: 5,
  minPlayers: 2,
  bootAmount: 20,
  maxBlindTurns: 4,
  maxBlindStake: 1280,
  potLimit: 20480,
  minBuyIn: 100,
  maxBuyIn: 50000,
  turnTimeoutMs: 30_000,
  sideshowTimeoutMs: 20_000,
};

export interface InternalSeatState {
  seatIndex: number;
  playerId: string;
  displayName: string;
  status: SeatStatus;
  chips: number;
  totalBet: number;
  isSeen: boolean;
  blindTurnsUsed: number;
  clientSeed: string;
  holeCards: ProtoCard[];
  pendingLeave: boolean;
  showdownRevealed: boolean;
  handCategory: string;
  handScore: number;
  lastAction?: string;
}

export interface InternalSideshowState {
  requesterSeatIndex: number;
  targetSeatIndex: number;
  startedAtMs: number;
  expiresAtMs: number;
}

export interface TeenPattiTableState {
  config: TeenPattiTableConfig;
  state: TeenPattiState;
  handId: string;
  nonce: number;
  pot: number;
  currentBlindStake: number;
  dealerSeatIndex: number;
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
  hukamWildCard: ProtoCard | null;
  seats: InternalSeatState[];
  sideshow: InternalSideshowState | null;
  spectatorIds: string[];
  lastSettlement: EvtPotSettlement | null;
  lastSeedReveal: EvtSeedReveal | null;
  updatedAtMs: number;
}

export interface TransitionSideEffects {
  seedCommitment?: EvtSeedCommitment;
  sideshowPrompt?: EvtSideshowPrompt;
  sideshowResolved?: {
    event: EvtSideshowResolved;
    participantPlayerIds: [string, string];
  };
  potSettlement?: EvtPotSettlement;
  seedReveal?: EvtSeedReveal;
}

export type FsmResult<T = void> =
  | {
      ok: true;
      state: TeenPattiTableState;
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

function cloneState(s: TeenPattiTableState): TeenPattiTableState {
  return structuredClone(s);
}

function createEmptySeat(seatIndex: number): InternalSeatState {
  return {
    seatIndex,
    playerId: '',
    displayName: '',
    status: SeatStatus.SEAT_EMPTY,
    chips: 0,
    totalBet: 0,
    isSeen: false,
    blindTurnsUsed: 0,
    clientSeed: '',
    holeCards: [],
    pendingLeave: false,
    showdownRevealed: false,
    handCategory: '',
    handScore: 0,
  };
}

export function createInitialTeenPattiTable(
  partialConfig: Partial<TeenPattiTableConfig> = {},
  nowMs = Date.now()
): TeenPattiTableState {
  const config: TeenPattiTableConfig = {
    ...DEFAULT_TEEN_PATTI_CONFIG,
    ...partialConfig,
  };
  const seats: InternalSeatState[] = [];
  for (let i = 0; i < config.maxSeats; i++) {
    seats.push(createEmptySeat(i));
  }
  const initialNext = generateServerSeed();

  return {
    config,
    state: TeenPattiState.IDLE,
    handId: '',
    nonce: 0,
    pot: 0,
    currentBlindStake: config.bootAmount,
    dealerSeatIndex: -1,
    activeSeatIndex: -1,
    turnStartedAtMs: 0,
    turnExpiresAtMs: 0,
    serverSeedHex: '',
    serverSeedHash: initialNext.serverSeedHash,
    nextServerSeedHex: initialNext.serverSeedHex,
    nextServerSeedHash: initialNext.serverSeedHash,
    concatenatedClientSeeds: '',
    shuffledDeck: [],
    hukamWildCard: null,
    seats,
    sideshow: null,
    spectatorIds: [],
    lastSettlement: null,
    lastSeedReveal: null,
    updatedAtMs: nowMs,
  };
}

function isHandParticipant(seat: InternalSeatState): boolean {
  return (
    seat.status === SeatStatus.SEAT_ACTIVE ||
    seat.status === SeatStatus.SEAT_ALL_IN
  );
}

function getParticipantSeats(state: TeenPattiTableState): InternalSeatState[] {
  return state.seats.filter(isHandParticipant);
}

function getBettingSeats(state: TeenPattiTableState): InternalSeatState[] {
  return state.seats.filter((s) => s.status === SeatStatus.SEAT_ACTIVE);
}

function findNextSeatClockwise(
  seats: readonly InternalSeatState[],
  fromSeatIndex: number,
  predicate: (s: InternalSeatState) => boolean
): InternalSeatState | null {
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

function findPrevSeatClockwise(
  seats: readonly InternalSeatState[],
  fromSeatIndex: number,
  predicate: (s: InternalSeatState) => boolean
): InternalSeatState | null {
  const n = seats.length;
  for (let offset = 1; offset <= n; offset++) {
    const idx = (fromSeatIndex - offset + n) % n;
    const candidate = seats[idx];
    if (predicate(candidate)) {
      return candidate;
    }
  }
  return null;
}

function getEligibleIdleSeats(state: TeenPattiTableState): InternalSeatState[] {
  return state.seats.filter(
    (s) =>
      s.status !== SeatStatus.SEAT_EMPTY &&
      !s.pendingLeave &&
      s.chips >= state.config.bootAmount
  );
}

export function canStartHand(state: TeenPattiTableState): boolean {
  return (
    state.state === TeenPattiState.IDLE &&
    getEligibleIdleSeats(state).length >= state.config.minPlayers
  );
}

/**
 * Seats a player via REQ_SIT_AT_SEAT. Server enforces seat bounds, occupancy,
 * duplicate-seat checks, and buy-in limits (Zero Client Trust).
 */
export function sitPlayerAtSeat(
  current: TeenPattiTableState,
  playerId: string,
  displayName: string,
  seatIndex: number,
  buyInChips: number,
  clientSeed: string,
  nowMs = Date.now()
): FsmResult {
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
  nextSeat.isSeen = false;
  nextSeat.blindTurnsUsed = 0;
  nextSeat.clientSeed = sanitizeClientSeed(clientSeed, `seat-${seatIndex}-${playerId}`);
  nextSeat.holeCards = [];
  nextSeat.pendingLeave = false;
  nextSeat.showdownRevealed = false;
  nextSeat.handCategory = '';
  nextSeat.handScore = 0;
  next.spectatorIds = next.spectatorIds.filter((id) => id !== playerId);
  next.updatedAtMs = nowMs;

  return { ok: true, state: next, effects: {}, value: undefined };
}

/**
 * Registers or removes a sideline spectator.
 */
export function addSpectator(
  current: TeenPattiTableState,
  playerId: string,
  nowMs = Date.now()
): TeenPattiTableState {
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

export function removeSpectator(
  current: TeenPattiTableState,
  playerId: string,
  nowMs = Date.now()
): TeenPattiTableState {
  if (!current.spectatorIds.includes(playerId)) return current;
  const next = cloneState(current);
  next.spectatorIds = next.spectatorIds.filter((id) => id !== playerId);
  next.updatedAtMs = nowMs;
  return next;
}

/**
 * Handles REQ_LEAVE_SEAT. If seated in an active hand, folds cleanly first;
 * if IDLE or waiting/folded, vacates immediately or defers cleanup until settlement.
 */
export function leavePlayerSeat(
  current: TeenPattiTableState,
  playerId: string,
  nowMs = Date.now()
): FsmResult<{ refundedChips: number }> {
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

  // Player is active/all-in in the middle of a hand -> fold if active, mark pendingLeave
  const next = cloneState(current);
  const target = next.seats[seat.seatIndex];
  target.pendingLeave = true;

  if (target.status === SeatStatus.SEAT_ACTIVE) {
    target.status = SeatStatus.SEAT_FOLDED;
    if (
      next.state === TeenPattiState.SIDESHOW_PENDING &&
      next.sideshow &&
      (next.sideshow.requesterSeatIndex === target.seatIndex ||
        next.sideshow.targetSeatIndex === target.seatIndex)
    ) {
      next.sideshow = null;
      next.state = TeenPattiState.BETTING_LOOP;
    }

    const postFold = advanceAfterFoldOrBet(next, target.seatIndex, nowMs);
    return {
      ok: true,
      state: postFold.state,
      effects: postFold.effects,
      value: { refundedChips: 0 },
    };
  }

  next.updatedAtMs = nowMs;
  return { ok: true, state: next, effects: {}, value: { refundedChips: 0 } };
}

/**
 * Transition: IDLE -> BOOT_COLLECTION
 * Generates 256-bit server_seed via hardware entropy, hashes to SHA-256 commitment,
 * rotates dealer clockwise, and collects boot from each eligible seat.
 */
export function startBootCollection(
  current: TeenPattiTableState,
  nowMs = Date.now()
): FsmResult {
  if (current.state !== TeenPattiState.IDLE) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot enter BOOT_COLLECTION from state ${TeenPattiState[current.state]}`,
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
  next.currentBlindStake = next.config.bootAmount;
  next.sideshow = null;
  next.lastSettlement = null;
  next.lastSeedReveal = null;

  // Consume pre-committed server_seed + roll fresh commitment for the hand after next.
  const committed =
    current.nextServerSeedHex && current.nextServerSeedHash
      ? { serverSeedHex: current.nextServerSeedHex, serverSeedHash: current.nextServerSeedHash }
      : generateServerSeed();
  next.serverSeedHex = committed.serverSeedHex;
  next.serverSeedHash = committed.serverSeedHash;
  const upcoming = generateServerSeed();
  next.nextServerSeedHex = upcoming.serverSeedHex;
  next.nextServerSeedHash = upcoming.serverSeedHash;

  // Rotate dealer button clockwise among eligible seats
  const prevDealer = next.dealerSeatIndex;
  const nextDealer =
    prevDealer >= 0
      ? findNextSeatClockwise(
          next.seats,
          prevDealer,
          (s) =>
            s.status !== SeatStatus.SEAT_EMPTY &&
            !s.pendingLeave &&
            s.chips >= next.config.bootAmount
        )
      : eligible[0];
  next.dealerSeatIndex = nextDealer ? nextDealer.seatIndex : eligible[0].seatIndex;

  // Collect boot from all eligible seats; mark underfunded seats as WAITING
  const seatedClientSeeds: SeatClientSeedInput[] = [];
  for (const seat of next.seats) {
    if (seat.status === SeatStatus.SEAT_EMPTY) continue;
    seat.totalBet = 0;
    seat.isSeen = false;
    seat.blindTurnsUsed = 0;
    seat.holeCards = [];
    seat.showdownRevealed = false;
    seat.handCategory = '';
    seat.handScore = 0;

    if (!seat.pendingLeave && seat.chips >= next.config.bootAmount) {
      seat.chips -= next.config.bootAmount;
      seat.totalBet = next.config.bootAmount;
      next.pot += next.config.bootAmount;
      seat.status = SeatStatus.SEAT_ACTIVE;
      seat.lastAction = `BOOT ${next.config.bootAmount}`;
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
    }
  }

  next.state = TeenPattiState.BOOT_COLLECTION;
  next.activeSeatIndex = -1;
  next.turnStartedAtMs = 0;
  next.turnExpiresAtMs = 0;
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
 * Transition: BOOT_COLLECTION -> DEAL_3_CARDS
 * Concatenates server_seed + seated client_seeds into HMAC-SHA512 digest stream
 * to perform unbiased Fisher-Yates permutation and deal 3 cards per active seat.
 */
export function dealThreeCards(
  current: TeenPattiTableState,
  nowMs = Date.now()
): FsmResult {
  if (current.state !== TeenPattiState.BOOT_COLLECTION) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot enter DEAL_3_CARDS from state ${TeenPattiState[current.state]}`,
    };
  }

  const active = getParticipantSeats(current);
  if (active.length < current.config.minPlayers) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: 'Insufficient active players after boot collection',
    };
  }

  const next = cloneState(current);
  const seatedSeeds: SeatClientSeedInput[] = getParticipantSeats(next).map((s) => ({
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

  // Deal 3 cards round-robin clockwise starting left of dealer
  const dealOrder: InternalSeatState[] = [];
  let cursor = next.dealerSeatIndex;
  for (let i = 0; i < next.config.maxSeats; i++) {
    const nxt = findNextSeatClockwise(next.seats, cursor, isHandParticipant);
    if (!nxt || dealOrder.some((s) => s.seatIndex === nxt.seatIndex)) break;
    dealOrder.push(nxt);
    cursor = nxt.seatIndex;
  }

  let deckIdx = 0;
  if (next.config.variant === TeenPattiVariant.HUKAM) {
    next.hukamWildCard = { ...next.shuffledDeck[deckIdx], faceUp: true };
    deckIdx += 1;
  } else {
    next.hukamWildCard = null;
  }

  for (let round = 0; round < 3; round++) {
    for (const seat of dealOrder) {
      seat.holeCards.push({ ...next.shuffledDeck[deckIdx], faceUp: false });
      deckIdx += 1;
    }
  }

  next.state = TeenPattiState.DEAL_3_CARDS;
  next.updatedAtMs = nowMs;

  return { ok: true, state: next, effects: {}, value: undefined };
}

/**
 * Transition: DEAL_3_CARDS -> BETTING_LOOP
 * Activates the first player clockwise left of dealer and initializes turn timer.
 */
export function startBettingLoop(
  current: TeenPattiTableState,
  nowMs = Date.now()
): FsmResult {
  if (current.state !== TeenPattiState.DEAL_3_CARDS) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot enter BETTING_LOOP from state ${TeenPattiState[current.state]}`,
    };
  }

  const next = cloneState(current);
  const bettingSeats = getBettingSeats(next);
  if (bettingSeats.length === 0) {
    // Edge case: every player went all-in on the boot itself -> immediate SHOWDOWN
    return enterShowdown(
      { ...next, state: TeenPattiState.BETTING_LOOP },
      nowMs
    );
  }

  const firstActor = findNextSeatClockwise(
    next.seats,
    next.dealerSeatIndex,
    (s) => s.status === SeatStatus.SEAT_ACTIVE
  );
  if (!firstActor) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: 'No active player available to begin betting',
    };
  }

  next.state = TeenPattiState.BETTING_LOOP;
  next.activeSeatIndex = firstActor.seatIndex;
  next.turnStartedAtMs = nowMs;
  next.turnExpiresAtMs = nowMs + next.config.turnTimeoutMs;
  next.updatedAtMs = nowMs;

  return { ok: true, state: next, effects: {}, value: undefined };
}

function advanceAfterFoldOrBet(
  next: TeenPattiTableState,
  actingSeatIndex: number,
  nowMs: number
): { state: TeenPattiTableState; effects: TransitionSideEffects } {
  const participants = getParticipantSeats(next);
  if (participants.length <= 1) {
    // Only 1 non-folded player remains -> immediate POT_SETTLEMENT (won by fold!)
    const settled = settlePotInternal(next, true, nowMs);
    return { state: settled.state, effects: settled.effects };
  }

  // Pot limit check triggers automatic SHOWDOWN
  if (next.config.potLimit > 0 && next.pot >= next.config.potLimit) {
    const showdown = enterShowdownInternal(next, nowMs);
    return { state: showdown, effects: {} };
  }

  const bettingSeats = getBettingSeats(next);
  if (bettingSeats.length === 0) {
    // Everyone remaining is ALL_IN -> SHOWDOWN
    const showdown = enterShowdownInternal(next, nowMs);
    return { state: showdown, effects: {} };
  }

  if (bettingSeats.length === 1) {
    const soleActive = bettingSeats[0];
    const maxAllInBet = Math.max(
      0,
      ...participants
        .filter((p) => p.status === SeatStatus.SEAT_ALL_IN)
        .map((p) => p.totalBet)
    );
    if (soleActive.totalBet >= maxAllInBet) {
      const showdown = enterShowdownInternal(next, nowMs);
      return { state: showdown, effects: {} };
    }
  }

  const nextActor = findNextSeatClockwise(
    next.seats,
    actingSeatIndex,
    (s) => s.status === SeatStatus.SEAT_ACTIVE
  );

  if (!nextActor) {
    const showdown = enterShowdownInternal(next, nowMs);
    return { state: showdown, effects: {} };
  }

  next.state = TeenPattiState.BETTING_LOOP;
  next.activeSeatIndex = nextActor.seatIndex;
  next.turnStartedAtMs = nowMs;
  next.turnExpiresAtMs = nowMs + next.config.turnTimeoutMs;
  next.updatedAtMs = nowMs;

  return { state: next, effects: {} };
}

function evaluateSeatForTable(
  state: TeenPattiTableState,
  cards: readonly ProtoCard[]
) {
  return evaluateTeenPattiVariantHand(cards, {
    variant: state.config.variant,
    hukamRank: state.hukamWildCard?.rank,
  });
}

function enterShowdownInternal(
  next: TeenPattiTableState,
  nowMs: number
): TeenPattiTableState {
  next.state = TeenPattiState.SHOWDOWN;
  next.sideshow = null;
  next.activeSeatIndex = -1;
  next.turnStartedAtMs = 0;
  next.turnExpiresAtMs = 0;

  for (const seat of next.seats) {
    if (isHandParticipant(seat) && seat.holeCards.length === 3) {
      seat.showdownRevealed = true;
      seat.holeCards = seat.holeCards.map((c) => ({ ...c, faceUp: true }));
      const evalRes = evaluateSeatForTable(next, seat.holeCards);
      seat.handCategory = evalRes.categoryLabel;
      seat.handScore = evalRes.score;
    }
  }

  next.updatedAtMs = nowMs;
  return next;
}

/**
 * Transition: BETTING_LOOP -> SHOWDOWN
 */
export function enterShowdown(
  current: TeenPattiTableState,
  nowMs = Date.now()
): FsmResult {
  if (
    current.state !== TeenPattiState.BETTING_LOOP &&
    current.state !== TeenPattiState.SIDESHOW_PENDING
  ) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot enter SHOWDOWN from state ${TeenPattiState[current.state]}`,
    };
  }
  const next = enterShowdownInternal(cloneState(current), nowMs);
  return { ok: true, state: next, effects: {}, value: undefined };
}

function computeSidePotAwards(state: TeenPattiTableState): PotAward[] {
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

  // Fallback if everyone folded leaving 1 participant with 0 edge slices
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
        c.handScore > 0 ? c.handScore : evaluateSeatForTable(state, c.holeCards).score;
      if (score > bestScore) {
        bestScore = score;
        winners = [c.seatIndex];
      } else if (score === bestScore) {
        winners.push(c.seatIndex);
      }
    }

    // Order winners clockwise starting left of dealer for odd-chip distribution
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

function settlePotInternal(
  next: TeenPattiTableState,
  wonByFold: boolean,
  nowMs: number
): { state: TeenPattiTableState; effects: TransitionSideEffects } {
  next.state = TeenPattiState.POT_SETTLEMENT;
  next.sideshow = null;
  next.activeSeatIndex = -1;
  next.turnStartedAtMs = 0;
  next.turnExpiresAtMs = 0;

  const participants = getParticipantSeats(next);
  const showdownHands: ShowdownHand[] = [];

  if (!wonByFold) {
    for (const seat of participants) {
      if (seat.holeCards.length === 3) {
        const evalRes = evaluateSeatForTable(next, seat.holeCards);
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
    : computeSidePotAwards(next);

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

/**
 * Transition: SHOWDOWN -> POT_SETTLEMENT
 */
export function settlePot(
  current: TeenPattiTableState,
  nowMs = Date.now()
): FsmResult {
  if (current.state !== TeenPattiState.SHOWDOWN) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot enter POT_SETTLEMENT from state ${TeenPattiState[current.state]}`,
    };
  }
  const settled = settlePotInternal(cloneState(current), false, nowMs);
  return {
    ok: true,
    state: settled.state,
    effects: settled.effects,
    value: undefined,
  };
}

/**
 * Transition: POT_SETTLEMENT -> IDLE
 * Clears transient per-hand fields and vacates pendingLeave seats.
 */
export function finishHandToIdle(
  current: TeenPattiTableState,
  nowMs = Date.now()
): FsmResult<{ departedPlayers: Array<{ playerId: string; chips: number }> }> {
  if (current.state !== TeenPattiState.POT_SETTLEMENT) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Cannot transition to IDLE from state ${TeenPattiState[current.state]}`,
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
      s.isSeen = false;
      s.blindTurnsUsed = 0;
      s.holeCards = [];
      s.showdownRevealed = false;
      s.handCategory = '';
      s.handScore = 0;
      s.lastAction = '';
    }
  }

  next.state = TeenPattiState.IDLE;
  next.handId = '';
  next.pot = 0;
  next.currentBlindStake = next.config.bootAmount;
  next.activeSeatIndex = -1;
  next.turnStartedAtMs = 0;
  next.turnExpiresAtMs = 0;
  next.serverSeedHex = '';
  next.serverSeedHash = '';
  next.concatenatedClientSeeds = '';
  next.shuffledDeck = [];
  next.sideshow = null;
  next.updatedAtMs = nowMs;

  return {
    ok: true,
    state: next,
    effects: {},
    value: { departedPlayers },
  };
}

/**
 * Authoritatively processes a zero-trust REQ_TABLE_ACTION intent packet.
 */
export function applyTableAction(
  current: TeenPattiTableState,
  playerId: string,
  params: {
    handId: string;
    action: TableActionType;
    amount?: number;
    acceptSideshow?: boolean;
    clientSeed?: string;
  },
  nowMs = Date.now()
): FsmResult {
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

  // SET_CLIENT_SEED is strictly only permitted in IDLE before the hand's seed commitment!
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

  // Validate handId when in an active hand
  if (params.handId && params.handId !== current.handId) {
    return {
      ok: false,
      code: RejectionCode.STALE_HAND,
      message: `Stale hand_id '${params.handId}', active hand is '${current.handId}'`,
    };
  }

  // SIDESHOW_PENDING accepts ONLY RESPOND_SIDESHOW from sideshow target
  if (current.state === TeenPattiState.SIDESHOW_PENDING) {
    if (params.action !== TableActionType.RESPOND_SIDESHOW) {
      return {
        ok: false,
        code: RejectionCode.INVALID_STATE,
        message: 'Only RESPOND_SIDESHOW is valid during SIDESHOW_PENDING',
      };
    }
    if (!current.sideshow || seat.seatIndex !== current.sideshow.targetSeatIndex) {
      return {
        ok: false,
        code: RejectionCode.NOT_YOUR_TURN,
        message: 'Only the sideshow target player can respond',
      };
    }
    return resolveSideshowResponse(
      current,
      Boolean(params.acceptSideshow),
      nowMs
    );
  }

  if (current.state !== TeenPattiState.BETTING_LOOP) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: `Table action rejected in state ${TeenPattiState[current.state]}`,
    };
  }

  // PEEK_CARDS may be triggered by any active participant in BETTING_LOOP
  if (params.action === TableActionType.PEEK_CARDS) {
    if (seat.status !== SeatStatus.SEAT_ACTIVE) {
      return {
        ok: false,
        code: RejectionCode.INVALID_ACTION,
        message: 'Only active non-folded players can peek at cards',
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

  // All remaining actions require it to be the player's turn
  if (seat.seatIndex !== current.activeSeatIndex || seat.status !== SeatStatus.SEAT_ACTIVE) {
    return {
      ok: false,
      code: RejectionCode.NOT_YOUR_TURN,
      message: `Not your turn; active seat is ${current.activeSeatIndex}`,
    };
  }

  const next = cloneState(current);
  const actor = next.seats[seat.seatIndex];

  switch (params.action) {
    case TableActionType.PACK_FOLD: {
      actor.status = SeatStatus.SEAT_FOLDED;
      actor.lastAction = 'FOLD';
      const res = advanceAfterFoldOrBet(next, actor.seatIndex, nowMs);
      return { ok: true, state: res.state, effects: res.effects, value: undefined };
    }

    case TableActionType.CALL_BLIND: {
      if (actor.isSeen) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Seen players must play CHAAL or RAISE_CHAAL, not CALL_BLIND',
        };
      }
      if (actor.blindTurnsUsed >= next.config.maxBlindTurns) {
        return {
          ok: false,
          code: RejectionCode.BLIND_LIMIT_REACHED,
          message: `Maximum ${next.config.maxBlindTurns} blind turns reached; must PEEK_CARDS first`,
        };
      }
      const required = next.currentBlindStake;
      if (amount > 0 && amount !== required) {
        return {
          ok: false,
          code: RejectionCode.INVALID_INPUT,
          message: `Blind call requires exact stake ${required}`,
        };
      }
      const debit = Math.min(actor.chips, required);
      if (debit <= 0) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: 'No chips remaining to call blind',
        };
      }
      actor.chips -= debit;
      actor.totalBet += debit;
      next.pot += debit;
      actor.blindTurnsUsed += 1;
      actor.lastAction = `BLIND ${debit}`;
      if (actor.chips === 0) actor.status = SeatStatus.SEAT_ALL_IN;
      const res = advanceAfterFoldOrBet(next, actor.seatIndex, nowMs);
      return { ok: true, state: res.state, effects: res.effects, value: undefined };
    }

    case TableActionType.RAISE_BLIND: {
      if (actor.isSeen) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Seen players cannot RAISE_BLIND',
        };
      }
      if (actor.blindTurnsUsed >= next.config.maxBlindTurns) {
        return {
          ok: false,
          code: RejectionCode.BLIND_LIMIT_REACHED,
          message: `Maximum ${next.config.maxBlindTurns} blind turns reached; must PEEK_CARDS first`,
        };
      }
      if (next.currentBlindStake >= next.config.maxBlindStake) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: `Blind stake already at table cap ${next.config.maxBlindStake}`,
        };
      }
      const raisedBlindStake = Math.min(
        next.config.maxBlindStake,
        next.currentBlindStake * 2
      );
      if (amount > 0 && amount !== raisedBlindStake) {
        return {
          ok: false,
          code: RejectionCode.INVALID_INPUT,
          message: `Blind raise requires exact stake ${raisedBlindStake}`,
        };
      }
      if (actor.chips < raisedBlindStake) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: `Need ${raisedBlindStake} chips to raise blind (have ${actor.chips})`,
        };
      }
      actor.chips -= raisedBlindStake;
      actor.totalBet += raisedBlindStake;
      next.pot += raisedBlindStake;
      next.currentBlindStake = raisedBlindStake;
      actor.blindTurnsUsed += 1;
      actor.lastAction = `RAISE ${raisedBlindStake}`;
      if (actor.chips === 0) actor.status = SeatStatus.SEAT_ALL_IN;
      const res = advanceAfterFoldOrBet(next, actor.seatIndex, nowMs);
      return { ok: true, state: res.state, effects: res.effects, value: undefined };
    }

    case TableActionType.CHAAL: {
      if (!actor.isSeen) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Blind players must CALL_BLIND or PEEK_CARDS before CHAAL',
        };
      }
      const required = next.currentBlindStake * 2;
      if (amount > 0 && amount !== required) {
        return {
          ok: false,
          code: RejectionCode.INVALID_INPUT,
          message: `Chaal requires exact stake ${required}`,
        };
      }
      const debit = Math.min(actor.chips, required);
      if (debit <= 0) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: 'No chips remaining to play Chaal',
        };
      }
      actor.chips -= debit;
      actor.totalBet += debit;
      next.pot += debit;
      actor.lastAction = `CHAAL ${debit}`;
      if (actor.chips === 0) actor.status = SeatStatus.SEAT_ALL_IN;
      const res = advanceAfterFoldOrBet(next, actor.seatIndex, nowMs);
      return { ok: true, state: res.state, effects: res.effects, value: undefined };
    }

    case TableActionType.RAISE_CHAAL: {
      if (!actor.isSeen) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: 'Blind players must PEEK_CARDS before RAISE_CHAAL',
        };
      }
      if (next.currentBlindStake >= next.config.maxBlindStake) {
        return {
          ok: false,
          code: RejectionCode.INVALID_ACTION,
          message: `Stake already at table cap ${next.config.maxBlindStake}`,
        };
      }
      const raisedBlindStake = Math.min(
        next.config.maxBlindStake,
        next.currentBlindStake * 2
      );
      const required = raisedBlindStake * 2;
      if (amount > 0 && amount !== required) {
        return {
          ok: false,
          code: RejectionCode.INVALID_INPUT,
          message: `Raise Chaal requires exact stake ${required}`,
        };
      }
      if (actor.chips < required) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: `Need ${required} chips to raise Chaal (have ${actor.chips})`,
        };
      }
      actor.chips -= required;
      actor.totalBet += required;
      next.pot += required;
      next.currentBlindStake = raisedBlindStake;
      actor.lastAction = `RAISE ${required}`;
      if (actor.chips === 0) actor.status = SeatStatus.SEAT_ALL_IN;
      const res = advanceAfterFoldOrBet(next, actor.seatIndex, nowMs);
      return { ok: true, state: res.state, effects: res.effects, value: undefined };
    }

    case TableActionType.REQUEST_SIDESHOW: {
      const participants = getParticipantSeats(next);
      if (participants.length <= 2) {
        return {
          ok: false,
          code: RejectionCode.SIDESHOW_NOT_ALLOWED,
          message: 'Sideshow requires more than 2 players; use SHOW heads-up',
        };
      }
      if (!actor.isSeen) {
        return {
          ok: false,
          code: RejectionCode.SIDESHOW_NOT_ALLOWED,
          message: 'Requester must be Seen to request a Sideshow',
        };
      }
      const prevActive = findPrevSeatClockwise(
        next.seats,
        actor.seatIndex,
        (s) => s.status === SeatStatus.SEAT_ACTIVE
      );
      if (!prevActive || prevActive.seatIndex === actor.seatIndex || !prevActive.isSeen) {
        return {
          ok: false,
          code: RejectionCode.SIDESHOW_NOT_ALLOWED,
          message: 'Previous active player must also be Seen for a Sideshow',
        };
      }

      const fee = next.currentBlindStake * 2;
      if (amount > 0 && amount !== fee) {
        return {
          ok: false,
          code: RejectionCode.INVALID_INPUT,
          message: `Sideshow fee must equal Chaal ${fee}`,
        };
      }
      const debit = Math.min(actor.chips, fee);
      if (debit <= 0) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: 'Insufficient chips for Sideshow',
        };
      }
      actor.chips -= debit;
      actor.totalBet += debit;
      next.pot += debit;
      actor.lastAction = `CHAAL ${debit}`;
      if (actor.chips === 0) actor.status = SeatStatus.SEAT_ALL_IN;

      const expiresAtMs = nowMs + next.config.sideshowTimeoutMs;
      next.state = TeenPattiState.SIDESHOW_PENDING;
      next.activeSeatIndex = prevActive.seatIndex;
      next.turnStartedAtMs = nowMs;
      next.turnExpiresAtMs = expiresAtMs;
      next.sideshow = {
        requesterSeatIndex: actor.seatIndex,
        targetSeatIndex: prevActive.seatIndex,
        startedAtMs: nowMs,
        expiresAtMs,
      };
      next.updatedAtMs = nowMs;

      return {
        ok: true,
        state: next,
        effects: {
          sideshowPrompt: {
            handId: next.handId,
            requesterSeatIndex: actor.seatIndex,
            targetSeatIndex: prevActive.seatIndex,
            expiresAtMs,
          },
        },
        value: undefined,
      };
    }

    case TableActionType.SHOW: {
      const participants = getParticipantSeats(next);
      if (participants.length !== 2) {
        return {
          ok: false,
          code: RejectionCode.SHOW_NOT_ALLOWED,
          message: `SHOW is only allowed when exactly 2 players remain (currently ${participants.length})`,
        };
      }
      const fee = actor.isSeen ? next.currentBlindStake * 2 : next.currentBlindStake;
      if (amount > 0 && amount !== fee) {
        return {
          ok: false,
          code: RejectionCode.INVALID_INPUT,
          message: `SHOW fee requires ${fee}`,
        };
      }
      const debit = Math.min(actor.chips, fee);
      if (debit <= 0) {
        return {
          ok: false,
          code: RejectionCode.INSUFFICIENT_CHIPS,
          message: 'Insufficient chips to call SHOW',
        };
      }
      actor.chips -= debit;
      actor.totalBet += debit;
      next.pot += debit;
      actor.lastAction = `CHAAL ${debit}`;
      if (actor.chips === 0) actor.status = SeatStatus.SEAT_ALL_IN;

      const showdown = enterShowdownInternal(next, nowMs);
      return { ok: true, state: showdown, effects: {}, value: undefined };
    }

    default:
      return {
        ok: false,
        code: RejectionCode.INVALID_ACTION,
        message: `Unsupported table action: ${params.action}`,
      };
  }
}

function resolveSideshowResponse(
  current: TeenPattiTableState,
  accepted: boolean,
  nowMs: number
): FsmResult {
  if (current.state !== TeenPattiState.SIDESHOW_PENDING || !current.sideshow) {
    return {
      ok: false,
      code: RejectionCode.INVALID_STATE,
      message: 'No active SIDESHOW_PENDING',
    };
  }

  const next = cloneState(current);
  const { requesterSeatIndex, targetSeatIndex } = next.sideshow!;
  const requester = next.seats[requesterSeatIndex];
  const target = next.seats[targetSeatIndex];
  next.sideshow = null;

  let winnerSeatIndex = -1;
  let loserSeatIndex = -1;

  if (accepted) {
    const reqEval = evaluateSeatForTable(next, requester.holeCards);
    const tgtEval = evaluateSeatForTable(next, target.holeCards);

    // On exact tie, requester folds per standard Teen Patti rules
    if (reqEval.score > tgtEval.score) {
      winnerSeatIndex = requesterSeatIndex;
      loserSeatIndex = targetSeatIndex;
      target.status = SeatStatus.SEAT_FOLDED;
    } else {
      winnerSeatIndex = targetSeatIndex;
      loserSeatIndex = requesterSeatIndex;
      requester.status = SeatStatus.SEAT_FOLDED;
    }
  }

  const resolvedEvent: EvtSideshowResolved = {
    handId: next.handId,
    requesterSeatIndex,
    targetSeatIndex,
    accepted,
    winnerSeatIndex,
    loserSeatIndex,
    requesterCards: accepted
      ? requester.holeCards.map((c) => ({ ...c, faceUp: true }))
      : [],
    targetCards: accepted
      ? target.holeCards.map((c) => ({ ...c, faceUp: true }))
      : [],
  };

  const post = advanceAfterFoldOrBet(next, requesterSeatIndex, nowMs);
  const effects: TransitionSideEffects = {
    ...post.effects,
    sideshowResolved: {
      event: resolvedEvent,
      participantPlayerIds: [requester.playerId, target.playerId],
    },
  };

  return { ok: true, state: post.state, effects, value: undefined };
}

/**
 * Handles authoritative Redis turn / sideshow timer expiration.
 * - In BETTING_LOOP: auto-folds the timed-out activeSeatIndex.
 * - In SIDESHOW_PENDING: auto-declines the sideshow request.
 */
export function handleTurnTimeout(
  current: TeenPattiTableState,
  nowMs = Date.now()
): FsmResult {
  if (current.state === TeenPattiState.BETTING_LOOP) {
    const active = current.seats[current.activeSeatIndex];
    if (!active || active.status !== SeatStatus.SEAT_ACTIVE) {
      return {
        ok: false,
        code: RejectionCode.INVALID_STATE,
        message: 'No active player to timeout in BETTING_LOOP',
      };
    }
    return applyTableAction(
      current,
      active.playerId,
      { handId: current.handId, action: TableActionType.PACK_FOLD },
      nowMs
    );
  }

  if (current.state === TeenPattiState.SIDESHOW_PENDING && current.sideshow) {
    return resolveSideshowResponse(current, false, nowMs);
  }

  return {
    ok: false,
    code: RejectionCode.INVALID_STATE,
    message: `No active timer expected in state ${TeenPattiState[current.state]}`,
  };
}

/**
 * Strict Fog-of-War snapshot builder:
 * Never emits unrevealed hole-card rank/suit bytes to opponents, spectators, or
 * Blind players who have not yet sent PEEK_CARDS.
 */
export function projectTableSnapshotForViewer(
  state: TeenPattiTableState,
  viewerPlayerId: string | null,
  nowMs = Date.now()
): EvtTableSnapshot {
  const isShowdown =
    state.state === TeenPattiState.SHOWDOWN ||
    state.state === TeenPattiState.POT_SETTLEMENT;

  const seats: SeatSnapshot[] = state.seats.map((s) => {
    const isViewerSeat = viewerPlayerId !== null && s.playerId === viewerPlayerId;
    const canSeeCards =
      s.holeCards.length === 3 &&
      ((isViewerSeat && s.isSeen) || (isShowdown && s.showdownRevealed));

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
      blindTurnsUsed: s.blindTurnsUsed,
      clientSeed: s.clientSeed,
      cards,
      handCategory: isShowdown && s.showdownRevealed ? s.handCategory : '',
      lastAction: s.lastAction ?? '',
    };
  });

  const turnRemainingMs =
    state.turnExpiresAtMs > 0 ? Math.max(0, state.turnExpiresAtMs - nowMs) : 0;

  return {
    state: state.state,
    handId: state.handId,
    nonce: state.nonce,
    bootAmount: state.config.bootAmount,
    pot: state.pot,
    currentBlindStake: state.currentBlindStake,
    dealerSeatIndex: state.dealerSeatIndex,
    activeSeatIndex: state.activeSeatIndex,
    turnExpiresAtMs: state.turnExpiresAtMs,
    turnRemainingMs,
    serverSeedHash: state.serverSeedHash,
    seats,
    ...(state.sideshow
      ? {
          sideshow: {
            requesterSeatIndex: state.sideshow.requesterSeatIndex,
            targetSeatIndex: state.sideshow.targetSeatIndex,
            expiresAtMs: state.sideshow.expiresAtMs,
          },
        }
      : {}),
    spectatorCount: state.spectatorIds.length,
    maxSeats: state.config.maxSeats,
    maxBlindTurns: state.config.maxBlindTurns,
    maxBlindStake: state.config.maxBlindStake,
    gameType: GameType.TEEN_PATTI,
    teenPattiVariant: state.config.variant,
    ...(state.hukamWildCard ? { hukamWildCard: state.hukamWildCard } : {}),
    isSpectatorFogOfWar:
      viewerPlayerId === null || state.spectatorIds.includes(viewerPlayerId),
  };
}

/**
 * Redacts hole cards in EvtSideshowResolved for anyone other than the two sideshow participants.
 */
export function filterSideshowEventForViewer(
  event: EvtSideshowResolved,
  participantPlayerIds: readonly [string, string],
  viewerPlayerId: string | null
): EvtSideshowResolved {
  const isParticipant =
    viewerPlayerId !== null && participantPlayerIds.includes(viewerPlayerId);
  if (isParticipant) {
    return event;
  }
  return {
    ...event,
    requesterCards: [],
    targetCards: [],
  };
}
