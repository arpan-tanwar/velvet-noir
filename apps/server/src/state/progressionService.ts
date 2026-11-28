import {
  BAR_DRINK_MENU,
  buildProgressionSummary,
  checkRoomAccess,
  computeHandXp,
  computeSlotXp,
  CosmeticNotOwnedError,
  DEALER_TIP_RULES,
  DEFAULT_ROOM_TIER,
  HOUSE_RELOAD_RULES,
  type EconomyRepository,
  type LedgerReason,
  type RoomAccessCheck,
  type UserEconomyRecord,
} from '@velvet-noir/db';
import type {
  BarDrinkId,
  BarDrinkServedEvent,
  CosmeticSlot,
  EquippedCosmetics,
  GameKind,
  LobbyType,
  MissionProgressView,
  ProgressionUpdatedEvent,
  RoomTierId,
} from '@velvet-noir/shared-events';
import { MissionManager, type MissionMetricUpdate } from './missionManager';
import { KeyedMutex, type Broadcaster, type Scheduler } from './runtime';
import { GLOBAL_WALLET_SCOPE, InsufficientChipsError, type StateStore } from './stateStore';
import { reject, type SettlementInfo, type TableResult } from './tables/baseTable';

export interface ProgressionView {
  bankroll: number;
  xp: number;
  xpLevel: number;
  xpToNextLevel: number;
  unlockedRooms: RoomTierId[];
  unlockedCosmetics: string[];
  equippedCosmetics: EquippedCosmetics;
  missions: MissionProgressView[];
}

export interface ProgressionServiceDeps {
  economy: EconomyRepository;
  store: StateStore;
  broadcaster: Broadcaster;
  scheduler: Scheduler;
  missions?: MissionManager;
  /** Global wallet seed for brand-new players with no economy profile yet. */
  defaultStartingChips?: number;
  logger?: Pick<Console, 'warn' | 'error'>;
}

export interface TableContext {
  roomCode: string;
  roomTier: RoomTierId;
  lobbyType: LobbyType;
  tableId: string;
  gameType: GameKind;
}

export type HouseReloadResult =
  | { ok: true; granted: number; bankroll: number; threshold: number; target: number }
  | {
      ok: false;
      code: 'NOT_FOUND' | 'NOT_ELIGIBLE';
      message: string;
      bankroll: number;
      seatedChips: number;
      threshold: number;
      target: number;
    };

interface GainInput {
  xp: number;
  reason: LedgerReason;
  /** Ledger reason used when mirroring wallet drift (e.g. BAR_DRINK for the drink cost). */
  syncReason?: LedgerReason;
  roomTier: RoomTierId;
  tableId?: string;
  handId?: string;
  metrics: MissionMetricUpdate[];
  /** Free-form reason surfaced on progression_updated. */
  label: string;
}

/**
 * Authoritative XP / level / mission / cosmetic progression. The Socket.io-facing
 * wallet (StateStore global scope) stays the source of truth for chips; every change
 * is mirrored into `EconomyRepository.bankroll` via `syncBankroll` so both stores agree.
 */
export class ProgressionService {
  public readonly missions: MissionManager;
  private readonly cache = new Map<string, UserEconomyRecord>();
  private readonly mutex = new KeyedMutex();
  private readonly pending = new Set<Promise<unknown>>();

  constructor(private readonly deps: ProgressionServiceDeps) {
    this.missions = deps.missions ?? new MissionManager();
  }

  get economy(): EconomyRepository {
    return this.deps.economy;
  }

  private get logger(): Pick<Console, 'warn' | 'error'> {
    return this.deps.logger ?? console;
  }

  private track<T>(p: Promise<T>): Promise<T> {
    this.pending.add(p);
    void p.finally(() => this.pending.delete(p)).catch(() => undefined);
    return p;
  }

  /** Resolves once every queued progression write has settled. */
  async idle(): Promise<void> {
    while (this.pending.size > 0) await Promise.allSettled([...this.pending]);
  }

  levelOf(playerId: string): number | undefined {
    return this.cache.get(playerId)?.xpLevel;
  }

  /** Synchronous view of a player's equipped cosmetics (from the profile cache). */
  equippedOf(playerId: string): EquippedCosmetics | undefined {
    const eq = this.cache.get(playerId)?.equippedCosmetics;
    return eq && Object.keys(eq).length > 0 ? { ...eq } : undefined;
  }

  /**
   * Equips (`itemId`) or unequips (`null`) a cosmetic slot. The item must already be
   * in the player's `unlockedCosmetics` (and fit the slot when it is a catalog item).
   */
  equipCosmetic(playerId: string, slot: CosmeticSlot, itemId: string | null): Promise<TableResult<EquippedCosmetics>> {
    return this.track(
      this.mutex.run(playerId, async (): Promise<TableResult<EquippedCosmetics>> => {
        const user = await this.loadUser(playerId);
        if (!user) return reject('UNAUTHENTICATED', 'Join a lobby before changing your look');
        try {
          // The repository is authoritative for ownership (validates unlockedCosmetics + slot).
          const updated = await this.deps.economy.equipCosmetic(playerId, slot, itemId);
          this.cache.set(playerId, updated);
          return { ok: true, value: { ...updated.equippedCosmetics } };
        } catch (err) {
          if (err instanceof CosmeticNotOwnedError) {
            return reject(
              'INVALID_ACTION',
              err.reason === 'WRONG_SLOT' ? err.message : `${itemId} is not in your collection yet`
            );
          }
          throw err;
        }
      })
    );
  }

  /** Courtesy XP for tipping the dealer (the chips were already debited by the caller). */
  onDealerTip(playerId: string, ctx: { roomTier: RoomTierId; tableId: string }): Promise<void> {
    return this.applyGain(playerId, {
      xp: DEALER_TIP_RULES.xp,
      reason: 'XP_AWARD',
      syncReason: 'DEALER_TIP',
      roomTier: ctx.roomTier,
      tableId: ctx.tableId,
      metrics: [],
      label: 'dealer-tip',
    });
  }

  // ---------------------------------------------------------------------------
  // Profiles
  // ---------------------------------------------------------------------------

  /**
   * Creates / refreshes the economy profile and makes sure the global wallet exists.
   * A fresh wallet is seeded from the persisted bankroll (so a Redis flush never
   * resets a PostgreSQL-backed player), otherwise the economy mirrors the wallet.
   */
  ensurePlayer(input: { playerId: string; displayName: string; avatarPreset: string }): Promise<UserEconomyRecord> {
    return this.track(
      this.mutex.run(input.playerId, async () => {
        const { economy, store } = this.deps;
        const existing = await economy.getUser(input.playerId);
        let wallet = await store.getBalance(GLOBAL_WALLET_SCOPE, input.playerId);
        if (wallet === null) {
          wallet = await store.ensureBalance(
            GLOBAL_WALLET_SCOPE,
            input.playerId,
            existing?.bankroll ?? this.deps.defaultStartingChips ?? 10_000
          );
        }
        let user = await economy.ensureUser({
          id: input.playerId,
          displayName: input.displayName,
          avatarPreset: input.avatarPreset,
          initialBankroll: wallet,
        });
        user = await this.syncTo(user, DEFAULT_ROOM_TIER, 'WALLET_SYNC');
        this.cache.set(input.playerId, user);
        return user;
      })
    );
  }

  private async loadUser(playerId: string): Promise<UserEconomyRecord | null> {
    const cached = this.cache.get(playerId);
    if (cached) return cached;
    const user = await this.deps.economy.getUser(playerId);
    if (user) this.cache.set(playerId, user);
    return user;
  }

  /** Mirrors the global wallet into the economy bankroll. */
  private async syncTo(user: UserEconomyRecord, roomTier: RoomTierId, reason: LedgerReason): Promise<UserEconomyRecord> {
    const wallet = await this.deps.store.getBalance(GLOBAL_WALLET_SCOPE, user.id);
    if (wallet === null || wallet === user.bankroll) return user;
    return this.deps.economy.syncBankroll({ userId: user.id, roomTier, bankroll: wallet, reason });
  }

  /** Fire-and-forget wallet mirror after table buy-ins, cash-outs and slot spins. */
  syncWallet(playerId: string, roomTier: RoomTierId = DEFAULT_ROOM_TIER): void {
    void this.track(
      this.mutex
        .run(playerId, async () => {
          const user = await this.loadUser(playerId);
          if (!user) return;
          this.cache.set(playerId, await this.syncTo(user, roomTier, 'WALLET_SYNC'));
        })
        .catch((err) => this.logger.warn('[VelvetNoir] bankroll sync failed', err))
    );
  }

  async view(playerId: string): Promise<ProgressionView | null> {
    await this.mutex.run(playerId, async () => undefined); // wait for queued writes
    const user = await this.loadUser(playerId);
    if (!user) return null;
    const wallet = await this.deps.store.getBalance(GLOBAL_WALLET_SCOPE, playerId);
    const summary = buildProgressionSummary(user.xp);
    return {
      bankroll: wallet ?? user.bankroll,
      xp: summary.xp,
      xpLevel: summary.xpLevel,
      xpToNextLevel: summary.xpToNextLevel,
      unlockedRooms: summary.unlockedRooms,
      unlockedCosmetics: [...user.unlockedCosmetics],
      equippedCosmetics: { ...(user.equippedCosmetics ?? {}) },
      missions: this.missions.views(user.missionProgress),
    };
  }

  async checkAccess(playerId: string, roomTier: RoomTierId): Promise<RoomAccessCheck> {
    await this.mutex.run(playerId, async () => undefined);
    const user = await this.loadUser(playerId);
    const wallet = await this.deps.store.getBalance(GLOBAL_WALLET_SCOPE, playerId);
    return checkRoomAccess(
      {
        xpLevel: user?.xpLevel ?? 1,
        bankroll: wallet ?? user?.bankroll ?? 0,
        unlockedRooms: user?.unlockedRooms ?? ['bronze-floor'],
      },
      roomTier
    );
  }

  // ---------------------------------------------------------------------------
  // Gains
  // ---------------------------------------------------------------------------

  private applyGain(playerId: string, g: GainInput): Promise<void> {
    return this.track(
      this.mutex.run(playerId, async () => {
        const { economy, store, broadcaster } = this.deps;
        let user = await this.loadUser(playerId);
        if (!user) {
          user = await economy.ensureUser({ id: playerId, displayName: playerId, avatarPreset: 'regular' });
        }
        const before = {
          xp: user.xp,
          level: user.xpLevel,
          rooms: [...user.unlockedRooms],
          cosmetics: [...user.unlockedCosmetics],
        };
        user = await this.syncTo(user, g.roomTier, g.syncReason ?? 'WALLET_SYNC');
        if (g.xp > 0) {
          user = (
            await economy.applyEconomyDelta({
              userId: playerId,
              roomTier: g.roomTier,
              reason: g.reason,
              chipDelta: 0,
              xpDelta: g.xp,
              ...(g.tableId ? { tableId: g.tableId } : {}),
              ...(g.handId ? { handId: g.handId } : {}),
            })
          ).user;
        }

        let progress = user.missionProgress;
        let metrics: MissionMetricUpdate[] = [...g.metrics, { metric: 'REACH_LEVEL', value: user.xpLevel }];
        let missionsChanged = false;
        const newlyCompletedIds: string[] = [];
        for (let guard = 0; guard < 16; guard++) {
          const r = this.missions.apply(progress, metrics, this.deps.scheduler.now());
          progress = r.progress;
          missionsChanged ||= r.changed;
          const toClaim = this.missions.unclaimed(progress);
          if (toClaim.length === 0) break;
          for (const m of toClaim) {
            newlyCompletedIds.push(m.id);
            progress = this.missions.markClaimed(progress, m.id);
            if (m.rewardChips > 0) {
              await store.ensureBalance(GLOBAL_WALLET_SCOPE, playerId, 0);
              await store.adjustBalance(GLOBAL_WALLET_SCOPE, playerId, m.rewardChips);
            }
            user = (
              await economy.applyEconomyDelta({
                userId: playerId,
                roomTier: g.roomTier,
                reason: 'MISSION_REWARD',
                chipDelta: m.rewardChips,
                xpDelta: m.rewardXp,
              })
            ).user;
            if (m.rewardUnlock) user = (await economy.grantCosmetics(playerId, [m.rewardUnlock])).user;
          }
          missionsChanged = true;
          metrics = [{ metric: 'REACH_LEVEL', value: user.xpLevel }];
        }
        if (missionsChanged) {
          await economy.saveMissionProgress(playerId, progress);
          user = { ...user, missionProgress: progress };
        }
        this.cache.set(playerId, user);

        if (missionsChanged) {
          broadcaster.toPlayer(playerId, 'mission_updated', {
            playerId,
            missions: this.missions.views(progress),
            newlyCompletedIds,
          });
        }
        const newlyUnlockedRooms = user.unlockedRooms.filter((r) => !before.rooms.includes(r));
        const newlyUnlockedCosmetics = user.unlockedCosmetics.filter((c) => !before.cosmetics.includes(c));
        if (user.xp !== before.xp || user.xpLevel !== before.level || newlyUnlockedRooms.length > 0 || newlyUnlockedCosmetics.length > 0) {
          const summary = buildProgressionSummary(user.xp);
          const wallet = await store.getBalance(GLOBAL_WALLET_SCOPE, playerId);
          const evt: ProgressionUpdatedEvent = {
            playerId,
            bankroll: wallet ?? user.bankroll,
            xp: summary.xp,
            xpLevel: summary.xpLevel,
            xpToNextLevel: summary.xpToNextLevel,
            unlockedRooms: summary.unlockedRooms,
            newlyUnlockedRooms,
            unlockedCosmetics: [...user.unlockedCosmetics],
            newlyUnlockedCosmetics,
            reason: newlyCompletedIds.length > 0 ? `${g.label}+mission:${newlyCompletedIds.join(',')}` : g.label,
          };
          broadcaster.toPlayer(playerId, 'progression_updated', evt);
        }
      })
    );
  }

  /** Direct XP grant (admin tools, promotions, tests). Runs mission/level-up logic. */
  awardXp(playerId: string, xp: number, label = 'xp-grant', roomTier: RoomTierId = DEFAULT_ROOM_TIER): Promise<void> {
    return this.applyGain(playerId, {
      xp: Math.max(0, Math.floor(xp)),
      reason: 'XP_AWARD',
      roomTier,
      metrics: [],
      label,
    });
  }

  /**
   * Hand / round settled at a table. Synchronously computes XP for each human seat
   * (returned for `pot_settlement.xpAwarded`) and persists XP, missions and hand
   * history in the background.
   */
  onHandSettled(ctx: TableContext, info: SettlementInfo): Record<string, number> {
    const xpAwarded: Record<string, number> = {};
    const winners: Array<{ seatIndex: number; playerId: string; amount: number; xpAwarded: number }> = [];
    for (const r of info.results) {
      const net = r.payout - r.contributed;
      const won = net > 0;
      const xp = r.isBot ? 0 : computeHandXp({ won, netChipsWon: net, roomTier: ctx.roomTier });
      if (!r.isBot) xpAwarded[r.playerId] = xp;
      if (r.payout > 0) winners.push({ seatIndex: r.seatIndex, playerId: r.playerId, amount: r.payout, xpAwarded: xp });
      if (r.isBot) continue;
      const metrics: MissionMetricUpdate[] = [];
      if (won) {
        metrics.push({ metric: 'HANDS_WON_TOTAL', value: 1 });
        // Private lobbies have host-chosen stacks, so they do not count toward chip missions.
        if (ctx.lobbyType === 'public') metrics.push({ metric: 'CHIPS_WON_TOTAL', value: net });
      }
      void this.applyGain(r.playerId, {
        xp,
        reason: won ? 'HAND_WIN' : 'XP_AWARD',
        roomTier: ctx.roomTier,
        tableId: ctx.tableId,
        handId: info.handId,
        metrics,
        label: won ? 'hand-won' : 'hand-played',
      }).catch((err) => this.logger.error('[VelvetNoir] hand XP award failed', err));
    }
    if (info.results.some((r) => !r.isBot)) {
      void this.track(
        this.deps.economy
          .recordHandHistory({
            handId: info.handId,
            roomCode: ctx.roomCode,
            roomTier: ctx.roomTier,
            tableId: ctx.tableId,
            gameType: ctx.gameType,
            potTotal: info.potTotal,
            ...(info.serverSeedHash ? { serverSeedHash: info.serverSeedHash } : {}),
            ...(info.serverSeed ? { serverSeed: info.serverSeed } : {}),
            winners,
          })
          .catch((err) => this.logger.warn('[VelvetNoir] hand history persist failed', err))
      );
    }
    return xpAwarded;
  }

  onSlotSpin(
    playerId: string,
    ctx: { roomTier: RoomTierId; lobbyType: LobbyType; tableId: string },
    spin: { spinId: string; betAmount: number; payout: number; usedFreeSpin: boolean }
  ): number {
    const bet = spin.usedFreeSpin ? 0 : spin.betAmount;
    const xp = computeSlotXp({ betAmount: bet, payout: spin.payout, roomTier: ctx.roomTier });
    const metrics: MissionMetricUpdate[] = [{ metric: 'SLOT_SPINS_TOTAL', value: 1 }];
    const net = spin.payout - bet;
    if (net > 0 && ctx.lobbyType === 'public') metrics.push({ metric: 'CHIPS_WON_TOTAL', value: net });
    void this.applyGain(playerId, {
      xp,
      reason: 'SLOT_SPIN',
      syncReason: 'SLOT_SPIN',
      roomTier: ctx.roomTier,
      tableId: ctx.tableId,
      handId: spin.spinId,
      metrics,
      label: 'slot-spin',
    }).catch((err) => this.logger.error('[VelvetNoir] slot XP award failed', err));
    return xp;
  }

  /**
   * House Reload (closed-loop play-money safety net). When a player's total chips
   * (global wallet + chips seated at global-wallet tables) are below
   * `HOUSE_RELOAD_RULES.threshold`, tops the wallet up so the total equals
   * `HOUSE_RELOAD_RULES.target`. Serialised per player, so concurrent requests
   * can never double-grant. Writes a HOUSE_RELOAD ledger row.
   */
  houseReload(playerId: string, opts: { seatedChips?: number } = {}): Promise<HouseReloadResult> {
    const { threshold, target } = HOUSE_RELOAD_RULES;
    const seatedChips = Math.max(0, Math.floor(opts.seatedChips ?? 0));
    return this.track(
      this.mutex.run(playerId, async (): Promise<HouseReloadResult> => {
        const { economy, store, broadcaster } = this.deps;
        let user = await this.loadUser(playerId);
        if (!user) {
          return { ok: false, code: 'NOT_FOUND', message: `No economy profile for ${playerId}`, bankroll: 0, seatedChips, threshold, target };
        }
        const wallet = await store.ensureBalance(GLOBAL_WALLET_SCOPE, playerId, user.bankroll);
        const total = wallet + seatedChips;
        if (total >= threshold) {
          return {
            ok: false,
            code: 'NOT_ELIGIBLE',
            message: `House Reload is available below ${threshold} chips (you hold ${total})`,
            bankroll: wallet,
            seatedChips,
            threshold,
            target,
          };
        }
        // Mirror any outstanding drift first so the reload lands on its own ledger row.
        user = await this.syncTo(user, DEFAULT_ROOM_TIER, 'WALLET_SYNC');
        const granted = target - total;
        const bankroll = await store.adjustBalance(GLOBAL_WALLET_SCOPE, playerId, granted);
        user = (
          await economy.applyEconomyDelta({
            userId: playerId,
            roomTier: DEFAULT_ROOM_TIER,
            reason: 'HOUSE_RELOAD',
            chipDelta: granted,
            xpDelta: 0,
          })
        ).user;
        this.cache.set(playerId, user);
        const summary = buildProgressionSummary(user.xp);
        broadcaster.toPlayer(playerId, 'progression_updated', {
          playerId,
          bankroll,
          xp: summary.xp,
          xpLevel: summary.xpLevel,
          xpToNextLevel: summary.xpToNextLevel,
          unlockedRooms: summary.unlockedRooms,
          newlyUnlockedRooms: [],
          unlockedCosmetics: [...user.unlockedCosmetics],
          newlyUnlockedCosmetics: [],
          reason: 'house-reload',
        });
        return { ok: true, granted, bankroll, threshold, target };
      })
    );
  }

  /** Velvet Bar: deducts the drink from the lobby wallet, awards XP + mission progress. */
  async orderDrink(input: {
    playerId: string;
    displayName: string;
    walletScope: string;
    roomTier: RoomTierId;
    drinkId: BarDrinkId;
  }): Promise<TableResult<BarDrinkServedEvent>> {
    const drink = BAR_DRINK_MENU[input.drinkId];
    if (!drink) return reject('INVALID_INPUT', `Unknown drink ${String(input.drinkId)}`);
    const { store } = this.deps;
    // Mirror any outstanding drift first so the drink cost lands on its own ledger row.
    await this.mutex.run(input.playerId, async () => {
      const user = await this.loadUser(input.playerId);
      if (user) this.cache.set(input.playerId, await this.syncTo(user, input.roomTier, 'WALLET_SYNC'));
    });
    let newBalance: number;
    try {
      newBalance = await store.adjustBalance(input.walletScope, input.playerId, -drink.cost);
    } catch (err) {
      if (err instanceof InsufficientChipsError) {
        return reject('INSUFFICIENT_CHIPS', `${drink.name} costs ${drink.cost} chips (balance ${err.balance})`);
      }
      throw err;
    }
    await this.applyGain(input.playerId, {
      xp: drink.xp,
      reason: 'BAR_DRINK',
      syncReason: 'BAR_DRINK',
      roomTier: input.roomTier,
      metrics: [{ metric: 'BAR_DRINKS_ORDERED', value: 1 }],
      label: 'bar-drink',
    });
    return {
      ok: true,
      value: {
        playerId: input.playerId,
        displayName: input.displayName,
        drinkId: drink.id,
        drinkName: drink.name,
        cost: drink.cost,
        newBalance,
        ts: this.deps.scheduler.now(),
      },
    };
  }
}
