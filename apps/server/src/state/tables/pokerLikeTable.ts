import {
  HoldemStreet,
  SeatStatus,
  TableActionType,
  TeenPattiState,
  type EvtTableSnapshot,
  type ProtoCard,
  type RejectionCode as ProtoRejection,
} from '@velvet-noir/shared-protocol';
import {
  applyHoldemAction,
  applyTableAction,
  canStartHand,
  canStartHoldemHand,
  createInitialHoldemTable,
  createInitialTeenPattiTable,
  dealHoldemHoleCards,
  dealThreeCards,
  filterSideshowEventForViewer,
  finishHandToIdle,
  finishHoldemHandToIdle,
  handleHoldemTurnTimeout,
  handleTurnTimeout,
  leaveHoldemPlayerSeat,
  leavePlayerSeat,
  projectHoldemSnapshotForViewer,
  projectTableSnapshotForViewer,
  settleHoldemPot,
  settlePot,
  sitHoldemPlayerAtSeat,
  sitPlayerAtSeat,
  startBettingLoop,
  startBootCollection,
  startHoldemBettingLoop,
  startHoldemBlindCollection,
  type HoldemTableConfig,
  type HoldemTableState,
  type TeenPattiTableConfig,
  type TeenPattiTableState,
  type TransitionSideEffects,
} from '@velvet-noir/game-engines';
import type {
  CardView,
  DealCardsClientPayload,
  PlaceBetPayload,
  PlayerActionPayload,
  PotSettlementEvent,
  SeatState,
  SeedCommitmentEvent,
  SideshowRespondPayload,
  TableActionKind,
  TableChipEvent,
  TableSnapshotEvent,
  TableSummary,
} from '@velvet-noir/shared-events';
import {
  HOLDEM_ACTIONS,
  TEEN_PATTI_ACTIONS,
  computeSidePots,
  mapRejection,
  mapSeatStatus,
  mapTeenPattiState,
  toCardView,
  toRevealedCardView,
} from '../protocolMapping';
import {
  BaseTableController,
  reject,
  type ChipSeatSample,
  type SeatProfile,
  type SettlementInfo,
  type TableControllerDeps,
  type TableDescriptor,
  type TableResult,
} from './baseTable';

// ---------------------------------------------------------------------------
// Engine adapter: Teen Patti and Texas Hold'em share the same IDLE ->
// BOOT_COLLECTION -> DEAL -> BETTING_LOOP -> SHOWDOWN -> POT_SETTLEMENT
// lifecycle in @velvet-noir/game-engines, so one controller drives both.
// ---------------------------------------------------------------------------

interface PokerLikeSeat {
  seatIndex: number;
  playerId: string;
  displayName: string;
  status: SeatStatus;
  chips: number;
  totalBet: number;
  isSeen: boolean;
  holeCards: ProtoCard[];
  pendingLeave: boolean;
  lastAction?: string;
}

interface PokerLikeState {
  state: TeenPattiState;
  handId: string;
  nonce: number;
  pot: number;
  dealerSeatIndex: number;
  activeSeatIndex: number;
  turnExpiresAtMs: number;
  serverSeedHash: string;
  nextServerSeedHash?: string;
  seats: PokerLikeSeat[];
  config: { tableId: string; maxSeats: number; minBuyIn: number; maxBuyIn: number };
}

type EngineResult<S, T = void> =
  | { ok: true; state: S; effects: TransitionSideEffects; value: T }
  | { ok: false; code: ProtoRejection; message: string };

interface EngineActionParams {
  handId: string;
  action: TableActionType;
  /** Client-facing action label (for table_chip_event). */
  label?: TableChipEvent['action'];
  amount?: number;
  acceptSideshow?: boolean;
  clientSeed?: string;
}

interface PokerEngineAdapter<S extends PokerLikeState> {
  holeCardCount: number;
  /** Forced bet label when a hand starts (Teen Patti boot = ANTE, Hold'em = BLIND). */
  forcedBetLabel: 'ANTE' | 'BLIND';
  actions: Partial<Record<TableActionKind, TableActionType>>;
  sit(s: S, playerId: string, name: string, seat: number, buyIn: number, seed: string, now: number): EngineResult<S>;
  leave(s: S, playerId: string, now: number): EngineResult<S, { refundedChips: number }>;
  canStart(s: S): boolean;
  start(s: S, now: number): EngineResult<S>;
  deal(s: S, now: number): EngineResult<S>;
  startBetting(s: S, now: number): EngineResult<S>;
  settle(s: S, now: number): EngineResult<S>;
  finish(s: S, now: number): EngineResult<S, { departedPlayers: Array<{ playerId: string; chips: number }> }>;
  apply(s: S, playerId: string, params: EngineActionParams, now: number): EngineResult<S>;
  timeout(s: S, now: number): EngineResult<S>;
  project(s: S, viewer: string | null, now: number): EvtTableSnapshot;
  minBet(s: S): number;
  maxBet(s: S): number;
  currentStake(s: S): number;
  validActions(s: S, seat: PokerLikeSeat): { actions: TableActionKind[]; minBet: number; maxBet: number };
}

function participants(s: PokerLikeState): PokerLikeSeat[] {
  return s.seats.filter((x) => x.status === SeatStatus.SEAT_ACTIVE || x.status === SeatStatus.SEAT_ALL_IN);
}

function prevActiveSeat(s: PokerLikeState, from: number): PokerLikeSeat | null {
  const n = s.seats.length;
  for (let off = 1; off <= n; off++) {
    const seat = s.seats[(from - off + n) % n];
    if (seat.status === SeatStatus.SEAT_ACTIVE) return seat;
  }
  return null;
}

/** Engine-identical split: floor share each, odd chips to the first winners in order. */
function splitAmount(amount: number, winners: readonly number[]): Map<number, number> {
  const out = new Map<number, number>();
  if (winners.length === 0) return out;
  const share = Math.floor(amount / winners.length);
  let remainder = amount % winners.length;
  for (const w of winners) {
    const bonus = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder -= 1;
    out.set(w, (out.get(w) ?? 0) + share + bonus);
  }
  return out;
}

/**
 * Teen Patti stakes are naturally uneven (blind pays 1x, seen pays 2x), so they must
 * NOT be sliced into contribution-level side pots unless someone is actually all-in.
 * The engine's settlement slices by contribution level unconditionally, which can hand
 * part of the pot back to a losing seen player. When nobody is all-in we re-distribute
 * the whole pot to the best hand(s) — chip-neutral, same odd-chip ordering as the engine.
 */
function teenPattiSettle(s: TeenPattiTableState, now: number): EngineResult<TeenPattiTableState> {
  const r = settlePot(s, now);
  if (!r.ok) return r;
  const ps = r.effects.potSettlement;
  const anyAllIn = s.seats.some((x) => x.status === SeatStatus.SEAT_ALL_IN);
  if (!ps || anyAllIn || ps.wonByFold || ps.awards.length <= 1 || ps.showdownHands.length === 0) return r;

  const next = r.state;
  for (const award of ps.awards) {
    for (const [seat, chips] of splitAmount(award.amount, award.winnerSeatIndices)) next.seats[seat].chips -= chips;
  }
  const best = Math.max(...ps.showdownHands.map((h) => h.handScore));
  const n = s.config.maxSeats;
  const winners = ps.showdownHands
    .filter((h) => h.handScore === best)
    .map((h) => h.seatIndex)
    .sort((a, b) => ((a - s.dealerSeatIndex - 1 + n) % n) - ((b - s.dealerSeatIndex - 1 + n) % n));
  const total = ps.awards.reduce((sum, a) => sum + a.amount, 0);
  for (const [seat, chips] of splitAmount(total, winners)) next.seats[seat].chips += chips;
  const merged = { ...ps, awards: [{ potIndex: 0, amount: total, winnerSeatIndices: winners }] };
  next.lastSettlement = merged;
  return { ...r, state: next, effects: { ...r.effects, potSettlement: merged } };
}

/**
 * The engine's leavePlayerSeat folds the leaver and then advances the turn from the
 * leaver's seat — even when it was somebody else's turn (or a sideshow was pending
 * between two other players). Restore the interrupted turn in that case.
 */
function teenPattiLeave(
  s: TeenPattiTableState,
  playerId: string,
  now: number
): EngineResult<TeenPattiTableState, { refundedChips: number }> {
  const leaver = s.seats.find((x) => x.status !== SeatStatus.SEAT_EMPTY && x.playerId === playerId);
  const r = leavePlayerSeat(s, playerId, now);
  if (!r.ok || !leaver) return r;
  const wasBetting = s.state === TeenPattiState.BETTING_LOOP || s.state === TeenPattiState.SIDESHOW_PENDING;
  const inSideshow =
    s.sideshow !== null &&
    (s.sideshow.requesterSeatIndex === leaver.seatIndex || s.sideshow.targetSeatIndex === leaver.seatIndex);
  const prevActive = r.state.seats[s.activeSeatIndex];
  if (
    wasBetting &&
    !inSideshow &&
    leaver.seatIndex !== s.activeSeatIndex &&
    r.state.state === TeenPattiState.BETTING_LOOP &&
    prevActive?.status === SeatStatus.SEAT_ACTIVE
  ) {
    r.state.state = s.state;
    r.state.sideshow = s.sideshow ? { ...s.sideshow } : null;
    r.state.activeSeatIndex = s.activeSeatIndex;
    r.state.turnStartedAtMs = s.turnStartedAtMs;
    r.state.turnExpiresAtMs = s.turnExpiresAtMs;
  }
  return r;
}

export const teenPattiAdapter: PokerEngineAdapter<TeenPattiTableState> = {
  holeCardCount: 3,
  forcedBetLabel: 'ANTE',
  actions: TEEN_PATTI_ACTIONS,
  sit: (s, id, name, seat, buyIn, seed, now) => sitPlayerAtSeat(s, id, name, seat, buyIn, seed, now),
  leave: (s, id, now) => teenPattiLeave(s, id, now),
  canStart: (s) => canStartHand(s),
  start: (s, now) => startBootCollection(s, now),
  deal: (s, now) => dealThreeCards(s, now),
  startBetting: (s, now) => startBettingLoop(s, now),
  settle: (s, now) => teenPattiSettle(s, now),
  finish: (s, now) => finishHandToIdle(s, now),
  apply: (s, id, p, now) => applyTableAction(s, id, p, now),
  timeout: (s, now) => handleTurnTimeout(s, now),
  project: (s, viewer, now) => projectTableSnapshotForViewer(s, viewer, now),
  minBet: (s) => s.config.bootAmount,
  maxBet: (s) => s.config.maxBlindStake * 2,
  currentStake: (s) => s.currentBlindStake,
  validActions: (s, seat) => {
    const stake = s.currentBlindStake;
    const cap = s.config.maxBlindStake;
    const raised = Math.min(cap, stake * 2);
    const live = participants(s).length;
    const actions: TableActionKind[] = ['FOLD'];
    if (!seat.isSeen) {
      actions.push('PEEK');
      if (s.seats[seat.seatIndex].blindTurnsUsed < s.config.maxBlindTurns) {
        actions.push('CALL_BLIND');
        if (stake < cap && seat.chips >= raised) actions.push('RAISE_BLIND');
      }
    } else {
      actions.push('CHAAL');
      if (stake < cap && seat.chips >= raised * 2) actions.push('RAISE_CHAAL');
      if (live > 2) {
        const prev = prevActiveSeat(s, seat.seatIndex);
        if (prev && prev.seatIndex !== seat.seatIndex && prev.isSeen) actions.push('REQUEST_SIDESHOW');
      }
    }
    if (live === 2) actions.push('SHOW');
    return {
      actions,
      minBet: seat.isSeen ? stake * 2 : stake,
      maxBet: seat.isSeen ? raised * 2 : raised,
    };
  },
};

export const holdemAdapter: PokerEngineAdapter<HoldemTableState> = {
  holeCardCount: 2,
  forcedBetLabel: 'BLIND',
  actions: HOLDEM_ACTIONS,
  sit: (s, id, name, seat, buyIn, seed, now) => sitHoldemPlayerAtSeat(s, id, name, seat, buyIn, seed, now),
  leave: (s, id, now) => leaveHoldemPlayerSeat(s, id, now),
  canStart: (s) => canStartHoldemHand(s),
  start: (s, now) => startHoldemBlindCollection(s, now),
  deal: (s, now) => dealHoldemHoleCards(s, now),
  startBetting: (s, now) => startHoldemBettingLoop(s, now),
  settle: (s, now) => settleHoldemPot(s, now),
  finish: (s, now) => finishHoldemHandToIdle(s, now),
  apply: (s, id, p, now) => applyHoldemAction(s, id, p, now),
  timeout: (s, now) => handleHoldemTurnTimeout(s, now),
  project: (s, viewer, now) => projectHoldemSnapshotForViewer(s, viewer, now),
  minBet: (s) => s.config.bigBlind,
  maxBet: (s) => s.config.maxBuyIn,
  currentStake: (s) => s.currentStreetBet,
  validActions: (s, seat) => {
    const hs = s.seats[seat.seatIndex];
    const toCall = Math.max(0, s.currentStreetBet - hs.roundBet);
    const maxTotal = hs.roundBet + hs.chips;
    const actions: TableActionKind[] = ['FOLD'];
    actions.push(toCall === 0 ? 'CHECK' : 'CALL');
    const reopened = !(
      hs.actedThisStreet &&
      hs.lastFullBetAtAct === s.lastFullBetLevel &&
      hs.roundBet >= s.lastFullBetLevel
    );
    if (s.currentStreetBet === 0 && hs.chips > 0) actions.push('BET');
    if (s.currentStreetBet > 0 && hs.chips > toCall && reopened) actions.push('RAISE');
    if (hs.chips > 0) actions.push('ALL_IN');
    const minTarget = s.currentStreetBet === 0 ? s.config.bigBlind : s.currentStreetBet + s.minRaise;
    return { actions, minBet: Math.min(minTarget, maxTotal), maxBet: maxTotal };
  },
};

const STREET_NAMES: Partial<Record<HoldemStreet, TableSnapshotEvent['street']>> = {
  [HoldemStreet.PREFLOP]: 'PREFLOP',
  [HoldemStreet.FLOP]: 'FLOP',
  [HoldemStreet.TURN]: 'TURN',
  [HoldemStreet.RIVER]: 'RIVER',
};

// ---------------------------------------------------------------------------

export class PokerLikeTableController<S extends PokerLikeState> extends BaseTableController {
  public state: S;

  constructor(
    descriptor: TableDescriptor,
    deps: TableControllerDeps,
    private readonly adapter: PokerEngineAdapter<S>,
    initialState: S
  ) {
    super(descriptor, deps);
    this.state = initialState;
  }

  get maxSeats(): number {
    return this.state.config.maxSeats;
  }
  get minBet(): number {
    return this.adapter.minBet(this.state);
  }
  get maxBet(): number {
    return this.adapter.maxBet(this.state);
  }
  get minBuyIn(): number {
    return this.state.config.minBuyIn;
  }
  get maxBuyIn(): number {
    return this.state.config.maxBuyIn;
  }

  // ---------- queries ----------
  seatIndexOf(playerId: string): number {
    const seat = this.state.seats.find((s) => s.status !== SeatStatus.SEAT_EMPTY && s.playerId === playerId);
    return seat ? seat.seatIndex : -1;
  }

  seatedPlayerIds(): string[] {
    return this.state.seats.filter((s) => s.status !== SeatStatus.SEAT_EMPTY).map((s) => s.playerId);
  }

  isHandInProgress(): boolean {
    return this.state.state !== TeenPattiState.IDLE;
  }

  currentHandId(): string {
    return this.state.handId;
  }

  activePlayerId(): string | null {
    const st = this.state.state;
    if (st !== TeenPattiState.BETTING_LOOP && st !== TeenPattiState.SIDESHOW_PENDING) return null;
    const seat = this.state.seats[this.state.activeSeatIndex];
    return seat && seat.status !== SeatStatus.SEAT_EMPTY ? seat.playerId : null;
  }

  chipsOnTable(): number {
    return this.state.pot + this.state.seats.reduce((sum, s) => sum + s.chips, 0);
  }

  /** Table stakes: chips can only be added between hands, never mid-hand. */
  addSeatChips(playerId: string, amount: number): boolean {
    const idx = this.seatIndexOf(playerId);
    if (idx < 0 || this.isHandInProgress() || this.leaveAfterRound.has(playerId)) return false;
    const next = structuredClone(this.state);
    next.seats[idx].chips += amount;
    this.state = next;
    this.broadcastSnapshots();
    this.scheduleAutoStart();
    return true;
  }

  seatStack(playerId: string): number {
    const idx = this.seatIndexOf(playerId);
    return idx < 0 ? 0 : this.state.seats[idx].chips;
  }

  /**
   * Publishes the hash sealing the NEXT hand's server seed. That seed is generated when the
   * previous hand starts and is announced right then (and on every sit / spectate / hand end),
   * so it is public before any client seed that hand will use can be submitted.
   */
  private upcomingCommitment(): SeedCommitmentEvent | null {
    if (!this.state.nextServerSeedHash) return null;
    return {
      tableId: this.tableId,
      handId: `${this.tableId}-next:${this.state.nonce + 1}`,
      nonce: this.state.nonce + 1,
      serverSeedHash: this.state.nextServerSeedHash,
    };
  }

  private announceUpcomingCommitment(): void {
    const c = this.upcomingCommitment();
    if (c) this.toViewers('seed_commitment', c);
  }

  protected override sendUpcomingCommitment(playerId: string): void {
    const c = this.upcomingCommitment();
    if (c) this.deps.broadcaster.toPlayer(playerId, 'seed_commitment', c);
  }

  // ---------- commands ----------
  sit(playerId: string, profile: SeatProfile, seatIndex: number, buyInChips: number, clientSeed: string): TableResult {
    const r = this.adapter.sit(this.state, playerId, profile.displayName, seatIndex, buyInChips, clientSeed, this.now());
    if (!r.ok) return reject(mapRejection(r.code), r.message);
    this.state = r.state;
    this.profiles.set(playerId, { ...profile });
    this.spectators.delete(playerId);
    this.announceUpcomingCommitment();
    this.broadcastSnapshots();
    this.deps.onSeatingChanged();
    this.scheduleAutoStart();
    return { ok: true, value: undefined };
  }

  leave(playerId: string): TableResult<{ deferred: boolean }> {
    const idx = this.seatIndexOf(playerId);
    if (idx < 0) return reject('NOT_SEATED', 'Player is not seated at this table');
    if (this.state.seats[idx].pendingLeave) return { ok: true, value: { deferred: true } };
    const r = this.adapter.leave(this.state, playerId, this.now());
    if (!r.ok) return reject(mapRejection(r.code), r.message);
    this.state = r.state;
    const stillSeated = this.seatIndexOf(playerId) >= 0;
    if (!stillSeated) {
      if (r.value.refundedChips > 0) this.deps.onCashOut(playerId, r.value.refundedChips, 'left-table');
      this.forgetPlayer(playerId);
    } else {
      this.leaveAfterRound.add(playerId);
      this.autopilot.add(playerId);
    }
    this.processEffects(r.effects);
    this.pump();
    this.afterChange();
    this.deps.onSeatingChanged();
    return { ok: true, value: { deferred: stillSeated }, handId: this.state.handId };
  }

  placeBet(playerId: string, payload: PlaceBetPayload): TableResult {
    if (this.gameType !== 'poker') {
      return reject('INVALID_ACTION', 'Teen Patti stakes are placed via player_action (CHAAL / CALL_BLIND / ...)');
    }
    const hs = this.state as unknown as HoldemTableState;
    return this.action(playerId, {
      tableId: payload.tableId,
      handId: payload.handId,
      action: hs.currentStreetBet === 0 ? 'BET' : 'RAISE',
      amount: payload.amount,
    });
  }

  deal(playerId: string, payload: DealCardsClientPayload): TableResult {
    if (!this.isSeated(playerId)) return reject('NOT_SEATED', 'Only seated players can request a deal');
    if (this.state.state !== TeenPattiState.IDLE) return reject('INVALID_STATE', 'A hand is already in progress');
    if (payload.clientSeed) {
      const r = this.adapter.apply(
        this.state,
        playerId,
        { handId: '', action: TableActionType.SET_CLIENT_SEED, clientSeed: payload.clientSeed },
        this.now()
      );
      if (!r.ok) return reject(mapRejection(r.code), r.message);
      this.state = r.state;
    }
    if (this.vacateDepartedSeats()) this.deps.onSeatingChanged();
    if (!this.canStartNow()) {
      this.afterChange();
      return reject('INVALID_STATE', 'Not enough funded players to start a hand');
    }
    this.startHand();
    return { ok: true, value: undefined, handId: this.state.handId };
  }

  action(playerId: string, payload: PlayerActionPayload): TableResult {
    const mapped = this.adapter.actions[payload.action];
    if (mapped === undefined) {
      return reject('INVALID_ACTION', `${payload.action} is not a valid ${this.gameType} action`);
    }
    return this.applyEngineAction(playerId, {
      handId: payload.handId,
      action: mapped,
      amount: payload.amount,
      label: payload.action,
    });
  }

  sideshowRespond(playerId: string, payload: SideshowRespondPayload): TableResult {
    if (this.gameType !== 'teen-patti') return reject('INVALID_ACTION', 'Sideshow only exists in Teen Patti');
    return this.applyEngineAction(playerId, {
      handId: payload.handId,
      action: TableActionType.RESPOND_SIDESHOW,
      acceptSideshow: payload.accept,
    });
  }

  private applyEngineAction(playerId: string, params: EngineActionParams): TableResult {
    if (!this.isSeated(playerId)) return reject('NOT_SEATED', 'Only seated players can act');
    if (this.leaveAfterRound.has(playerId)) return reject('NOT_SEATED', 'You have left this table');
    const before = this.chipSamples();
    const r = this.adapter.apply(this.state, playerId, params, this.now());
    if (!r.ok) return reject(mapRejection(r.code), r.message);
    const handId = this.state.handId;
    this.state = r.state;
    this.emitChipMovements(before, this.chipSamples(), params.label ?? 'CALL', handId, this.state.pot);
    this.processEffects(r.effects);
    this.pump();
    this.afterChange();
    return { ok: true, value: undefined, handId };
  }

  protected autoActForActive(_reason: 'timeout' | 'autopilot'): void {
    const st = this.state.state;
    if (st !== TeenPattiState.BETTING_LOOP && st !== TeenPattiState.SIDESHOW_PENDING) return;
    const before = this.chipSamples();
    const r = this.adapter.timeout(this.state, this.now());
    if (!r.ok) return;
    this.state = r.state;
    this.emitChipMovements(before, this.chipSamples(), this.gameType === 'poker' ? 'CALL' : 'CHAAL', this.state.handId, this.state.pot);
    this.processEffects(r.effects);
    this.pump();
    this.afterChange();
  }

  protected vacateNow(playerId: string, reason: string): boolean {
    if (this.state.state !== TeenPattiState.IDLE) return false;
    const r = this.adapter.leave(this.state, playerId, this.now());
    if (!r.ok) return false;
    this.state = r.state;
    if (r.value.refundedChips > 0) this.deps.onCashOut(playerId, r.value.refundedChips, reason);
    this.forgetPlayer(playerId);
    return true;
  }

  // ---------- sit-out ----------
  /**
   * The engines skip seats flagged `pendingLeave` when dealing a hand in (they sit the
   * hand out as WAITING). Sitting-out players are flagged only for the duration of the
   * eligibility check / hand start, so they keep their chair and are never cashed out.
   */
  private maskSittingOut(): number[] {
    if (this.sittingOut.size === 0) return [];
    const masked: number[] = [];
    for (const seat of this.state.seats) {
      if (seat.status === SeatStatus.SEAT_EMPTY || seat.pendingLeave || !this.sittingOut.has(seat.playerId)) continue;
      seat.pendingLeave = true;
      masked.push(seat.seatIndex);
    }
    return masked;
  }

  private unmaskSittingOut(state: S, masked: readonly number[]): void {
    for (const i of masked) state.seats[i].pendingLeave = false;
  }

  private canStartNow(): boolean {
    const masked = this.maskSittingOut();
    try {
      return this.adapter.canStart(this.state);
    } finally {
      this.unmaskSittingOut(this.state, masked);
    }
  }

  protected override onSitOutChanged(): void {
    if (!this.isHandInProgress()) this.scheduleAutoStart();
  }

  // ---------- lifecycle ----------
  private startHand(): void {
    this.clearPhaseTimer();
    const before = this.chipSamples();
    const masked = this.maskSittingOut();
    const r = this.adapter.start(this.state, this.now());
    this.unmaskSittingOut(this.state, masked);
    if (r.ok) this.unmaskSittingOut(r.state, masked);
    if (!r.ok) {
      this.afterChange();
      return;
    }
    this.state = r.state;
    this.emitChipMovements(before, this.chipSamples(), this.adapter.forcedBetLabel, this.state.handId, this.state.pot);
    this.processEffects(r.effects);
    this.pump();
    this.afterChange();
  }

  /** Drives every automatic (non-player) transition until a player decision or a timed phase. */
  private pump(): void {
    for (let guard = 0; guard < 16; guard++) {
      const st = this.state.state;
      if (st === TeenPattiState.BOOT_COLLECTION) {
        const r = this.adapter.deal(this.state, this.now());
        if (!r.ok) return;
        this.state = r.state;
        this.processEffects(r.effects);
        this.emitDealCards();
        continue;
      }
      if (st === TeenPattiState.DEAL_3_CARDS) {
        const r = this.adapter.startBetting(this.state, this.now());
        if (!r.ok) return;
        this.state = r.state;
        this.processEffects(r.effects);
        continue;
      }
      if (st === TeenPattiState.SHOWDOWN) {
        const r = this.adapter.settle(this.state, this.now());
        if (!r.ok) return;
        this.state = r.state;
        this.processEffects(r.effects);
        continue;
      }
      return;
    }
  }

  private finishHand(): void {
    if (this.state.state !== TeenPattiState.POT_SETTLEMENT) return;
    const r = this.adapter.finish(this.state, this.now());
    if (!r.ok) return;
    this.state = r.state;
    for (const d of r.value.departedPlayers) {
      if (d.chips > 0) this.deps.onCashOut(d.playerId, d.chips, 'left-table');
      this.forgetPlayer(d.playerId);
    }
    this.vacateDepartedSeats();
    this.announceUpcomingCommitment();
    this.afterChange();
    this.deps.onSeatingChanged();
  }

  private scheduleAutoStart(): void {
    const delay = this.deps.timings.autoStartDelayMs;
    if (delay === null || this.phaseTimer !== null) return;
    if (this.state.state !== TeenPattiState.IDLE || !this.canStartNow()) return;
    this.setPhaseTimer(delay, () => {
      if (this.state.state !== TeenPattiState.IDLE) return;
      const changed = this.vacateDepartedSeats();
      if (changed) this.deps.onSeatingChanged();
      if (this.canStartNow()) this.startHand();
      else if (changed) this.afterChange();
    });
  }

  /** Emits snapshots + prompts and arms timers for the current state. */
  private afterChange(): void {
    const st = this.state.state;
    this.broadcastSnapshots();

    if (st === TeenPattiState.BETTING_LOOP || st === TeenPattiState.SIDESHOW_PENDING) {
      const key = `${this.state.handId}|${st}|${this.state.activeSeatIndex}|${this.state.turnExpiresAtMs}`;
      this.armTurnTimer(key, this.state.turnExpiresAtMs);
      if (st === TeenPattiState.BETTING_LOOP) this.emitTurnPrompt();
      this.maybeRunAutopilot();
    } else {
      this.clearTurnTimer();
    }

    if (st === TeenPattiState.POT_SETTLEMENT) {
      if (this.phaseTimer === null) {
        this.setPhaseTimer(this.deps.timings.settlementDelayMs, () => this.finishHand());
      }
    } else if (st === TeenPattiState.IDLE) {
      this.scheduleAutoStart();
    }
  }

  private emitTurnPrompt(): void {
    const seat = this.state.seats[this.state.activeSeatIndex];
    if (!seat || seat.status !== SeatStatus.SEAT_ACTIVE) return;
    const { actions, minBet, maxBet } = this.adapter.validActions(this.state, seat);
    this.toViewers('turn_prompt', {
      tableId: this.tableId,
      handId: this.state.handId,
      seatIndex: seat.seatIndex,
      validActions: actions,
      minBet,
      maxBet,
      expiresAtMs: this.state.turnExpiresAtMs,
    });
  }

  private emitDealCards(): void {
    const seatsDealt = this.state.seats
      .filter((s) => s.holeCards.length > 0)
      .map((s) => ({ seatIndex: s.seatIndex, cardCount: s.holeCards.length }));
    const projections = new Map<string, EvtTableSnapshot>();
    this.toViewersEach('deal_cards', (viewerId) => {
      const idx = this.seatIndexOf(viewerId);
      const base = { tableId: this.tableId, handId: this.state.handId, seatsDealt };
      if (idx < 0 || this.state.seats[idx].holeCards.length === 0) return base;
      const proj = projections.get(viewerId) ?? this.adapter.project(this.state, viewerId, this.now());
      projections.set(viewerId, proj);
      return { ...base, yourCards: proj.seats[idx].cards.map((c) => toCardView(c)) };
    });
  }

  private processEffects(effects: TransitionSideEffects): void {
    const tableId = this.tableId;
    if (effects.seedCommitment) {
      const c = effects.seedCommitment;
      this.toViewers('seed_commitment', {
        tableId,
        handId: c.handId,
        nonce: c.nonce,
        serverSeedHash: c.serverSeedHash,
      });
      // The hand just consumed the pre-committed seed; seal the following one immediately.
      this.announceUpcomingCommitment();
    }
    if (effects.sideshowPrompt) {
      const p = effects.sideshowPrompt;
      this.toViewers('sideshow_prompt', {
        tableId,
        handId: p.handId,
        requesterSeat: p.requesterSeatIndex,
        targetSeat: p.targetSeatIndex,
        expiresAtMs: p.expiresAtMs,
      });
    }
    if (effects.sideshowResolved) {
      const { event, participantPlayerIds } = effects.sideshowResolved;
      // Notify the two participants even though one of them may have just folded.
      const audience = new Set([...this.viewerIds(), ...participantPlayerIds]);
      for (const viewerId of audience) {
        const filtered = filterSideshowEventForViewer(event, participantPlayerIds, viewerId);
        const revealed: Record<number, CardView[]> = {};
        if (filtered.requesterCards.length > 0) {
          revealed[filtered.requesterSeatIndex] = filtered.requesterCards.map(toRevealedCardView);
        }
        if (filtered.targetCards.length > 0) {
          revealed[filtered.targetSeatIndex] = filtered.targetCards.map(toRevealedCardView);
        }
        this.deps.broadcaster.toPlayer(viewerId, 'sideshow_resolved', {
          tableId,
          handId: event.handId,
          accepted: event.accepted,
          ...(event.winnerSeatIndex >= 0 ? { winnerSeat: event.winnerSeatIndex } : {}),
          ...(event.loserSeatIndex >= 0 ? { loserSeat: event.loserSeatIndex } : {}),
          ...(Object.keys(revealed).length > 0 ? { revealedCards: revealed } : {}),
        });
      }
    }
    if (effects.potSettlement) {
      const ps = effects.potSettlement;
      const handBySeat = new Map(ps.showdownHands.map((h) => [h.seatIndex, h]));
      const updatedBalances: Record<string, number> = {};
      for (const s of this.state.seats) {
        if (s.status !== SeatStatus.SEAT_EMPTY) updatedBalances[s.playerId] = s.chips;
      }
      const payload: PotSettlementEvent = {
        tableId,
        handId: ps.handId,
        wonByFold: ps.wonByFold,
        awards: ps.awards.map((a) => ({
          potIndex: a.potIndex,
          amount: a.amount,
          winnerSeats: [...a.winnerSeatIndices],
          winningRankName: ps.wonByFold
            ? 'Uncontested'
            : handBySeat.get(a.winnerSeatIndices[0] ?? -1)?.handCategory ?? 'Showdown',
        })),
        showdownHands: ps.showdownHands.map((h) => ({
          seatIndex: h.seatIndex,
          playerId: h.playerId,
          cards: h.cards.map(toRevealedCardView),
          category: h.handCategory,
          score: h.handScore,
        })),
        updatedBalances,
      };
      const xpAwarded = this.deps.onSettlement?.(this.settlementInfo(ps, effects.seedReveal?.serverSeed));
      if (xpAwarded && Object.keys(xpAwarded).length > 0) payload.xpAwarded = xpAwarded;
      const audience = new Set([...this.viewerIds(), ...this.seatedPlayerIds()]);
      for (const id of audience) this.deps.broadcaster.toPlayer(id, 'pot_settlement', payload);
    }
    if (effects.seedReveal) {
      const sr = effects.seedReveal;
      const seatClientSeeds: Array<{ seatIndex: number; playerId: string; clientSeed: string }> = [];
      let raw = sr.concatenatedClientSeeds;
      while (raw.length > 0) {
        const c1 = raw.indexOf(':');
        const c2 = c1 >= 0 ? raw.indexOf(':', c1 + 1) : -1;
        if (c1 < 0 || c2 < 0) break;
        const seatIndex = Number(raw.slice(0, c1));
        const byteLen = Number(raw.slice(c1 + 1, c2));
        if (!Number.isInteger(seatIndex) || !Number.isInteger(byteLen) || byteLen < 0) break;
        const afterColon = Buffer.from(raw.slice(c2 + 1), 'utf8');
        const seed = afterColon.subarray(0, byteLen).toString('utf8');
        const seat = this.state.seats[seatIndex];
        seatClientSeeds.push({
          seatIndex,
          playerId: seat && seat.playerId !== '' ? seat.playerId : `seat-${seatIndex}`,
          clientSeed: seed,
        });
        const rest = afterColon.subarray(byteLen).toString('utf8');
        raw = rest.startsWith('|') ? rest.slice(1) : rest;
      }
      const payload = {
        tableId,
        handId: sr.handId,
        nonce: sr.nonce,
        serverSeed: sr.serverSeed,
        deckOrder: sr.deckOrder.map(toRevealedCardView),
        seatClientSeeds,
      };
      const audience = new Set([...this.viewerIds(), ...this.seatedPlayerIds()]);
      for (const id of audience) this.deps.broadcaster.toPlayer(id, 'seed_reveal', payload);
    }
  }

  private chipSamples(): ChipSeatSample[] {
    return this.state.seats
      .filter((s) => s.status !== SeatStatus.SEAT_EMPTY)
      .map((s) => ({ seatIndex: s.seatIndex, playerId: s.playerId, chips: s.chips }));
  }

  private settlementInfo(
    ps: NonNullable<TransitionSideEffects['potSettlement']>,
    serverSeed: string | undefined
  ): SettlementInfo {
    const payouts = new Map<number, number>();
    for (const award of ps.awards) {
      for (const [seat, chips] of splitAmount(award.amount, award.winnerSeatIndices)) {
        payouts.set(seat, (payouts.get(seat) ?? 0) + chips);
      }
    }
    const results = this.state.seats
      .filter((s) => s.status !== SeatStatus.SEAT_EMPTY && (s.totalBet > 0 || payouts.has(s.seatIndex)))
      .map((s) => ({
        playerId: s.playerId,
        seatIndex: s.seatIndex,
        isBot: this.isBotPlayer(s.playerId),
        contributed: s.totalBet,
        payout: payouts.get(s.seatIndex) ?? 0,
      }));
    return {
      handId: ps.handId,
      potTotal: ps.awards.reduce((sum, a) => sum + a.amount, 0),
      ...(this.state.serverSeedHash ? { serverSeedHash: this.state.serverSeedHash } : {}),
      ...(serverSeed ? { serverSeed } : {}),
      results,
    };
  }

  // ---------- projections ----------
  snapshotFor(viewerId: string | null): TableSnapshotEvent {
    const now = this.now();
    const proj = this.adapter.project(this.state, viewerId, now);
    const seatedViewer = viewerId !== null && this.isSeated(viewerId) && !this.leaveAfterRound.has(viewerId);
    const seats: SeatState[] = this.state.seats.map((s, i) => {
      const p = proj.seats[i];
      const empty = s.status === SeatStatus.SEAT_EMPTY;
      const disconnectedAt = empty ? undefined : this.disconnected.get(s.playerId);
      const profile = empty ? undefined : this.profiles.get(s.playerId);
      const view: SeatState = {
        seatIndex: s.seatIndex,
        playerId: empty ? null : s.playerId,
        displayName: empty ? '' : s.displayName,
        avatarPreset: profile?.avatarPreset ?? '',
        status: mapSeatStatus(s.status, disconnectedAt !== undefined),
        chips: s.chips,
        roundBet: p.roundBet ?? 0,
        totalBet: s.totalBet,
        isSeen: s.isSeen,
        blindTurnsUsed: p.blindTurnsUsed,
        cards: p.cards.map((c) => toCardView(c)),
      };
      if (p.handCategory) view.handCategory = p.handCategory;
      if (p.lastAction) view.lastAction = p.lastAction;
      if (disconnectedAt !== undefined) view.disconnectedAtMs = disconnectedAt;
      return this.decorateSeat(view, empty ? null : s.playerId);
    });

    const snapshot: TableSnapshotEvent = {
      tableId: this.tableId,
      gameType: this.gameType,
      handId: this.state.handId,
      phase: mapTeenPattiState(this.state.state),
      pot: this.state.pot,
      sidePots:
        this.state.state === TeenPattiState.POT_SETTLEMENT
          ? []
          : computeSidePots(
              this.state.seats.map((s) => ({
                seatIndex: s.seatIndex,
                totalBet: s.totalBet,
                eligible: s.status === SeatStatus.SEAT_ACTIVE || s.status === SeatStatus.SEAT_ALL_IN,
              }))
            ),
      dealerSeatIndex: this.state.dealerSeatIndex,
      activeSeatIndex: this.state.activeSeatIndex,
      turnExpiresAtMs: this.state.turnExpiresAtMs,
      communityCards: (proj.communityCards ?? []).map((c) => toCardView(c, true)),
      seats,
      spectatorCount: this.spectators.size,
      isSpectator: !seatedViewer,
      minBet: this.minBet,
      maxBet: this.maxBet,
      currentStake: this.adapter.currentStake(this.state),
    };
    const street = proj.street !== undefined ? STREET_NAMES[proj.street] : undefined;
    if (street) snapshot.street = street;
    if (proj.hukamWildCard) snapshot.hukamWildCard = toCardView(proj.hukamWildCard, true);
    if (this.state.serverSeedHash) snapshot.serverSeedHash = this.state.serverSeedHash;
    const upcoming = this.upcomingCommitment();
    if (upcoming) {
      snapshot.nextServerSeedHash = upcoming.serverSeedHash;
      snapshot.nextNonce = upcoming.nonce;
    }
    return this.decorateSnapshot(snapshot);
  }

  summary(): TableSummary {
    return {
      tableId: this.tableId,
      label: this.descriptor.label,
      gameType: this.gameType,
      phase: mapTeenPattiState(this.state.state),
      pot: this.state.pot,
      occupiedSeats: this.seatedPlayerIds().length,
      maxSeats: this.maxSeats,
      minBet: this.minBet,
      maxBet: this.maxBet,
      gridX: this.descriptor.gridX,
      gridY: this.descriptor.gridY,
      ...(this.gameType === 'teen-patti' && this.descriptor.teenPattiVariant
        ? { teenPattiVariant: this.descriptor.teenPattiVariant }
        : {}),
    };
  }
}

export function createTeenPattiController(
  descriptor: TableDescriptor,
  deps: TableControllerDeps,
  config: Partial<TeenPattiTableConfig>
): PokerLikeTableController<TeenPattiTableState> {
  const state = createInitialTeenPattiTable(
    { ...config, tableId: descriptor.tableId, turnTimeoutMs: deps.timings.turnTimeoutMs },
    deps.scheduler.now()
  );
  return new PokerLikeTableController(descriptor, deps, teenPattiAdapter, state);
}

export function createHoldemController(
  descriptor: TableDescriptor,
  deps: TableControllerDeps,
  config: Partial<HoldemTableConfig>
): PokerLikeTableController<HoldemTableState> {
  const state = createInitialHoldemTable(
    { ...config, tableId: descriptor.tableId, turnTimeoutMs: deps.timings.turnTimeoutMs },
    deps.scheduler.now()
  );
  return new PokerLikeTableController(descriptor, deps, holdemAdapter, state);
}
