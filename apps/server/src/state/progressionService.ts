import {
  BAR_DRINK_MENU,
  buildProgressionSummary,
  checkCosmeticPurchase,
  checkRoomAccess,
  computeBarDrinkXp,
  computeDealerTipXp,
  computeHandXp,
  computeSlotXp,
  CosmeticNotOwnedError,
  DEFAULT_ROOM_TIER,
  HOUSE_RELOAD_RULES,
  InsufficientCashError,
  maxVipTier,
  STORE_BUNDLE_BY_ID,
  VIP_TIER_BY_ID,
  VIP_TIERS,
  velvetCashForLevels,
  velvetCashForWheel,
  velvetCashForWin,
  VELVET_CASH_RULES,
  vipTierForXp,
  type EconomyRepository,
  type LedgerReason,
  type RoomAccessCheck,
  type StoreBundleId,
  type UserEconomyRecord,
} from '@velvet-noir/db';
import { DAILY_FREE_SPINS_COUNT, generateServerSeed, spinLuckyWheel } from '@velvet-noir/game-engines';
import { formatVelvetCash } from '@velvet-noir/shared-events';
import type {
  BarDrinkId,
  BarDrinkServedEvent,
  CosmeticPurchasedEvent,
  CosmeticSlot,
  DailyWheelResultEvent,
  MissionClaimedEvent,
  VipStatusEvent,
  VipTierId,
  EquippedCosmetics,
  GameKind,
  LobbyType,
  MissionProgressView,
  ProgressionUpdatedEvent,
  RoomTierId,
} from '@velvet-noir/shared-events';
import { MissionManager, utcDayKeyOf, type MissionMetricUpdate } from './missionManager';
import { mapRejection } from './protocolMapping';
import { KeyedMutex, type Broadcaster, type Scheduler } from './runtime';
import {
  GLOBAL_WALLET_SCOPE,
  InsufficientChipsError,
  type PlayerProfile,
  type StateStore,
  type WalletOp,
} from './stateStore';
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
  /** Linked account handle (null until the player secures their account). */
  accountHandle: string | null;
  /** Earned Velvet Cash (N$) — virtual, never real money. */
  cashBalance: number;
}

/** Result of unlocking a Cashier Collector Pack with Velvet Cash. */
export interface StoreBundleGrant {
  bundleId: StoreBundleId;
  chipsGranted: number;
  vipPassTier: VipTierId;
  newlyUnlockedCosmetics: string[];
  newBalance: number;
  /** Velvet Cash charged by this call (0 on an idempotent replay). */
  cashSpent: number;
  /** Velvet Cash balance afterwards. */
  cashBalance: number;
  duplicate?: boolean;
}

export interface StoreBundlePurchaseMeta {
  /** `store:<playerId>:<requestId>`: the idempotency key of this unlock. */
  externalKey: string;
}

/** Wallet op key of one Collector Pack's chip credit (see StateStore.applyWalletOps). */
export const storeGrantOpKey = (externalKey: string) => `store-grant:${externalKey}`;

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

/** Serialises global-wallet + profile work for a player (bound to the TableManager wallet mutex). */
export type WalletLock = <T>(playerId: string, fn: () => Promise<T>) => Promise<T>;

/** Chip price of a VIP club pass (bought one tier at a time; XP tiers are always free). */
export const VIP_PASS_PRICES: Readonly<Record<VipTierId, number>> = {
  bronze: 0,
  silver: 10_000,
  gold: 50_000,
  velvet: 150_000,
  obsidian: 500_000,
  'noir-elite': 1_500_000,
};

/** Daily wheel streak keeps going if the next spin lands within this long of the previous one. */
export const DAILY_STREAK_WINDOW_MS = 48 * 60 * 60 * 1000;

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
  /** Apply an active wheel XP boost to `xp` (default true). */
  boostable?: boolean;
  /** Velvet Cash earned by the event itself (a winning hand / round / spin). */
  cash?: number;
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
  private walletLock: WalletLock | null = null;

  constructor(private readonly deps: ProgressionServiceDeps) {
    this.missions = deps.missions ?? new MissionManager();
  }

  /** Shares the TableManager's per-player global-wallet mutex (wheel, shop, VIP, claims). */
  bindWalletLock(lock: WalletLock): void {
    this.walletLock = lock;
  }

  private withWallet<T>(playerId: string, fn: () => Promise<T>): Promise<T> {
    return this.walletLock ? this.walletLock(playerId, fn) : fn();
  }

  private now(): number {
    return this.deps.scheduler.now();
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

  /** Erases the player's durable account; queued behind any write still in flight for them. */
  deleteAccount(playerId: string) {
    return this.mutex.run(playerId, async () => {
      const result = await this.deps.economy.deleteAccount(playerId);
      this.cache.delete(playerId);
      this.storeReconcilePending.delete(playerId);
      return result;
    });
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

  /**
   * Courtesy XP for tipping the dealer (the chips were already debited by the caller).
   * Scales with the tip (`computeDealerTipXp`: 1 XP / 25 chips, capped) so 1-chip tips
   * can no longer farm XP. Private lobbies earn nothing.
   */
  onDealerTip(
    playerId: string,
    ctx: { roomTier: RoomTierId; tableId: string; amount: number; lobbyType?: LobbyType }
  ): Promise<void> {
    if (ctx.lobbyType === 'private') return Promise.resolve();
    return this.applyGain(playerId, {
      xp: computeDealerTipXp(ctx.amount),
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
    // Lock order matches the store paths: global-wallet lock, then the progression mutex.
    return this.track(
      this.withWallet(input.playerId, () => this.mutex.run(input.playerId, async () => {
        const { economy, store } = this.deps;
        const existing = await economy.getUser(input.playerId);
        const seed = existing?.bankroll ?? this.deps.defaultStartingChips ?? 10_000;
        // Creates the wallet from the durable bankroll when missing, and replays any store
        // grant / clawback whose wallet op a crash interrupted, before mirroring wallet -> DB.
        const wallet = existing
          ? await this.reconcileStoreWallet(input.playerId, seed).then((b) => {
              this.storeReconcilePending.delete(input.playerId);
              return b;
            })
          : ((await store.getBalance(GLOBAL_WALLET_SCOPE, input.playerId)) ??
            (await store.ensureBalance(GLOBAL_WALLET_SCOPE, input.playerId, seed)));
        let user = await economy.ensureUser({
          id: input.playerId,
          displayName: input.displayName,
          avatarPreset: input.avatarPreset,
          initialBankroll: wallet,
        });
        user = await this.syncTo(user, DEFAULT_ROOM_TIER, 'WALLET_SYNC');
        this.cache.set(input.playerId, user);
        return user;
      }))
    );
  }

  private async loadUser(playerId: string): Promise<UserEconomyRecord | null> {
    const cached = this.cache.get(playerId);
    if (cached) return cached;
    const user = await this.deps.economy.getUser(playerId);
    if (user) this.cache.set(playerId, user);
    return user;
  }

  /**
   * Players whose store wallet op failed after the ledger committed. Until their wallet is
   * reconciled from the ledger, a wallet -> database mirror would overwrite the granted /
   * reverted amount, so `syncTo` reconciles first (or skips the mirror).
   */
  private readonly storeReconcilePending = new Set<string>();

  /** Runs a store wallet step; on failure marks the player for reconciliation and rethrows. */
  private async storeWalletStep<T>(playerId: string, fn: () => Promise<T>): Promise<T> {
    try {
      const out = await fn();
      return out;
    } catch (err) {
      this.storeReconcilePending.add(playerId);
      throw err;
    }
  }

  /** Mirrors the global wallet into the economy bankroll. */
  private async syncTo(user: UserEconomyRecord, roomTier: RoomTierId, reason: LedgerReason): Promise<UserEconomyRecord> {
    if (this.storeReconcilePending.has(user.id)) {
      try {
        await this.reconcileStoreWallet(user.id, user.bankroll);
        this.storeReconcilePending.delete(user.id);
      } catch (err) {
        this.logger.warn('[VelvetNoir] store wallet reconcile failed; bankroll mirror deferred', err);
        return user;
      }
    }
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
      missions: this.missions.views(user.missionProgress, this.now()),
      accountHandle: user.accountHandle ?? null,
      cashBalance: user.cashBalance,
    };
  }

  // ---------------------------------------------------------------------------
  // Persisted account state (VIP pass, daily wheel, streak, XP boost, handle)
  // ---------------------------------------------------------------------------

  /**
   * Merges the durable account snapshot (PostgreSQL via EconomyRepository) into a
   * StateStore profile, so a restart / redeploy / Redis flush never wipes a bought VIP
   * pass, the daily-wheel cooldown + streak or an active XP boost. The most generous
   * / most recent value wins on each field.
   */
  async mergePersistedAccountState(profile: PlayerProfile): Promise<PlayerProfile> {
    let snap;
    try {
      snap = await this.deps.economy.getSnapshot(profile.playerId);
    } catch (err) {
      this.logger.warn('[VelvetNoir] account snapshot load failed', err);
      return profile;
    }
    if (!snap) return profile;
    const out: PlayerProfile = { ...profile };
    const pass = maxVipTier(profile.vipPassTier, snap.vipPassTier);
    if (pass !== 'bronze' || profile.vipPassTier) out.vipPassTier = pass;
    const dbSpin = snap.lastWheelSpinAt ?? undefined;
    if (dbSpin !== undefined && (profile.lastWheelSpinAt === undefined || dbSpin > profile.lastWheelSpinAt)) {
      out.lastWheelSpinAt = dbSpin;
      out.dailyStreak = snap.dailyStreak ?? profile.dailyStreak ?? 0;
    } else if (profile.dailyStreak === undefined && snap.dailyStreak) {
      out.dailyStreak = snap.dailyStreak;
    }
    const dbBoostUntil = snap.xpBoostUntil ?? undefined;
    const dbMult = snap.xpBoostMultiplier ?? 1;
    if (dbBoostUntil !== undefined && dbMult > 1 && (!profile.xpBoost || dbBoostUntil > profile.xpBoost.expiresAt)) {
      out.xpBoost = { multiplier: dbMult, expiresAt: dbBoostUntil };
    }
    return out;
  }

  /** Writes VIP / wheel / boost state through to the economy repository (durable). */
  private async persistVipAndWheel(
    playerId: string,
    patch: Parameters<EconomyRepository['saveVipAndWheelState']>[1]
  ): Promise<void> {
    try {
      await this.deps.economy.saveVipAndWheelState(playerId, patch);
      const cached = this.cache.get(playerId);
      if (cached) this.cache.set(playerId, { ...cached, ...patch });
    } catch (err) {
      this.logger.error('[VelvetNoir] VIP / wheel state persist failed', err);
    }
  }

  /** Linked account handle (cached profile). */
  accountHandleOf(playerId: string): string | null {
    return this.cache.get(playerId)?.accountHandle ?? null;
  }

  /** Refreshes the cached profile after `/api/account/link`. */
  onAccountLinked(playerId: string, handle: string): void {
    const cached = this.cache.get(playerId);
    if (cached) this.cache.set(playerId, { ...cached, accountHandle: handle });
  }

  /**
   * Unlocks a Cashier Collector Pack with earned Velvet Cash: atomically checks and debits
   * `bundle.priceCash`, then grants the VIP pass (never downgrades — `maxVipTier`), the
   * play-money bonus chips (STORE_BUNDLE ledger row) and the bundle cosmetics. Keyed by
   * `purchaseMeta.externalKey` (`store:<playerId>:<requestId>`): the Velvet Cash debit, the
   * ledger row and the hot-wallet chip credit are each applied exactly once, so a retry or a
   * double-click can never double-charge or double-grant. No real money is involved.
   */
  grantStoreBundle(
    playerId: string,
    bundleId: StoreBundleId,
    purchaseMeta: StoreBundlePurchaseMeta
  ): Promise<TableResult<StoreBundleGrant>> {
    return this.track(
      this.withWallet(playerId, async (): Promise<TableResult<StoreBundleGrant>> => {
        const bundle = STORE_BUNDLE_BY_ID[bundleId];
        if (!bundle) return reject('INVALID_INPUT', `Unknown bundle ${String(bundleId)}`);
        const { store, economy, broadcaster } = this.deps;
        return this.mutex.run(playerId, async (): Promise<TableResult<StoreBundleGrant>> => {
          let user = await this.loadUser(playerId);
          if (!user) return reject('UNAUTHENTICATED', `No economy profile for ${playerId}`);
          const profile = await store.getPlayer(playerId);
          const previousPass = maxVipTier(profile?.vipPassTier, user.vipPassTier);
          const externalKey = purchaseMeta.externalKey;

          if (!(await economy.getStorePurchase(externalKey))) {
            // Bring the durable bankroll level with the hot wallet before the ledger grant.
            await store.ensureBalance(GLOBAL_WALLET_SCOPE, playerId, user.bankroll);
            user = await this.syncTo(user, DEFAULT_ROOM_TIER, 'WALLET_SYNC');
          }

          // 1) Durable + atomic: balance check, Velvet Cash debit, purchase row, chips, VIP
          //    and cosmetics in ONE repository transaction (row-locked on PostgreSQL).
          let txRes;
          try {
            txRes = await economy.recordAndGrantStoreBundle({
              externalKey,
              playerId,
              bundleId,
              priceCash: bundle.priceCash,
              chipsGranted: bundle.bonusChips,
              vipTierGrant: bundle.vipTierGrant,
              cosmeticIds: bundle.cosmeticIds,
            });
          } catch (err) {
            if (err instanceof InsufficientCashError) {
              return reject(
                'INSUFFICIENT_CASH',
                `${bundle.name} costs ${formatVelvetCash(bundle.priceCash)} Velvet Cash — you have ${formatVelvetCash(err.cashBalance)}. Win hands, level up, claim missions and spin the daily wheel to earn more.`
              );
            }
            throw err;
          }
          const duplicate = txRes.duplicate;
          user = txRes.user;
          const vipPassTier = maxVipTier(previousPass, txRes.vipPassTier);
          const newlyUnlockedCosmetics = txRes.newlyUnlockedCosmetics;

          // 2) Hot wallet: the chip credit as ONE atomic keyed op, applied identically on the
          //    first delivery and on every retry (a crash in between is healed on join).
          const ops = this.storePurchaseOps({ externalKey, chipsGranted: txRes.chipsGranted });
          const seedBankroll = user.bankroll;
          const applied = await this.storeWalletStep(playerId, () =>
            store.applyWalletOps(GLOBAL_WALLET_SCOPE, playerId, ops, { initIfMissing: seedBankroll })
          );
          const newBalance = applied.balance;
          if (profile && profile.vipPassTier !== vipPassTier) {
            await store.savePlayer({ ...profile, vipPassTier });
          }

          this.cache.set(playerId, user);
          const ts = this.now();
          if (!duplicate) {
            broadcaster.toPlayer(playerId, 'progression_updated', {
              ...this.progressionEvent(user, newBalance, `store-bundle:${bundleId}`),
              newlyUnlockedCosmetics,
            });
            if (vipPassTier !== previousPass) {
              const current = ProgressionService.higherTier(vipTierForXp(user.xp), vipPassTier);
              broadcaster.toPlayer(playerId, 'vip_status', {
                playerId,
                vipTier: current,
                previousTier: ProgressionService.higherTier(vipTierForXp(user.xp), previousPass),
                ts,
              });
            }
          }
          return {
            ok: true,
            value: {
              bundleId,
              chipsGranted: txRes.chipsGranted,
              vipPassTier,
              newlyUnlockedCosmetics,
              newBalance,
              cashSpent: txRes.cashSpent,
              cashBalance: txRes.cashBalance,
              ...(duplicate ? { duplicate: true } : {}),
            },
          };
        });
      })
    );
  }

  /**
   * Seated-chip provider hook (bound by the TableManager). Collector Packs are paid with
   * virtual Velvet Cash and are final, so no clawback ever needs the chips on a felt.
   */
  bindSeatedChips(_fn: (playerId: string) => number): void {
    // Intentionally unused: nothing in progression claws chips back from a table.
  }

  /** The hot-wallet op a pack unlock implies: one keyed chip credit (exactly once). */
  private storePurchaseOps(p: { externalKey: string; chipsGranted: number }): WalletOp[] {
    return [{ key: storeGrantOpKey(p.externalKey), kind: 'credit', target: p.chipsGranted }];
  }

  /**
   * Replays every Collector Pack's chip credit into the hot wallet (idempotent). Runs on
   * join, so a crash between the repository commit and its wallet op is healed before any
   * wallet -> database sync could overwrite the granted amount.
   */
  private async reconcileStoreWallet(playerId: string, initIfMissing: number): Promise<number> {
    const { store, economy } = this.deps;
    const purchases = await economy.listStorePurchases(playerId);
    const ops = purchases.flatMap((p) => this.storePurchaseOps(p));
    const { balance } = await store.applyWalletOps(GLOBAL_WALLET_SCOPE, playerId, ops, { initIfMissing });
    return balance;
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
          cash: user.cashBalance,
          rooms: [...user.unlockedRooms],
          cosmetics: [...user.unlockedCosmetics],
        };
        user = await this.syncTo(user, g.roomTier, g.syncReason ?? 'WALLET_SYNC');
        let xpGain = g.xp;
        if (xpGain > 0 && g.boostable !== false) {
          const boost = (await store.getPlayer(playerId))?.xpBoost;
          if (boost && boost.expiresAt > this.now() && boost.multiplier > 1) xpGain = Math.floor(xpGain * boost.multiplier);
        }
        if (xpGain > 0) {
          user = (
            await economy.applyEconomyDelta({
              userId: playerId,
              roomTier: g.roomTier,
              reason: g.reason,
              chipDelta: 0,
              xpDelta: xpGain,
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
                cashDelta: VELVET_CASH_RULES.missionClaim,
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
        // Velvet Cash: the win itself, then N$15 for every level this gain climbed.
        const winCash = Math.max(0, Math.floor(g.cash ?? 0));
        if (winCash > 0) {
          user = {
            ...(await economy.adjustCash({
              userId: playerId,
              cashDelta: winCash,
              reason: 'HAND_WIN',
              roomTier: g.roomTier,
              ...(g.tableId ? { tableId: g.tableId } : {}),
              ...(g.handId ? { handId: g.handId } : {}),
            })),
            missionProgress: progress,
          };
        }
        const levelCash = velvetCashForLevels(before.level, user.xpLevel);
        if (levelCash > 0) {
          user = {
            ...(await economy.adjustCash({ userId: playerId, cashDelta: levelCash, reason: 'LEVEL_REWARD', roomTier: g.roomTier })),
            missionProgress: progress,
          };
        }
        this.cache.set(playerId, user);

        if (missionsChanged) {
          broadcaster.toPlayer(playerId, 'mission_updated', {
            playerId,
            missions: this.missions.views(progress, this.now()),
            newlyCompletedIds,
          });
        }
        const newlyUnlockedRooms = user.unlockedRooms.filter((r) => !before.rooms.includes(r));
        const newlyUnlockedCosmetics = user.unlockedCosmetics.filter((c) => !before.cosmetics.includes(c));
        if (
          user.xp !== before.xp ||
          user.xpLevel !== before.level ||
          user.cashBalance !== before.cash ||
          newlyUnlockedRooms.length > 0 ||
          newlyUnlockedCosmetics.length > 0
        ) {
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
            cashBalance: user.cashBalance,
            ...(user.cashBalance > before.cash ? { cashEarned: user.cashBalance - before.cash } : {}),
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
   * Velvet Cash grant outside gameplay (promotions, admin tools, tests). Never real money:
   * Velvet Cash can only be earned in-game and spent in the Cashier.
   */
  grantCash(playerId: string, amount: number, label = 'cash-grant'): Promise<UserEconomyRecord | null> {
    const cash = Math.floor(amount);
    if (!Number.isSafeInteger(cash) || cash <= 0) return Promise.resolve(null);
    return this.track(
      this.mutex.run(playerId, async () => {
        if (!(await this.loadUser(playerId))) return null;
        const user = await this.deps.economy.adjustCash({ userId: playerId, cashDelta: cash, reason: 'CASH_GRANT' });
        this.cache.set(playerId, user);
        const wallet = await this.deps.store.getBalance(GLOBAL_WALLET_SCOPE, playerId);
        this.deps.broadcaster.toPlayer(playerId, 'progression_updated', {
          ...this.progressionEvent(user, wallet ?? user.bankroll, label),
          cashEarned: cash,
        });
        return user;
      })
    );
  }

  /**
   * Hand / round settled at a table. Synchronously computes XP for each human seat
   * (returned for `pot_settlement.xpAwarded`) and persists XP, missions and hand
   * history in the background.
   */
  onHandSettled(ctx: TableContext, info: SettlementInfo): Record<string, number> {
    const xpAwarded: Record<string, number> = {};
    const winners: Array<{ seatIndex: number; playerId: string; amount: number; xpAwarded: number }> = [];
    // Private lobbies run on host-chosen stacks: no XP and no mission progress at all.
    const isPrivate = ctx.lobbyType === 'private';
    for (const r of info.results) {
      const net = r.payout - r.contributed;
      const won = net > 0;
      const xp = r.isBot || isPrivate ? 0 : computeHandXp({ won, netChipsWon: net, roomTier: ctx.roomTier });
      if (!r.isBot) xpAwarded[r.playerId] = xp;
      if (r.payout > 0) winners.push({ seatIndex: r.seatIndex, playerId: r.playerId, amount: r.payout, xpAwarded: xp });
      if (r.isBot || isPrivate) continue;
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
        cash: velvetCashForWin(net),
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
    spin: { spinId: string; betAmount: number; payout: number; usedFreeSpin: boolean; isJackpot?: boolean }
  ): number {
    if (ctx.lobbyType === 'private') return 0;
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
      cash: velvetCashForWin(net, { jackpot: spin.isJackpot === true }),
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
          cashBalance: user.cashBalance,
          reason: 'house-reload',
        });
        return { ok: true, granted, bankroll, threshold, target };
      })
    );
  }

  /**
   * Velvet Bar: deducts `servings` drinks (VIP bar discount applied) from the lobby
   * wallet in one debit, awards the drink XP + one BAR_DRINKS_ORDERED step (never per
   * recipient, so rounds cannot farm missions). Private lobbies earn no XP / missions.
   */
  async orderDrink(input: {
    playerId: string;
    displayName: string;
    walletScope: string;
    roomTier: RoomTierId;
    drinkId: BarDrinkId;
    lobbyType?: LobbyType;
    servings?: number;
  }): Promise<TableResult<BarDrinkServedEvent>> {
    const drink = Object.prototype.hasOwnProperty.call(BAR_DRINK_MENU, input.drinkId) ? BAR_DRINK_MENU[input.drinkId] : undefined;
    if (!drink) return reject('INVALID_INPUT', `Unknown drink ${String(input.drinkId)}`);
    const servings = Math.max(1, Math.floor(input.servings ?? 1));
    const { store } = this.deps;
    // Mirror any outstanding drift first so the drink cost lands on its own ledger row.
    await this.mutex.run(input.playerId, async () => {
      const user = await this.loadUser(input.playerId);
      if (user) this.cache.set(input.playerId, await this.syncTo(user, input.roomTier, 'WALLET_SYNC'));
    });
    const vip = await this.vipTierOf(input.playerId);
    const unitCost = Math.max(1, Math.round((drink.cost * (100 - VIP_TIER_BY_ID[vip].barDiscountPct)) / 100));
    const cost = unitCost * servings;
    let newBalance: number;
    try {
      newBalance = await store.adjustBalance(input.walletScope, input.playerId, -cost);
    } catch (err) {
      if (err instanceof InsufficientChipsError) {
        return reject(
          'INSUFFICIENT_CHIPS',
          servings > 1
            ? `A round of ${servings} ${drink.name} costs ${cost} chips (balance ${err.balance})`
            : `${drink.name} costs ${cost} chips (balance ${err.balance})`
        );
      }
      throw err;
    }
    if (input.lobbyType !== 'private') {
      await this.applyGain(input.playerId, {
        // Price-scaled (1 XP / 25 chips, capped): cheap drinks can no longer buy VIP XP.
        xp: computeBarDrinkXp(drink.cost),
        reason: 'BAR_DRINK',
        syncReason: 'BAR_DRINK',
        roomTier: input.roomTier,
        metrics: [{ metric: 'BAR_DRINKS_ORDERED', value: 1 }],
        label: servings > 1 ? 'bar-round' : 'bar-drink',
      });
    }
    return {
      ok: true,
      value: {
        playerId: input.playerId,
        displayName: input.displayName,
        drinkId: drink.id,
        drinkName: drink.name,
        cost,
        newBalance,
        ts: this.now(),
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Live stage, mini-games
  // ---------------------------------------------------------------------------

  /** Fan XP for tipping the Jazz Stage act (scaled like dealer tips). Returns the XP awarded. */
  async onStageTip(playerId: string, ctx: { roomTier: RoomTierId; lobbyType: LobbyType; amount: number }): Promise<number> {
    if (ctx.lobbyType === 'private') return 0;
    const xp = computeDealerTipXp(ctx.amount);
    await this.applyGain(playerId, {
      xp,
      reason: 'XP_AWARD',
      syncReason: 'DEALER_TIP',
      roomTier: ctx.roomTier,
      metrics: [],
      label: 'stage-tip',
    });
    return xp;
  }

  /** Baccarat / Noir Dice round settled (wallet already updated). Returns the XP awarded. */
  onMiniGameRound(
    playerId: string,
    ctx: { roomTier: RoomTierId; lobbyType: LobbyType; game: 'baccarat' | 'dice' | 'hilo'; tableId?: string },
    round: { handId: string; wagered: number; returned: number }
  ): number {
    if (ctx.lobbyType === 'private') return 0;
    const net = round.returned - round.wagered;
    const won = net > 0;
    const xp = computeHandXp({ won, netChipsWon: net, roomTier: ctx.roomTier });
    const metrics: MissionMetricUpdate[] = won
      ? [
          { metric: 'HANDS_WON_TOTAL', value: 1 },
          { metric: 'CHIPS_WON_TOTAL', value: net },
        ]
      : [];
    void this.applyGain(playerId, {
      xp,
      reason: won ? 'HAND_WIN' : 'XP_AWARD',
      roomTier: ctx.roomTier,
      ...(ctx.tableId ? { tableId: ctx.tableId } : {}),
      handId: round.handId,
      metrics,
      label: `${ctx.game}-${won ? 'won' : 'played'}`,
      cash: velvetCashForWin(net),
    }).catch((err) => this.logger.error(`[VelvetNoir] ${ctx.game} XP award failed`, err));
    return xp;
  }

  // ---------------------------------------------------------------------------
  // VIP, daily wheel, shop, mission claims
  // ---------------------------------------------------------------------------

  private static higherTier(a: VipTierId, b: VipTierId | undefined): VipTierId {
    if (!b) return a;
    return VIP_TIER_BY_ID[b].sortOrder > VIP_TIER_BY_ID[a].sortOrder ? b : a;
  }

  /** Effective VIP tier: the higher of the lifetime-XP tier and any club pass bought. */
  async vipTierOf(playerId: string): Promise<VipTierId> {
    const user = await this.loadUser(playerId);
    const profile = await this.deps.store.getPlayer(playerId);
    return ProgressionService.higherTier(vipTierForXp(user?.xp ?? 0), maxVipTier(profile?.vipPassTier, user?.vipPassTier));
  }

  private progressionEvent(user: UserEconomyRecord, bankroll: number, reason: string): ProgressionUpdatedEvent {
    const summary = buildProgressionSummary(user.xp);
    return {
      playerId: user.id,
      bankroll,
      xp: summary.xp,
      xpLevel: summary.xpLevel,
      xpToNextLevel: summary.xpToNextLevel,
      unlockedRooms: summary.unlockedRooms,
      newlyUnlockedRooms: [],
      unlockedCosmetics: [...user.unlockedCosmetics],
      newlyUnlockedCosmetics: [],
      cashBalance: user.cashBalance,
      reason,
    };
  }

  /** Mirrors the global wallet into the economy under the progression mutex. */
  private async mirrorWallet(playerId: string, reason: LedgerReason): Promise<UserEconomyRecord | null> {
    return this.mutex.run(playerId, async () => {
      const user = await this.loadUser(playerId);
      if (!user) return null;
      const synced = await this.syncTo(user, DEFAULT_ROOM_TIER, reason);
      this.cache.set(playerId, synced);
      return synced;
    });
  }

  /** Ensures and publishes a pre-committed server seed hash for the player's next Daily Lucky Wheel spin. */
  announceWheelCommitment(playerId: string): Promise<void> {
    return this.track(
      this.withWallet(playerId, () =>
        this.mutex.run(playerId, async () => {
          const { store, broadcaster } = this.deps;
          const profile = await store.getPlayer(playerId);
          if (!profile) return;
          let commit = profile.nextWheelSeed;
          const expectedNonce = (profile.wheelNonce ?? 0) + 1;
          if (!commit || commit.nonce !== expectedNonce) {
            const seed = generateServerSeed();
            commit = { serverSeed: seed.serverSeedHex, serverSeedHash: seed.serverSeedHash, nonce: expectedNonce };
            await store.savePlayer({ ...profile, nextWheelSeed: commit });
          }
          broadcaster.toPlayer(playerId, 'seed_commitment', {
            tableId: 'wheel-1',
            handId: `wheel-next:${playerId}`,
            nonce: commit.nonce,
            serverSeedHash: commit.serverSeedHash,
          });
        })
      )
    );
  }

  /**
   * Daily Lucky Wheel: one provably-fair spin per 24h using the pre-committed seed.
   * Grants chips (VIP bonus applied), slot free spins or a timed XP boost, and tracks streaks.
   */
  spinDailyWheel(playerId: string, clientSeed?: string): Promise<TableResult<DailyWheelResultEvent>> {
    return this.track(
      this.withWallet(playerId, async (): Promise<TableResult<DailyWheelResultEvent>> => {
        const { store, broadcaster } = this.deps;
        const user = await this.loadUser(playerId);
        const profile = await store.getPlayer(playerId);
        if (!user || !profile) return reject('UNAUTHENTICATED', 'Join a lobby before spinning the wheel');
        const now = this.now();
        const nonce = (profile.wheelNonce ?? 0) + 1;
        const activeCommit =
          profile.nextWheelSeed && profile.nextWheelSeed.nonce === nonce ? profile.nextWheelSeed : undefined;
        const spun = spinLuckyWheel({
          lastSpinAt: profile.lastWheelSpinAt ?? null,
          nowMs: now,
          nonce,
          ...(activeCommit
            ? { serverSeed: activeCommit.serverSeed, serverSeedHash: activeCommit.serverSeedHash }
            : {}),
          ...(clientSeed ? { clientSeed } : {}),
        });
        if (!spun.ok) {
          const when = spun.nextSpinAvailableAt ? ` (next spin at ${new Date(spun.nextSpinAvailableAt).toISOString()})` : '';
          return reject(mapRejection(spun.code), `${spun.message}${when}`);
        }
        const seg = spun.value.segment;
        const last = profile.lastWheelSpinAt;
        const dailyStreak = last !== undefined && now - last <= DAILY_STREAK_WINDOW_MS ? (profile.dailyStreak ?? 0) + 1 : 1;
        const vip = ProgressionService.higherTier(vipTierForXp(user.xp), profile.vipPassTier);
        const chips = seg.kind === 'CHIPS' ? Math.floor((seg.chips * (100 + VIP_TIER_BY_ID[vip].wheelBonusPct)) / 100) : 0;
        let freeSpinsRemaining = profile.freeSpinsRemaining;
        let lastFreeSpinResetDayUtc = profile.lastFreeSpinResetDayUtc;
        if (seg.kind === 'FREE_SPINS') {
          const today = utcDayKeyOf(now);
          if (lastFreeSpinResetDayUtc !== today) {
            freeSpinsRemaining = DAILY_FREE_SPINS_COUNT;
            lastFreeSpinResetDayUtc = today;
          }
          freeSpinsRemaining += seg.freeSpins;
        }
        const nextSeed = generateServerSeed();
        const nextWheelSeed = {
          serverSeed: nextSeed.serverSeedHex,
          serverSeedHash: nextSeed.serverSeedHash,
          nonce: spun.value.fairness.nonce + 1,
        };
        await store.savePlayer({
          ...profile,
          lastWheelSpinAt: now,
          dailyStreak,
          wheelNonce: spun.value.fairness.nonce,
          nextWheelSeed,
          freeSpinsRemaining,
          lastFreeSpinResetDayUtc,
          ...(seg.kind === 'XP_BOOST' ? { xpBoost: { multiplier: seg.xpMultiplier, expiresAt: now + seg.xpBoostDurationMs } } : {}),
        });
        await this.persistVipAndWheel(playerId, {
          lastWheelSpinAt: now,
          dailyStreak,
          ...(seg.kind === 'XP_BOOST'
            ? { xpBoostUntil: now + seg.xpBoostDurationMs, xpBoostMultiplier: seg.xpMultiplier }
            : {}),
        });
        await store.ensureBalance(GLOBAL_WALLET_SCOPE, playerId, 0);
        const newBalance =
          chips > 0
            ? await store.adjustBalance(GLOBAL_WALLET_SCOPE, playerId, chips)
            : ((await store.getBalance(GLOBAL_WALLET_SCOPE, playerId)) ?? 0);
        let synced = chips > 0 ? await this.mirrorWallet(playerId, 'DAILY_BONUS') : user;
        // Every spin also pays a small Velvet Cash bonus (N$5-20, more for a streak).
        const cash = velvetCashForWheel({ dailyStreak, prizeKind: seg.kind });
        synced = await this.mutex.run(playerId, async () => {
          const updated = await this.deps.economy.adjustCash({ userId: playerId, cashDelta: cash, reason: 'DAILY_WHEEL' });
          this.cache.set(playerId, updated);
          return updated;
        });
        const event: DailyWheelResultEvent = {
          segmentIndex: spun.value.segmentIndex,
          segmentId: seg.id,
          label: seg.label,
          kind: seg.kind,
          chips,
          freeSpins: seg.freeSpins,
          xpMultiplier: seg.xpMultiplier,
          xpBoostDurationMs: seg.xpBoostDurationMs,
          landingAngleDeg: spun.value.landingAngleDeg,
          newBalance,
          cash,
          cashBalance: synced.cashBalance,
          freeSpinsRemaining,
          dailyStreak,
          nextSpinAvailableAt: spun.value.nextSpinAvailableAt,
          serverSeedHash: spun.value.fairness.serverSeedHash,
          serverSeed: spun.value.fairness.serverSeed,
          clientSeed: spun.value.fairness.clientSeed,
          nonce: spun.value.fairness.nonce,
          ts: now,
        };
        broadcaster.toPlayer(playerId, 'daily_wheel_result', event);
        broadcaster.toPlayer(playerId, 'seed_commitment', {
          tableId: 'wheel-1',
          handId: `wheel-next:${playerId}`,
          nonce: nextWheelSeed.nonce,
          serverSeedHash: nextWheelSeed.serverSeedHash,
        });
        broadcaster.toPlayer(playerId, 'progression_updated', {
          ...this.progressionEvent(synced, newBalance, 'daily-wheel'),
          cashEarned: cash,
        });
        return { ok: true, value: event };
      })
    );
  }

  /** Luxury shop: validates (`checkCosmeticPurchase`), debits the global wallet, unlocks & optionally equips. */
  buyCosmetic(playerId: string, itemId: string, equip = false): Promise<TableResult<CosmeticPurchasedEvent>> {
    return this.track(
      this.withWallet(playerId, async (): Promise<TableResult<CosmeticPurchasedEvent>> => {
        const { store, economy, broadcaster } = this.deps;
        const user = await this.loadUser(playerId);
        if (!user) return reject('UNAUTHENTICATED', 'Join a lobby before shopping');
        const wallet = (await store.getBalance(GLOBAL_WALLET_SCOPE, playerId)) ?? 0;
        const check = checkCosmeticPurchase(
          { bankroll: wallet, xpLevel: user.xpLevel, unlockedCosmetics: user.unlockedCosmetics },
          itemId
        );
        if (!check.allowed) {
          const code =
            check.code === 'UNKNOWN_ITEM'
              ? 'INVALID_INPUT'
              : check.code === 'LEVEL_TOO_LOW'
                ? 'LEVEL_TOO_LOW'
                : check.code === 'INSUFFICIENT_CHIPS'
                  ? 'INSUFFICIENT_CHIPS'
                  : 'INVALID_ACTION';
          return reject(code, check.reason);
        }
        const item = check.item;
        let newBalance: number;
        try {
          newBalance = await store.adjustBalance(GLOBAL_WALLET_SCOPE, playerId, -item.price);
        } catch (err) {
          if (err instanceof InsufficientChipsError) {
            return reject('INSUFFICIENT_CHIPS', `${item.name} costs ${item.price} chips (balance ${err.balance})`);
          }
          throw err;
        }
        const updated = await this.mutex.run(playerId, async () => {
          let u = (await this.loadUser(playerId)) ?? user;
          u = await this.syncTo(u, DEFAULT_ROOM_TIER, 'WALLET_SYNC');
          u = (await economy.grantCosmetics(playerId, [item.id])).user;
          if (equip) u = await economy.equipCosmetic(playerId, item.slot, item.id);
          this.cache.set(playerId, u);
          return u;
        });
        const event: CosmeticPurchasedEvent = {
          playerId,
          item: { ...item },
          newBalance,
          unlockedCosmetics: [...updated.unlockedCosmetics],
          ...(equip ? { equippedCosmetics: { ...updated.equippedCosmetics } } : {}),
          ts: this.now(),
        };
        broadcaster.toPlayer(playerId, 'cosmetic_purchased', event);
        return { ok: true, value: event };
      })
    );
  }

  /**
   * VIP status / club pass. Without `targetTier` this just reports the effective tier.
   * With one, buys the club pass for exactly the next tier up (chips, closed loop).
   */
  vipUpgrade(playerId: string, targetTier?: VipTierId): Promise<TableResult<VipStatusEvent>> {
    return this.track(
      this.withWallet(playerId, async (): Promise<TableResult<VipStatusEvent>> => {
        const { store, broadcaster } = this.deps;
        const user = await this.loadUser(playerId);
        const profile = await store.getPlayer(playerId);
        if (!user || !profile) return reject('UNAUTHENTICATED', 'Join a lobby first');
        const current = ProgressionService.higherTier(vipTierForXp(user.xp), maxVipTier(profile.vipPassTier, user.vipPassTier));
        const ts = this.now();
        if (!targetTier) {
          const status: VipStatusEvent = { playerId, vipTier: current, ts };
          broadcaster.toPlayer(playerId, 'vip_status', status);
          return { ok: true, value: status };
        }
        const from = VIP_TIER_BY_ID[current].sortOrder;
        const to = VIP_TIER_BY_ID[targetTier].sortOrder;
        if (to <= from) return reject('INVALID_ACTION', `You already hold ${VIP_TIER_BY_ID[current].name} status`);
        const next = VIP_TIERS.find((t) => t.sortOrder === from + 1);
        if (!next || next.id !== targetTier) {
          return reject('INVALID_ACTION', `Club passes go one tier at a time; next is ${next?.name ?? 'none'}`);
        }
        const price = VIP_PASS_PRICES[targetTier];
        try {
          await store.adjustBalance(GLOBAL_WALLET_SCOPE, playerId, -price);
        } catch (err) {
          if (err instanceof InsufficientChipsError) {
            return reject('INSUFFICIENT_CHIPS', `The ${next.name} club pass costs ${price} chips (balance ${err.balance})`);
          }
          throw err;
        }
        await store.savePlayer({ ...profile, vipPassTier: targetTier });
        await this.persistVipAndWheel(playerId, { vipPassTier: targetTier });
        await this.mirrorWallet(playerId, 'WALLET_SYNC');
        const status: VipStatusEvent = { playerId, vipTier: targetTier, previousTier: current, ts };
        broadcaster.toPlayer(playerId, 'vip_status', status);
        return { ok: true, value: status };
      })
    );
  }

  /**
   * Explicit mission claim (the reward "moment"): pays a completed, unclaimed mission —
   * today's rotating daily missions always wait for this; one-time missions auto-pay.
   */
  claimMission(playerId: string, missionId: string): Promise<TableResult<MissionClaimedEvent>> {
    return this.track(
      this.withWallet(playerId, async (): Promise<TableResult<MissionClaimedEvent>> => {
        const r = await this.mutex.run(playerId, async (): Promise<TableResult<MissionClaimedEvent>> => {
          const { store, economy, broadcaster } = this.deps;
          let user = await this.loadUser(playerId);
          if (!user) return reject('UNAUTHENTICATED', 'Join a lobby first');
          const now = this.now();
          const def = this.missions.get(missionId, now);
          if (!def) return reject('INVALID_INPUT', `Unknown or expired mission ${missionId}`);
          const entry = user.missionProgress[missionId];
          if (!entry?.completed) return reject('INVALID_STATE', `${def.title} is not complete yet`);
          if (entry.claimed) return reject('INVALID_ACTION', `${def.title} was already claimed`);
          user = await this.syncTo(user, DEFAULT_ROOM_TIER, 'WALLET_SYNC');
          const levelBefore = user.xpLevel;
          const progress = this.missions.markClaimed(user.missionProgress, missionId);
          // Persist the claim first so a crash can never pay twice.
          await economy.saveMissionProgress(playerId, progress);
          if (def.rewardChips > 0) {
            await store.ensureBalance(GLOBAL_WALLET_SCOPE, playerId, 0);
            await store.adjustBalance(GLOBAL_WALLET_SCOPE, playerId, def.rewardChips);
          }
          user = (
            await economy.applyEconomyDelta({
              userId: playerId,
              roomTier: DEFAULT_ROOM_TIER,
              reason: 'MISSION_REWARD',
              chipDelta: def.rewardChips,
              xpDelta: def.rewardXp,
              cashDelta: VELVET_CASH_RULES.missionClaim,
            })
          ).user;
          // Reward XP that climbs a level pays the level-up Velvet Cash too.
          const levelCash = velvetCashForLevels(levelBefore, user.xpLevel);
          if (levelCash > 0) {
            user = await economy.adjustCash({ userId: playerId, cashDelta: levelCash, reason: 'LEVEL_REWARD' });
          }
          if (def.rewardUnlock) user = (await economy.grantCosmetics(playerId, [def.rewardUnlock])).user;
          user = { ...user, missionProgress: progress };
          this.cache.set(playerId, user);
          const newBalance = (await store.getBalance(GLOBAL_WALLET_SCOPE, playerId)) ?? user.bankroll;
          const missions = this.missions.views(progress, now);
          const event: MissionClaimedEvent = {
            playerId,
            missionId,
            rewardChips: def.rewardChips,
            rewardXp: def.rewardXp,
            ...(def.rewardUnlock ? { rewardUnlock: def.rewardUnlock } : {}),
            newBalance,
            rewardCash: VELVET_CASH_RULES.missionClaim + levelCash,
            cashBalance: user.cashBalance,
            missions,
            ts: now,
          };
          broadcaster.toPlayer(playerId, 'mission_claimed', event);
          broadcaster.toPlayer(playerId, 'mission_updated', { playerId, missions, newlyCompletedIds: [] });
          broadcaster.toPlayer(playerId, 'progression_updated', {
            ...this.progressionEvent(user, newBalance, `mission-claim:${missionId}`),
            cashEarned: VELVET_CASH_RULES.missionClaim + levelCash,
          });
          return { ok: true, value: event };
        });
        // Reward XP may have levelled the player up: run the level-based missions once.
        if (r.ok && r.value.rewardXp > 0) {
          await this.applyGain(playerId, { xp: 0, reason: 'XP_AWARD', roomTier: DEFAULT_ROOM_TIER, metrics: [], label: 'mission-claim' });
        }
        return r;
      })
    );
  }
}
