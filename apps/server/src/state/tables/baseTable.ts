import type {
  BarDrinkId,
  BotRiskProfile,
  EquippedCosmetics,
  DealCardsClientPayload,
  GameKind,
  LobbyType,
  RoomTierId,
  SeatState,
  TeenPattiVariantId,
  TableChipEvent,
  PlaceBetPayload,
  PlayerActionPayload,
  RejectionCode,
  SideshowRespondPayload,
  TableSnapshotEvent,
  TableSummary,
} from '@velvet-noir/shared-events';
import type {
  Broadcaster,
  Scheduler,
  ServerEventName,
  ServerEventPayload,
  TimerHandle,
} from '../runtime';

export type TableResult<T = void> =
  | { ok: true; value: T; handId?: string }
  | { ok: false; code: RejectionCode; message: string };

export function reject(code: RejectionCode, message: string): { ok: false; code: RejectionCode; message: string } {
  return { ok: false, code, message };
}

export interface SeatProfile {
  displayName: string;
  avatarPreset: string;
  isBot?: boolean;
  botProfile?: BotRiskProfile;
  xpLevel?: number;
}

/** One seat's economic outcome for a settled hand / round. */
export interface SettlementSeatResult {
  playerId: string;
  seatIndex: number;
  isBot: boolean;
  /** Chips the seat put at risk this hand (bets, blinds, boot, insurance). */
  contributed: number;
  /** Chips returned to the seat at settlement (0 for a loss). */
  payout: number;
}

export interface SettlementInfo {
  handId: string;
  potTotal: number;
  serverSeedHash?: string;
  serverSeed?: string;
  results: SettlementSeatResult[];
}

export interface TableDescriptor {
  tableId: string;
  roomCode: string;
  label: string;
  gameType: GameKind;
  gridX: number;
  gridY: number;
  /** Wallet scope chips are debited from / credited to (global or private room code). */
  walletScope: string;
  roomTier?: RoomTierId;
  lobbyType?: LobbyType;
  /** Private-lobby Teen Patti ruleset (Teen Patti tables only). */
  teenPattiVariant?: TeenPattiVariantId;
}

/** Live per-player table-felt decorations (equipped cosmetics, bar drink in hand). */
export interface SeatDecorations {
  equippedCosmetics?: EquippedCosmetics;
  activeDrink?: BarDrinkId;
}

export interface TableTimings {
  turnTimeoutMs: number;
  /** Delay before an idle table with enough players auto-starts a hand. null = manual `deal_cards` only. */
  autoStartDelayMs: number | null;
  /** How long the POT_SETTLEMENT / showdown result stays on screen before the table resets. */
  settlementDelayMs: number;
  /** Blackjack: betting window after the first bet before cards are auto-dealt. null = manual. */
  bettingWindowMs: number | null;
  /** Delay before the server acts for a player on autopilot (disconnected past grace / leaving). */
  autopilotActDelayMs: number;
  /** Roulette: how long the result stays up before the next round opens (default 5.6s, the ball animation). */
  rouletteSettlementDelayMs?: number;
  /** Roulette: shared countdown when one of several humans calls the spin (default 10s). */
  rouletteCallCountdownMs?: number;
  /** House Regular NPCs: delay before bots fill / vacate seats after a seating change. */
  botSeatDelayMs?: number;
  /** House Regular NPCs: think-time window before a bot acts on its turn. */
  botThinkMinMs?: number;
  botThinkMaxMs?: number;
}

export interface TableControllerDeps {
  scheduler: Scheduler;
  broadcaster: Broadcaster;
  timings: TableTimings;
  /** Chips leaving the table back to the player's wallet (seat vacated). */
  onCashOut: (playerId: string, chips: number, reason: string) => void;
  /** Seat occupancy changed (lobby floor summaries should refresh). */
  onSeatingChanged: () => void;
  /** Called after each state change with the fog-of-war public projection (for persistence). */
  onPersist?: (snapshot: TableSnapshotEvent) => void;
  /**
   * A hand / round settled. Returns the XP awarded per human player (synchronously
   * computed) so it can ride along on `pot_settlement`; persistence happens async.
   */
  onSettlement?: (info: SettlementInfo) => Record<string, number> | undefined;
  /** Equipped cosmetics / active drink for a seated player (synced onto `SeatState`). */
  seatDecorations?: (playerId: string) => SeatDecorations | undefined;
  /** Players waiting in this table's seat queue (`TableSnapshotEvent.waitlistCount`). */
  waitlistCount?: () => number;
}

export interface ChipSeatSample {
  seatIndex: number;
  playerId: string;
  chips: number;
}

/**
 * Shared plumbing for every authoritative table: viewer tracking (seated + spectators),
 * per-viewer fan-out, disconnect bookkeeping, autopilot and timers.
 */
export abstract class BaseTableController {
  protected readonly profiles = new Map<string, SeatProfile>();
  protected readonly spectators = new Set<string>();
  /** playerId -> disconnectedAtMs */
  protected readonly disconnected = new Map<string, number>();
  /** Players the server acts for on their turn (grace expired, or leaving mid-round). */
  protected readonly autopilot = new Set<string>();
  /** Players who asked to leave mid-round; vacated at the end of the round. */
  protected readonly leaveAfterRound = new Set<string>();
  /** Players keeping their chair but skipping deals (auto-fold if caught mid-hand). */
  protected readonly sittingOut = new Set<string>();

  protected turnTimer: TimerHandle | null = null;
  protected turnTimerKey = '';
  protected phaseTimer: TimerHandle | null = null;
  protected autopilotTimer: TimerHandle | null = null;
  protected disposed = false;

  abstract readonly maxSeats: number;
  abstract readonly minBet: number;
  abstract readonly maxBet: number;
  abstract readonly minBuyIn: number;
  abstract readonly maxBuyIn: number;

  constructor(
    public readonly descriptor: TableDescriptor,
    protected readonly deps: TableControllerDeps
  ) {}

  get tableId(): string {
    return this.descriptor.tableId;
  }

  get gameType(): GameKind {
    return this.descriptor.gameType;
  }

  protected now(): number {
    return this.deps.scheduler.now();
  }

  // ---------- abstract game surface ----------
  abstract sit(
    playerId: string,
    profile: SeatProfile,
    seatIndex: number,
    buyInChips: number,
    clientSeed: string
  ): TableResult;
  /** `deferred: true` means the seat is held until the round ends (chips cashed out then). */
  abstract leave(playerId: string): TableResult<{ deferred: boolean }>;
  abstract seatIndexOf(playerId: string): number;
  /** Players currently holding a seat (including ones leaving at round end). */
  abstract seatedPlayerIds(): string[];
  abstract isHandInProgress(): boolean;
  abstract currentHandId(): string;
  abstract activePlayerId(): string | null;
  /** Total chips currently on this table (stacks + pot + in-play bets) for a player-set audit. */
  abstract chipsOnTable(): number;
  abstract placeBet(playerId: string, payload: PlaceBetPayload): TableResult;
  abstract deal(playerId: string, payload: DealCardsClientPayload): TableResult;
  abstract action(playerId: string, payload: PlayerActionPayload): TableResult;
  abstract sideshowRespond(playerId: string, payload: SideshowRespondPayload): TableResult;
  abstract snapshotFor(viewerId: string | null): TableSnapshotEvent;
  abstract summary(): TableSummary;
  /**
   * Adds chips to a seated player's stack between hands (`table_rebuy`). The caller has
   * already debited the wallet; returns false if the seat cannot take chips right now.
   */
  abstract addSeatChips(playerId: string, amount: number): boolean;
  /** A seated player's current stack (chips in front of them, excluding live bets). */
  abstract seatStack(playerId: string): number;
  /** Server acts for the current active player (turn timeout / autopilot). */
  protected abstract autoActForActive(reason: 'timeout' | 'autopilot'): void;
  /** Vacate a seat immediately when legal (between rounds). Returns true if vacated. */
  protected abstract vacateNow(playerId: string, reason: string): boolean;

  // ---------- viewers & fan-out ----------
  isSeated(playerId: string): boolean {
    return this.seatIndexOf(playerId) >= 0;
  }

  isSpectating(playerId: string): boolean {
    return this.spectators.has(playerId);
  }

  viewerIds(): string[] {
    const ids = new Set<string>();
    for (const id of this.seatedPlayerIds()) {
      if (!this.leaveAfterRound.has(id)) ids.add(id);
    }
    for (const id of this.spectators) ids.add(id);
    return [...ids];
  }

  protected toViewers<E extends ServerEventName>(event: E, payload: ServerEventPayload<E>): void {
    for (const id of this.viewerIds()) this.deps.broadcaster.toPlayer(id, event, payload);
  }

  protected toViewersEach<E extends ServerEventName>(
    event: E,
    build: (viewerId: string) => ServerEventPayload<E> | null
  ): void {
    for (const id of this.viewerIds()) {
      const payload = build(id);
      if (payload) this.deps.broadcaster.toPlayer(id, event, payload);
    }
  }

  sendSnapshotTo(playerId: string): void {
    this.deps.broadcaster.toPlayer(playerId, 'table_snapshot', this.snapshotFor(playerId));
  }

  broadcastSnapshots(): void {
    this.toViewersEach('table_snapshot', (id) => this.snapshotFor(id));
    this.deps.onPersist?.(this.snapshotFor(null));
  }

  addSpectator(playerId: string): TableResult {
    if (this.isSeated(playerId)) return reject('ALREADY_SEATED', 'Seated players cannot spectate their own table');
    this.spectators.add(playerId);
    this.sendSnapshotTo(playerId);
    this.sendUpcomingCommitment(playerId);
    return { ok: true, value: undefined };
  }

  /** Sends a newcomer the hash sealing the next round (before they can submit a seed for it). */
  protected sendUpcomingCommitment(_playerId: string): void {}

  removeSpectator(playerId: string): void {
    this.spectators.delete(playerId);
  }

  getProfile(playerId: string): SeatProfile | undefined {
    return this.profiles.get(playerId);
  }

  isBotPlayer(playerId: string): boolean {
    return this.profiles.get(playerId)?.isBot === true;
  }

  /** True when the player asked to leave and only holds the seat until the round ends. */
  isLeaving(playerId: string): boolean {
    return this.leaveAfterRound.has(playerId);
  }

  /**
   * Adds NPC / progression / social decorations (isBot, botProfile, xpLevel,
   * equippedCosmetics, activeDrink, isSittingOut) to a seat view.
   */
  protected decorateSeat(view: SeatState, playerId: string | null): SeatState {
    if (!playerId) return view;
    const profile = this.profiles.get(playerId);
    if (!profile) return view;
    if (profile.isBot) view.isBot = true;
    if (profile.botProfile) view.botProfile = profile.botProfile;
    if (profile.xpLevel !== undefined) view.xpLevel = profile.xpLevel;
    const decor = profile.isBot ? undefined : this.deps.seatDecorations?.(playerId);
    if (decor?.equippedCosmetics && Object.keys(decor.equippedCosmetics).length > 0) {
      view.equippedCosmetics = { ...decor.equippedCosmetics };
    }
    if (decor?.activeDrink) view.activeDrink = decor.activeDrink;
    if (this.sittingOut.has(playerId)) view.isSittingOut = true;
    return view;
  }

  /** Table-level snapshot extras shared by every controller (variant, waitlist). */
  protected decorateSnapshot(snapshot: TableSnapshotEvent): TableSnapshotEvent {
    if (this.descriptor.teenPattiVariant && this.gameType === 'teen-patti') {
      snapshot.teenPattiVariant = this.descriptor.teenPattiVariant;
    }
    const waiting = this.deps.waitlistCount?.() ?? 0;
    if (waiting > 0) snapshot.waitlistCount = waiting;
    return snapshot;
  }

  // ---------- sit-out ----------
  isSittingOut(playerId: string): boolean {
    return this.sittingOut.has(playerId);
  }

  /**
   * Keeps the chair but skips upcoming deals. A player caught mid-hand is put on
   * autopilot (server auto-folds / checks / stands for them) until the hand ends.
   */
  setSitOut(playerId: string, sitOut: boolean): TableResult {
    if (!this.isSeated(playerId)) return reject('NOT_SEATED', 'Take a seat before sitting out');
    if (this.leaveAfterRound.has(playerId)) return reject('NOT_SEATED', 'You have left this table');
    if (sitOut === this.sittingOut.has(playerId)) return { ok: true, value: undefined };
    if (sitOut) {
      this.sittingOut.add(playerId);
      if (this.isHandInProgress()) {
        this.autopilot.add(playerId);
        this.maybeRunAutopilot();
      }
    } else {
      this.sittingOut.delete(playerId);
      if (!this.disconnected.has(playerId)) this.autopilot.delete(playerId);
    }
    this.onSitOutChanged();
    this.broadcastSnapshots();
    return { ok: true, value: undefined };
  }

  /** Hook for controllers that need to react (e.g. auto-start once a player sits back in). */
  protected onSitOutChanged(): void {}

  /**
   * Emits `table_chip_event` for every seat whose stack shrank between two samples
   * (chips sliding from a stack into the pot / betting circle).
   */
  protected emitChipMovements(
    before: readonly ChipSeatSample[],
    after: readonly ChipSeatSample[],
    action: TableChipEvent['action'],
    handId: string,
    potAfter: number
  ): void {
    const prev = new Map(before.map((s) => [s.seatIndex, s]));
    for (const seat of after) {
      const was = prev.get(seat.seatIndex);
      if (!was || was.playerId !== seat.playerId) continue;
      const amount = was.chips - seat.chips;
      if (amount <= 0) continue;
      const payload: TableChipEvent = {
        tableId: this.tableId,
        handId,
        seatIndex: seat.seatIndex,
        playerId: seat.playerId,
        isBot: this.isBotPlayer(seat.playerId),
        action,
        amount,
        potAfter,
        ts: this.now(),
      };
      this.deps.broadcaster.toLobby(this.descriptor.roomCode, 'table_chip_event', payload);
    }
  }

  // ---------- disconnect / reconnect ----------
  isDisconnected(playerId: string): boolean {
    return this.disconnected.has(playerId);
  }

  markDisconnected(playerId: string): void {
    this.spectators.delete(playerId);
    if (!this.isSeated(playerId)) return;
    this.disconnected.set(playerId, this.now());
    this.broadcastSnapshots();
  }

  markReconnected(playerId: string): boolean {
    const was = this.disconnected.delete(playerId);
    const keepAutopilot = this.leaveAfterRound.has(playerId) || (this.sittingOut.has(playerId) && this.isHandInProgress());
    if (!keepAutopilot) this.autopilot.delete(playerId);
    if (was) this.broadcastSnapshots();
    return was;
  }

  /** Grace period expired while still disconnected. */
  onGraceExpired(playerId: string): void {
    if (!this.isSeated(playerId) || !this.disconnected.has(playerId)) return;
    this.autopilot.add(playerId);
    if (!this.isHandInProgress()) {
      this.vacateNow(playerId, 'disconnect-grace-expired');
      this.afterVacate();
      return;
    }
    this.maybeRunAutopilot();
  }

  /** Vacates every autopilot-disconnected / leaving seat (call between rounds). */
  protected vacateDepartedSeats(): boolean {
    let changed = false;
    for (const id of [...this.seatedPlayerIds()]) {
      const goneForGood = this.autopilot.has(id) && this.disconnected.has(id);
      if (goneForGood || this.leaveAfterRound.has(id)) {
        if (this.vacateNow(id, goneForGood ? 'disconnect-grace-expired' : 'left-table')) changed = true;
      }
    }
    return changed;
  }

  protected afterVacate(): void {
    this.broadcastSnapshots();
    this.deps.onSeatingChanged();
  }

  protected forgetPlayer(playerId: string): void {
    this.profiles.delete(playerId);
    this.disconnected.delete(playerId);
    this.autopilot.delete(playerId);
    this.leaveAfterRound.delete(playerId);
    this.sittingOut.delete(playerId);
  }

  // ---------- timers ----------
  protected clearTurnTimer(): void {
    this.deps.scheduler.clearTimeout(this.turnTimer);
    this.turnTimer = null;
    this.turnTimerKey = '';
  }

  /**
   * (Re)arms the authoritative turn timer for `key`, expiring at `expiresAtMs`.
   * A no-op if the same turn is already armed.
   */
  protected armTurnTimer(key: string, expiresAtMs: number): void {
    if (this.turnTimerKey === key && this.turnTimer !== null) return;
    this.clearTurnTimer();
    this.turnTimerKey = key;
    this.turnTimer = this.deps.scheduler.setTimeout(() => {
      this.turnTimer = null;
      if (this.disposed || this.turnTimerKey !== key) return;
      this.turnTimerKey = '';
      this.autoActForActive('timeout');
    }, Math.max(0, expiresAtMs - this.now()));
  }

  protected clearPhaseTimer(): void {
    this.deps.scheduler.clearTimeout(this.phaseTimer);
    this.phaseTimer = null;
  }

  protected setPhaseTimer(delayMs: number, fn: () => void): void {
    this.clearPhaseTimer();
    this.phaseTimer = this.deps.scheduler.setTimeout(() => {
      this.phaseTimer = null;
      if (!this.disposed) fn();
    }, delayMs);
  }

  /** If the player to act is on autopilot, act for them after a short delay. */
  protected maybeRunAutopilot(): void {
    const active = this.activePlayerId();
    if (!active || !this.autopilot.has(active)) return;
    if (this.autopilotTimer !== null) return;
    this.autopilotTimer = this.deps.scheduler.setTimeout(() => {
      this.autopilotTimer = null;
      if (this.disposed) return;
      const still = this.activePlayerId();
      if (still && this.autopilot.has(still)) this.autoActForActive('autopilot');
    }, this.deps.timings.autopilotActDelayMs);
  }

  dispose(): void {
    this.disposed = true;
    this.clearTurnTimer();
    this.clearPhaseTimer();
    this.deps.scheduler.clearTimeout(this.autopilotTimer);
    this.autopilotTimer = null;
  }
}
