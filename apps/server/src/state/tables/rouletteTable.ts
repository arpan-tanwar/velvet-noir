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
import type { RouletteBetType } from '@velvet-noir/shared-protocol';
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
/**
 * How long the winning number stays up before the next round opens. Matches the
 * client's ball-drop animation (~5.6s) so a new round never opens mid-spin.
 */
export const ROULETTE_SETTLE_DELAY_MS = 5_600;
/**
 * When a player calls `roulette_spin` while other humans are at the wheel, the wheel
 * spins after this shared "last bets" countdown instead of cutting them off.
 */
export const ROULETTE_CALL_COUNTDOWN_MS = 10_000;

type BetLayout = { betType: RouletteBetType; numbers: number[]; amount: number };

export type RouletteSpinOutcome =
  | { roundId: string; scheduled: false; result: RouletteResultEvent }
  | { roundId: string; scheduled: true; spinsAtMs: number };

export interface RouletteTableOptions {
  minBet: number;
  maxBet: number;
  maxPlayers: number;
  maxBetsPerPlayer: number;
  /** Auto-spin this long after the first chip lands. null = manual `roulette_spin` only. */
  bettingWindowMs: number | null;
  /** How long the winning number stays on the felt before the next round opens. */
  settlementDelayMs: number;
  /** Shared countdown when one player calls the spin while other humans are at the wheel. */
  callCountdownMs?: number;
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
  /** Each player's layout from the last resolved round (for `roulette_rebet`). */
  private readonly lastRoundBets = new Map<string, BetLayout[]>();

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
    return this.placeLayout(
      playerId,
      displayName,
      [{ betType, numbers: payload.numbers, amount: payload.amount }],
      payload.clientSeed ?? ''
    );
  }

  /**
   * Lays one or more chips atomically: the whole layout is validated (dry run), the
   * total is debited from the wallet once, and the bets land together or not at all.
   */
  private async placeLayout(
    playerId: string,
    displayName: string,
    layout: readonly BetLayout[],
    clientSeed: string
  ): Promise<TableResult<{ newBalance: number; roundId: string }>> {
    if (this.state.phase !== 'BETTING') {
      return reject('INVALID_STATE', 'No more bets: the wheel is spinning');
    }
    if (layout.length === 0) return reject('INVALID_INPUT', 'No bets to place');
    const mine = this.state.bets.filter((b) => b.playerId === playerId).length;
    if (mine + layout.length > this.options.maxBetsPerPlayer) {
      return reject('INVALID_ACTION', `At most ${this.options.maxBetsPerPlayer} bets per spin`);
    }
    const apply = (state: RouletteTableState) => {
      let cur = state;
      for (const b of layout) {
        const r = placeRouletteBet(cur, playerId, b.betType, b.numbers, b.amount, clientSeed, this.now());
        if (!r.ok) return r;
        cur = r.state;
      }
      return { ok: true as const, state: cur };
    };
    // Dry run first so an illegal layout never touches the wallet.
    const dry = apply(this.state);
    if (!dry.ok) return reject(mapRejection(dry.code), dry.message);
    const total = layout.reduce((sum, b) => sum + b.amount, 0);

    const scope = this.descriptor.walletScope;
    const result = await this.deps.runWallet(playerId, async (): Promise<TableResult<{ newBalance: number; roundId: string }>> => {
      let newBalance: number;
      try {
        newBalance = await this.deps.store.adjustBalance(scope, playerId, -total);
      } catch (err) {
        if (err instanceof InsufficientChipsError) {
          return reject('INSUFFICIENT_CHIPS', `Wallet balance ${err.balance} is below the ${total} chip bet`);
        }
        throw err;
      }
      // Re-apply on the live state: the wheel may have spun while the wallet was busy.
      const r = apply(this.state);
      if (!r.ok || this.disposed) {
        newBalance = await this.deps.store.adjustBalance(scope, playerId, total);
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
      amount: total,
      potAfter: this.totalStaked(),
      ts: this.now(),
    };
    this.deps.broadcaster.toLobby(this.descriptor.roomCode, 'table_chip_event', chip);
    this.deps.onWalletChanged?.(playerId);
    this.armBettingTimer();
    this.broadcastSnapshots();
    return result;
  }

  /** `roulette_rebet`: lays the player's previous round's layout again (one debit). */
  async rebet(playerId: string, displayName: string, clientSeed = ''): Promise<TableResult<{ newBalance: number; roundId: string }>> {
    const last = this.lastRoundBets.get(playerId);
    if (!last || last.length === 0) return reject('INVALID_STATE', 'No previous bets to repeat');
    return this.placeLayout(playerId, displayName, last, clientSeed);
  }

  /** `roulette_clear_bets`: takes every chip the player has on the felt back to the wallet. */
  clearBets(playerId: string): Promise<TableResult<{ newBalance: number; refunded: number; roundId: string }>> {
    return this.removeBets(playerId, 'all');
  }

  /** `roulette_undo_bet`: takes back the player's most recent chip. */
  undoBet(playerId: string): Promise<TableResult<{ newBalance: number; refunded: number; roundId: string }>> {
    return this.removeBets(playerId, 'last');
  }

  private async removeBets(
    playerId: string,
    which: 'all' | 'last'
  ): Promise<TableResult<{ newBalance: number; refunded: number; roundId: string }>> {
    const scope = this.descriptor.walletScope;
    const r = await this.deps.runWallet(
      playerId,
      async (): Promise<TableResult<{ newBalance: number; refunded: number; roundId: string }>> => {
        // Checked inside the wallet lock so a concurrent spin can never resolve refunded chips.
        if (this.state.phase !== 'BETTING' || this.disposed) {
          return reject('INVALID_STATE', 'No more bets: the wheel is spinning');
        }
        const bets = this.state.bets;
        let lastIdx = -1;
        for (let i = bets.length - 1; i >= 0; i--) {
          if (bets[i].playerId === playerId) {
            lastIdx = i;
            break;
          }
        }
        if (lastIdx < 0) return reject('INVALID_STATE', 'You have no chips on the felt');
        const keep = bets.filter((b, i) => b.playerId !== playerId || (which === 'last' && i !== lastIdx));
        const refunded = bets.reduce((sum, b) => sum + (keep.includes(b) ? 0 : b.amount), 0);
        const stillBetting = keep.some((b) => b.playerId === playerId);
        this.state = {
          ...this.state,
          bets: keep,
          clientSeeds: stillBetting ? this.state.clientSeeds : this.state.clientSeeds.filter((s) => s.playerId !== playerId),
          updatedAtMs: this.now(),
        };
        const newBalance = await this.deps.store.adjustBalance(scope, playerId, refunded);
        return { ok: true, value: { newBalance, refunded, roundId: this.state.roundId }, handId: this.state.roundId };
      }
    );
    if (!r.ok) return r;
    this.deps.onWalletChanged?.(playerId);
    // An empty felt cancels the pending auto-spin; the next first chip re-arms it.
    if (this.state.bets.length === 0) this.clearBettingTimer();
    this.broadcastSnapshots();
    this.sendSnapshotTo(playerId);
    return r;
  }

  /**
   * A player called the spin. Alone at the wheel it spins right away; with other humans
   * present (bettors or rail viewers) it starts a shared "last bets" countdown instead,
   * so one player can never cut the others off mid-layout.
   */
  async requestSpin(playerId: string, payload: RouletteSpinPayload): Promise<TableResult<RouletteSpinOutcome>> {
    if (this.state.phase !== 'BETTING') return reject('INVALID_STATE', 'The wheel is already spinning');
    if (this.state.bets.length === 0) return reject('INVALID_STATE', 'No bets on the felt yet');
    if (!this.state.bets.some((b) => b.playerId === playerId)) {
      return reject('INVALID_ACTION', 'Place a bet before calling the spin');
    }
    if (payload.clientSeed) this.setClientSeed(playerId, payload.clientSeed);
    const others = this.audience().filter((id) => id !== playerId);
    if (others.length === 0) {
      const r = await this.spin(playerId, { tableId: this.tableId });
      return r.ok ? { ok: true, value: { roundId: r.value.roundId, scheduled: false, result: r.value }, handId: r.value.roundId } : r;
    }
    const countdown = this.options.callCountdownMs ?? ROULETTE_CALL_COUNTDOWN_MS;
    const spinsAtMs = this.now() + countdown;
    if (this.bettingTimer === null || this.bettingDeadlineMs > spinsAtMs) {
      this.clearBettingTimer();
      this.armBettingTimer(countdown);
      this.broadcastSnapshots();
    }
    return {
      ok: true,
      value: { roundId: this.state.roundId, scheduled: true, spinsAtMs: this.bettingDeadlineMs },
      handId: this.state.roundId,
    };
  }

  private setClientSeed(playerId: string, clientSeed: string): void {
    const next = structuredClone(this.state);
    const entry = next.clientSeeds.find((s) => s.playerId === playerId);
    if (!entry) return;
    entry.clientSeed = sanitizeClientSeed(clientSeed, `rl-${playerId}`);
    this.state = next;
  }

  private armBettingTimer(windowOverrideMs?: number): void {
    const window = windowOverrideMs ?? this.options.bettingWindowMs;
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
    if (playerId !== null && payload.clientSeed) this.setClientSeed(playerId, payload.clientSeed);
    const r = spinRouletteWheel(this.state, this.now());
    if (!r.ok) return reject(mapRejection(r.code), r.message);
    this.clearBettingTimer();
    this.state = r.state;
    const outcome = r.value;
    const roundId = this.state.roundId;
    const bets = this.state.bets.map((b) => ({ ...b, numbers: [...b.numbers] }));
    // Remember each bettor's layout for `roulette_rebet`.
    const layouts = new Map<string, BetLayout[]>();
    for (const b of bets) {
      const list = layouts.get(b.playerId) ?? [];
      list.push({ betType: b.betType, numbers: [...b.numbers], amount: b.amount });
      layouts.set(b.playerId, list);
    }
    for (const [id, list] of layouts) this.lastRoundBets.set(id, list);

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
      nonce: this.state.nonce,
      seatClientSeeds: this.state.clientSeeds.map((c) => ({
        seatIndex: c.seatIndex,
        playerId: c.playerId,
        clientSeed: c.clientSeed,
      })),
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
    for (const id of [...this.lastRoundBets.keys()]) if (!this.viewers.has(id)) this.lastRoundBets.delete(id);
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
