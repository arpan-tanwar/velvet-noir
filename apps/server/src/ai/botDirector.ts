import type {
  PotSettlementEvent,
  SeatState,
  SideshowPromptEvent,
  TableActionKind,
  TableSnapshotEvent,
  TurnPromptEvent,
} from '@velvet-noir/shared-events';
import type { Scheduler, ServerEventName, ServerEventPayload, TimerHandle } from '../state/runtime';
import type { BaseTableController, SeatProfile, TableResult } from '../state/tables/baseTable';
import { pickBanter, type BanterTrigger } from './banter';
import {
  decideBlackjack,
  decideBlackjackBet,
  decideHoldem,
  decideTeenPatti,
  decideTeenPattiSideshow,
  HOUSE_REGULARS,
  thinkDelayMs,
  type BotDecision,
  type HouseRegular,
  type Rng,
} from './npcEngine';

export const BOT_ID_PREFIX = 'npc:';

export function isBotId(playerId: string): boolean {
  return playerId.startsWith(BOT_ID_PREFIX);
}

export interface BotDirectorConfig {
  /** Delay before bots fill / vacate seats after a seating change. */
  seatDelayMs: number;
  thinkMinMs: number;
  thinkMaxMs: number;
  /** House Regulars seated alongside a lone human (clamped so one seat stays open). */
  botsPerTable: number;
}

/**
 * Live-server pacing: House Regulars sit ~0.6s after a lone human and act within a
 * crisp 0.65–1.4s "think" window (weighted by bet size), so solo tables feel lively
 * without bots snapping instantly. Tests use a ManualScheduler, so these never slow CI.
 */
export const DEFAULT_BOT_CONFIG: BotDirectorConfig = {
  seatDelayMs: 600,
  thinkMinMs: 650,
  thinkMaxMs: 1_400,
  botsPerTable: 3,
};

export interface BanterConfig {
  /** Probability a qualifying moment (big raise / fold / pot win) gets a one-liner. */
  chance: number;
  /** Minimum gap between two lines at the same table. */
  cooldownMs: number;
  /** Separate stream so chatter never perturbs NPC decisions. */
  rng: Rng;
}

export const DEFAULT_BANTER: Omit<BanterConfig, 'rng'> = { chance: 0.35, cooldownMs: 8_000 };

export interface BotDirectorDeps {
  scheduler: Scheduler;
  getTable: (tableId: string) => BaseTableController | undefined;
  config: BotDirectorConfig;
  /** True while a chair is held for a human who is waiting for it. */
  isSeatReserved?: (tableId: string, seatIndex: number) => boolean;
  rng?: Rng;
  logger?: Pick<Console, 'warn' | 'error'>;
  banter?: Partial<BanterConfig>;
  /** Delivers a House Regular chat line to the table's human audience. */
  emitChat?: (table: BaseTableController, botId: string, message: string) => void;
}

interface BotIdentity {
  regular: HouseRegular;
  tableId: string;
}

const LIVE_STATUSES: ReadonlySet<SeatState['status']> = new Set(['ACTIVE', 'ALL_IN']);
const BIG_RAISE_ACTIONS: ReadonlySet<TableActionKind> = new Set(['RAISE', 'RAISE_CHAAL', 'RAISE_BLIND', 'ALL_IN', 'BJ_DOUBLE']);

/**
 * Seats House Regular NPCs at public tables with a lone human, and plays their
 * turns through the same controller API (and legality checks) humans use. Bots
 * receive the events a client would (turn_prompt, sideshow_prompt, table_snapshot)
 * via the TableManager's broadcaster tap and respond after a realistic think delay.
 */
export class BotDirector {
  private readonly bots = new Map<string, BotIdentity>();
  private readonly actTimers = new Map<string, TimerHandle>();
  private readonly maintenanceTimers = new Map<string, TimerHandle>();
  private readonly betKeys = new Map<string, string>();
  private seq = 0;
  private disposed = false;
  private readonly rng: Rng;
  private readonly banter: BanterConfig;
  private readonly lastBanterAt = new Map<string, number>();

  constructor(private readonly deps: BotDirectorDeps) {
    this.rng = deps.rng ?? Math.random;
    this.banter = {
      chance: deps.banter?.chance ?? DEFAULT_BANTER.chance,
      cooldownMs: deps.banter?.cooldownMs ?? DEFAULT_BANTER.cooldownMs,
      rng: deps.banter?.rng ?? Math.random,
    };
  }

  /**
   * Contextual House Regular banter: an occasional atmospheric one-liner on a big
   * raise, a fold or a pot win. Rate-limited per table; returns the line if spoken.
   */
  maybeBanter(table: BaseTableController, botId: string, trigger: BanterTrigger): string | null {
    if (this.disposed || !this.deps.emitChat) return null;
    const now = this.deps.scheduler.now();
    const last = this.lastBanterAt.get(table.tableId);
    if (last !== undefined && now - last < this.banter.cooldownMs) return null;
    const line = pickBanter(
      this.profileOf(botId, table),
      trigger,
      this.banter.rng,
      this.banter.chance,
      this.bots.get(botId)?.regular.slug
    );
    if (!line) return null;
    this.lastBanterAt.set(table.tableId, now);
    this.deps.emitChat(table, botId, line);
    return line;
  }

  get config(): BotDirectorConfig {
    return this.deps.config;
  }

  isBot(playerId: string): boolean {
    return isBotId(playerId);
  }

  botsAt(table: BaseTableController): string[] {
    return table.seatedPlayerIds().filter((id) => isBotId(id));
  }

  regularOf(botId: string): HouseRegular | undefined {
    return this.bots.get(botId)?.regular;
  }

  // ---------------------------------------------------------------------------
  // Seating
  // ---------------------------------------------------------------------------

  /** Debounced (re)evaluation of a table's bot line-up. */
  scheduleMaintenance(table: BaseTableController): void {
    if (this.disposed || table.descriptor.lobbyType !== 'public') return;
    const id = table.tableId;
    if (this.maintenanceTimers.has(id)) return;
    const handle = this.deps.scheduler.setTimeout(() => {
      this.maintenanceTimers.delete(id);
      const t = this.deps.getTable(id);
      if (t && !this.disposed) this.maintain(t);
    }, this.config.seatDelayMs);
    this.maintenanceTimers.set(id, handle);
  }

  /** Fills seats when a lone human is seated, retires busted bots, and empties bot-only tables. */
  maintain(table: BaseTableController): void {
    const seated = table.seatedPlayerIds();
    const humans = seated.filter((id) => !isBotId(id) && !table.isLeaving(id));
    let bots = seated.filter((id) => isBotId(id) && !table.isLeaving(id));

    if (humans.length === 0) {
      for (const bot of bots) this.retire(table, bot);
      return;
    }

    if (!table.isHandInProgress()) {
      const snap = table.snapshotFor(null);
      for (const bot of bots) {
        const seat = snap.seats.find((s) => s.playerId === bot);
        if (seat && seat.chips < table.minBet * 2) this.retire(table, bot);
      }
      bots = table.seatedPlayerIds().filter((id) => isBotId(id) && !table.isLeaving(id));
    }

    if (humans.length >= 2) {
      // Real players are arriving: never add bots, and give up seats so at least one
      // stays open for the next human (deferred to round end mid-hand).
      const keep = Math.max(0, table.maxSeats - humans.length - 1);
      const surplus = this.byStackAscending(table, bots).slice(0, Math.max(0, bots.length - keep));
      for (const bot of surplus) this.retire(table, bot);
      return;
    }
    const target = Math.max(0, Math.min(this.config.botsPerTable, table.maxSeats - humans.length - 1));
    if (bots.length >= target) return;

    const snap = table.snapshotFor(null);
    const freeSeats = snap.seats
      .filter((s) => s.status === 'EMPTY' && s.playerId === null && !this.deps.isSeatReserved?.(table.tableId, s.seatIndex))
      .map((s) => s.seatIndex);
    const usedSlugs = new Set(bots.map((b) => this.bots.get(b)?.regular.slug));
    const candidates = this.shuffle(HOUSE_REGULARS.filter((r) => !usedSlugs.has(r.slug)));
    let added = 0;
    while (bots.length + added < target && freeSeats.length > 0 && candidates.length > 0) {
      const regular = candidates.shift()!;
      // Spread bots around the felt rather than packing adjacent seats.
      const seatIndex = freeSeats.splice(Math.floor(this.rng() * freeSeats.length), 1)[0]!;
      if (this.seatBot(table, regular, seatIndex)) added++;
    }
  }

  /** Bots ordered by chip stack (shortest first): the first to stand up for humans. */
  private byStackAscending(table: BaseTableController, bots: string[]): string[] {
    const snap = table.snapshotFor(null);
    const chips = (id: string) => snap.seats.find((s) => s.playerId === id)?.chips ?? 0;
    return [...bots].sort((a, b) => chips(a) - chips(b));
  }

  private seatBot(table: BaseTableController, regular: HouseRegular, seatIndex: number): boolean {
    const botId = `${BOT_ID_PREFIX}${regular.slug}:${++this.seq}`;
    const profile: SeatProfile = {
      displayName: regular.displayName,
      avatarPreset: regular.avatarPreset,
      isBot: true,
      botProfile: regular.profile,
      xpLevel: regular.xpLevel,
    };
    const stackMultiplier = regular.profile === 'AGGRESSIVE' ? 15 : regular.profile === 'BLUFFER' ? 12 : 10;
    const buyIn = Math.max(table.minBuyIn, Math.min(table.maxBuyIn, table.minBuyIn * stackMultiplier));
    this.bots.set(botId, { regular, tableId: table.tableId });
    const r = table.sit(botId, profile, seatIndex, buyIn, `house-${regular.slug}-${this.seq}`);
    if (!r.ok) {
      this.bots.delete(botId);
      this.deps.logger?.warn(`[VelvetNoir] could not seat ${regular.displayName}: ${r.message}`);
      return false;
    }
    return true;
  }

  /** Leaves the table (deferred to round end mid-hand). Returns true if the seat is free now. */
  retire(table: BaseTableController, botId: string): boolean {
    const r = table.leave(botId);
    const freed = r.ok && !r.value.deferred;
    if (freed) this.forget(botId);
    return freed;
  }

  /** Called when the controller vacated a bot's seat (cash-out hook). */
  forget(botId: string): void {
    this.bots.delete(botId);
    this.betKeys.delete(botId);
    const t = this.actTimers.get(botId);
    if (t !== undefined) this.deps.scheduler.clearTimeout(t);
    this.actTimers.delete(botId);
  }

  // ---------------------------------------------------------------------------
  // Event tap -> decisions
  // ---------------------------------------------------------------------------

  onEvent<E extends ServerEventName>(botId: string, event: E, payload: ServerEventPayload<E>): void {
    if (this.disposed) return;
    if (event === 'turn_prompt') {
      const p = payload as TurnPromptEvent;
      const table = this.deps.getTable(p.tableId);
      if (!table || table.seatIndexOf(botId) !== p.seatIndex) return;
      this.schedule(botId, () => this.act(botId, p), Math.min(1, p.maxBet / Math.max(1, table.maxBet)));
    } else if (event === 'sideshow_prompt') {
      const p = payload as SideshowPromptEvent;
      const table = this.deps.getTable(p.tableId);
      if (!table || table.seatIndexOf(botId) !== p.targetSeat) return;
      this.schedule(botId, () => this.respondSideshow(botId, p), 0.6);
    } else if (event === 'table_snapshot') {
      const snap = payload as TableSnapshotEvent;
      if (snap.gameType === 'blackjack' && snap.phase === 'BETTING') this.maybeBetBlackjack(botId, snap);
    } else if (event === 'pot_settlement') {
      const p = payload as PotSettlementEvent;
      const table = this.deps.getTable(p.tableId);
      if (!table) return;
      const seat = table.seatIndexOf(botId);
      if (seat >= 0 && p.awards.some((a) => a.winnerSeats.includes(seat))) this.maybeBanter(table, botId, 'POT_WIN');
    }
  }

  private schedule(botId: string, fn: () => void, weight: number): void {
    const prev = this.actTimers.get(botId);
    if (prev !== undefined) this.deps.scheduler.clearTimeout(prev);
    const delay = thinkDelayMs(this.config.thinkMinMs, this.config.thinkMaxMs, this.rng, weight);
    const handle = this.deps.scheduler.setTimeout(() => {
      this.actTimers.delete(botId);
      if (this.disposed) return;
      try {
        fn();
      } catch (err) {
        this.deps.logger?.error(`[VelvetNoir] bot ${botId} failed to act`, err);
      }
    }, delay);
    this.actTimers.set(botId, handle);
  }

  private profileOf(botId: string, table: BaseTableController) {
    return this.bots.get(botId)?.regular.profile ?? table.getProfile(botId)?.botProfile ?? 'CONSERVATIVE';
  }

  private act(botId: string, prompt: TurnPromptEvent): void {
    const table = this.deps.getTable(prompt.tableId);
    if (!table || table.activePlayerId() !== botId || table.currentHandId() !== prompt.handId) return;
    const snap = table.snapshotFor(botId);
    const seat = snap.seats[prompt.seatIndex];
    if (!seat || seat.playerId !== botId) return;
    const profile = this.profileOf(botId, table);
    const opponents = snap.seats.filter((s) => s.playerId && s.playerId !== botId && LIVE_STATUSES.has(s.status)).length;
    let decision: BotDecision;

    if (table.gameType === 'teen-patti') {
      const cfg = (table as unknown as { state?: { config?: { maxBlindTurns?: number } } }).state?.config;
      decision = decideTeenPatti(
        {
          validActions: prompt.validActions,
          isSeen: seat.isSeen,
          cards: seat.cards,
          blindTurnsUsed: seat.blindTurnsUsed,
          maxBlindTurns: cfg?.maxBlindTurns ?? 4,
          chips: seat.chips,
          minBet: prompt.minBet,
          pot: snap.pot,
          opponents: Math.max(1, opponents),
          currentStake: snap.currentStake,
          variant: snap.teenPattiVariant,
          hukamWildCard: snap.hukamWildCard,
        },
        profile,
        this.rng
      );
    } else if (table.gameType === 'poker') {
      const totalSeats = snap.seats.length || 1;
      const distFromDealer = (prompt.seatIndex - snap.dealerSeatIndex + totalSeats) % totalSeats;
      const inPosition = distFromDealer === 0 || distFromDealer >= Math.ceil(totalSeats / 2);
      decision = decideHoldem(
        {
          validActions: prompt.validActions,
          hole: seat.cards,
          board: snap.communityCards,
          pot: snap.pot,
          toCall: Math.max(0, Math.min(seat.chips, snap.currentStake - seat.roundBet)),
          chips: seat.chips,
          roundBet: seat.roundBet,
          minBet: prompt.minBet,
          maxBet: prompt.maxBet,
          bigBlind: snap.minBet,
          opponents: Math.max(1, opponents),
          inPosition,
        },
        profile,
        this.rng
      );
    } else {
      const handIdx = seat.activeBlackjackHandIndex ?? 0;
      const hand = seat.blackjackHands?.[handIdx];
      const up = snap.dealerCards?.find((c) => c.faceUp) ?? null;
      decision = decideBlackjack(
        {
          validActions: prompt.validActions,
          hand: hand?.cards ?? seat.cards,
          dealerUp: up,
          chips: seat.chips,
          bet: hand?.bet ?? 0,
          insurancePhase: snap.phase === 'INSURANCE',
        },
        profile,
        this.rng
      );
    }

    const base = { tableId: prompt.tableId, handId: prompt.handId };
    let r: TableResult = table.action(botId, {
      ...base,
      action: decision.action,
      ...(decision.amount !== undefined ? { amount: decision.amount } : {}),
    });
    if (!r.ok) {
      for (const fallback of this.fallbacks(table.gameType, prompt.validActions)) {
        if (fallback === decision.action) continue;
        r = table.action(botId, { ...base, action: fallback });
        if (r.ok) break;
      }
    }
    if (!r.ok) {
      this.deps.logger?.warn(`[VelvetNoir] bot ${botId} could not act: ${r.message}`);
      return;
    }
    if (decision.action === 'FOLD') {
      this.maybeBanter(table, botId, 'FOLD');
    } else if (BIG_RAISE_ACTIONS.has(decision.action)) {
      // Teen Patti raises / doubles carry no amount: they always double the stake.
      const big =
        decision.action === 'ALL_IN' ||
        decision.amount === undefined ||
        decision.amount >= Math.max(prompt.minBet * 2, snap.pot * 0.5);
      if (big) this.maybeBanter(table, botId, 'BIG_RAISE');
    }
  }

  private fallbacks(game: string, valid: readonly TableActionKind[]): TableActionKind[] {
    const order: TableActionKind[] =
      game === 'blackjack'
        ? ['BJ_STAND', 'BJ_DECLINE_INSURANCE']
        : game === 'poker'
          ? ['CHECK', 'CALL', 'FOLD']
          : ['CALL_BLIND', 'CHAAL', 'SHOW', 'FOLD'];
    return order.filter((a) => valid.includes(a) || a === 'FOLD' || a === 'BJ_STAND');
  }

  private respondSideshow(botId: string, prompt: SideshowPromptEvent): void {
    const table = this.deps.getTable(prompt.tableId);
    if (!table || table.currentHandId() !== prompt.handId) return;
    const snap = table.snapshotFor(botId);
    const seat = snap.seats[prompt.targetSeat];
    if (!seat || seat.playerId !== botId || snap.phase !== 'SIDESHOW_PENDING') return;
    const accept = decideTeenPattiSideshow({ cards: seat.cards, isSeen: seat.isSeen }, this.profileOf(botId, table), this.rng);
    table.sideshowRespond(botId, { tableId: prompt.tableId, handId: prompt.handId, accept });
  }

  private maybeBetBlackjack(botId: string, snap: TableSnapshotEvent): void {
    const seat = snap.seats.find((s) => s.playerId === botId);
    if (!seat || seat.roundBet > 0 || seat.chips < snap.minBet) return;
    // Bots join the round once a human has put chips in the betting circle.
    const humanBetting = snap.seats.some((s) => s.playerId && !isBotId(s.playerId) && s.roundBet > 0);
    if (!humanBetting) return;
    const key = `${snap.tableId}|${snap.handId}`;
    if (this.betKeys.get(botId) === key) return;
    this.betKeys.set(botId, key);
    this.schedule(
      botId,
      () => {
        const table = this.deps.getTable(snap.tableId);
        if (!table || table.seatIndexOf(botId) < 0) return;
        const fresh = table.snapshotFor(botId);
        const me = fresh.seats.find((s) => s.playerId === botId);
        if (fresh.phase !== 'BETTING' || !me || me.roundBet > 0) return;
        const amount = decideBlackjackBet(
          { chips: me.chips, minBet: fresh.minBet, maxBet: fresh.maxBet },
          this.profileOf(botId, table),
          this.rng
        );
        if (amount > 0) table.placeBet(botId, { tableId: snap.tableId, handId: fresh.handId, amount });
      },
      0.3
    );
  }

  private shuffle<T>(items: T[]): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  }

  dispose(): void {
    this.disposed = true;
    for (const h of this.actTimers.values()) this.deps.scheduler.clearTimeout(h);
    for (const h of this.maintenanceTimers.values()) this.deps.scheduler.clearTimeout(h);
    this.actTimers.clear();
    this.maintenanceTimers.clear();
  }
}
