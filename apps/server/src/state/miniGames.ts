import { stakeScaleForTier } from '@velvet-noir/db';
import { createFairSeedCommitment, playBaccaratRound, rollNoirDice } from '@velvet-noir/game-engines';
import type {
  BaccaratPlayPayload,
  BaccaratResultEvent,
  DicePlayPayload,
  DiceResultEvent,
} from '@velvet-noir/shared-events';
import type { LobbyContext } from './lobbyManager';
import type { ProgressionService } from './progressionService';
import { mapRejection } from './protocolMapping';
import { KeyedMutex, type Broadcaster, type Scheduler } from './runtime';
import { InsufficientChipsError, type StateStore, type StoredFairSeed } from './stateStore';
import { reject, type TableResult } from './tables/baseTable';

/** Bronze Floor limits per individual bet; public tiers scale by `stakeScaleForTier`. */
export const BACCARAT_LIMITS = { minBet: 10, maxBet: 5_000 };
export const DICE_LIMITS = { minBet: 10, maxBet: 2_000 };

export type MiniGame = 'baccarat' | 'dice';

export interface MiniGameDeps {
  store: StateStore;
  broadcaster: Broadcaster;
  scheduler: Scheduler;
  /** Per-player wallet mutex shared with every table (TableManager.runWallet). */
  runWallet: <T>(scope: string, playerId: string, fn: () => Promise<T>) => Promise<T>;
  progression?: ProgressionService;
}

/**
 * Wallet-direct Baccarat (Punto Banco) and Noir High-Roller Dice. Each player has a
 * pre-committed server seed per game: its SHA-256 hash is published (`seed_commitment`)
 * before the next round, the round is played with it, the seed is revealed in the
 * result and a fresh commitment is published for the round after. Commitments live in
 * the StateStore (Redis when configured), so a restart never orphans a published hash.
 */
export class MiniGameService {
  /** Serialises seed reads / rotations per `<game>|<playerId>` (announce vs. play). */
  private readonly seedLock = new KeyedMutex();

  constructor(private readonly deps: MiniGameDeps) {}

  limits(game: MiniGame, ctx: LobbyContext): { minBet: number; maxBet: number } {
    const base = game === 'baccarat' ? BACCARAT_LIMITS : DICE_LIMITS;
    const k = ctx.lobbyType === 'private' ? 1 : stakeScaleForTier(ctx.roomTier);
    return { minBet: base.minBet * k, maxBet: base.maxBet * k };
  }

  private key(game: MiniGame, playerId: string): string {
    return `${game}|${playerId}`;
  }

  /**
   * Loads the player's pending commitment for `game` from the StateStore (Redis-backed in
   * production), creating and persisting a fresh one on first use. Call under `seedLock`.
   */
  private async loadSeed(k: string): Promise<StoredFairSeed> {
    const existing = await this.deps.store.getFairSeed(k);
    if (existing) return existing;
    const fresh: StoredFairSeed = { ...createFairSeedCommitment(), lastNonce: 0 };
    await this.deps.store.saveFairSeed(k, fresh);
    return fresh;
  }

  /** The commitment the player's next round of `game` will use (created on demand). */
  commitmentFor(game: MiniGame, playerId: string): Promise<{ serverSeedHash: string; nonce: number }> {
    const k = this.key(game, playerId);
    return this.seedLock.run(k, async () => {
      const seed = await this.loadSeed(k);
      return { serverSeedHash: seed.serverSeedHash, nonce: seed.lastNonce + 1 };
    });
  }

  /** Publishes the next-round commitments for both games to the player. */
  async announce(playerId: string, roomCode: string): Promise<void> {
    await Promise.all((['baccarat', 'dice'] as const).map((game) => this.emitCommitment(game, playerId, roomCode)));
  }

  private async emitCommitment(game: MiniGame, playerId: string, roomCode: string): Promise<void> {
    const { serverSeedHash, nonce } = await this.commitmentFor(game, playerId);
    this.deps.broadcaster.toPlayer(playerId, 'seed_commitment', {
      tableId: `${roomCode}:${game}-1`,
      handId: `${game}-next:${playerId}`,
      nonce,
      serverSeedHash,
    });
  }

  private validate(
    game: MiniGame,
    ctx: LobbyContext,
    bets: ReadonlyArray<{ amount: number }>
  ): TableResult<number> {
    const { minBet, maxBet } = this.limits(game, ctx);
    if (bets.length === 0) return reject('INVALID_INPUT', 'At least one bet is required');
    for (const b of bets) {
      if (!Number.isSafeInteger(b.amount) || b.amount < minBet || b.amount > maxBet) {
        return reject('INVALID_INPUT', `Each ${game} bet must be an integer within [${minBet}, ${maxBet}]`);
      }
    }
    return { ok: true, value: bets.reduce((s, b) => s + b.amount, 0) };
  }

  private async play<R extends { netChipDelta: number; totalWagered: number; totalReturned: number }>(
    game: MiniGame,
    playerId: string,
    ctx: LobbyContext,
    bets: ReadonlyArray<{ amount: number }>,
    run: (seed: { serverSeed: string; serverSeedHash: string; nonce: number; maxTotalStake: number }) =>
      | { ok: true; value: R }
      | { ok: false; code: number; message: string }
  ): Promise<TableResult<{ round: R; newBalance: number; roundId: string; nonce: number }>> {
    const v = this.validate(game, ctx, bets);
    if (!v.ok) return v;
    const scope = ctx.walletScope;
    return this.deps.runWallet(scope, playerId, async () => {
      const store = this.deps.store;
      const balance = (await store.getBalance(scope, playerId)) ?? 0;
      if (balance < v.value) {
        return reject('INSUFFICIENT_CHIPS', `Wallet balance ${balance} is below the ${v.value} chip stake`);
      }
      const k = this.key(game, playerId);
      return this.seedLock.run(k, async () => {
        const seed = await this.loadSeed(k);
        const nonce = seed.lastNonce + 1;
        const r = run({ serverSeed: seed.serverSeed, serverSeedHash: seed.serverSeedHash, nonce, maxTotalStake: balance });
        // A rejected round never consumed the seed: the published commitment stays valid.
        if (!r.ok) return reject(mapRejection(r.code), r.message);
        let newBalance: number;
        try {
          newBalance = await store.adjustBalance(scope, playerId, r.value.netChipDelta);
        } catch (err) {
          if (err instanceof InsufficientChipsError) {
            return reject('INSUFFICIENT_CHIPS', `Wallet balance ${err.balance} is below the ${v.value} chip stake`);
          }
          throw err;
        }
        // Seeds are single-use: retire this one and persist the next commitment.
        await store.saveFairSeed(k, { ...createFairSeedCommitment(), lastNonce: nonce });
        const roundId = `${ctx.roomCode}:${game}-${playerId}-${nonce}`;
        return { ok: true as const, value: { round: r.value, newBalance, roundId, nonce } };
      });
    });
  }

  async playBaccarat(
    playerId: string,
    ctx: LobbyContext,
    payload: BaccaratPlayPayload
  ): Promise<TableResult<BaccaratResultEvent>> {
    const r = await this.play('baccarat', playerId, ctx, payload.bets, (seed) =>
      playBaccaratRound({ bets: payload.bets, ...seed, ...(payload.clientSeed ? { clientSeed: payload.clientSeed } : {}) })
    );
    if (!r.ok) return r;
    const { round, newBalance, roundId } = r.value;
    const event: BaccaratResultEvent = {
      roundId,
      ...(payload.tableId ? { tableId: payload.tableId } : {}),
      playerCards: round.playerCards.map((c) => ({ rank: c.rank, suit: c.suit })),
      bankerCards: round.bankerCards.map((c) => ({ rank: c.rank, suit: c.suit })),
      playerTotal: round.playerTotal,
      bankerTotal: round.bankerTotal,
      winner: round.winner,
      isNatural: round.isNatural,
      playerPair: round.playerPair,
      bankerPair: round.bankerPair,
      bets: round.bets.map((b) => ({ type: b.type, amount: b.amount, payout: b.payout, outcome: b.outcome })),
      totalWagered: round.totalWagered,
      totalReturned: round.totalReturned,
      netChipDelta: round.netChipDelta,
      newBalance,
      serverSeedHash: round.fairness.serverSeedHash,
      serverSeed: round.fairness.serverSeed,
      clientSeed: round.fairness.clientSeed,
      nonce: round.fairness.nonce,
      ts: this.deps.scheduler.now(),
    };
    this.finish('baccarat', playerId, ctx, roundId, round.totalWagered, round.totalReturned, payload.tableId);
    this.deps.broadcaster.toPlayer(playerId, 'baccarat_result', event);
    await this.emitCommitment('baccarat', playerId, ctx.roomCode);
    return { ok: true, value: event, handId: roundId };
  }

  async playDice(playerId: string, ctx: LobbyContext, payload: DicePlayPayload): Promise<TableResult<DiceResultEvent>> {
    const r = await this.play('dice', playerId, ctx, payload.bets, (seed) =>
      rollNoirDice({ bets: payload.bets, ...seed, ...(payload.clientSeed ? { clientSeed: payload.clientSeed } : {}) })
    );
    if (!r.ok) return r;
    const { round, newBalance, roundId } = r.value;
    const event: DiceResultEvent = {
      roundId,
      ...(payload.tableId ? { tableId: payload.tableId } : {}),
      dice: [round.dice[0], round.dice[1]],
      sum: round.sum,
      isDoubles: round.isDoubles,
      bets: round.bets.map((b) => ({ type: b.type, amount: b.amount, payout: b.payout, won: b.won })),
      totalWagered: round.totalWagered,
      totalReturned: round.totalReturned,
      netChipDelta: round.netChipDelta,
      newBalance,
      serverSeedHash: round.fairness.serverSeedHash,
      serverSeed: round.fairness.serverSeed,
      clientSeed: round.fairness.clientSeed,
      nonce: round.fairness.nonce,
      ts: this.deps.scheduler.now(),
    };
    this.finish('dice', playerId, ctx, roundId, round.totalWagered, round.totalReturned, payload.tableId);
    this.deps.broadcaster.toPlayer(playerId, 'dice_result', event);
    await this.emitCommitment('dice', playerId, ctx.roomCode);
    return { ok: true, value: event, handId: roundId };
  }

  private finish(
    game: MiniGame,
    playerId: string,
    ctx: LobbyContext,
    handId: string,
    wagered: number,
    returned: number,
    tableId?: string
  ): void {
    const progression = this.deps.progression;
    if (!progression) return;
    if (ctx.lobbyType === 'public') progression.syncWallet(playerId, ctx.roomTier);
    progression.onMiniGameRound(
      playerId,
      { roomTier: ctx.roomTier, lobbyType: ctx.lobbyType, game, ...(tableId ? { tableId } : {}) },
      { handId, wagered, returned }
    );
  }

  /** Forget a player's commitments (they left the casino). */
  async forget(playerId: string): Promise<void> {
    await Promise.all(
      (['baccarat', 'dice'] as const).map((game) => {
        const k = this.key(game, playerId);
        return this.seedLock.run(k, () => this.deps.store.deleteFairSeed(k));
      })
    );
  }
}
