/** The solo house's seated tables: shared chair, bankroll, dealing and projection logic. */
import type {
  BlackjackHandView,
  BotRiskProfile,
  CardView,
  EquippedCosmetics,
  GameKind,
  HeldDrinkState,
  PlayerActionPayload,
  PotAwardView,
  ProgressionSummary,
  RejectionCode,
  SeatState,
  SeatStatusView,
  ServerToClientEvents,
  ShowdownHandView,
  TableActionKind,
  TablePhase,
  TableSnapshotEvent,
  TableSummary,
  TeenPattiVariantId,
} from '@velvet-noir/shared-events';
import type { DeckShuffler, ShuffledDeck } from './rules';
import {
  HOUSE_REGULARS,
  createFairSeedCommitment,
  sanitizeClientSeedWeb,
  type BanterTrigger,
  type WebSeatClientSeedInput,
} from '@velvet-noir/game-engines/web';

export interface SoloRegular {
  slug: string;
  playerId: string;
  displayName: string;
  avatarPreset: string;
  profile: BotRiskProfile;
  xpLevel: number;
}

/** Derived from the shared `@velvet-noir/game-engines` House Regulars roster. */
export const SOLO_REGULARS: readonly SoloRegular[] = HOUSE_REGULARS.map((r) => ({
  slug: r.slug,
  playerId: `npc:${r.slug}`,
  displayName: r.displayName,
  avatarPreset: r.avatarPreset,
  profile: r.profile,
  xpLevel: r.xpLevel,
}));

export interface HeroIdentity {
  playerId: string;
  displayName: string;
  avatarPreset: string;
  xpLevel: number;
  equippedCosmetics: EquippedCosmetics;
  drink: HeldDrinkState | null;
}

export type Emit = <E extends keyof ServerToClientEvents>(
  event: E,
  payload: Parameters<ServerToClientEvents[E]>[0]
) => void;

export interface HandOutcome {
  won: boolean;
  net: number;
}

export interface FeltHost {
  now(): number;
  rng(): number;
  /** Replaces any timer with the same key. */
  after(key: string, ms: number, fn: () => void): void;
  cancel(key: string): void;
  emit: Emit;
  shuffle: DeckShuffler;
  hero(): HeroIdentity;
  walletBalance(): number;
  walletAdd(amount: number): void;
  /** Someone sat, stood or a hand moved on: refresh the floor. */
  floorChanged(): void;
  handSettled(outcome: HandOutcome): { xp: number; summary: ProgressionSummary };
  /** Optional NPC banter callback when a bot raises big, folds, or wins a pot. */
  banter?(tableId: string, seat: Seat, trigger: BanterTrigger): void;
}

export interface BlackjackSeatHand {
  cards: CardView[];
  bet: number;
  stood: boolean;
  doubled: boolean;
  fromSplit: boolean;
  splitAces: boolean;
  surrendered: boolean;
  payout: number;
}

export interface Seat {
  seatIndex: number;
  playerId: string | null;
  displayName: string;
  avatarPreset: string;
  profile: BotRiskProfile | null;
  xpLevel: number;
  chips: number;
  roundBet: number;
  totalBet: number;
  inHand: boolean;
  folded: boolean;
  cards: CardView[];
  isSeen: boolean;
  blindTurns: number;
  lastAction?: string;
  sittingOut: boolean;
  acted: boolean;
  hands: BlackjackSeatHand[];
  activeHand: number;
  insuranceBet: number;
  insuranceDecided: boolean;
}

export interface Refusal {
  code: RejectionCode;
  message: string;
}

export const refuse = (code: RejectionCode, message: string): Refusal => ({ code, message });

export interface FeltConfig {
  tableId: string;
  label: string;
  gameType: GameKind;
  maxSeats: number;
  minBet: number;
  maxBet: number;
  minBuyIn: number;
  maxBuyIn: number;
  gridX: number;
  gridY: number;
  /** Chairs the regulars take when the room opens. */
  botSeats: readonly number[];
  /** Teen Patti variant rule override for this table. */
  teenPattiVariant?: TeenPattiVariantId;
}

export const emptySeat = (seatIndex: number): Seat => ({
  seatIndex,
  playerId: null,
  displayName: '',
  avatarPreset: '',
  profile: null,
  xpLevel: 1,
  chips: 0,
  roundBet: 0,
  totalBet: 0,
  inHand: false,
  folded: false,
  cards: [],
  isSeen: false,
  blindTurns: 0,
  sittingOut: false,
  acted: false,
  hands: [],
  activeHand: 0,
  insuranceBet: 0,
  insuranceDecided: false,
});

export const HIDDEN: CardView = { suit: 'spades', rank: 2, faceUp: false };

const TURN_MS = 45_000;
const SETTLE_MS = 6000;

export abstract class SoloFelt {
  readonly seats: Seat[];
  phase: TablePhase = 'IDLE';
  handId = '';
  nonce = 0;
  activeSeat = -1;
  dealer = -1;
  protected turnExpiresAt = 0;
  protected deck: CardView[] = [];
  private proof: ShuffledDeck | null = null;
  private nextCommit = createFairSeedCommitment();
  private proofSeeds: WebSeatClientSeedInput[] = [];
  private watching = false;
  private heroSeed = '';
  private heroLeaving = false;
  private disposed = false;

  constructor(
    readonly config: FeltConfig,
    protected readonly host: FeltHost,
    regulars: readonly SoloRegular[]
  ) {
    this.seats = Array.from({ length: config.maxSeats }, (_, i) => emptySeat(i));
    config.botSeats.forEach((seatIndex, i) => {
      const bot = regulars[i % regulars.length]!;
      Object.assign(this.seats[seatIndex]!, {
        playerId: bot.playerId,
        displayName: bot.displayName,
        avatarPreset: bot.avatarPreset,
        profile: bot.profile,
        xpLevel: bot.xpLevel,
        chips: this.botStack(),
      });
    });
  }

  // ---------------- game hooks ----------------

  /** Deals the opening cards from a freshly shuffled `this.deck`. */
  protected abstract deal(): void;
  protected abstract canStart(): Refusal | null;
  /** Debits forced bets before the cards go out. */
  protected openRound(): void {}
  abstract action(payload: PlayerActionPayload): Refusal | null;
  protected abstract autoAct(seat: Seat): void;
  protected abstract botAct(seat: Seat): void;
  protected abstract validActions(seat: Seat): {
    actions: TableActionKind[];
    minBet: number;
    maxBet: number;
  };
  protected abstract potTotal(): number;
  /** Folds or stands my seat so I can get up. True once the chair is free to clear. */
  protected abstract surrenderSeat(seat: Seat): boolean;

  placeBet(_amount: number): Refusal | null {
    return refuse('INVALID_ACTION', 'Stakes here are placed with the table actions');
  }

  respondSideshow(_accept: boolean): Refusal | null {
    return refuse('INVALID_ACTION', 'Sideshow only exists in Teen Patti');
  }

  protected communityCards(): CardView[] {
    return [];
  }

  protected snapshotExtras(): Partial<TableSnapshotEvent> {
    return {};
  }

  protected resetGame(): void {}

  // ---------------- chairs ----------------

  heroSeat(): Seat | null {
    const id = this.host.hero().playerId;
    return this.seats.find((s) => s.playerId === id) ?? null;
  }

  /** Where I am sitting as the floor sees it; a seat I am leaving no longer counts. */
  heroSeatIndex(): number | null {
    return this.heroLeaving ? null : (this.heroSeat()?.seatIndex ?? null);
  }

  protected isHero(seat: Seat): boolean {
    return seat.playerId === this.host.hero().playerId;
  }

  protected occupied(): Seat[] {
    return this.seats.filter((s) => s.playerId !== null);
  }

  private audience(): boolean {
    return this.watching || this.heroSeat() !== null;
  }

  protected botStack(): number {
    return Math.min(this.config.maxBuyIn, this.config.minBet * 100);
  }

  isHandInProgress(): boolean {
    return this.phase !== 'IDLE' && this.phase !== 'BETTING' && this.phase !== 'POT_SETTLEMENT';
  }

  sit(seatIndex: number, buyIn: number, clientSeed: string): Refusal | null {
    const seat = this.seats[seatIndex];
    if (!seat) return refuse('INVALID_INPUT', 'No such chair');
    if (this.heroSeat()) return refuse('ALREADY_SEATED', 'You are already at this table');
    if (seat.playerId !== null && (seat.inHand || this.isHandInProgress())) {
      return refuse('SEAT_OCCUPIED', 'That chair is taken');
    }
    if (!Number.isInteger(buyIn) || buyIn < this.config.minBuyIn || buyIn > this.config.maxBuyIn) {
      return refuse(
        'INVALID_INPUT',
        `Buy-in must be ${this.config.minBuyIn}–${this.config.maxBuyIn}`
      );
    }
    if (buyIn > this.host.walletBalance()) {
      return refuse('INSUFFICIENT_CHIPS', 'Not enough Velvet Chips for that buy-in');
    }
    const hero = this.host.hero();
    this.host.walletAdd(-buyIn);
    Object.assign(seat, emptySeat(seatIndex), {
      playerId: hero.playerId,
      displayName: hero.displayName,
      avatarPreset: hero.avatarPreset,
      xpLevel: hero.xpLevel,
      chips: buyIn,
    });
    this.heroSeed = sanitizeClientSeedWeb(clientSeed, '');
    this.heroLeaving = false;
    this.sync();
    this.scheduleIdle();
    this.host.floorChanged();
    return null;
  }

  leaveSeat(): Refusal | null {
    const seat = this.heroSeat();
    if (!seat || this.heroLeaving) return refuse('NOT_SEATED', 'You are not seated at this table');
    this.heroLeaving = true;
    // Standing up with chips riding on a live hand calls the hand off and returns them.
    if (this.isHandInProgress() && this.unsettledStake(seat) > 0) {
      this.voidHand();
      this.vacateHero();
    } else if (!seat.inHand || this.phase === 'POT_SETTLEMENT' || this.surrenderSeat(seat)) {
      this.vacateHero();
    }
    this.host.floorChanged();
    return null;
  }

  private vacateHero(): void {
    const seat = this.heroSeat();
    this.heroLeaving = false;
    if (!seat) return;
    // A wager not yet dealt comes back with the stack.
    this.host.walletAdd(seat.chips + (seat.inHand ? 0 : seat.roundBet));
    // A live hand still needs the chips I left in the pot.
    if (this.isHandInProgress() && seat.inHand) {
      Object.assign(seat, { playerId: `left:${this.handId}`, chips: 0, folded: true });
    } else {
      Object.assign(seat, emptySeat(seat.seatIndex));
    }
    if (!this.audience()) {
      this.halt();
    } else {
      this.broadcast();
      this.scheduleIdle();
    }
  }

  spectate(active: boolean): void {
    this.watching = active;
    if (active) {
      this.sync();
      this.scheduleIdle();
    } else if (!this.audience()) {
      this.halt();
    }
  }

  toggleSitOut(sitOut: boolean): Refusal | null {
    const seat = this.heroSeat();
    if (!seat) return refuse('NOT_SEATED', 'You are not seated at this table');
    seat.sittingOut = sitOut;
    this.broadcast();
    this.scheduleIdle();
    return null;
  }

  rebuy(amount: number): Refusal | null {
    const seat = this.heroSeat();
    if (!seat) return refuse('NOT_SEATED', 'You are not seated at this table');
    if (seat.inHand && this.isHandInProgress()) {
      return refuse('INVALID_STATE', 'Rebuy between hands');
    }
    if (!Number.isInteger(amount) || amount <= 0) return refuse('INVALID_INPUT', 'Name an amount');
    if (seat.chips + seat.roundBet + amount > this.config.maxBuyIn) {
      return refuse('INVALID_INPUT', `This table holds at most ${this.config.maxBuyIn} a seat`);
    }
    if (amount > this.host.walletBalance()) {
      return refuse('INSUFFICIENT_CHIPS', 'Not enough Velvet Chips to rebuy');
    }
    this.host.walletAdd(-amount);
    seat.chips += amount;
    this.broadcast();
    this.scheduleIdle();
    this.host.floorChanged();
    return null;
  }

  /**
   * Chips a seat has riding on a round nobody has paid out yet. A hand already folded
   * is lost, not owed.
   */
  protected unsettledStake(seat: Seat): number {
    if (this.phase === 'IDLE' || this.phase === 'POT_SETTLEMENT' || seat.folded) return 0;
    return Math.max(seat.totalBet, seat.roundBet);
  }

  /** My chips that would come back to me if the table closed now: stack and live bets. */
  chipsAtRisk(): number {
    const seat = this.heroSeat();
    return seat ? seat.chips + this.unsettledStake(seat) : 0;
  }

  /** Calls the round off: every unsettled bet goes back to the stack it came from. */
  private voidHand(): void {
    for (const seat of this.seats) {
      if (seat.playerId !== null) seat.chips += this.unsettledStake(seat);
    }
    this.halt();
  }

  /** Closes the table: my stack and any unsettled bet go back to the wallet. */
  dispose(): void {
    const seat = this.heroSeat();
    if (seat) {
      this.host.walletAdd(this.chipsAtRisk());
      Object.assign(seat, emptySeat(seat.seatIndex));
    }
    this.watching = false;
    this.disposed = true;
    this.halt();
  }

  private halt(): void {
    for (const key of ['deal', 'turn', 'reset', 'step']) this.cancel(key);
    if (this.phase === 'IDLE') return;
    // Nobody is watching: wind the table back without playing the hand out.
    for (const seat of this.seats) {
      if (seat.playerId?.startsWith('left:')) Object.assign(seat, emptySeat(seat.seatIndex));
      else this.clearSeat(seat);
    }
    this.phase = 'IDLE';
    this.activeSeat = -1;
    this.resetGame();
  }

  // ---------------- timers ----------------

  protected after(key: string, ms: number, fn: () => void): void {
    this.host.after(`${this.config.tableId}:${key}`, ms, fn);
  }

  protected cancel(key: string): void {
    this.host.cancel(`${this.config.tableId}:${key}`);
  }

  /** With someone watching, the next hand comes round on its own. */
  protected scheduleIdle(): void {
    if (this.disposed || this.phase !== 'IDLE' || !this.audience() || this.canStart()) return;
    // A seated player gets time to press Deal.
    this.after('deal', this.heroSeat() ? 9000 : 3000, () => void this.start());
  }

  // ---------------- a hand ----------------

  dealRequest(clientSeed?: string): Refusal | null {
    if (!this.heroSeat()) return refuse('NOT_SEATED', 'Only seated players can request a deal');
    if (clientSeed) this.heroSeed = sanitizeClientSeedWeb(clientSeed, '');
    return this.start();
  }

  protected start(): Refusal | null {
    if (this.phase !== 'IDLE' && this.phase !== 'BETTING') {
      return refuse('INVALID_STATE', 'A round is already in progress');
    }
    const refusal = this.canStart();
    if (refusal) return refusal;
    this.cancel('deal');
    this.nonce += 1;
    this.handId = `${this.config.tableId}-solo-${this.host.now()}-${this.nonce}`;
    this.phase = 'DEAL_CARDS';
    // The last hand's seed is revealed and spent; consume the pre-committed seed for this hand.
    this.proof = null;
    const commit = this.nextCommit;
    this.nextCommit = createFairSeedCommitment();
    // Seal the FOLLOWING hand right away, before any seed for it can be submitted.
    this.announceNext();
    const handId = this.handId;
    const hero = this.heroSeat();
    const seeds = hero
      ? [{ seatIndex: hero.seatIndex, playerId: hero.playerId!, clientSeed: this.heroSeed }]
      : [{ seatIndex: 0, playerId: 'house', clientSeed: 'house' }];

    void this.host.shuffle(seeds, this.nonce, commit).then((shuffled) => {
      if (this.disposed || this.handId !== handId || this.phase !== 'DEAL_CARDS') return;
      this.proof = shuffled;
      this.proofSeeds = seeds;
      this.deck = shuffled.deck.map((c) => ({ ...c }));
      this.announceCommitment();
      this.openRound();
      this.deal();
      this.host.floorChanged();
    });
    return null;
  }

  /** Publishes either the live hand's hash or the upcoming pre-committed hash before deal. */
  private announceCommitment(): void {
    if (!this.audience()) return;
    if (this.phase !== 'IDLE' && this.proof) {
      this.host.emit('seed_commitment', {
        tableId: this.config.tableId,
        handId: this.handId,
        nonce: this.nonce,
        serverSeedHash: this.proof.serverSeedHash,
      });
    }
    this.announceNext();
  }

  /** Publishes the hash sealing hand `nonce + 1` (generated before its seeds are taken). */
  private announceNext(): void {
    if (!this.audience()) return;
    this.host.emit('seed_commitment', {
      tableId: this.config.tableId,
      handId: `${this.config.tableId}-next:${this.nonce + 1}`,
      nonce: this.nonce + 1,
      serverSeedHash: this.nextCommit.serverSeedHash,
    });
  }

  /** Brings a newcomer up to date, including the commitment of a hand already under way. */
  sync(): void {
    this.announceCommitment();
    this.broadcast();
  }

  protected draw(faceUp = true): CardView {
    // One deck is plenty for these tables; a freak run reshuffles the proven order.
    if (this.deck.length === 0) this.deck = this.proof!.deck.map((c) => ({ ...c }));
    return { ...this.deck.shift()!, faceUp };
  }

  protected emitDealt(): void {
    if (!this.audience()) return;
    const hero = this.heroSeat();
    this.host.emit('deal_cards', {
      tableId: this.config.tableId,
      handId: this.handId,
      seatsDealt: this.seats
        .filter((s) => s.inHand)
        .map((s) => ({ seatIndex: s.seatIndex, cardCount: (s.hands[0]?.cards ?? s.cards).length })),
      // Teen Patti faces stay with the house until I look.
      ...(hero?.inHand && this.config.gameType !== 'teen-patti'
        ? { yourCards: (hero.hands[0]?.cards ?? hero.cards).map((c) => ({ ...c, faceUp: true })) }
        : {}),
    });
  }

  protected chip(seat: Seat, amount: number, action: TableActionKind | 'ANTE' | 'BLIND'): void {
    if (amount <= 0) return;
    this.host.emit('table_chip_event', {
      tableId: this.config.tableId,
      handId: this.handId,
      seatIndex: seat.seatIndex,
      playerId: seat.playerId!,
      isBot: seat.profile !== null,
      action,
      amount,
      potAfter: this.potTotal(),
      ts: this.host.now(),
    });
  }

  protected beginTurn(seatIndex: number): void {
    const seat = this.seats[seatIndex]!;
    this.activeSeat = seatIndex;
    this.cancel('turn');
    this.turnExpiresAt = this.host.now() + TURN_MS;
    this.broadcast();
    if (this.isHero(seat)) {
      this.promptHero();
      this.after('turn', TURN_MS, () => this.autoAct(seat));
    } else {
      this.after('turn', 650 + Math.floor(this.host.rng() * 750), () => this.botAct(seat));
    }
  }

  protected promptHero(): void {
    const seat = this.heroSeat();
    if (!seat || seat.seatIndex !== this.activeSeat) return;
    const { actions, minBet, maxBet } = this.validActions(seat);
    this.host.emit('turn_prompt', {
      tableId: this.config.tableId,
      handId: this.handId,
      seatIndex: seat.seatIndex,
      validActions: actions,
      minBet,
      maxBet,
      expiresAtMs: this.turnExpiresAt,
    });
  }

  /** The actor check every action shares. */
  protected heroToAct(handId: string): Seat | Refusal {
    const seat = this.heroSeat();
    if (!seat) return refuse('NOT_SEATED', 'Only seated players can act');
    if (handId && handId !== this.handId) return refuse('STALE_HAND', 'That hand has moved on');
    if (seat.seatIndex !== this.activeSeat) return refuse('NOT_YOUR_TURN', 'Not your turn');
    return seat;
  }

  /** Shows the table the result, pays XP, then clears for the next hand. */
  protected settle(result: {
    wonByFold: boolean;
    awards: PotAwardView[];
    showdownHands: ShowdownHandView[];
    outcome: HandOutcome | null;
  }): void {
    this.cancel('turn');
    this.cancel('step');
    this.phase = 'POT_SETTLEMENT';
    this.activeSeat = -1;
    this.broadcast();
    const rewards = result.outcome ? this.host.handSettled(result.outcome) : null;
    const heroId = this.host.hero().playerId;
    if (this.audience()) {
      this.host.emit('pot_settlement', {
        tableId: this.config.tableId,
        handId: this.handId,
        wonByFold: result.wonByFold,
        awards: result.awards,
        showdownHands: result.showdownHands,
        updatedBalances: Object.fromEntries(this.occupied().map((s) => [s.playerId!, s.chips])),
        ...(rewards
          ? {
              xpAwarded: { [heroId]: rewards.xp },
              progressionUpdates: { [heroId]: rewards.summary },
            }
          : {}),
      });
      const firstWinner = result.awards[0]?.winnerSeats[0];
      if (firstWinner !== undefined) {
        const winner = this.seats[firstWinner];
        if (winner?.profile) this.host.banter?.(this.config.tableId, winner, 'POT_WIN');
      }
      if (this.proof) {
        this.host.emit('seed_reveal', {
          tableId: this.config.tableId,
          handId: this.handId,
          nonce: this.nonce,
          serverSeed: this.proof.serverSeed,
          deckOrder: this.proof.deck.map((c) => ({ ...c, faceUp: true })),
          seatClientSeeds: this.proofSeeds,
        });
      }
    }
    if (this.heroLeaving) this.vacateHero();
    this.host.floorChanged();
    this.after('reset', SETTLE_MS, () => this.reset());
  }

  private clearSeat(seat: Seat): void {
    Object.assign(seat, {
      roundBet: 0,
      totalBet: 0,
      inHand: false,
      folded: false,
      cards: [],
      isSeen: false,
      blindTurns: 0,
      lastAction: undefined,
      acted: false,
      hands: [],
      activeHand: 0,
      insuranceBet: 0,
      insuranceDecided: false,
    });
  }

  protected reset(): void {
    this.cancel('reset');
    this.proof = null;
    for (const seat of this.seats) {
      if (seat.playerId?.startsWith('left:')) {
        Object.assign(seat, emptySeat(seat.seatIndex));
        continue;
      }
      this.clearSeat(seat);
      // A broke regular goes to the cashier between hands.
      if (seat.profile && seat.chips < this.config.minBet * 10) seat.chips = this.botStack();
    }
    this.phase = 'IDLE';
    this.activeSeat = -1;
    this.resetGame();
    this.broadcast();
    this.host.floorChanged();
    this.scheduleIdle();
  }

  // ---------------- projections ----------------

  private seatView(seat: Seat): SeatState {
    if (seat.playerId === null || seat.playerId.startsWith('left:')) {
      return {
        seatIndex: seat.seatIndex,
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
    const hero = this.isHero(seat) ? this.host.hero() : null;
    const open =
      this.phase === 'POT_SETTLEMENT' && !seat.folded && this.showsAtShowdown();
    const mine =
      hero !== null && (this.config.gameType !== 'teen-patti' || seat.isSeen || open);
    const faces = this.config.gameType === 'blackjack' || mine || open;
    const status: SeatStatusView = seat.folded
      ? 'FOLDED'
      : !seat.inHand
        ? seat.roundBet > 0
          ? 'ACTIVE'
          : 'WAITING'
        : seat.chips === 0 && this.config.gameType !== 'blackjack'
          ? 'ALL_IN'
          : 'ACTIVE';
    const hands: BlackjackHandView[] | undefined =
      this.config.gameType === 'blackjack' ? this.blackjackViews(seat) : undefined;
    return {
      seatIndex: seat.seatIndex,
      playerId: seat.playerId,
      displayName: seat.displayName,
      avatarPreset: seat.avatarPreset,
      status,
      chips: seat.chips,
      roundBet: seat.roundBet,
      totalBet: seat.totalBet,
      isSeen: seat.isSeen,
      blindTurnsUsed: seat.blindTurns,
      cards: (seat.hands[0]?.cards ?? seat.cards).map((c) =>
        faces ? { ...c, faceUp: true } : { ...HIDDEN }
      ),
      xpLevel: hero?.xpLevel ?? seat.xpLevel,
      isBot: seat.profile !== null,
      isSittingOut: seat.sittingOut,
      ...(seat.profile ? { botProfile: seat.profile } : {}),
      ...(seat.lastAction ? { lastAction: seat.lastAction } : {}),
      ...(hero ? { equippedCosmetics: hero.equippedCosmetics } : {}),
      ...(hero?.drink ? { activeDrink: hero.drink.drinkId } : {}),
      ...(hands
        ? {
            blackjackHands: hands,
            activeBlackjackHandIndex: seat.activeHand,
            insuranceBet: seat.insuranceBet,
          }
        : {}),
    };
  }

  /** False when the pot was taken without anyone turning a card. */
  protected showsAtShowdown(): boolean {
    return true;
  }

  protected blackjackViews(_seat: Seat): BlackjackHandView[] {
    return [];
  }

  snapshot(): TableSnapshotEvent {
    return {
      tableId: this.config.tableId,
      gameType: this.config.gameType,
      handId: this.handId,
      phase: this.phase,
      pot: this.potTotal(),
      sidePots: [],
      dealerSeatIndex: this.dealer,
      activeSeatIndex: this.activeSeat,
      turnExpiresAtMs: this.activeSeat >= 0 ? this.turnExpiresAt : 0,
      communityCards: this.communityCards(),
      seats: this.seats.map((s) => this.seatView(s)),
      spectatorCount: this.watching ? 1 : 0,
      isSpectator: this.heroSeat() === null,
      minBet: this.config.minBet,
      maxBet: this.config.maxBet,
      currentStake: 0,
      ...(this.proof && this.phase !== 'IDLE'
        ? { serverSeedHash: this.proof.serverSeedHash }
        : { serverSeedHash: this.nextCommit.serverSeedHash }),
      ...this.snapshotExtras(),
    };
  }

  broadcast(): void {
    if (this.audience()) this.host.emit('table_snapshot', this.snapshot());
  }

  summary(): TableSummary {
    const { tableId, label, gameType, maxSeats, minBet, maxBet, gridX, gridY } = this.config;
    return {
      tableId,
      label,
      gameType,
      phase: this.phase,
      pot: this.potTotal(),
      occupiedSeats: this.occupied().filter((s) => !s.playerId!.startsWith('left:')).length,
      maxSeats,
      minBet,
      maxBet,
      gridX,
      gridY,
      ...(gameType === 'teen-patti' && this.config.teenPattiVariant
        ? { teenPattiVariant: this.config.teenPattiVariant }
        : {}),
    };
  }
}
