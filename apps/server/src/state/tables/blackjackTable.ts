import { TableActionType, type ProtoCard } from '@velvet-noir/shared-protocol';
import {
  applyBlackjackAction,
  blackjackCardBaseValue,
  createInitialBlackjackTable,
  dealBlackjackRound,
  evaluateBlackjackHand,
  leaveBlackjackSeat,
  placeBlackjackBet,
  projectBlackjackSnapshotForViewer,
  sanitizeClientSeed,
  sitAtBlackjackSeat,
  type BlackjackPhase,
  type BlackjackTableConfig,
  type BlackjackTableState,
} from '@velvet-noir/game-engines';
import type {
  DealCardsClientPayload,
  PlaceBetPayload,
  PlayerActionPayload,
  PotAwardView,
  PotSettlementEvent,
  SeatState,
  SeedCommitmentEvent,
  ShowdownHandView,
  SideshowRespondPayload,
  TableActionKind,
  TablePhase,
  TableSnapshotEvent,
  TableSummary,
} from '@velvet-noir/shared-events';
import { BLACKJACK_ACTIONS, mapRejection, toCardView, toRevealedCardView } from '../protocolMapping';
import {
  BaseTableController,
  reject,
  type ChipSeatSample,
  type SeatProfile,
  type TableControllerDeps,
  type TableDescriptor,
  type TableResult,
} from './baseTable';

const PHASE_VIEW: Record<BlackjackPhase, TablePhase> = {
  BETTING: 'BETTING',
  INSURANCE: 'INSURANCE',
  PLAYER_TURN: 'BETTING_LOOP',
  DEALER_TURN: 'DEALER_TURN',
  SETTLEMENT: 'POT_SETTLEMENT',
};

interface RoundSeed {
  handId: string;
  nonce: number;
  serverSeedHex: string;
  shoe: ProtoCard[];
  seatClientSeeds: Array<{ seatIndex: number; playerId: string; clientSeed: string }>;
}

/**
 * Authoritative multi-seat Blackjack table. The shoe is re-shuffled with a fresh
 * provably-fair server seed for every round, so the seed can be revealed
 * (`seed_reveal`) right after settlement without leaking future cards.
 */
export class BlackjackTableController extends BaseTableController {
  public state: BlackjackTableState;
  private turnExpiresAtMs = 0;
  private roundSeed: RoundSeed | null = null;
  private settledHandId = '';

  constructor(descriptor: TableDescriptor, deps: TableControllerDeps, config: Partial<BlackjackTableConfig>) {
    super(descriptor, deps);
    const numDecks = config.numDecks ?? 6;
    this.state = createInitialBlackjackTable(
      {
        ...config,
        tableId: descriptor.tableId,
        numDecks,
        // Force a fresh shoe (and seed) every round -> per-round commit/reveal.
        reshuffleThresholdCards: numDecks * 52 + 1,
      },
      deps.scheduler.now()
    );
  }

  get maxSeats(): number {
    return this.state.config.maxSeats;
  }
  get minBet(): number {
    return this.state.config.minBet;
  }
  get maxBet(): number {
    return this.state.config.maxBet;
  }
  get minBuyIn(): number {
    return this.state.config.minBuyIn;
  }
  get maxBuyIn(): number {
    return this.state.config.maxBuyIn;
  }

  seatIndexOf(playerId: string): number {
    return this.state.seats.findIndex((s) => s.playerId !== '' && s.playerId === playerId);
  }

  seatedPlayerIds(): string[] {
    return this.state.seats.filter((s) => s.playerId !== '').map((s) => s.playerId);
  }

  isHandInProgress(): boolean {
    const p = this.state.phase;
    return p === 'INSURANCE' || p === 'PLAYER_TURN' || p === 'DEALER_TURN';
  }

  currentHandId(): string {
    return this.state.handId;
  }

  activePlayerId(): string | null {
    if (this.state.phase !== 'PLAYER_TURN' && this.state.phase !== 'INSURANCE') return null;
    const seat = this.state.seats[this.state.activeSeatIndex];
    return seat && seat.playerId !== '' ? seat.playerId : null;
  }

  chipsOnTable(): number {
    const inPlay = this.isHandInProgress();
    return this.state.seats.reduce(
      (sum, s) =>
        sum +
        s.chips +
        s.pendingBet +
        (inPlay ? s.insuranceBet + s.hands.reduce((h, hand) => h + hand.bet, 0) : 0),
      0
    );
  }

  /** Net chips the house has won (+) or paid out (-) at this table. */
  get houseNetChips(): number {
    return this.state.houseNetChips;
  }

  // ---------- commands ----------
  sit(playerId: string, profile: SeatProfile, seatIndex: number, buyInChips: number, clientSeed: string): TableResult {
    const r = sitAtBlackjackSeat(this.state, seatIndex, playerId, profile.displayName, buyInChips, clientSeed, this.now());
    if (!r.ok) return reject(mapRejection(r.code), r.message);
    this.state = r.state;
    this.profiles.set(playerId, { ...profile });
    this.spectators.delete(playerId);
    this.sendUpcomingCommitment(playerId);
    this.afterChange();
    this.deps.onSeatingChanged();
    return { ok: true, value: undefined };
  }

  /**
   * The hash sealing the NEXT round's shoe seed. That seed is generated when the previous
   * round is dealt and published right then (and on every sit / spectate), so it is public
   * before any client seed the round will use can be submitted.
   */
  private upcomingCommitment(): SeedCommitmentEvent | null {
    if (!this.state.nextShoeSeedHash) return null;
    return {
      tableId: this.tableId,
      handId: `${this.tableId}-next:${this.state.nonce + 1}`,
      nonce: this.state.nonce + 1,
      serverSeedHash: this.state.nextShoeSeedHash,
    };
  }

  protected override sendUpcomingCommitment(playerId: string): void {
    const c = this.upcomingCommitment();
    if (c) this.deps.broadcaster.toPlayer(playerId, 'seed_commitment', c);
  }

  leave(playerId: string): TableResult<{ deferred: boolean }> {
    if (!this.isSeated(playerId)) return reject('NOT_SEATED', 'Player is not seated at this table');
    if (this.leaveAfterRound.has(playerId)) return { ok: true, value: { deferred: true } };
    if (this.vacateNow(playerId, 'left-table')) {
      this.afterChange();
      this.deps.onSeatingChanged();
      return { ok: true, value: { deferred: false } };
    }
    // Mid-round with live hands: stand automatically and vacate after settlement.
    this.leaveAfterRound.add(playerId);
    this.autopilot.add(playerId);
    this.afterChange();
    return { ok: true, value: { deferred: true }, handId: this.state.handId };
  }

  placeBet(playerId: string, payload: PlaceBetPayload): TableResult {
    if (!this.isSeated(playerId)) return reject('NOT_SEATED', 'Only seated players can bet');
    if (this.leaveAfterRound.has(playerId)) return reject('NOT_SEATED', 'You have left this table');
    if (this.sittingOut.has(playerId)) return reject('INVALID_STATE', 'You are sitting out; sit back in to bet');
    // Validate against the (would-be) next-round state FIRST: an invalid bet must never
    // wipe the settlement display / results everyone else is still looking at.
    const settling = this.state.phase === 'SETTLEMENT';
    const base = settling ? this.nextRoundState() : this.state;
    const before = this.chipSamples();
    const r = placeBlackjackBet(base, playerId, payload.amount, this.now());
    if (!r.ok) return reject(mapRejection(r.code), r.message);
    if (settling) {
      // Betting for the next round closes the settlement display early.
      this.clearPhaseTimer();
    }
    this.state = r.state;
    if (settling && this.vacateDepartedSeats()) this.deps.onSeatingChanged();
    this.emitChipMovements(before, this.chipSamples(), 'BET', this.state.handId, this.chipsInCircle());
    const window = this.deps.timings.bettingWindowMs;
    if (window !== null && this.phaseTimer === null) {
      this.setPhaseTimer(window, () => this.dealRound());
    }
    this.afterChange();
    return { ok: true, value: undefined };
  }

  deal(playerId: string, payload: DealCardsClientPayload): TableResult {
    const idx = this.seatIndexOf(playerId);
    if (idx < 0) return reject('NOT_SEATED', 'Only seated players can request a deal');
    if (this.state.phase !== 'BETTING' && this.state.phase !== 'SETTLEMENT') {
      return reject('INVALID_STATE', 'A round is already in progress');
    }
    if (this.leaveAfterRound.has(playerId)) return reject('NOT_SEATED', 'You have left this table');
    // Only a player with a live bet on the felt may call the deal (a settled round's
    // pending bets are cleared, so this also refuses re-dealing a finished round).
    if (this.state.phase !== 'BETTING' || this.state.seats[idx].pendingBet <= 0) {
      return reject('INVALID_STATE', 'Place a bet before dealing');
    }
    if (payload.clientSeed) {
      const next = structuredClone(this.state);
      next.seats[idx].clientSeed = sanitizeClientSeed(payload.clientSeed, `bj-seat-${idx}`);
      this.state = next;
    }
    this.dealRound();
    return { ok: true, value: undefined, handId: this.state.handId };
  }

  action(playerId: string, payload: PlayerActionPayload): TableResult {
    const mapped = BLACKJACK_ACTIONS[payload.action];
    if (mapped === undefined) return reject('INVALID_ACTION', `${payload.action} is not a blackjack action`);
    const idx = this.seatIndexOf(playerId);
    if (idx < 0) return reject('NOT_SEATED', 'Only seated players can act');
    if (payload.handId && payload.handId !== this.state.handId) {
      return reject('STALE_HAND', `Stale hand '${payload.handId}', active hand is '${this.state.handId}'`);
    }
    if (
      payload.handIndex !== undefined &&
      this.state.phase === 'PLAYER_TURN' &&
      this.state.seats[idx].activeHandIndex !== payload.handIndex
    ) {
      return reject('INVALID_ACTION', `Active hand is #${this.state.seats[idx].activeHandIndex}`);
    }
    return this.applyAction(playerId, mapped, payload.amount ?? 0, payload.action);
  }

  addSeatChips(playerId: string, amount: number): boolean {
    const idx = this.seatIndexOf(playerId);
    if (idx < 0 || this.isHandInProgress() || this.leaveAfterRound.has(playerId)) return false;
    const next = structuredClone(this.state);
    next.seats[idx].chips += amount;
    next.updatedAtMs = this.now();
    this.state = next;
    this.broadcastSnapshots();
    return true;
  }

  seatStack(playerId: string): number {
    const idx = this.seatIndexOf(playerId);
    return idx < 0 ? 0 : this.state.seats[idx].chips + this.state.seats[idx].pendingBet;
  }

  sideshowRespond(_playerId: string, _payload: SideshowRespondPayload): TableResult {
    return reject('INVALID_ACTION', 'Sideshow only exists in Teen Patti');
  }

  private applyAction(playerId: string, action: TableActionType, amount: number, label?: TableActionKind): TableResult {
    const handId = this.state.handId;
    const before = this.chipSamples();
    const r = applyBlackjackAction(this.state, playerId, action, amount, this.now());
    if (!r.ok) return reject(mapRejection(r.code), r.message);
    this.state = r.state;
    this.emitChipMovements(before, this.chipSamples(), label ?? 'BJ_STAND', handId, this.chipsInCircle());
    this.afterChange();
    return { ok: true, value: undefined, handId };
  }

  protected autoActForActive(_reason: 'timeout' | 'autopilot'): void {
    const active = this.activePlayerId();
    if (!active) return;
    const action =
      this.state.phase === 'INSURANCE' ? TableActionType.BJ_DECLINE_INSURANCE : TableActionType.BJ_STAND;
    this.applyAction(active, action, 0);
  }

  protected vacateNow(playerId: string, reason: string): boolean {
    const r = leaveBlackjackSeat(this.state, playerId, this.now());
    if (!r.ok) return false;
    this.state = r.state;
    if (r.value > 0) this.deps.onCashOut(playerId, r.value, reason);
    this.forgetPlayer(playerId);
    return true;
  }

  private chipSamples(): ChipSeatSample[] {
    return this.state.seats
      .filter((s) => s.playerId !== '')
      .map((s) => ({ seatIndex: s.seatIndex, playerId: s.playerId, chips: s.chips }));
  }

  /** Chips currently wagered on the felt (pending bets + live hands + insurance). */
  private chipsInCircle(): number {
    return this.state.seats.reduce(
      (sum, s) => sum + s.pendingBet + s.insuranceBet + s.hands.reduce((h, x) => h + x.bet, 0),
      0
    );
  }

  // ---------- lifecycle ----------
  private dealRound(): void {
    this.clearPhaseTimer();
    if (this.state.phase === 'SETTLEMENT') this.resetForNextRound();
    if (this.vacateDepartedSeats()) this.deps.onSeatingChanged();
    const r = dealBlackjackRound(this.state, this.now());
    if (!r.ok) {
      this.afterChange();
      return;
    }
    this.state = r.state;
    this.roundSeed = {
      handId: this.state.handId,
      nonce: this.state.nonce,
      serverSeedHex: this.state.serverSeedHex,
      shoe: this.state.shoe.map((c) => ({ ...c })),
      seatClientSeeds: this.state.seats
        .filter((s) => s.hands.length > 0)
        .map((s) => ({
          seatIndex: s.seatIndex,
          playerId: s.playerId,
          clientSeed: s.clientSeed || `seat-${s.seatIndex}-default`,
        })),
    };
    this.toViewers('seed_commitment', {
      tableId: this.tableId,
      handId: this.state.handId,
      nonce: this.state.nonce,
      serverSeedHash: this.state.serverSeedHash,
    });
    // This round consumed the pre-committed shoe seed; seal the next one immediately.
    const upcoming = this.upcomingCommitment();
    if (upcoming) this.toViewers('seed_commitment', upcoming);
    const dealerUp = this.state.dealerCards[0];
    const seatsDealt = this.state.seats
      .filter((s) => s.hands.length > 0)
      .map((s) => ({ seatIndex: s.seatIndex, cardCount: s.hands[0].cards.length }));
    this.toViewersEach('deal_cards', (viewerId) => {
      const idx = this.seatIndexOf(viewerId);
      const own = idx >= 0 ? this.state.seats[idx].hands[0] : undefined;
      return {
        tableId: this.tableId,
        handId: this.state.handId,
        seatsDealt,
        ...(own ? { yourCards: own.cards.map((c) => toCardView(c, true)) } : {}),
        ...(dealerUp ? { dealerUpCard: toCardView(dealerUp, true) } : {}),
      };
    });
    this.afterChange();
  }

  private resetForNextRound(): void {
    this.state = this.nextRoundState();
  }

  /** Pure: the current state with the settled round cleared (phase BETTING). */
  private nextRoundState(): BlackjackTableState {
    const next = structuredClone(this.state);
    next.phase = 'BETTING';
    next.dealerCards = [];
    next.dealerHoleRevealed = false;
    next.insuranceOffered = false;
    next.activeSeatIndex = -1;
    for (const s of next.seats) {
      s.hands = [];
      s.insuranceBet = 0;
      s.insuranceDecided = false;
      s.activeHandIndex = 0;
    }
    next.updatedAtMs = this.now();
    return next;
  }

  private endRound(): void {
    if (this.state.phase !== 'SETTLEMENT') return;
    this.resetForNextRound();
    if (this.vacateDepartedSeats()) this.deps.onSeatingChanged();
    this.afterChange();
  }

  private afterChange(): void {
    const phase = this.state.phase;
    if (phase === 'SETTLEMENT' && this.state.handId && this.settledHandId !== this.state.handId) {
      this.settledHandId = this.state.handId;
      this.emitSettlement();
      this.setPhaseTimer(this.deps.timings.settlementDelayMs, () => this.endRound());
    }

    if (phase === 'PLAYER_TURN' || phase === 'INSURANCE') {
      const seat = this.state.seats[this.state.activeSeatIndex];
      const key = `${this.state.handId}|${phase}|${this.state.activeSeatIndex}|${seat?.activeHandIndex ?? 0}|${seat?.hands.length ?? 0}`;
      if (key !== this.turnTimerKey) {
        this.turnExpiresAtMs = this.now() + this.deps.timings.turnTimeoutMs;
        this.armTurnTimer(key, this.turnExpiresAtMs);
      }
    } else {
      this.clearTurnTimer();
      this.turnExpiresAtMs = 0;
    }

    this.broadcastSnapshots();
    if (phase === 'PLAYER_TURN' || phase === 'INSURANCE') this.emitTurnPrompt();
    this.maybeRunAutopilot();
  }

  private emitTurnPrompt(): void {
    const seat = this.state.seats[this.state.activeSeatIndex];
    if (!seat || seat.playerId === '') return;
    let validActions: TableActionKind[];
    if (this.state.phase === 'INSURANCE') {
      const cost = Math.floor((seat.hands[0]?.bet ?? 0) / 2);
      validActions = cost > 0 && seat.chips >= cost ? ['BJ_INSURANCE', 'BJ_DECLINE_INSURANCE'] : ['BJ_DECLINE_INSURANCE'];
    } else {
      const hand = seat.hands[seat.activeHandIndex];
      validActions = ['BJ_HIT', 'BJ_STAND'];
      if (hand && seat.hands.length === 1 && !hand.isFromSplit && !hand.isDoubled && hand.cards.length === 2) {
        validActions.push('BJ_SURRENDER');
      }
      if (hand && hand.cards.length === 2 && seat.chips >= hand.bet) {
        validActions.push('BJ_DOUBLE');
        if (
          seat.hands.length < this.state.config.maxHandsPerSeat &&
          blackjackCardBaseValue(hand.cards[0].rank) === blackjackCardBaseValue(hand.cards[1].rank)
        ) {
          validActions.push('BJ_SPLIT');
        }
      }
    }
    this.toViewers('turn_prompt', {
      tableId: this.tableId,
      handId: this.state.handId,
      seatIndex: seat.seatIndex,
      validActions,
      minBet: this.minBet,
      maxBet: this.maxBet,
      expiresAtMs: this.turnExpiresAtMs,
    });
  }

  private emitSettlement(): void {
    const dealerEval = evaluateBlackjackHand(this.state.dealerCards);
    const awards: PotAwardView[] = [];
    const showdownHands: ShowdownHandView[] = [];
    const updatedBalances: Record<string, number> = {};

    for (const s of this.state.seats) {
      if (s.playerId === '') continue;
      updatedBalances[s.playerId] = s.chips;
      if (s.insuranceBet > 0 && dealerEval.isBlackjack) {
        awards.push({
          potIndex: awards.length,
          amount: s.insuranceBet * 3,
          winnerSeats: [s.seatIndex],
          winningRankName: 'Insurance 2:1',
        });
      }
      for (const hand of s.hands) {
        const ev = evaluateBlackjackHand(hand.cards, hand.isFromSplit);
        const category = hand.isSurrendered
          ? 'Surrendered'
          : ev.isBlackjack
            ? 'Blackjack'
            : ev.isBusted
              ? `Bust (${ev.bestTotal})`
              : `${ev.bestTotal}`;
        showdownHands.push({
          seatIndex: s.seatIndex,
          playerId: s.playerId,
          cards: hand.cards.map(toRevealedCardView),
          category,
          score: ev.bestTotal,
        });
        if (hand.payout > 0) {
          awards.push({
            potIndex: awards.length,
            amount: hand.payout,
            winnerSeats: [s.seatIndex],
            winningRankName: hand.isSurrendered
              ? 'Surrender (half bet returned)'
              : hand.payout === hand.bet
                ? 'Push'
                : ev.isBlackjack
                  ? 'Blackjack 3:2'
                  : `Win (${category})`,
          });
        }
      }
    }
    showdownHands.push({
      seatIndex: -1,
      playerId: 'dealer',
      cards: this.state.dealerCards.map(toRevealedCardView),
      category: dealerEval.isBlackjack ? 'Blackjack' : dealerEval.isBusted ? `Bust (${dealerEval.bestTotal})` : `${dealerEval.bestTotal}`,
      score: dealerEval.bestTotal,
    });

    const audience = new Set([...this.viewerIds(), ...this.seatedPlayerIds()]);
    const settlement: PotSettlementEvent = {
      tableId: this.tableId,
      handId: this.state.handId,
      wonByFold: false,
      awards,
      showdownHands,
      updatedBalances,
    };
    const results = this.state.seats
      .filter((s) => s.playerId !== '' && s.hands.length > 0)
      .map((s) => {
        const insurancePayout = s.insuranceBet > 0 && dealerEval.isBlackjack ? s.insuranceBet * 3 : 0;
        return {
          playerId: s.playerId,
          seatIndex: s.seatIndex,
          isBot: this.isBotPlayer(s.playerId),
          contributed: s.insuranceBet + s.hands.reduce((sum, h) => sum + h.bet, 0),
          payout: insurancePayout + s.hands.reduce((sum, h) => sum + h.payout, 0),
        };
      });
    const xpAwarded = this.deps.onSettlement?.({
      handId: this.state.handId,
      potTotal: results.reduce((sum, r) => sum + r.contributed, 0),
      ...(this.state.serverSeedHash ? { serverSeedHash: this.state.serverSeedHash } : {}),
      ...(this.roundSeed && this.roundSeed.handId === this.state.handId ? { serverSeed: this.roundSeed.serverSeedHex } : {}),
      results,
    });
    if (xpAwarded && Object.keys(xpAwarded).length > 0) settlement.xpAwarded = xpAwarded;
    for (const id of audience) this.deps.broadcaster.toPlayer(id, 'pot_settlement', settlement);

    if (this.roundSeed && this.roundSeed.handId === this.state.handId) {
      const reveal = {
        tableId: this.tableId,
        handId: this.roundSeed.handId,
        nonce: this.roundSeed.nonce,
        serverSeed: this.roundSeed.serverSeedHex,
        deckOrder: this.roundSeed.shoe.map(toRevealedCardView),
        seatClientSeeds: this.roundSeed.seatClientSeeds,
      };
      for (const id of audience) this.deps.broadcaster.toPlayer(id, 'seed_reveal', reveal);
    }
  }

  // ---------- projections ----------
  snapshotFor(viewerId: string | null): TableSnapshotEvent {
    const proj = projectBlackjackSnapshotForViewer(this.state);
    const inPlay = this.isHandInProgress() || this.state.phase === 'SETTLEMENT';
    const seatedViewer = viewerId !== null && this.isSeated(viewerId) && !this.leaveAfterRound.has(viewerId);
    const seats: SeatState[] = this.state.seats.map((s) => {
      if (s.playerId === '') {
        return {
          seatIndex: s.seatIndex,
          playerId: null,
          displayName: '',
          avatarPreset: '',
          status: 'EMPTY',
          chips: 0,
          roundBet: 0,
          totalBet: 0,
          isSeen: false,
          blindTurnsUsed: 0,
          cards: [],
        };
      }
      const p = proj.seats.find((x) => x.seatIndex === s.seatIndex);
      const disconnectedAt = this.disconnected.get(s.playerId);
      const hands = p?.hands ?? [];
      const busted = hands.length > 0 && hands.every((h) => h.isBusted);
      const view: SeatState = {
        seatIndex: s.seatIndex,
        playerId: s.playerId,
        displayName: s.displayName,
        avatarPreset: this.profiles.get(s.playerId)?.avatarPreset ?? '',
        status:
          disconnectedAt !== undefined ? 'DISCONNECTED' : busted ? 'FOLDED' : hands.length > 0 || s.pendingBet > 0 ? 'ACTIVE' : 'WAITING',
        chips: s.chips,
        roundBet: s.pendingBet,
        totalBet: s.pendingBet + s.insuranceBet + s.hands.reduce((sum, h) => sum + h.bet, 0),
        isSeen: true,
        blindTurnsUsed: 0,
        cards: (hands[0]?.cards ?? []).map((c) => toCardView(c, true)),
        blackjackHands: hands.map((h) => ({
          handIndex: h.handIndex,
          cards: h.cards.map((c) => toCardView(c, true)),
          bestTotal: h.bestTotal,
          isSoft: h.isSoft,
          isBlackjack: h.isBlackjack,
          isBusted: h.isBusted,
          isStood: h.isStood,
          isDoubled: h.isDoubled,
          bet: h.bet,
          payout: h.payout,
        })),
        activeBlackjackHandIndex: s.activeHandIndex,
        insuranceBet: s.insuranceBet,
      };
      if (disconnectedAt !== undefined) view.disconnectedAtMs = disconnectedAt;
      return this.decorateSeat(view, s.playerId);
    });

    const snapshot: TableSnapshotEvent = {
      tableId: this.tableId,
      gameType: 'blackjack',
      handId: this.state.handId,
      phase: PHASE_VIEW[this.state.phase],
      pot: inPlay ? this.state.seats.reduce((sum, s) => sum + s.hands.reduce((h, x) => h + x.bet, 0), 0) : 0,
      sidePots: [],
      dealerSeatIndex: -1,
      activeSeatIndex: this.state.activeSeatIndex,
      turnExpiresAtMs: this.turnExpiresAtMs,
      communityCards: [],
      dealerCards: proj.dealerCards.map((c) => toCardView(c)),
      dealerTotal: proj.dealerTotal,
      insuranceOffered: proj.insuranceOffered,
      seats,
      spectatorCount: this.spectators.size,
      isSpectator: !seatedViewer,
      minBet: this.minBet,
      maxBet: this.maxBet,
      currentStake: 0,
    };
    if (this.state.handId) snapshot.serverSeedHash = this.state.serverSeedHash;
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
      gameType: 'blackjack',
      phase: PHASE_VIEW[this.state.phase],
      pot: this.isHandInProgress()
        ? this.state.seats.reduce((sum, s) => sum + s.hands.reduce((h, x) => h + x.bet, 0), 0)
        : 0,
      occupiedSeats: this.seatedPlayerIds().length,
      maxSeats: this.maxSeats,
      minBet: this.minBet,
      maxBet: this.maxBet,
      gridX: this.descriptor.gridX,
      gridY: this.descriptor.gridY,
    };
  }
}
