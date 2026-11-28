import {
  createInitialRouletteTable,
  placeRouletteBet,
  rouletteBetTypeFromName,
  rouletteBetTypeName,
  rouletteStakeOf,
  sanitizeClientSeed,
  spinRouletteWheel,
  startNewRouletteRound,
  type RouletteTableState,
} from '@velvet-noir/game-engines';
import type {
  RouletteBetPayload,
  RouletteResultEvent,
  RouletteSpinPayload,
  TableChipEvent,
  TableSnapshotEvent,
  TableSummary,
} from '@velvet-noir/shared-events';
import { mapRejection } from '../protocolMapping';
import type { Broadcaster, Scheduler, TimerHandle } from '../runtime';
import { InsufficientChipsError, type StateStore } from '../stateStore';
import { reject, type SettlementInfo, type TableDescriptor, type TableResult } from './baseTable';

export type RouletteColor = 'RED' | 'BLACK' | 'GREEN';

/** Bronze Floor roulette limits; other tiers scale by `stakeScaleForTier`. */
export const ROULETTE_LIMITS = { minBet: 10, maxBet: 2_000, maxPlayers: 8, maxBetsPerPlayer: 20 };
/** Spins kept on the felt's "marquee" history board. */
export const ROULETTE_HISTORY_LENGTH = 12;
/** Live floors give players at least this long to lay chips after the first bet. */
export const ROULETTE_MIN_BETTING_WINDOW_MS = 15_000;

export interface RouletteTableOptions {
  minBet: number;
  maxBet: number;
  maxPlayers: number;
  maxBetsPerPlayer: number;
  /** Auto-spin this long after the first chip lands. null = manual `roulette_spin` only. */
  bettingWindowMs: number | null;
  /** How long the winning number stays on the felt before the next round opens. */
  settlementDelayMs: number;
}

export interface RouletteTableDeps {
  scheduler: Scheduler;
  broadcaster: Broadcaster;
  store: StateStore;
  /** Serialises wallet work per player (shared with every other wallet-backed table). */
  runWallet: <T>(playerId: string, fn: () => Promise<T>) => Promise<T>;
  /** A wallet balance changed (bankroll mirroring). */
  onWalletChanged?: (playerId: string) => void;
  /** Round settled: XP / missions / hand history. */
  onSettlement?: (info: SettlementInfo) => Record<string, number> | undefined;
  logger?: Pick<Console, 'warn' | 'error'>;
}

/**
 * European single-zero roulette, wallet-direct like the slots: every chip laid on
 * the felt is debited from the lobby wallet immediately and winners are paid straight
 * back to it. Bets accumulate across any number of players during BETTING; the wheel is
 * resolved provably fairly (HMAC-SHA512 of the committed server seed + bettor seeds).
 */
export class RouletteTableController {
  public state: RouletteTableState;
  private readonly viewers = new Set<string>();
  private readonly names = new Map<string, string>();
  private readonly history: Array<{ number: number; color: RouletteColor }> = [];
  private bettingTimer: TimerHandle | null = null;
  private bettingDeadlineMs = 0;
  private settleTimer: TimerHandle | null = null;
  private disposed = false;

  constructor(
    public readonly descriptor: TableDescriptor,
    private readonly deps: RouletteTableDeps,
    public readonly options: RouletteTableOptions
  ) {
    this.state = createInitialRouletteTable(
      {
        tableId: descriptor.tableId,
        maxPlayers: options.maxPlayers,
        minBet: options.minBet,
        maxBet: options.maxBet,
        bettingWindowMs: options.bettingWindowMs ?? 0,
      },
      deps.scheduler.now()
    );
  }

  get tableId(): string {
    return this.descriptor.tableId;
  }

  get minBet(): number {
    return this.options.minBet;
  }

  get maxBet(): number {
    return this.options.maxBet;
  }

  private now(): number {
    return this.deps.scheduler.now();
  }

  // ---------------------------------------------------------------------------
  // Viewers
  // ---------------------------------------------------------------------------

  addViewer(playerId: string): void {
    this.viewers.add(playerId);
    this.sendSnapshotTo(playerId);
  }

  removeViewer(playerId: string): void {
    this.viewers.delete(playerId);
  }

  isViewing(playerId: string): boolean {
    return this.viewers.has(playerId);
  }

  /** Viewers plus everyone with chips on the current round. */
  audience(): string[] {
    const ids = new Set(this.viewers);
    for (const b of this.state.bets) ids.add(b.playerId);
    return [...ids];
  }

  stakeOf(playerId: string): number {
    return this.state.phase === 'BETTING' ? rouletteStakeOf(this.state, playerId) : 0;
  }

  totalStaked(): number {
    return this.state.bets.reduce((sum, b) => sum + b.amount, 0);
  }

  history12(): Array<{ number: number; color: RouletteColor }> {
    return this.history.map((h) => ({ ...h }));
  }

  // ---------------------------------------------------------------------------
  // Commands
  // ---------------------------------------------------------------------------

  async placeBet(
    playerId: string,
    displayName: string,
    payload: RouletteBetPayload
  ): Promise<TableResult<{ newBalance: number; roundId: string }>> {
    const betType = rouletteBetTypeFromName(payload.betType);
    if (betType === null) return reject('INVALID_INPUT', `Unknown roulette bet ${String(payload.betType)}`);
    if (this.state.phase !== 'BETTING') {
      return reject('INVALID_STATE', 'No more bets: the wheel is spinning');
    }
    const mine = this.state.bets.filter((b) => b.playerId === playerId).length;
    if (mine >= this.options.maxBetsPerPlayer) {
      return reject('INVALID_ACTION', `At most ${this.options.maxBetsPerPlayer} bets per spin`);
    }
    // Dry run first so an illegal layout never touches the wallet.
    const dry = placeRouletteBet(this.state, playerId, betType, payload.numbers, payload.amount, payload.clientSeed ?? '', this.now());
    if (!dry.ok) return reject(mapRejection(dry.code), dry.message);

    const scope = this.descriptor.walletScope;
    const result = await this.deps.runWallet(playerId, async (): Promise<TableResult<{ newBalance: number; roundId: string }>> => {
      let newBalance: number;
      try {
        newBalance = await this.deps.store.adjustBalance(scope, playerId, -payload.amount);
      } catch (err) {
        if (err instanceof InsufficientChipsError) {
          return reject('INSUFFICIENT_CHIPS', `Wallet balance ${err.balance} is below the ${payload.amount} chip bet`);
        }
        throw err;
      }
      // Re-apply on the live state: the wheel may have spun while the wallet was busy.
      const r = placeRouletteBet(this.state, playerId, betType, payload.numbers, payload.amount, payload.clientSeed ?? '', this.now());
      if (!r.ok || this.disposed) {
        newBalance = await this.deps.store.adjustBalance(scope, playerId, payload.amount);
        return r.ok ? reject('TABLE_NOT_FOUND', 'The roulette table closed') : reject(mapRejection(r.code), r.message);
      }
      this.state = r.state;
      return { ok: true, value: { newBalance, roundId: this.state.roundId }, handId: this.state.roundId };
    });
    if (!result.ok) return result;

    this.names.set(playerId, displayName);
    this.viewers.add(playerId);
    const chip: TableChipEvent = {
      tableId: this.tableId,
      handId: this.state.roundId,
      seatIndex: -1,
      playerId,
      isBot: false,
      action: 'BET',
      amount: payload.amount,
      potAfter: this.totalStaked(),
      ts: this.now(),
    };
    this.deps.broadcaster.toLobby(this.descriptor.roomCode, 'table_chip_event', chip);
    this.deps.onWalletChanged?.(playerId);
    this.armBettingTimer();
    this.broadcastSnapshots();
    return result;
  }

  private armBettingTimer(): void {
    const window = this.options.bettingWindowMs;
    if (window === null || this.bettingTimer !== null || this.disposed) return;
    this.bettingDeadlineMs = this.now() + window;
    this.bettingTimer = this.deps.scheduler.setTimeout(() => {
      this.bettingTimer = null;
      if (this.disposed) return;
      void this.spin(null, { tableId: this.tableId }).catch((err) =>
        (this.deps.logger ?? console).error('[VelvetNoir] roulette auto-spin failed', err)
      );
    }, window);
  }

  private clearBettingTimer(): void {
    this.deps.scheduler.clearTimeout(this.bettingTimer);
    this.bettingTimer = null;
    this.bettingDeadlineMs = 0;
  }

  /**
   * Resolves the wheel. `playerId === null` is the house (betting window expired);
   * otherwise only a player with chips on the felt may call the spin.
   */
  async spin(playerId: string | null, payload: RouletteSpinPayload): Promise<TableResult<RouletteResultEvent>> {
    if (this.state.phase !== 'BETTING') return reject('INVALID_STATE', 'The wheel is already spinning');
    if (this.state.bets.length === 0) return reject('INVALID_STATE', 'No bets on the felt yet');
    if (playerId !== null && !this.state.bets.some((b) => b.playerId === playerId)) {
      return reject('INVALID_ACTION', 'Place a bet before calling the spin');
    }
    let current = this.state;
    if (playerId !== null && payload.clientSeed) {
      current = structuredClone(current);
      const entry = current.clientSeeds.find((s) => s.playerId === playerId);
      if (entry) entry.clientSeed = sanitizeClientSeed(payload.clientSeed, `rl-${playerId}`);
    }
    const r = spinRouletteWheel(current, this.now());
    if (!r.ok) return reject(mapRejection(r.code), r.message);
    this.clearBettingTimer();
    this.state = r.state;
    const outcome = r.value;
    const roundId = this.state.roundId;
    const bets = this.state.bets.map((b) => ({ ...b, numbers: [...b.numbers] }));

    // Pay winners straight back into their lobby wallets.
    const scope = this.descriptor.walletScope;
    const bettors = [...new Set(bets.map((b) => b.playerId))];
    const newBalances: Record<string, number> = {};
    await Promise.all(
      bettors.map((id) =>
        this.deps.runWallet(id, async () => {
          const payout = outcome.payoutsByPlayer[id] ?? 0;
          newBalances[id] =
            payout > 0
              ? await this.deps.store.adjustBalance(scope, id, payout)
              : ((await this.deps.store.getBalance(scope, id)) ?? 0);
        })
      )
    );
    for (const id of bettors) this.deps.onWalletChanged?.(id);

    this.history.unshift({ number: outcome.winningNumber, color: outcome.winningColor });
    this.history.length = Math.min(this.history.length, ROULETTE_HISTORY_LENGTH);

    this.deps.onSettlement?.({
      handId: roundId,
      potTotal: bets.reduce((sum, b) => sum + b.amount, 0),
      serverSeedHash: outcome.serverSeedHash,
      serverSeed: outcome.serverSeedHex,
      results: bettors.map((id, i) => ({
        playerId: id,
        seatIndex: i,
        isBot: false,
        contributed: bets.reduce((sum, b) => (b.playerId === id ? sum + b.amount : sum), 0),
        payout: outcome.payoutsByPlayer[id] ?? 0,
      })),
    });

    const totalPayouts: Record<string, number> = {};
    for (const id of bettors) totalPayouts[id] = outcome.payoutsByPlayer[id] ?? 0;
    const event: RouletteResultEvent = {
      tableId: this.tableId,
      roundId,
      winningNumber: outcome.winningNumber,
      winningColor: outcome.winningColor,
      totalPayouts,
      bets: bets.map((b) => ({
        playerId: b.playerId,
        displayName: this.names.get(b.playerId) ?? b.playerId,
        betType: rouletteBetTypeName(b.betType),
        numbers: b.numbers,
        amount: b.amount,
        payout: b.payout,
      })),
      serverSeedHash: outcome.serverSeedHash,
      serverSeed: outcome.serverSeedHex,
      newBalances,
      ts: this.now(),
    };
    for (const id of this.audience()) this.deps.broadcaster.toPlayer(id, 'roulette_result', event);
    this.broadcastSnapshots();

    if (!this.disposed) {
      this.deps.scheduler.clearTimeout(this.settleTimer);
      this.settleTimer = this.deps.scheduler.setTimeout(() => {
        this.settleTimer = null;
        if (!this.disposed) this.nextRound();
      }, this.options.settlementDelayMs);
    }
    return { ok: true, value: event, handId: roundId };
  }

  /** Opens the next round (fresh server-seed commitment, empty felt). */
  nextRound(): void {
    if (this.state.phase === 'BETTING') return;
    this.deps.scheduler.clearTimeout(this.settleTimer);
    this.settleTimer = null;
    this.state = startNewRouletteRound(this.state, this.now());
    for (const id of [...this.names.keys()]) if (!this.viewers.has(id)) this.names.delete(id);
    this.broadcastSnapshots();
  }

  /** Table teardown: returns every unresolved bet (per player) for refunding. */
  drainOpenBets(): Array<{ playerId: string; amount: number }> {
    if (this.state.phase !== 'BETTING') return [];
    const refunds = new Map<string, number>();
    for (const b of this.state.bets) refunds.set(b.playerId, (refunds.get(b.playerId) ?? 0) + b.amount);
    this.state = { ...this.state, bets: [], clientSeeds: [] };
    return [...refunds].map(([playerId, amount]) => ({ playerId, amount }));
  }

  // ---------------------------------------------------------------------------
  // Projections
  // ---------------------------------------------------------------------------

  snapshotFor(viewerId: string | null): TableSnapshotEvent {
    const betting = this.state.phase === 'BETTING';
    const hasBet = viewerId !== null && this.state.bets.some((b) => b.playerId === viewerId);
    return {
      tableId: this.tableId,
      gameType: 'roulette',
      handId: this.state.roundId,
      phase: betting ? 'BETTING' : 'POT_SETTLEMENT',
      pot: this.totalStaked(),
      sidePots: [],
      dealerSeatIndex: -1,
      activeSeatIndex: -1,
      turnExpiresAtMs: betting ? this.bettingDeadlineMs : 0,
      communityCards: [],
      seats: [],
      spectatorCount: this.viewers.size,
      isSpectator: !hasBet,
      minBet: this.minBet,
      maxBet: this.maxBet,
      currentStake: 0,
      serverSeedHash: this.state.serverSeedHash,
      rouletteBets: this.state.bets.map((b) => ({
        playerId: b.playerId,
        displayName: this.names.get(b.playerId) ?? b.playerId,
        betType: rouletteBetTypeName(b.betType),
        numbers: [...b.numbers],
        amount: b.amount,
      })),
      rouletteHistory: this.history12(),
    };
  }

  sendSnapshotTo(playerId: string): void {
    this.deps.broadcaster.toPlayer(playerId, 'table_snapshot', this.snapshotFor(playerId));
  }

  broadcastSnapshots(): void {
    for (const id of this.audience()) this.sendSnapshotTo(id);
  }

  summary(): TableSummary {
    return {
      tableId: this.tableId,
      label: this.descriptor.label,
      gameType: 'roulette',
      phase: this.state.phase === 'BETTING' ? 'BETTING' : 'POT_SETTLEMENT',
      pot: this.totalStaked(),
      occupiedSeats: new Set(this.state.bets.map((b) => b.playerId)).size,
      maxSeats: this.options.maxPlayers,
      minBet: this.minBet,
      maxBet: this.maxBet,
      gridX: this.descriptor.gridX,
      gridY: this.descriptor.gridY,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.clearBettingTimer();
    this.deps.scheduler.clearTimeout(this.settleTimer);
    this.settleTimer = null;
  }
}
