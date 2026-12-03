import { stakeScaleForTier } from '@velvet-noir/db';
import {
  HILO_LIMITS,
  cashOutHiLo,
  createFairSeedCommitment,
  guessHiLo,
  settleHiLo,
  startHiLo,
  viewHiLo,
  type HiLoRound,
} from '@velvet-noir/game-engines';
import type { HiLoPlayPayload } from '@velvet-noir/shared-events';
import type { LobbyContext } from './lobbyManager';
import type { ProgressionService } from './progressionService';
import { KeyedMutex, type Broadcaster, type Scheduler } from './runtime';
import { InsufficientChipsError, type StateStore, type StoredFairSeed } from './stateStore';
import type { OpenRoundGame } from './tableManager';
import { reject, type TableResult } from './tables/baseTable';

export interface HiLoDeps {
  store: StateStore;
  broadcaster: Broadcaster;
  scheduler: Scheduler;
  runWallet: <T>(scope: string, playerId: string, fn: () => Promise<T>) => Promise<T>;
  progression?: ProgressionService;
  logger?: Pick<Console, 'warn' | 'error'>;
}

interface OpenRound {
  round: HiLoRound;
  ctx: LobbyContext;
}

/**
 * Server-authoritative Hi-Lo ladder. The stake leaves the wallet when the round starts, with
 * a seed whose hash was published beforehand; the payout returns when it ends. Open rounds
 * live in process (like table hands) and are settled for the player on leave and shutdown.
 */
export class HiLoService implements OpenRoundGame {
  private readonly rounds = new Map<string, OpenRound>();
  private readonly lock = new KeyedMutex();

  constructor(private readonly deps: HiLoDeps) {}

  private seedKey(playerId: string): string {
    return `hilo|${playerId}`;
  }

  private async loadSeed(playerId: string): Promise<StoredFairSeed> {
    const existing = await this.deps.store.getFairSeed(this.seedKey(playerId));
    if (existing) return existing;
    const fresh: StoredFairSeed = { ...createFairSeedCommitment(), lastNonce: 0 };
    await this.deps.store.saveFairSeed(this.seedKey(playerId), fresh);
    return fresh;
  }

  globalStake(playerId: string): number {
    const open = this.rounds.get(playerId);
    return open && open.ctx.walletScope === 'global' ? open.round.stake : 0;
  }

  /** Publishes the next commitment and, after a reconnect, the round still open. */
  async announce(playerId: string, roomCode: string): Promise<void> {
    await this.lock.run(playerId, async () => {
      await this.emitCommitment(playerId, roomCode);
      const open = this.rounds.get(playerId);
      if (!open) return;
      await this.emitState(playerId, open);
    });
  }

  private async emitCommitment(playerId: string, roomCode: string): Promise<void> {
    const seed = await this.loadSeed(playerId);
    this.deps.broadcaster.toPlayer(playerId, 'seed_commitment', {
      tableId: `${roomCode}:hilo-1`,
      handId: `hilo-next:${playerId}`,
      nonce: seed.lastNonce + 1,
      serverSeedHash: seed.serverSeedHash,
    });
  }

  private async emitState(playerId: string, open: OpenRound): Promise<void> {
    const newBalance = (await this.deps.store.getBalance(open.ctx.walletScope, playerId)) ?? 0;
    this.deps.broadcaster.toPlayer(playerId, 'hilo_state', { ...viewHiLo(open.round), newBalance });
  }

  play(playerId: string, ctx: LobbyContext, payload: HiLoPlayPayload): Promise<TableResult> {
    return this.lock.run(playerId, async (): Promise<TableResult> => {
      if (payload.action === 'start') return this.start(playerId, ctx, payload);
      const open = this.rounds.get(playerId);
      if (!open) return reject('INVALID_STATE', 'No Hi-Lo round is open');
      if (payload.action === 'cashout') {
        if (open.round.climbed.length === 0) return reject('INVALID_STATE', 'Climb a rung before cashing out');
        open.round = cashOutHiLo(open.round);
      } else {
        open.round = guessHiLo(open.round, payload.action);
      }
      if (open.round.status !== 'playing') await this.finish(playerId, open);
      else await this.emitState(playerId, open);
      return { ok: true, value: undefined };
    });
  }

  private async start(playerId: string, ctx: LobbyContext, payload: HiLoPlayPayload): Promise<TableResult> {
    if (this.rounds.has(playerId)) return reject('INVALID_STATE', 'Finish the open round first');
    const k = ctx.lobbyType === 'private' ? 1 : stakeScaleForTier(ctx.roomTier);
    const stake = payload.stake ?? 0;
    if (!Number.isSafeInteger(stake) || stake < HILO_LIMITS.minBet * k || stake > HILO_LIMITS.maxBet * k) {
      return reject('INVALID_INPUT', `Stake must be ${HILO_LIMITS.minBet * k}-${HILO_LIMITS.maxBet * k}`);
    }
    const seed = await this.loadSeed(playerId);
    const nonce = seed.lastNonce + 1;
    const round = startHiLo({
      stake,
      serverSeed: seed.serverSeed,
      serverSeedHash: seed.serverSeedHash,
      clientSeed: payload.clientSeed ?? 'hilo',
      nonce,
    });
    try {
      await this.deps.runWallet(ctx.walletScope, playerId, () =>
        this.deps.store.adjustBalance(ctx.walletScope, playerId, -stake)
      );
    } catch (err) {
      if (err instanceof InsufficientChipsError) return reject('INSUFFICIENT_CHIPS', 'Not enough chips for that stake');
      throw err;
    }
    // Single use: retire the seed now and seal the next round's.
    await this.deps.store.saveFairSeed(this.seedKey(playerId), { ...createFairSeedCommitment(), lastNonce: nonce });
    const open = { round, ctx };
    this.rounds.set(playerId, open);
    await this.emitState(playerId, open);
    await this.emitCommitment(playerId, ctx.roomCode);
    return { ok: true, value: undefined };
  }

  /** Pays a finished round exactly once. */
  private async finish(playerId: string, open: OpenRound): Promise<void> {
    const { round, ctx } = open;
    this.rounds.delete(playerId);
    if (round.pot > 0) {
      await this.deps.runWallet(ctx.walletScope, playerId, () =>
        this.deps.store.adjustBalance(ctx.walletScope, playerId, round.pot)
      );
    }
    await this.emitState(playerId, open);
    const progression = this.deps.progression;
    if (!progression) return;
    if (ctx.lobbyType === 'public') progression.syncWallet(playerId, ctx.roomTier);
    progression.onMiniGameRound(
      playerId,
      { roomTier: ctx.roomTier, lobbyType: ctx.lobbyType, game: 'hilo' },
      { handId: `${ctx.roomCode}:hilo-${playerId}-${round.nonce}`, wagered: round.stake, returned: round.pot }
    );
  }

  settle(playerId: string): Promise<void> {
    return this.lock.run(playerId, async () => {
      const open = this.rounds.get(playerId);
      if (!open) return;
      open.round = settleHiLo(open.round);
      await this.finish(playerId, open);
    });
  }

  async settleAll(): Promise<void> {
    for (const playerId of [...this.rounds.keys()]) {
      await this.settle(playerId).catch((err) => this.deps.logger?.error('[VelvetNoir] Hi-Lo refund failed', err));
    }
  }

  /** Account deletion. */
  async forget(playerId: string): Promise<void> {
    await this.lock.run(playerId, () => this.deps.store.deleteFairSeed(this.seedKey(playerId)));
  }
}
