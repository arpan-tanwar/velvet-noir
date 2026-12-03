import { DEALER_TIP_RULES, DEFAULT_ROOM_TIER, stakeScaleForTier } from '@velvet-noir/db';
import {
  createSlotCommitment,
  sanitizeClientSeed,
  spinNoirSlots,
  teenPattiVariantFromName,
  type SlotCommitment,
  type SlotPlayerState,
} from '@velvet-noir/game-engines';
import type {
  BarDrinkId,
  ChatMessageEvent,
  DealCardsClientPayload,
  DealerTippedEvent,
  GameKind,
  PlaceBetPayload,
  PlayerActionPayload,
  QueueForSeatPayload,
  RouletteBetPayload,
  RouletteRebetPayload,
  RouletteSpinPayload,
  SideshowRespondPayload,
  SitAtSeatPayload,
  SlotSpinPayload,
  SlotSpinResultEvent,
  SpectateTablePayload,
  TableSnapshotEvent,
  TableRebuyPayload,
  TableSummary,
  TipDealerPayload,
  ToggleSitOutPayload,
} from '@velvet-noir/shared-events';
import { BotDirector, DEFAULT_BOT_CONFIG, isBotId, type BotDirectorConfig } from '../ai/botDirector';
import { seededRng, type Rng } from '../ai/npcEngine';
import type { ProgressionService } from './progressionService';
import { mapRejection } from './protocolMapping';
import {
  KeyedMutex,
  type Broadcaster,
  type Scheduler,
  type ServerEventName,
  type ServerEventPayload,
  type TimerHandle,
} from './runtime';
import { GLOBAL_WALLET_SCOPE, InsufficientChipsError, type LobbyRecord, type StateStore } from './stateStore';
import {
  BaseTableController,
  reject,
  type SeatDecorations,
  type SeatProfile,
  type TableControllerDeps,
  type TableDescriptor,
  type TableResult,
  type TableTimings,
} from './tables/baseTable';
import { BlackjackTableController } from './tables/blackjackTable';
import { createHoldemController, createTeenPattiController } from './tables/pokerLikeTable';
import {
  ROULETTE_LIMITS,
  ROULETTE_MIN_BETTING_WINDOW_MS,
  ROULETTE_SETTLE_DELAY_MS,
  RouletteTableController,
  type RouletteSpinOutcome,
} from './tables/rouletteTable';

export { BaseTableController } from './tables/baseTable';
export type { SeatProfile, TableResult, TableTimings } from './tables/baseTable';
export { BlackjackTableController } from './tables/blackjackTable';
export { PokerLikeTableController } from './tables/pokerLikeTable';
export { RouletteTableController } from './tables/rouletteTable';

export interface TableManagerOptions {
  /** Reconnect grace window after a seated player's last socket disconnects. */
  graceMs: number;
  timings: TableTimings;
  /** Seat House Regular NPCs next to lone humans at public tables. */
  enableBots: boolean;
  /** House Regulars seated next to a lone human (clamped so one seat stays open). */
  botsPerTable: number;
  /** How long a queued player has to take an offered seat before the next in line is asked. */
  seatOfferTtlMs: number;
}

/**
 * Live-server defaults tuned for a snappy floor: the next Teen Patti / Hold'em hand
 * deals ~3.5s after the last one is cleared, results stay on the felt for 4s, and a
 * Blackjack betting window closes 8s after the first chip lands. Tests and
 * programmatic servers override these (see TEST_TIMINGS) for determinism.
 */
export const DEFAULT_TABLE_TIMINGS: TableTimings = {
  turnTimeoutMs: 30_000,
  autoStartDelayMs: 3_500,
  settlementDelayMs: 4_000,
  bettingWindowMs: 8_000,
  autopilotActDelayMs: 600,
  botSeatDelayMs: DEFAULT_BOT_CONFIG.seatDelayMs,
  botThinkMinMs: DEFAULT_BOT_CONFIG.thinkMinMs,
  botThinkMaxMs: DEFAULT_BOT_CONFIG.thinkMaxMs,
};

export const DEFAULT_TABLE_MANAGER_OPTIONS: TableManagerOptions = {
  graceMs: 30_000,
  timings: DEFAULT_TABLE_TIMINGS,
  enableBots: false,
  botsPerTable: DEFAULT_BOT_CONFIG.botsPerTable,
  seatOfferTtlMs: 20_000,
};

interface TableLayout {
  label: string;
  gridX: number;
  gridY: number;
}

export const FLOOR_LAYOUT: Record<GameKind, TableLayout> = {
  'teen-patti': { label: 'Teen Patti Parlor', gridX: 4, gridY: 4 },
  poker: { label: "Hold'em Noir", gridX: 12, gridY: 4 },
  blackjack: { label: 'Blackjack Lounge', gridX: 20, gridY: 4 },
  slots: { label: 'Vintage Noir Slots', gridX: 12, gridY: 11 },
  roulette: { label: 'European Roulette', gridX: 20, gridY: 11 },
};

/** Bronze Floor slot limits; other tiers scale by `stakeScaleForTier`. */
export const SLOT_LIMITS = { minBet: 10, maxBet: 1_000 };

export function tableIdFor(roomCode: string, game: GameKind): string {
  return `${roomCode}:${game}-1`;
}

/** Slot machines are wallet-direct (no seats), so they only need a descriptor. */
export class SlotMachine {
  readonly minBet: number;
  readonly maxBet: number;
  constructor(
    public readonly descriptor: TableDescriptor,
    scale = 1
  ) {
    this.minBet = SLOT_LIMITS.minBet * scale;
    this.maxBet = SLOT_LIMITS.maxBet * scale;
  }
  summary(): TableSummary {
    return {
      tableId: this.descriptor.tableId,
      label: this.descriptor.label,
      gameType: 'slots',
      phase: 'IDLE',
      pot: 0,
      occupiedSeats: 0,
      maxSeats: 0,
      minBet: this.minBet,
      maxBet: this.maxBet,
      gridX: this.descriptor.gridX,
      gridY: this.descriptor.gridY,
    };
  }
}

export interface OpenRoundGame {
  /** Chips from the global wallet riding on the player's open round. */
  globalStake(playerId: string): number;
  /** Closes the round in the player's favour (they left). */
  settle(playerId: string): Promise<void>;
  settleAll(): Promise<void>;
}

export interface SeatRef {
  tableId: string;
  roomCode: string;
  seatIndex: number;
}

export interface TableManagerDeps {
  store: StateStore;
  broadcaster: Broadcaster;
  scheduler: Scheduler;
  options?: Partial<Omit<TableManagerOptions, 'timings'>> & { timings?: Partial<TableTimings> };
  /** Seat occupancy changed in a room (lobby summaries should be refreshed). */
  onSeatingChanged?: (roomCode: string) => void;
  /** Disconnect grace expired without a reconnect. */
  onGraceExpired?: (playerId: string) => void;
  logger?: Pick<Console, 'warn' | 'error'>;
  /** XP / missions / bankroll mirroring (optional: tests may run without it). */
  progression?: ProgressionService;
  /** RNG for NPC decisions (seedable for tests). */
  botRng?: Rng;
  /**
   * House Regular banter. Uses its own RNG stream so NPC decisions stay identical with
   * or without chatter; defaults to a fixed seed whenever `botRng` is seeded.
   */
  botBanter?: { chance?: number; rng?: Rng; cooldownMs?: number };
}

export class TableManager {
  private readonly tables = new Map<string, BaseTableController>();
  private readonly slotMachines = new Map<string, SlotMachine>();
  private readonly rouletteTables = new Map<string, RouletteTableController>();
  /** FIFO seat queue per table. */
  private readonly waitlists = new Map<string, string[]>();
  /** Outstanding seat offer per table (to the head of its queue). */
  /** playerId -> a chair held until the House Regular in it finishes the hand. */
  private openRounds: OpenRoundGame | null = null;
  private readonly reservations = new Map<
    string,
    { profile: SeatProfile; payload: SitAtSeatPayload; roomCode: string | undefined }
  >();
  private readonly seatOffers = new Map<string, { playerId: string; seatIndex: number; expiresAtMs: number; handle: TimerHandle }>();
  /** Bar drink each player is holding (shown on their seat / avatar). */
  private readonly activeDrinks = new Map<string, BarDrinkId>();
  private readonly graceTimers = new Map<string, { handle: TimerHandle; expiresAtMs: number }>();
  /** Pre-committed slot server seeds, keyed `${machineId}|${playerId}` (hash published before the spin). */
  private readonly slotCommitments = new Map<string, SlotCommitment>();
  private shutDown = false;
  private readonly walletMutex = new KeyedMutex();
  private readonly pending = new Set<Promise<unknown>>();
  public readonly options: TableManagerOptions;
  public readonly bots: BotDirector | null;

  constructor(private readonly deps: TableManagerDeps) {
    const timings = { ...DEFAULT_TABLE_TIMINGS, ...(deps.options?.timings ?? {}) };
    this.options = {
      graceMs: deps.options?.graceMs ?? DEFAULT_TABLE_MANAGER_OPTIONS.graceMs,
      timings,
      enableBots: deps.options?.enableBots ?? DEFAULT_TABLE_MANAGER_OPTIONS.enableBots,
      botsPerTable: deps.options?.botsPerTable ?? DEFAULT_TABLE_MANAGER_OPTIONS.botsPerTable,
      seatOfferTtlMs: deps.options?.seatOfferTtlMs ?? DEFAULT_TABLE_MANAGER_OPTIONS.seatOfferTtlMs,
    };
    const botConfig: BotDirectorConfig = {
      seatDelayMs: timings.botSeatDelayMs ?? DEFAULT_BOT_CONFIG.seatDelayMs,
      thinkMinMs: timings.botThinkMinMs ?? DEFAULT_BOT_CONFIG.thinkMinMs,
      thinkMaxMs: timings.botThinkMaxMs ?? DEFAULT_BOT_CONFIG.thinkMaxMs,
      botsPerTable: this.options.botsPerTable,
    };
    this.bots = this.options.enableBots
      ? new BotDirector({
          scheduler: deps.scheduler,
          getTable: (id) => this.tables.get(id),
          isSeatReserved: (tableId, seatIndex) => this.reservationHolder(tableId, seatIndex) !== undefined,
          config: botConfig,
          ...(deps.botRng ? { rng: deps.botRng } : {}),
          ...(deps.logger ? { logger: deps.logger } : {}),
          banter: {
            ...(deps.botBanter?.chance !== undefined ? { chance: deps.botBanter.chance } : {}),
            ...(deps.botBanter?.cooldownMs !== undefined ? { cooldownMs: deps.botBanter.cooldownMs } : {}),
            rng: deps.botBanter?.rng ?? (deps.botRng ? seededRng(0xba7e) : Math.random),
          },
          emitChat: (table, botId, message) => this.emitBotChat(table, botId, message),
        })
      : null;
    // Wheel / shop / VIP / mission claims share this player's global-wallet lock.
    deps.progression?.bindWalletLock((playerId, fn) => this.runWallet(GLOBAL_WALLET_SCOPE, playerId, fn));
    // Track chips seated on global-wallet tables for wallet balance checks.
    deps.progression?.bindSeatedChips((playerId) => this.globalChipsSeated(playerId));
  }

  get progression(): ProgressionService | undefined {
    return this.deps.progression;
  }

  private get logger(): Pick<Console, 'warn' | 'error'> {
    return this.deps.logger ?? console;
  }

  private track<T>(p: Promise<T>): Promise<T> {
    this.pending.add(p);
    void p.finally(() => this.pending.delete(p)).catch(() => undefined);
    return p;
  }

  /** Serialises a wallet operation for `playerId` in `scope` (shared with every table / game). */
  runWallet<T>(scope: string, playerId: string, fn: () => Promise<T>): Promise<T> {
    return this.track(this.walletMutex.run(`${scope}:${playerId}`, fn));
  }

  /** Resolves once every in-flight wallet / persistence operation has settled. */
  async idle(): Promise<void> {
    while (this.pending.size > 0) {
      await Promise.allSettled([...this.pending]);
    }
  }

  // ---------------------------------------------------------------------------
  // Table lifecycle
  // ---------------------------------------------------------------------------

  createTablesForLobby(lobby: LobbyRecord, walletScope: string): TableSummary[] {
    const isPrivate = lobby.lobbyType === 'private';
    const timings: TableTimings = {
      ...this.options.timings,
      ...(isPrivate ? { turnTimeoutMs: lobby.turnTimerSec * 1000 } : {}),
    };
    const roomTier = lobby.roomTier ?? DEFAULT_ROOM_TIER;
    // Public tiers scale every stake & buy-in (Onyx 10x, Apex 100x); private rooms stay 1x.
    const k = isPrivate ? 1 : stakeScaleForTier(roomTier);
    const stack = lobby.startingStack;
    const buyIn = (min: number, max: number) =>
      isPrivate ? { minBuyIn: Math.min(min, stack), maxBuyIn: Math.max(stack, min) } : { minBuyIn: min * k, maxBuyIn: max * k };

    for (const game of lobby.allowedGames) {
      const tableId = tableIdFor(lobby.roomCode, game);
      if (this.tables.has(tableId) || this.slotMachines.has(tableId) || this.rouletteTables.has(tableId)) continue;
      const layout = FLOOR_LAYOUT[game];
      const descriptor: TableDescriptor = {
        tableId,
        roomCode: lobby.roomCode,
        label: layout.label,
        gameType: game,
        gridX: layout.gridX,
        gridY: layout.gridY,
        walletScope,
        roomTier,
        lobbyType: lobby.lobbyType,
        ...(game === 'teen-patti' && isPrivate && lobby.teenPattiVariant ? { teenPattiVariant: lobby.teenPattiVariant } : {}),
      };
      if (game === 'slots') {
        this.slotMachines.set(tableId, new SlotMachine(descriptor, k));
        continue;
      }
      if (game === 'roulette') {
        this.rouletteTables.set(tableId, this.createRoulette(descriptor, timings, k));
        continue;
      }
      const deps = this.controllerDeps(descriptor, timings);
      let controller: BaseTableController;
      if (game === 'teen-patti') {
        controller = createTeenPattiController(descriptor, deps, {
          variant: teenPattiVariantFromName(descriptor.teenPattiVariant),
          maxSeats: 5,
          bootAmount: 20 * k,
          maxBlindTurns: 4,
          maxBlindStake: 1280 * k,
          potLimit: 20480 * k,
          sideshowTimeoutMs: Math.min(20_000, timings.turnTimeoutMs),
          ...buyIn(200, 20_000),
        });
      } else if (game === 'poker') {
        controller = createHoldemController(descriptor, deps, {
          maxSeats: 6,
          smallBlind: 10 * k,
          bigBlind: 20 * k,
          ...buyIn(400, 20_000),
        });
      } else {
        controller = new BlackjackTableController(descriptor, deps, {
          maxSeats: 5,
          numDecks: 6,
          minBet: 20 * k,
          maxBet: 2_000 * k,
          ...buyIn(200, 50_000),
        });
      }
      this.tables.set(tableId, controller);
    }
    return this.tableSummaries(lobby.roomCode);
  }

  private createRoulette(descriptor: TableDescriptor, timings: TableTimings, k: number): RouletteTableController {
    const scope = descriptor.walletScope;
    return new RouletteTableController(
      descriptor,
      {
        scheduler: this.deps.scheduler,
        broadcaster: this.deps.broadcaster,
        store: this.deps.store,
        runWallet: (playerId, fn) => this.track(this.walletMutex.run(`${scope}:${playerId}`, fn)),
        onWalletChanged: (playerId) => this.syncWallet(scope, playerId, descriptor),
        onSettlement: (info) => this.deps.progression?.onHandSettled(this.tableContext(descriptor), info),
        logger: this.logger,
      },
      {
        minBet: ROULETTE_LIMITS.minBet * k,
        maxBet: ROULETTE_LIMITS.maxBet * k,
        maxPlayers: ROULETTE_LIMITS.maxPlayers,
        maxBetsPerPlayer: ROULETTE_LIMITS.maxBetsPerPlayer,
        bettingWindowMs:
          timings.bettingWindowMs === null ? null : Math.max(timings.bettingWindowMs, ROULETTE_MIN_BETTING_WINDOW_MS),
        settlementDelayMs: timings.rouletteSettlementDelayMs ?? ROULETTE_SETTLE_DELAY_MS,
        ...(timings.rouletteCallCountdownMs !== undefined ? { callCountdownMs: timings.rouletteCallCountdownMs } : {}),
      }
    );
  }

  private tableContext(descriptor: TableDescriptor) {
    return {
      roomCode: descriptor.roomCode,
      roomTier: descriptor.roomTier ?? DEFAULT_ROOM_TIER,
      lobbyType: descriptor.lobbyType ?? 'public',
      tableId: descriptor.tableId,
      gameType: descriptor.gameType,
    } as const;
  }

  private controllerDeps(descriptor: TableDescriptor, timings: TableTimings): TableControllerDeps {
    return {
      seatDecorations: (playerId) => this.seatDecorations(playerId),
      waitlistCount: () => this.waitlists.get(descriptor.tableId)?.length ?? 0,
      scheduler: this.deps.scheduler,
      broadcaster: this.tableBroadcaster(),
      timings,
      onCashOut: (playerId, chips) => {
        // House Regulars play with house chips: nothing returns to a wallet.
        if (isBotId(playerId)) {
          this.bots?.forget(playerId);
          return;
        }
        void this.credit(descriptor.walletScope, playerId, chips);
      },
      onSeatingChanged: () => {
        this.deps.onSeatingChanged?.(descriptor.roomCode);
        const table = this.tables.get(descriptor.tableId);
        if (table && this.bots) this.bots.scheduleMaintenance(table);
        if (table) {
          this.scheduleReservations(table.tableId);
          this.offerSeat(table);
        }
      },
      onPersist: (snapshot) => this.persist(descriptor, snapshot),
      onSettlement: (info) => this.deps.progression?.onHandSettled(this.tableContext(descriptor), info),
    };
  }

  /** Table fan-out: events addressed to NPC seats are handed to the BotDirector instead. */
  private tableBroadcaster(): Broadcaster {
    const inner = this.deps.broadcaster;
    return {
      toPlayer: <E extends ServerEventName>(playerId: string, event: E, payload: ServerEventPayload<E>) => {
        if (isBotId(playerId)) {
          this.bots?.onEvent(playerId, event, payload);
          return;
        }
        inner.toPlayer(playerId, event, payload);
      },
      toLobby: <E extends ServerEventName>(roomCode: string, event: E, payload: ServerEventPayload<E>) =>
        inner.toLobby(roomCode, event, payload),
    };
  }

  private syncWallet(scope: string, playerId: string, descriptor?: TableDescriptor): void {
    if (scope !== GLOBAL_WALLET_SCOPE || isBotId(playerId)) return;
    this.deps.progression?.syncWallet(playerId, descriptor?.roomTier ?? DEFAULT_ROOM_TIER);
  }

  private persist(descriptor: TableDescriptor, snapshot: TableSnapshotEvent): void {
    void this.track(
      this.deps.store
        .saveTableSnapshot({
          tableId: descriptor.tableId,
          roomCode: descriptor.roomCode,
          gameType: descriptor.gameType,
          phase: snapshot.phase,
          handId: snapshot.handId,
          updatedAtMs: this.deps.scheduler.now(),
          publicSnapshot: snapshot,
        })
        .catch((err) => this.logger.warn('[VelvetNoir] table snapshot persist failed', err))
    );
  }

  private credit(scope: string, playerId: string, chips: number): Promise<void> {
    if (chips <= 0) return Promise.resolve();
    return this.track(
      this.walletMutex
        .run(`${scope}:${playerId}`, async () => {
          await this.deps.store.adjustBalance(scope, playerId, chips);
          this.syncWallet(scope, playerId);
        })
        .catch((err) => this.logger.error('[VelvetNoir] wallet credit failed', err))
    );
  }

  /** Tears down every table in a room, returning all table chips to wallets. */
  async removeTablesForRoom(roomCode: string): Promise<void> {
    for (const [id, table] of [...this.tables]) {
      if (table.descriptor.roomCode !== roomCode) continue;
      for (const playerId of table.seatedPlayerIds()) {
        if (isBotId(playerId)) continue;
        const chips = this.forceSeatChips(table, playerId);
        if (chips > 0) void this.credit(table.descriptor.walletScope, playerId, chips);
      }
      table.dispose();
      this.tables.delete(id);
      void this.track(this.deps.store.deleteTableSnapshot(id).catch(() => undefined));
    }
    for (const id of [...this.slotMachines.keys()]) {
      if (this.slotMachines.get(id)?.descriptor.roomCode === roomCode) this.slotMachines.delete(id);
    }
    for (const [id, wheel] of [...this.rouletteTables]) {
      if (wheel.descriptor.roomCode !== roomCode) continue;
      for (const refund of wheel.drainOpenBets()) void this.credit(wheel.descriptor.walletScope, refund.playerId, refund.amount);
      wheel.dispose();
      this.rouletteTables.delete(id);
    }
    for (const id of [...this.waitlists.keys()]) {
      if (id.startsWith(`${roomCode}:`)) this.clearWaitlist(id);
    }
    await this.idle();
  }

  /** Everything a player has committed at a table that is being destroyed (stack + live bets). */
  private forceSeatChips(table: BaseTableController, playerId: string): number {
    const idx = table.seatIndexOf(playerId);
    if (idx < 0) return 0;
    if (table instanceof BlackjackTableController) {
      const s = table.state.seats[idx];
      const inPlay = table.isHandInProgress() ? s.insuranceBet + s.hands.reduce((a, h) => a + h.bet, 0) : 0;
      return s.chips + s.pendingBet + inPlay;
    }
    const s = (table as unknown as { state: { seats: Array<{ chips: number; totalBet: number }>; pot: number } }).state;
    const seat = s.seats[idx];
    // Undistributed pot (hand voided by the teardown): refund each seat's contribution.
    return seat.chips + (s.pot > 0 ? seat.totalBet : 0);
  }

  getTable(tableId: string): BaseTableController | undefined {
    return this.tables.get(tableId);
  }

  getSlotMachine(machineId: string): SlotMachine | undefined {
    return this.slotMachines.get(machineId);
  }

  getRouletteTable(tableId: string): RouletteTableController | undefined {
    return this.rouletteTables.get(tableId);
  }

  /** Fog-of-war snapshot of any seated or roulette table in a room (null if unknown). */
  snapshotFor(tableId: string, viewerId: string | null, roomCode?: string): TableSnapshotEvent | null {
    const t = this.tables.get(tableId) ?? this.rouletteTables.get(tableId);
    if (!t || (roomCode !== undefined && t.descriptor.roomCode !== roomCode)) return null;
    return t.snapshotFor(viewerId);
  }

  tablesInRoom(roomCode: string): BaseTableController[] {
    return [...this.tables.values()].filter((t) => t.descriptor.roomCode === roomCode);
  }

  tableSummaries(roomCode: string): TableSummary[] {
    const out: TableSummary[] = [];
    for (const t of this.tables.values()) if (t.descriptor.roomCode === roomCode) out.push(t.summary());
    for (const m of this.slotMachines.values()) if (m.descriptor.roomCode === roomCode) out.push(m.summary());
    for (const r of this.rouletteTables.values()) if (r.descriptor.roomCode === roomCode) out.push(r.summary());
    return out;
  }

  seatsOf(playerId: string): SeatRef[] {
    const out: SeatRef[] = [];
    for (const t of this.tables.values()) {
      const seatIndex = t.seatIndexOf(playerId);
      if (seatIndex >= 0) out.push({ tableId: t.tableId, roomCode: t.descriptor.roomCode, seatIndex });
    }
    return out;
  }

  /** Chips a player has committed at tables funded by the global wallet (stack + live bets). */
  globalChipsSeated(playerId: string): number {
    let total = 0;
    for (const t of this.tables.values()) {
      if (t.descriptor.walletScope === GLOBAL_WALLET_SCOPE) total += this.forceSeatChips(t, playerId);
    }
    for (const r of this.rouletteTables.values()) {
      if (r.descriptor.walletScope === GLOBAL_WALLET_SCOPE) total += r.stakeOf(playerId);
    }
    return total + (this.openRounds?.globalStake(playerId) ?? 0);
  }

  /** A wallet game with rounds that stay open between requests (Hi-Lo). */
  bindOpenRounds(game: OpenRoundGame): void {
    this.openRounds = game;
  }

  /** Account deletion: drops what is held in memory under this player's id. */
  forgetPlayer(playerId: string): void {
    for (const key of [...this.slotCommitments.keys()]) {
      if (key.endsWith(`|${playerId}`)) this.slotCommitments.delete(key);
    }
    this.activeDrinks.delete(playerId);
  }

  spectatingOf(playerId: string): string[] {
    return [
      ...[...this.tables.values()].filter((t) => t.isSpectating(playerId)).map((t) => t.tableId),
      ...[...this.rouletteTables.values()].filter((r) => r.isViewing(playerId)).map((r) => r.tableId),
    ];
  }

  private resolveTable(tableId: unknown, roomCode: string | undefined): BaseTableController | TableResult<never> {
    const table = typeof tableId === 'string' ? this.tables.get(tableId) : undefined;
    if (!table || (roomCode !== undefined && table.descriptor.roomCode !== roomCode)) {
      return reject('TABLE_NOT_FOUND', `Table ${String(tableId)} not found in this lobby`);
    }
    return table;
  }

  // ---------------------------------------------------------------------------
  // Seat commands (wallet-backed)
  // ---------------------------------------------------------------------------

  async sit(
    playerId: string,
    profile: SeatProfile,
    payload: SitAtSeatPayload,
    roomCode: string | undefined
  ): Promise<TableResult> {
    if (this.slotMachines.has(payload.tableId)) {
      return reject('INVALID_ACTION', 'Slot machines have no seats; use slot_spin');
    }
    if (this.rouletteTables.has(payload.tableId)) {
      return reject('INVALID_ACTION', 'Roulette has no seats; use roulette_bet');
    }
    const table = this.resolveTable(payload.tableId, roomCode);
    if (!(table instanceof BaseTableController)) return table;
    if (table.isSeated(playerId)) return reject('ALREADY_SEATED', 'Already seated at this table');
    if (isBotId(playerId)) return reject('INVALID_INPUT', 'Reserved player id');
    const buyIn = payload.buyInChips;
    if (!Number.isSafeInteger(buyIn) || buyIn < table.minBuyIn || buyIn > table.maxBuyIn) {
      return reject('INVALID_INPUT', `Buy-in must be an integer within [${table.minBuyIn}, ${table.maxBuyIn}]`);
    }
    const holder = this.reservationHolder(payload.tableId, payload.seatIndex);
    if (holder && holder !== playerId) return reject('SEAT_OCCUPIED', 'That chair is reserved for another guest');
    this.cancelReservation(playerId);
    // A House Regular gracefully gives up its seat for a human.
    const occupant = table.snapshotFor(null).seats[payload.seatIndex]?.playerId ?? null;
    if (occupant && isBotId(occupant) && this.bots) {
      if (!this.bots.retire(table, occupant)) {
        return this.reserveSeat(table, playerId, profile, payload, roomCode);
      }
    }
    const profileWithLevel: SeatProfile = {
      ...profile,
      ...(this.deps.progression?.levelOf(playerId) !== undefined && profile.xpLevel === undefined
        ? { xpLevel: this.deps.progression.levelOf(playerId)! }
        : {}),
    };
    const scope = table.descriptor.walletScope;
    return this.track(
      this.walletMutex.run(`${scope}:${playerId}`, async (): Promise<TableResult> => {
        try {
          await this.deps.store.adjustBalance(scope, playerId, -buyIn);
        } catch (err) {
          if (err instanceof InsufficientChipsError) {
            return reject('INSUFFICIENT_CHIPS', `Wallet balance ${err.balance} is below buy-in ${buyIn}`);
          }
          throw err;
        }
        const r = table.sit(playerId, profileWithLevel, payload.seatIndex, buyIn, payload.clientSeed);
        if (!r.ok) await this.deps.store.adjustBalance(scope, playerId, buyIn);
        else {
          this.bots?.scheduleMaintenance(table);
          this.dequeue(table, playerId);
        }
        this.syncWallet(scope, playerId, table.descriptor);
        return r;
      })
    );
  }

  /** The seat this player is waiting on, if any. */
  reservationOf(playerId: string): { tableId: string; seatIndex: number } | undefined {
    return this.reservations.get(playerId)?.payload;
  }

  private reservationHolder(tableId: string, seatIndex: number): string | undefined {
    for (const [id, r] of this.reservations) {
      if (r.payload.tableId === tableId && r.payload.seatIndex === seatIndex) return id;
    }
    return undefined;
  }

  /** Holds the chair; the buy-in is only taken once the player is actually seated. */
  private async reserveSeat(
    table: BaseTableController,
    playerId: string,
    profile: SeatProfile,
    payload: SitAtSeatPayload,
    roomCode: string | undefined
  ): Promise<TableResult> {
    const balance = (await this.deps.store.getBalance(table.descriptor.walletScope, playerId)) ?? 0;
    if (balance < payload.buyInChips) {
      return reject('INSUFFICIENT_CHIPS', `Wallet balance ${balance} is below buy-in ${payload.buyInChips}`);
    }
    // Re-checked after the await: somebody else may have claimed the chair meanwhile.
    const holder = this.reservationHolder(payload.tableId, payload.seatIndex);
    if (holder && holder !== playerId) return reject('SEAT_OCCUPIED', 'That chair is reserved for another guest');
    this.reservations.set(playerId, { profile, payload, roomCode });
    table.addSpectator(playerId);
    this.sendReservation(playerId, payload, 'waiting');
    // The Regular may already have stood up during the balance read.
    this.scheduleReservations(table.tableId);
    return { ok: true, value: undefined };
  }

  private sendReservation(playerId: string, seat: SitAtSeatPayload, status: 'waiting' | 'seated' | 'cancelled', message?: string): void {
    this.deps.broadcaster.toPlayer(playerId, 'seat_reserved', {
      tableId: seat.tableId,
      seatIndex: seat.seatIndex,
      status,
      ...(message ? { message } : {}),
    });
  }

  private cancelReservation(playerId: string, tableId?: string): boolean {
    const held = this.reservations.get(playerId);
    if (!held || (tableId !== undefined && held.payload.tableId !== tableId)) return false;
    this.reservations.delete(playerId);
    this.sendReservation(playerId, held.payload, 'cancelled');
    return true;
  }

  private scheduleReservations(tableId: string): void {
    if (![...this.reservations.values()].some((r) => r.payload.tableId === tableId)) return;
    // Deferred: seating changes are reported from inside the table's own state transitions.
    this.deps.scheduler.setTimeout(() => this.seatReserved(tableId), 0);
  }

  private seatReserved(tableId: string): void {
    const table = this.tables.get(tableId);
    if (!table) return;
    for (const [playerId, held] of [...this.reservations]) {
      if (held.payload.tableId !== tableId) continue;
      const seat = table.snapshotFor(null).seats[held.payload.seatIndex];
      if (!seat || seat.playerId !== null) continue;
      this.reservations.delete(playerId);
      void this.track(
        this.sit(playerId, held.profile, held.payload, held.roomCode).then((r) => {
          if (r.ok) this.sendReservation(playerId, held.payload, 'seated');
          else this.sendReservation(playerId, held.payload, 'cancelled', r.message);
        })
      );
    }
  }

  async leaveSeat(playerId: string, tableId: string, roomCode: string | undefined): Promise<TableResult<{ deferred: boolean }>> {
    const table = this.resolveTable(tableId, roomCode);
    if (!(table instanceof BaseTableController)) return table;
    if (!table.isSeated(playerId) && this.cancelReservation(playerId, tableId)) {
      return { ok: true, value: { deferred: false } };
    }
    const r = table.leave(playerId);
    await this.idle();
    return r;
  }

  /** Leaves every seat / spectator slot the player holds in a room (leave_lobby). */
  async leaveRoom(playerId: string, roomCode: string): Promise<void> {
    this.cancelReservation(playerId);
    await this.openRounds?.settle(playerId);
    for (const table of this.tablesInRoom(roomCode)) {
      table.removeSpectator(playerId);
      this.dequeue(table, playerId);
      if (table.isSeated(playerId)) table.leave(playerId);
    }
    for (const r of this.rouletteTables.values()) if (r.descriptor.roomCode === roomCode) r.removeViewer(playerId);
    this.activeDrinks.delete(playerId);
    await this.idle();
  }

  spectate(playerId: string, payload: SpectateTablePayload, roomCode: string | undefined): TableResult {
    const wheel = this.rouletteTables.get(payload.tableId);
    if (wheel && (roomCode === undefined || wheel.descriptor.roomCode === roomCode)) {
      if (payload.active) wheel.addViewer(playerId);
      else wheel.removeViewer(playerId);
      return { ok: true, value: undefined };
    }
    const table = this.resolveTable(payload.tableId, roomCode);
    if (!(table instanceof BaseTableController)) return table;
    if (!payload.active) {
      table.removeSpectator(playerId);
      return { ok: true, value: undefined };
    }
    return table.addSpectator(playerId);
  }

  placeBet(playerId: string, payload: PlaceBetPayload, roomCode: string | undefined): TableResult {
    const table = this.resolveTable(payload.tableId, roomCode);
    if (!(table instanceof BaseTableController)) return table;
    return table.placeBet(playerId, payload);
  }

  deal(playerId: string, payload: DealCardsClientPayload, roomCode: string | undefined): TableResult {
    const table = this.resolveTable(payload.tableId, roomCode);
    if (!(table instanceof BaseTableController)) return table;
    return table.deal(playerId, payload);
  }

  action(playerId: string, payload: PlayerActionPayload, roomCode: string | undefined): TableResult {
    const table = this.resolveTable(payload.tableId, roomCode);
    if (!(table instanceof BaseTableController)) return table;
    return table.action(playerId, payload);
  }

  sideshowRespond(playerId: string, payload: SideshowRespondPayload, roomCode: string | undefined): TableResult {
    const table = this.resolveTable(payload.tableId, roomCode);
    if (!(table instanceof BaseTableController)) return table;
    return table.sideshowRespond(playerId, payload);
  }

  // ---------------------------------------------------------------------------
  // Slots (wallet-direct, provably fair, daily free spins)
  // ---------------------------------------------------------------------------

  async slotSpin(
    playerId: string,
    payload: SlotSpinPayload,
    roomCode: string | undefined
  ): Promise<TableResult<SlotSpinResultEvent>> {
    const machine = this.slotMachines.get(payload.machineId);
    if (!machine || (roomCode !== undefined && machine.descriptor.roomCode !== roomCode)) {
      return reject('TABLE_NOT_FOUND', `Slot machine ${payload.machineId} not found in this lobby`);
    }
    if (!payload.useFreeSpin) {
      if (!Number.isSafeInteger(payload.betAmount) || payload.betAmount < machine.minBet || payload.betAmount > machine.maxBet) {
        return reject('INVALID_INPUT', `Slot bet must be an integer within [${machine.minBet}, ${machine.maxBet}]`);
      }
    }
    const scope = machine.descriptor.walletScope;
    const result = await this.track(
      this.walletMutex.run(`${scope}:${playerId}`, async (): Promise<TableResult<SlotSpinResultEvent>> => {
        const store = this.deps.store;
        const profile = await store.getPlayer(playerId);
        if (!profile) return reject('UNAUTHENTICATED', 'Join a lobby before spinning');
        const balance = (await store.getBalance(scope, playerId)) ?? 0;
        const slotState: SlotPlayerState = {
          playerId,
          chips: balance,
          freeSpinsRemaining: profile.freeSpinsRemaining,
          lastFreeSpinResetDayUtc: profile.lastFreeSpinResetDayUtc,
          nonce: profile.slotNonce,
        };
        // Provably fair: the server seed was committed (hash published via seed_commitment)
        // before this spin request, so it cannot be chosen after seeing the client seed.
        const commitKey = this.slotCommitKey(payload.machineId, playerId);
        const commitment = this.slotCommitments.get(commitKey) ?? createSlotCommitment();
        const spin = spinNoirSlots(
          payload.machineId,
          slotState,
          payload.betAmount,
          payload.useFreeSpin,
          payload.clientSeed,
          this.deps.scheduler.now(),
          commitment
        );
        if (!spin.ok) {
          // Keep an unused commitment for the next attempt.
          this.slotCommitments.set(commitKey, commitment);
          return reject(mapRejection(spin.code), spin.message);
        }
        // A seed is single-use: retire it and commit the next one.
        const next = createSlotCommitment();
        this.slotCommitments.set(commitKey, next);
        const newBalance = await store.adjustBalance(scope, playerId, spin.value.netChipDelta);
        await store.savePlayer({
          ...profile,
          freeSpinsRemaining: spin.value.player.freeSpinsRemaining,
          lastFreeSpinResetDayUtc: spin.value.player.lastFreeSpinResetDayUtc,
          slotNonce: spin.value.player.nonce,
          lastSeenAtMs: this.deps.scheduler.now(),
        });
        const r = spin.value.result;
        // Exactly the seed the engine mixed in (control characters stripped), so replays match.
        const usedClientSeed = sanitizeClientSeed(payload.clientSeed, `slot-${playerId}`);
        return {
          ok: true,
          value: {
            machineId: r.machineId,
            spinId: r.spinId,
            reels: [...r.reels],
            betAmount: r.betAmount,
            payout: r.payout,
            isJackpot: r.isJackpot,
            usedFreeSpin: r.usedFreeSpin,
            freeSpinsRemaining: r.freeSpinsRemaining,
            newBalance,
            serverSeedHash: r.serverSeedHash,
            serverSeed: r.serverSeed,
            clientSeed: usedClientSeed,
            nonce: spin.value.player.nonce,
          },
        };
      })
    );
    if (result.ok) {
      this.deps.broadcaster.toPlayer(playerId, 'slot_spin_result', result.value);
      this.emitSlotCommitment(playerId, payload.machineId, this.slotNonceAfter(result.value.spinId));
      this.syncWallet(scope, playerId, machine.descriptor);
      this.deps.progression?.onSlotSpin(
        playerId,
        {
          roomTier: machine.descriptor.roomTier ?? DEFAULT_ROOM_TIER,
          lobbyType: machine.descriptor.lobbyType ?? 'public',
          tableId: machine.descriptor.tableId,
        },
        result.value
      );
    }
    return result;
  }

  private slotCommitKey(machineId: string, playerId: string): string {
    return `${machineId}|${playerId}`;
  }

  /** Nonce the next spin will use, derived from a spin id `${machineId}-${nonce}`. */
  private slotNonceAfter(spinId: string): number | undefined {
    const m = /-(\d+)$/.exec(spinId);
    return m ? Number(m[1]) + 1 : undefined;
  }

  /** The commitment (hash only) the player's next spin on `machineId` will use. */
  slotCommitmentHash(playerId: string, machineId: string): string | undefined {
    if (!this.slotMachines.has(machineId)) return undefined;
    const key = this.slotCommitKey(machineId, playerId);
    let c = this.slotCommitments.get(key);
    if (!c) {
      c = createSlotCommitment();
      this.slotCommitments.set(key, c);
    }
    return c.serverSeedHash;
  }

  private emitSlotCommitment(playerId: string, machineId: string, nonce?: number): void {
    const serverSeedHash = this.slotCommitmentHash(playerId, machineId);
    if (!serverSeedHash) return;
    this.deps.broadcaster.toPlayer(playerId, 'seed_commitment', {
      tableId: machineId,
      handId: `slot-next:${playerId}`,
      nonce: nonce ?? 0,
      serverSeedHash,
    });
  }

  /** Publishes the next-spin seed commitment for every slot machine in a room (on join). */
  async announceSlotCommitments(playerId: string, roomCode: string): Promise<void> {
    const profile = await this.deps.store.getPlayer(playerId);
    for (const m of this.slotMachines.values()) {
      if (m.descriptor.roomCode !== roomCode) continue;
      this.emitSlotCommitment(playerId, m.descriptor.tableId, (profile?.slotNonce ?? 0) + 1);
    }
  }

  // ---------------------------------------------------------------------------
  // European Roulette (wallet-direct, provably fair)
  // ---------------------------------------------------------------------------

  private resolveRoulette(tableId: string, roomCode: string | undefined): RouletteTableController | TableResult<never> {
    const wheel = this.rouletteTables.get(tableId);
    if (!wheel || (roomCode !== undefined && wheel.descriptor.roomCode !== roomCode)) {
      return reject('TABLE_NOT_FOUND', `Roulette table ${tableId} not found in this lobby`);
    }
    return wheel;
  }

  async rouletteBet(
    playerId: string,
    displayName: string,
    payload: RouletteBetPayload,
    roomCode: string | undefined
  ): Promise<TableResult<{ newBalance: number; roundId: string }>> {
    const wheel = this.resolveRoulette(payload.tableId, roomCode);
    if (!(wheel instanceof RouletteTableController)) return wheel;
    if (isBotId(playerId)) return reject('INVALID_INPUT', 'Reserved player id');
    return wheel.placeBet(playerId, displayName, payload);
  }

  /**
   * A bettor calls the spin: immediate when they are alone at the wheel, otherwise a
   * shared "last bets" countdown starts (`value.scheduled === true`).
   */
  async rouletteSpin(
    playerId: string,
    payload: RouletteSpinPayload,
    roomCode: string | undefined
  ): Promise<TableResult<RouletteSpinOutcome>> {
    const wheel = this.resolveRoulette(payload.tableId, roomCode);
    if (!(wheel instanceof RouletteTableController)) return wheel;
    const r = await wheel.requestSpin(playerId, payload);
    if (r.ok) this.deps.onSeatingChanged?.(wheel.descriptor.roomCode);
    return r;
  }

  async rouletteClearBets(playerId: string, tableId: string, roomCode: string | undefined) {
    const wheel = this.resolveRoulette(tableId, roomCode);
    if (!(wheel instanceof RouletteTableController)) return wheel;
    const r = await wheel.clearBets(playerId);
    if (r.ok) this.deps.onSeatingChanged?.(wheel.descriptor.roomCode);
    return r;
  }

  async rouletteUndoBet(playerId: string, tableId: string, roomCode: string | undefined) {
    const wheel = this.resolveRoulette(tableId, roomCode);
    if (!(wheel instanceof RouletteTableController)) return wheel;
    const r = await wheel.undoBet(playerId);
    if (r.ok) this.deps.onSeatingChanged?.(wheel.descriptor.roomCode);
    return r;
  }

  async rouletteRebet(
    playerId: string,
    displayName: string,
    payload: RouletteRebetPayload,
    roomCode: string | undefined
  ): Promise<TableResult<{ newBalance: number; roundId: string }>> {
    const wheel = this.resolveRoulette(payload.tableId, roomCode);
    if (!(wheel instanceof RouletteTableController)) return wheel;
    if (isBotId(playerId)) return reject('INVALID_INPUT', 'Reserved player id');
    const r = await wheel.rebet(playerId, displayName, payload.clientSeed ?? '');
    if (r.ok) this.deps.onSeatingChanged?.(wheel.descriptor.roomCode);
    return r;
  }

  // ---------------------------------------------------------------------------
  // Table rebuy (top up a seated stack from the lobby wallet, up to maxBuyIn)
  // ---------------------------------------------------------------------------

  async rebuy(playerId: string, payload: TableRebuyPayload, roomCode: string | undefined): Promise<TableResult<{ stack: number; newBalance: number }>> {
    if (this.slotMachines.has(payload.tableId) || this.rouletteTables.has(payload.tableId)) {
      return reject('INVALID_ACTION', 'This game is wallet-direct; there is no stack to top up');
    }
    const table = this.resolveTable(payload.tableId, roomCode);
    if (!(table instanceof BaseTableController)) return table;
    if (!table.isSeated(playerId) || table.isLeaving(playerId)) return reject('NOT_SEATED', 'Take a seat before rebuying');
    if (!Number.isSafeInteger(payload.amount) || payload.amount < 1) return reject('INVALID_INPUT', 'Rebuy amount must be a positive integer');
    if (table.isHandInProgress()) return reject('INVALID_STATE', 'Rebuys land between hands; wait for this round to finish');
    const scope = table.descriptor.walletScope;
    const r = await this.runWallet(scope, playerId, async (): Promise<TableResult<{ stack: number; newBalance: number }>> => {
      // Re-checked under the wallet lock: the stack may have changed meanwhile.
      const stack = table.seatStack(playerId);
      if (stack + payload.amount > table.maxBuyIn) {
        return reject(
          'INVALID_INPUT',
          `Rebuy would put ${stack + payload.amount} chips on the felt; the table maximum is ${table.maxBuyIn} (add at most ${Math.max(0, table.maxBuyIn - stack)})`
        );
      }
      let newBalance: number;
      try {
        newBalance = await this.deps.store.adjustBalance(scope, playerId, -payload.amount);
      } catch (err) {
        if (err instanceof InsufficientChipsError) {
          return reject('INSUFFICIENT_CHIPS', `Wallet balance ${err.balance} is below the ${payload.amount} chip rebuy`);
        }
        throw err;
      }
      if (!table.addSeatChips(playerId, payload.amount)) {
        newBalance = await this.deps.store.adjustBalance(scope, playerId, payload.amount);
        return reject('INVALID_STATE', 'Rebuys land between hands; wait for this round to finish');
      }
      return { ok: true, value: { stack: table.seatStack(playerId), newBalance } };
    });
    if (r.ok) {
      this.syncWallet(scope, playerId, table.descriptor);
      this.deps.onSeatingChanged?.(table.descriptor.roomCode);
    }
    return r;
  }

  // ---------------------------------------------------------------------------
  // Sit-out & waitlist queue
  // ---------------------------------------------------------------------------

  toggleSitOut(playerId: string, payload: ToggleSitOutPayload, roomCode: string | undefined): TableResult {
    const table = this.resolveTable(payload.tableId, roomCode);
    if (!(table instanceof BaseTableController)) return table;
    return table.setSitOut(playerId, payload.sitOut);
  }

  waitlistOf(tableId: string): readonly string[] {
    return this.waitlists.get(tableId) ?? [];
  }

  /** Joins / leaves a table's FIFO seat queue. Resolves with the 1-based queue position (0 = not queued). */
  queueForSeat(playerId: string, payload: QueueForSeatPayload, roomCode: string | undefined): TableResult<{ position: number }> {
    if (this.slotMachines.has(payload.tableId) || this.rouletteTables.has(payload.tableId)) {
      return reject('INVALID_ACTION', 'This game has no seats to queue for');
    }
    const table = this.resolveTable(payload.tableId, roomCode);
    if (!(table instanceof BaseTableController)) return table;
    if (isBotId(playerId)) return reject('INVALID_INPUT', 'Reserved player id');
    const queue = this.waitlists.get(table.tableId) ?? [];
    if (!payload.join) {
      this.dequeue(table, playerId);
      return { ok: true, value: { position: 0 } };
    }
    if (table.isSeated(playerId)) return reject('ALREADY_SEATED', 'You already hold a seat at this table');
    if (!queue.includes(playerId)) {
      queue.push(playerId);
      this.waitlists.set(table.tableId, queue);
      table.broadcastSnapshots();
      this.deps.onSeatingChanged?.(table.descriptor.roomCode);
    }
    this.offerSeat(table);
    return { ok: true, value: { position: queue.indexOf(playerId) + 1 } };
  }

  private dequeue(table: BaseTableController, playerId: string): void {
    const queue = this.waitlists.get(table.tableId);
    const offer = this.seatOffers.get(table.tableId);
    if (offer?.playerId === playerId) {
      this.deps.scheduler.clearTimeout(offer.handle);
      this.seatOffers.delete(table.tableId);
    }
    if (!queue || !queue.includes(playerId)) return;
    queue.splice(queue.indexOf(playerId), 1);
    if (queue.length === 0) this.waitlists.delete(table.tableId);
    table.broadcastSnapshots();
    this.offerSeat(table);
  }

  private clearWaitlist(tableId: string): void {
    const offer = this.seatOffers.get(tableId);
    if (offer) this.deps.scheduler.clearTimeout(offer.handle);
    this.seatOffers.delete(tableId);
    this.waitlists.delete(tableId);
  }

  /** Offers the first open seat to the head of the table's queue (one live offer per table). */
  private offerSeat(table: BaseTableController): void {
    const queue = this.waitlists.get(table.tableId);
    if (!queue || queue.length === 0) return;
    // Anyone who found a seat on their own no longer needs the queue.
    for (const id of [...queue]) if (table.isSeated(id)) queue.splice(queue.indexOf(id), 1);
    if (queue.length === 0) {
      this.waitlists.delete(table.tableId);
      return;
    }
    const now = this.deps.scheduler.now();
    const existing = this.seatOffers.get(table.tableId);
    if (existing && existing.playerId === queue[0] && existing.expiresAtMs > now) return;
    if (existing) {
      this.deps.scheduler.clearTimeout(existing.handle);
      this.seatOffers.delete(table.tableId);
    }
    const open = table
      .snapshotFor(null)
      .seats.find((s) => s.status === 'EMPTY' && s.playerId === null && !this.reservationHolder(table.tableId, s.seatIndex));
    if (!open) return;
    const playerId = queue[0]!;
    const ttl = this.options.seatOfferTtlMs;
    const expiresAtMs = now + ttl;
    const handle = this.deps.scheduler.setTimeout(() => {
      const offer = this.seatOffers.get(table.tableId);
      if (!offer || offer.playerId !== playerId) return;
      this.seatOffers.delete(table.tableId);
      // Offer lapsed: drop them from the queue and ask the next player in line.
      const q = this.waitlists.get(table.tableId);
      if (q && q[0] === playerId) q.shift();
      if (q && q.length === 0) this.waitlists.delete(table.tableId);
      table.broadcastSnapshots();
      this.offerSeat(table);
    }, ttl);
    this.seatOffers.set(table.tableId, { playerId, seatIndex: open.seatIndex, expiresAtMs, handle });
    this.deps.broadcaster.toPlayer(playerId, 'seat_open_offer', {
      tableId: table.tableId,
      seatIndex: open.seatIndex,
      expiresAtMs,
    });
  }

  // ---------------------------------------------------------------------------
  // Seat decorations (cosmetics, bar drinks), dealer tips, NPC banter
  // ---------------------------------------------------------------------------

  seatDecorations(playerId: string): SeatDecorations | undefined {
    const equippedCosmetics = this.deps.progression?.equippedOf(playerId);
    const activeDrink = this.activeDrinks.get(playerId);
    if (!equippedCosmetics && !activeDrink) return undefined;
    return { ...(equippedCosmetics ? { equippedCosmetics } : {}), ...(activeDrink ? { activeDrink } : {}) };
  }

  activeDrinkOf(playerId: string): BarDrinkId | undefined {
    return this.activeDrinks.get(playerId);
  }

  /** The player is now holding a bar drink: show it on every seat they hold. */
  setActiveDrink(playerId: string, drinkId: BarDrinkId | null): void {
    if (drinkId) this.activeDrinks.set(playerId, drinkId);
    else this.activeDrinks.delete(playerId);
    this.refreshPlayerSeats(playerId);
  }

  /** Re-broadcasts snapshots of every table where the player is seated (decorations changed). */
  refreshPlayerSeats(playerId: string): void {
    for (const t of this.tables.values()) if (t.isSeated(playerId)) t.broadcastSnapshots();
  }

  /** Humans who should see table-scoped chat (seated + spectators / roulette viewers). */
  tableAudience(tableId: string): string[] | null {
    const t = this.tables.get(tableId);
    if (t) return t.viewerIds().filter((id) => !isBotId(id));
    const wheel = this.rouletteTables.get(tableId);
    return wheel ? wheel.audience() : null;
  }

  /** Room the table belongs to (any table kind), or undefined. */
  roomOfTable(tableId: string): string | undefined {
    return (this.tables.get(tableId) ?? this.rouletteTables.get(tableId) ?? this.slotMachines.get(tableId))?.descriptor.roomCode;
  }

  private chatSeq = 0;

  private emitBotChat(table: BaseTableController, botId: string, message: string): void {
    const profile = table.getProfile(botId);
    const payload: ChatMessageEvent = {
      id: `npc-${++this.chatSeq}-${this.deps.scheduler.now()}`,
      roomCode: table.descriptor.roomCode,
      tableId: table.tableId,
      playerId: botId,
      displayName: profile?.displayName ?? 'House Regular',
      isBot: true,
      message,
      ts: this.deps.scheduler.now(),
    };
    for (const id of table.viewerIds()) {
      if (!isBotId(id)) this.deps.broadcaster.toPlayer(id, 'chat_message', payload);
    }
  }

  /** Tips the dealer of a table: debits the lobby wallet, grants courtesy XP, tells the floor. */
  async tipDealer(
    playerId: string,
    displayName: string,
    payload: TipDealerPayload,
    roomCode: string | undefined
  ): Promise<TableResult<DealerTippedEvent>> {
    const t = this.tables.get(payload.tableId) ?? this.rouletteTables.get(payload.tableId);
    if (!t || (roomCode !== undefined && t.descriptor.roomCode !== roomCode)) {
      if (this.slotMachines.has(payload.tableId)) return reject('INVALID_ACTION', 'Slot machines have no dealer to tip');
      return reject('TABLE_NOT_FOUND', `Table ${payload.tableId} not found in this lobby`);
    }
    const { minTip, maxTip } = DEALER_TIP_RULES;
    if (!Number.isSafeInteger(payload.amount) || payload.amount < minTip || payload.amount > maxTip) {
      return reject('INVALID_INPUT', `Tips must be an integer within [${minTip}, ${maxTip}]`);
    }
    const descriptor = t.descriptor;
    const scope = descriptor.walletScope;
    const r = await this.track(
      this.walletMutex.run(`${scope}:${playerId}`, async (): Promise<TableResult<number>> => {
        try {
          return { ok: true, value: await this.deps.store.adjustBalance(scope, playerId, -payload.amount) };
        } catch (err) {
          if (err instanceof InsufficientChipsError) {
            return reject('INSUFFICIENT_CHIPS', `Wallet balance ${err.balance} is below the ${payload.amount} chip tip`);
          }
          throw err;
        }
      })
    );
    if (!r.ok) return r;
    const event: DealerTippedEvent = {
      tableId: descriptor.tableId,
      playerId,
      displayName,
      amount: payload.amount,
      newBalance: r.value,
      ts: this.deps.scheduler.now(),
    };
    void this.deps.progression
      ?.onDealerTip(playerId, {
        roomTier: descriptor.roomTier ?? DEFAULT_ROOM_TIER,
        lobbyType: descriptor.lobbyType ?? 'public',
        tableId: descriptor.tableId,
        amount: payload.amount,
      })
      .catch((err) => this.logger.error('[VelvetNoir] dealer tip XP failed', err));
    this.deps.broadcaster.toLobby(descriptor.roomCode, 'dealer_tipped', event);
    return { ok: true, value: event };
  }

  // ---------------------------------------------------------------------------
  // Disconnect / reconnect
  // ---------------------------------------------------------------------------

  hasPendingDisconnect(playerId: string): boolean {
    return this.graceTimers.has(playerId);
  }

  graceExpiryOf(playerId: string): number | undefined {
    return this.graceTimers.get(playerId)?.expiresAtMs;
  }

  /**
   * The player's last socket dropped. Seats are held for `graceMs`; table viewers get
   * `player_disconnected`. When grace expires the server takes over the seat (auto
   * CHECK / FOLD / BJ_STAND on their turns) and vacates it once the round is over.
   */
  handleDisconnect(playerId: string): { graceExpiresAtMs: number; seats: SeatRef[] } {
    const now = this.deps.scheduler.now();
    const graceExpiresAtMs = now + this.options.graceMs;
    const seats: SeatRef[] = [];
    for (const wheel of this.rouletteTables.values()) wheel.removeViewer(playerId);
    // A held chair is not kept for somebody whose line has dropped.
    this.cancelReservation(playerId);
    for (const table of this.tables.values()) {
      table.removeSpectator(playerId);
      const seatIndex = table.seatIndexOf(playerId);
      if (seatIndex < 0) continue;
      table.markDisconnected(playerId);
      seats.push({ tableId: table.tableId, roomCode: table.descriptor.roomCode, seatIndex });
      for (const viewer of table.viewerIds()) {
        if (viewer === playerId) continue;
        this.deps.broadcaster.toPlayer(viewer, 'player_disconnected', {
          tableId: table.tableId,
          seatIndex,
          playerId,
          graceExpiresAtMs,
        });
      }
    }
    const existing = this.graceTimers.get(playerId);
    if (existing) this.deps.scheduler.clearTimeout(existing.handle);
    const handle = this.deps.scheduler.setTimeout(() => this.expireGrace(playerId), this.options.graceMs);
    this.graceTimers.set(playerId, { handle, expiresAtMs: graceExpiresAtMs });
    return { graceExpiresAtMs, seats };
  }

  private expireGrace(playerId: string): void {
    this.graceTimers.delete(playerId);
    void this.openRounds?.settle(playerId);
    for (const table of [...this.tables.values()]) {
      if (table.isDisconnected(playerId)) table.onGraceExpired(playerId);
    }
    this.deps.onGraceExpired?.(playerId);
  }

  /**
   * Player came back (join_lobby / sync_state with the same playerId). Cancels the grace
   * timer, hands the seat back from autopilot, broadcasts `player_reconnected` and sends the
   * returning player a snapshot with their private hole cards restored.
   */
  handleReconnect(playerId: string): { wasPending: boolean; seats: SeatRef[] } {
    const timer = this.graceTimers.get(playerId);
    if (timer) {
      this.deps.scheduler.clearTimeout(timer.handle);
      this.graceTimers.delete(playerId);
    }
    const seats: SeatRef[] = [];
    for (const table of this.tables.values()) {
      const seatIndex = table.seatIndexOf(playerId);
      if (seatIndex < 0) continue;
      if (table.markReconnected(playerId)) {
        for (const viewer of table.viewerIds()) {
          this.deps.broadcaster.toPlayer(viewer, 'player_reconnected', {
            tableId: table.tableId,
            seatIndex,
            playerId,
          });
        }
      }
      seats.push({ tableId: table.tableId, roomCode: table.descriptor.roomCode, seatIndex });
      table.sendSnapshotTo(playerId);
    }
    return { wasPending: timer !== undefined, seats };
  }

  /**
   * Server shutdown: stops every table (no more timers / actions), then returns every
   * human's seated stack, live bets and open roulette stakes to their wallet so a
   * restart never eats chips. Idempotent.
   */
  async shutdownAndRefund(): Promise<{ refunded: number }> {
    if (this.shutDown) return { refunded: 0 };
    this.shutDown = true;
    this.dispose();
    await this.openRounds?.settleAll();
    let refunded = 0;
    for (const [id, table] of [...this.tables]) {
      for (const playerId of table.seatedPlayerIds()) {
        if (isBotId(playerId)) continue;
        const chips = this.forceSeatChips(table, playerId);
        if (chips > 0) {
          refunded += chips;
          void this.credit(table.descriptor.walletScope, playerId, chips);
        }
      }
      this.tables.delete(id);
    }
    for (const [id, wheel] of [...this.rouletteTables]) {
      for (const r of wheel.drainOpenBets()) {
        refunded += r.amount;
        void this.credit(wheel.descriptor.walletScope, r.playerId, r.amount);
      }
      this.rouletteTables.delete(id);
    }
    this.slotMachines.clear();
    await this.idle();
    return { refunded };
  }

  dispose(): void {
    this.bots?.dispose();
    for (const t of this.graceTimers.values()) this.deps.scheduler.clearTimeout(t.handle);
    this.graceTimers.clear();
    for (const table of this.tables.values()) table.dispose();
    for (const wheel of this.rouletteTables.values()) wheel.dispose();
    for (const offer of this.seatOffers.values()) this.deps.scheduler.clearTimeout(offer.handle);
    this.seatOffers.clear();
    this.reservations.clear();
  }
}
