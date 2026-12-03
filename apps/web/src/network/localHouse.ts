/**
 * The Solo House: an in-browser casino that speaks the same `CasinoSocket`
 * emit/on protocol as the server, so the store and HUD cannot tell them apart.
 * Used when the live house is unreachable. Play money, saved in this browser.
 */
import {
  createFairSeedCommitment,
  HILO_LIMITS,
  cashOutHiLo,
  guessHiLo,
  startHiLo,
  viewHiLo,
  pickBanter,
  playBaccaratRound,
  PureHmacSha512Stream,
  rollNoirDice,
  sha256Hex,
  spinLuckyWheel,
  verifyFairShuffleWeb,
  type BanterTrigger,
  type FairSeedCommitment,
} from '@velvet-noir/game-engines/web';
import { concatenateClientSeedsWeb, sanitizeClientSeedWeb } from '@velvet-noir/game-engines/web';
import {
  formatVelvetCash,
  JAZZ_SHOW_ACTS,
  VELVET_CASH_RULES,
  velvetCashForLevels,
  velvetCashForWheel,
  velvetCashForWin,
} from '@velvet-noir/shared-events';
import type {
  ActionRejectedEvent,
  ClientToServerEvents,
  Direction8,
  FloorPlayer,
  LobbyStateEvent,
  MissionMetric,
  MissionProgressView,
  RoomTierId,
  RouletteBetKind,
  ServerToClientEvents,
  StageShowPhase,
  StageShowStateEvent,
  StorePurchasedEvent,
  TableSnapshotEvent,
  TableSummary,
  Vector3Pose,
  VipTierId,
} from '@velvet-noir/shared-events';
import {
  checkCredentials,
  generateRecoveryCode,
  normalizeAccountHandle,
  normalizeRecoveryCode,
} from '../lib/account';
import { BAR_DRINK_MENU, checkCosmeticPurchase, COSMETIC_CATALOG, isBarDrinkId } from '../lib/cosmetics';
import {
  BACCARAT_LIMITS,
  computeDealerTipXp,
  computeHandXp,
  computeLevelFromXp,
  computeSlotXp,
  DAILY_MISSION_PREFIX,
  dailyMissionsFor,
  DEALER_TIP_RULES,
  DICE_LIMITS,
  higherVipTier,
  HOUSE_RELOAD_RULES,
  LOUNGE_SPOT_IDS,
  MISSION_CATALOG,
  ROOM_TIER_RULES,
  ROOM_TIERS,
  STAGE_TIP_LIMITS,
  storeBundle,
  unlockedRoomsForLevel,
  VIP_PASS_PRICES,
  VIP_TIERS,
  vipTierForXp,
  vipTierInfo,
  xpRemainingToNextLevel,
} from '../lib/progression';
import { colorOf, normalizeBetNumbers, payoutOdds } from '../lib/roulette';
import { SOLO_REGULARS, refuse, type FeltHost, type Refusal, type SoloFelt } from './solo/felt';
import { BlackjackFelt, HoldemFelt, TeenPattiFelt } from './solo/games';
import {
  isLegalRouletteBet,
  rouletteBetWins,
  slotPayout,
  SLOT_MACHINE_IDS,
  slotMachineId,
  SOLO_DAILY_FREE_SPINS,
  SOLO_FREE_SPIN_BET,
  spinReels,
  webShuffle,
  type DeckShuffler,
} from './solo/rules';
import {
  browserStorage,
  loadSave,
  saveOwner,
  SOLO_SAVE_KEY,
  writeSave,
  type SaveStorage,
} from './solo/save';
import type { CasinoSocket, ReloadResult } from './socketClient';

export interface LocalHouseOptions {
  storage?: SaveStorage | null;
  rng?: () => number;
  shuffle?: DeckShuffler;
}

/** What the live protocol has no event for. */
export interface SoloProfileSummary {
  dailyStreak: number;
  nextWheelSpinAt: number;
  vipTier: VipTierId;
  myDrink: { drinkId: import('@velvet-noir/shared-events').BarDrinkId; sipsLeft: number; expiresAt: number } | null;
}

export type SoloLinkResult =
  | { ok: true; handle: string; recoveryCode: string }
  | { ok: false; error: string };

export type SoloRecoverResult =
  | { ok: true; handle: string; playerId: string }
  | { ok: false; error: string };

export type LocalHouseSocket = CasinoSocket & {
  houseReload(): ReloadResult;
  profileSummary(): SoloProfileSummary;
  /** Told when another tab's save changed my money or standing here. */
  onExternalChange(listener: () => void): void;
  /**
   * Unlocks a Collector Pack with this save's earned Velvet Cash (no real money anywhere).
   * Refuses, changing nothing, when the save holds too little Velvet Cash.
   */
  purchaseBundle(bundleId: string): StorePurchasedEvent | { error: string } | null;
  linkAccount(handle: string, pin: string): SoloLinkResult;
  recoverAccount(handleOrRecoveryCode: string, pin?: string): SoloRecoverResult;
};

export const isLocalHouse = (socket: CasinoSocket | null): socket is LocalHouseSocket =>
  socket !== null && 'houseReload' in socket;

export const SOLO_ROOM_CODE: Record<RoomTierId, string> = {
  'bronze-floor': 'SOLO-HOUSE',
  'onyx-lounge': 'SOLO-ONYX',
  'apex-penthouse': 'SOLO-APEX',
};

const DAY_MS = 24 * 60 * 60_000;
const ROULETTE_WINDOW_MS = 30_000;
/** Longer than the client's ball drop, so a new round never opens mid-spin. */
const ROULETTE_SETTLE_MS = 8000;
const ROULETTE_LIMITS = { minBet: 10, maxBet: 2_000, maxBets: 20 };
const SLOT_LIMITS = { minBet: 10, maxBet: 1_000 };
const SLOT_NUMERAL = ['I', 'II', 'III', 'IV'] as const;

/** The server's running order and tempo shifts, on a shorter clock. */
const STAGE_PHASES: ReadonlyArray<{ phase: StageShowPhase; ms: number; bpmShift: number }> = [
  { phase: 'OPENING', ms: 25_000, bpmShift: 0 },
  { phase: 'SOLO', ms: 40_000, bpmShift: 12 },
  { phase: 'ENCORE', ms: 25_000, bpmShift: 20 },
  { phase: 'INTERMISSION', ms: 15_000, bpmShift: -30 },
];

const BANTER = [
  'Rain on the window, chips in the middle.',
  'Patience pays. Eventually.',
  'The house lights favour the bold.',
  'Smoke and mirrors, my friend.',
  'Buy me a drink and I will tell you a secret.',
];

interface RouletteBet {
  betType: RouletteBetKind;
  numbers: number[];
  amount: number;
}

type Handler = (payload?: unknown) => void;
type Intent = keyof ClientToServerEvents;
type Payload<E extends Intent> = Parameters<ClientToServerEvents[E]>[0];
type IntentHandlers = { [E in Intent]: (payload: Payload<E>) => Refusal | null | void };

/** Games whose server seed is sealed before the round: four cabinets, punto banco, dice & lucky wheel. */
type FairGame = (typeof SLOT_MACHINE_IDS)[number] | 'baccarat' | 'dice' | 'wheel' | 'hilo';

const pinHash = (handle: string, pin: string): string =>
  sha256Hex(`velvet-noir:solo-pin:${handle}:${pin}`);
const codeHash = (code: string): string =>
  sha256Hex(`velvet-noir:solo-recovery:${normalizeRecoveryCode(code)}`);

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const isAmount = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;

export function createLocalHouse(options: LocalHouseOptions = {}): LocalHouseSocket {
  const storage = options.storage === undefined ? browserStorage() : options.storage;
  // Colour only (House Regulars' choices, applause, banter). Every outcome under a seed
  // commitment is derived from a seed drawn with crypto.getRandomValues.
  const rng = options.rng ?? Math.random;
  const now = () => Date.now();
  const save = loadSave(storage);
  // Loading returns any escrowed chips to the wallet, so claim the save at once: a house
  // still open elsewhere must never write (or pay those chips back) again.
  const houseId = Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('-');
  save.owner = houseId;
  writeSave(storage, save);
  let superseded = false;

  const handlers = new Map<string, Set<Handler>>();
  let externalListener: (() => void) | null = null;
  const queue: Array<() => void> = [];
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let flushing: ReturnType<typeof setTimeout> | null = null;
  let lobbyQueued = false;
  let connected = false;
  let joined = false;

  const me = { playerId: 'solo-guest', displayName: 'Guest', avatarPreset: 'inspector' };
  const position: { gridX: number; gridY: number; facing: Direction8; pos3d?: Vector3Pose } = {
    gridX: 12,
    gridY: 15,
    facing: 'N',
  };
  let tier: RoomTierId = 'bronze-floor';
  const felts = new Map<string, SoloFelt>();
  let loungeSpot: { spotId: string; since: number } | null = null;
  /** Sealed seeds waiting for their round; they outlast a trip in the elevator. */
  const sealed = new Map<FairGame, FairSeedCommitment>();

  const roulette = {
    viewing: false,
    settled: false,
    roundId: '',
    round: 0,
    seed: createFairSeedCommitment(),
    bets: [] as RouletteBet[],
    lastBets: [] as RouletteBet[],
    history: [] as Array<{ number: number; color: 'RED' | 'BLACK' | 'GREEN' }>,
  };

  const stage = { act: 0, step: 0, startedAt: 0, endsAt: 0, applause: 0, tips: 0, top: null as string | null, mine: 0 };

  // ---------------- delivery ----------------

  /** Events arrive on the next tick, in order, as they would over a wire. */
  const post = (fn: () => void) => {
    queue.push(fn);
    flushing ??= setTimeout(() => {
      flushing = null;
      for (const task of queue.splice(0)) task();
    }, 0);
  };
  const dispatch = (event: string, payload?: unknown) => {
    for (const handler of [...(handlers.get(event) ?? [])]) handler(payload);
  };
  const send = <E extends keyof ServerToClientEvents>(
    event: E,
    payload: Parameters<ServerToClientEvents[E]>[0]
  ) => {
    const copy = structuredClone(payload);
    post(() => dispatch(event, copy));
  };

  const cancel = (key: string) => {
    clearTimeout(timers.get(key));
    timers.delete(key);
  };
  const after = (key: string, ms: number, fn: () => void) => {
    cancel(key);
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        fn();
        persist();
      }, ms)
    );
  };

  // ---------------- wallet, progression & missions ----------------

  const rouletteStaked = () =>
    roulette.settled ? 0 : roulette.bets.reduce((sum, b) => sum + b.amount, 0);

  /** True once a newer house (another tab) has claimed the save; tells the player once. */
  const lostSave = () => {
    const owner = saveOwner(storage);
    if (!superseded && owner !== null && owner !== houseId) {
      superseded = true;
      post(() => externalListener?.());
    }
    return superseded;
  };

  const persist = () => {
    if (lostSave()) return;
    save.escrow =
      [...felts.values()].reduce((sum, f) => sum + f.chipsAtRisk(), 0) + rouletteStaked();
    writeSave(storage, save);
  };

  const onExternalSave = (ev: StorageEvent) => {
    if (ev.key === SOLO_SAVE_KEY && ev.newValue) lostSave();
  };

  const level = () => computeLevelFromXp(save.xp);
  const vipNow = () => higherVipTier(vipTierForXp(save.xp), save.vipPass);
  const barPrice = (cost: number) =>
    Math.max(1, Math.round((cost * (100 - vipTierInfo(vipNow()).barDiscountPct)) / 100));

  const refreshDay = () => {
    const today = dayOf(now());
    if (save.freeSpinsDay === today) return;
    save.freeSpinsDay = today;
    const daily = SOLO_DAILY_FREE_SPINS + vipTierInfo(vipNow()).bonusDailyFreeSpins;
    save.freeSpins = Math.max(save.freeSpins, daily);
  };

  const heldDrink = () => {
    if (save.drink && save.drink.expiresAt <= now()) save.drink = null;
    return save.drink;
  };

  /** Career missions plus today's three contracts; yesterday's progress is dropped. */
  const activeMissions = () => {
    const today = dailyMissionsFor(now());
    const live = new Set(today.map((m) => m.id));
    for (const key of Object.keys(save.missions)) {
      if (key.startsWith(DAILY_MISSION_PREFIX) && !live.has(key)) delete save.missions[key];
    }
    return [...MISSION_CATALOG, ...today];
  };

  const missionViews = (): MissionProgressView[] =>
    activeMissions().map((m) => {
      const entry = save.missions[m.id] ?? { current: 0, completed: false, claimed: false };
      return { ...m, ...entry };
    });

  const trackMissions = (updates: Array<{ metric: MissionMetric; value: number }>) => {
    const completed: string[] = [];
    let changed = false;
    for (const m of activeMissions()) {
      const entry = save.missions[m.id] ?? { current: 0, completed: false, claimed: false };
      if (entry.completed) continue;
      let current = entry.current;
      for (const update of updates) {
        if (update.metric !== m.metric) continue;
        current =
          m.metric === 'REACH_LEVEL'
            ? Math.max(current, update.value)
            : current + Math.max(0, Math.floor(update.value));
      }
      current = Math.min(current, m.target);
      if (current === entry.current) continue;
      changed = true;
      save.missions[m.id] = { current, completed: current >= m.target, claimed: false };
      if (current >= m.target) completed.push(m.id);
    }
    if (changed) {
      send('mission_updated', {
        playerId: me.playerId,
        missions: missionViews(),
        newlyCompletedIds: completed,
      });
    }
  };

  /** The progression report the house sends after XP or Velvet Cash moved. */
  const reportProgress = (reason: string, extra: { newlyUnlockedRooms?: RoomTierId[]; cashEarned?: number } = {}) => {
    send('progression_updated', {
      playerId: me.playerId,
      bankroll: save.bankroll,
      xp: save.xp,
      xpLevel: level(),
      xpToNextLevel: xpRemainingToNextLevel(save.xp),
      unlockedRooms: unlockedRoomsForLevel(level()),
      newlyUnlockedRooms: extra.newlyUnlockedRooms ?? [],
      unlockedCosmetics: [...save.unlockedCosmetics],
      newlyUnlockedCosmetics: [],
      cashBalance: save.cashBalance,
      ...(extra.cashEarned ? { cashEarned: extra.cashEarned } : {}),
      reason,
    });
  };

  /** Adds XP (boosted if the wheel granted one), pays N$15 per level gained and reports it. */
  const award = (xp: number, reason: string): number => {
    const boost = save.xpBoost && save.xpBoost.until > now() ? save.xpBoost.multiplier : 1;
    const gained = Math.max(0, Math.round(xp * boost));
    const levelBefore = level();
    const before = unlockedRoomsForLevel(levelBefore);
    save.xp += gained;
    const levelCash = velvetCashForLevels(levelBefore, level());
    save.cashBalance += levelCash;
    const rooms = unlockedRoomsForLevel(level());
    reportProgress(reason, { newlyUnlockedRooms: rooms.filter((r) => !before.includes(r)), cashEarned: levelCash });
    trackMissions([{ metric: 'REACH_LEVEL', value: level() }]);
    return gained;
  };

  /** Velvet Cash for a winning hand / round / spin (same rules as the online house). */
  const earnWinCash = (net: number, reason: string, jackpot = false) => {
    const cash = velvetCashForWin(net, { jackpot });
    if (cash <= 0) return;
    save.cashBalance += cash;
    reportProgress(`${reason}+cash`, { cashEarned: cash });
  };

  const summary = () => ({
    xp: save.xp,
    xpLevel: level(),
    xpToNextLevel: xpRemainingToNextLevel(save.xp),
    unlockedRooms: unlockedRoomsForLevel(level()),
    unlockedCosmetics: [...save.unlockedCosmetics],
    vipTier: vipNow(),
    dailyStreak: save.dailyStreak,
    ...(save.lastWheelSpinAt === null ? {} : { lastWheelSpinAt: save.lastWheelSpinAt }),
    freeSpinsRemaining: save.freeSpins,
    cashBalance: save.cashBalance,
  });

  /** Every winning hand / round / spin: chip missions plus the Velvet Cash it earns. */
  const won = (net: number, reason = 'win', jackpot = false) => {
    if (net <= 0) return;
    trackMissions([{ metric: 'CHIPS_WON_TOTAL', value: net }]);
    earnWinCash(net, reason, jackpot);
  };

  // ---------------- the floor ----------------

  const scale = () => ROOM_TIER_RULES[tier].stakeScale;
  const tableId = (game: string) => `${SOLO_ROOM_CODE[tier]}:${game}-1`;
  const machineTableId = (machine: string) => `${SOLO_ROOM_CODE[tier]}:${machine}`;

  // ---------------- sealed seeds ----------------

  const sealedFor = (game: FairGame): FairSeedCommitment => {
    let seed = sealed.get(game);
    if (!seed) sealed.set(game, (seed = createFairSeedCommitment()));
    return seed;
  };
  const nextNonce = (game: FairGame) => (save.nonces[game] ?? 0) + 1;

  /** Publishes the hash the next round of `game` will be played with. */
  const announce = (game: FairGame) => {
    const slot = slotMachineId(game) !== null;
    const targetTableId =
      game === 'wheel' ? 'wheel-1' : slot ? machineTableId(game) : tableId(game);
    send('seed_commitment', {
      tableId: targetTableId,
      handId: `${slot ? 'slot' : game}-next:${me.playerId}`,
      nonce: nextNonce(game),
      serverSeedHash: sealedFor(game).serverSeedHash,
    });
  };
  const announceAll = () => {
    for (const game of [...SLOT_MACHINE_IDS, 'baccarat', 'dice', 'wheel', 'hilo'] as const) announce(game);
    // A ladder left open in this browser is picked up where it stood.
    if (save.hilo) sendHiLo();
  };

  const sendHiLo = () => {
    if (save.hilo) send('hilo_state', { ...viewHiLo(save.hilo), newBalance: save.bankroll });
  };

  /** A seed is good for one round. */
  const spend = (game: FairGame) => {
    save.nonces[game] = nextNonce(game);
    sealed.delete(game);
  };

  const lastBanterAt = new Map<string, number>();

  const feltHost: FeltHost = {
    now,
    rng,
    after,
    cancel,
    emit: send,
    shuffle: options.shuffle ?? webShuffle,
    hero: () => ({
      ...me,
      xpLevel: level(),
      equippedCosmetics: { ...save.equipped },
      drink: heldDrink(),
    }),
    walletBalance: () => save.bankroll,
    walletAdd: (amount) => {
      save.bankroll += amount;
    },
    floorChanged: () => floorChanged(),
    handSettled: ({ won: isWin, net }) => {
      const xp = award(computeHandXp({ won: isWin, netChipsWon: net, roomTier: tier }), 'hand');
      if (isWin) trackMissions([{ metric: 'HANDS_WON_TOTAL', value: 1 }]);
      won(net, 'hand');
      return { xp, summary: summary() };
    },
    banter: (tid, seat, trigger: BanterTrigger) => {
      if (!seat.profile || !seat.playerId) return;
      const t = now();
      const prev = lastBanterAt.get(tid) ?? 0;
      if (t - prev < 8_000) return;
      const slug = seat.playerId.replace(/^npc:/, '');
      const line = pickBanter(seat.profile, trigger, rng, 0.35, slug);
      if (!line) return;
      lastBanterAt.set(tid, t);
      send('chat_message', {
        id: `solo-banter:${t}:${seat.seatIndex}`,
        roomCode: SOLO_ROOM_CODE[tier],
        tableId: tid,
        playerId: seat.playerId,
        displayName: seat.displayName,
        isBot: true,
        message: line,
        ts: t,
      });
    },
  };

  const openTables = () => {
    const k = scale();
    const base = { gridY: 4, maxBuyIn: 20_000 * k };
    const regulars = SOLO_REGULARS;
    const tpVariant = tier === 'onyx-lounge' ? 'HUKAM' : tier === 'apex-penthouse' ? 'MUFLIS' : 'CLASSIC';
    felts.set(
      tableId('teen-patti'),
      new TeenPattiFelt(
        {
          ...base,
          tableId: tableId('teen-patti'),
          label: 'Teen Patti Parlor',
          gameType: 'teen-patti',
          maxSeats: 5,
          minBet: 20 * k,
          maxBet: 2_560 * k,
          minBuyIn: 200 * k,
          gridX: 4,
          botSeats: [1, 3],
          teenPattiVariant: tpVariant,
        },
        feltHost,
        regulars.slice(0, 2)
      )
    );
    felts.set(
      tableId('poker'),
      new HoldemFelt(
        {
          ...base,
          tableId: tableId('poker'),
          label: "Hold'em Noir",
          gameType: 'poker',
          maxSeats: 6,
          minBet: 20 * k,
          maxBet: 20_000 * k,
          minBuyIn: 400 * k,
          gridX: 12,
          botSeats: [1, 3, 4],
        },
        feltHost,
        regulars.slice(2, 5)
      )
    );
    felts.set(
      tableId('blackjack'),
      new BlackjackFelt(
        {
          ...base,
          tableId: tableId('blackjack'),
          label: 'Blackjack Lounge',
          gameType: 'blackjack',
          maxSeats: 5,
          minBet: 20 * k,
          maxBet: 2_000 * k,
          minBuyIn: 200 * k,
          maxBuyIn: 50_000 * k,
          gridX: 20,
          botSeats: [2],
        },
        feltHost,
        regulars.slice(5, 6)
      )
    );
  };

  const walletTable = (
    id: string,
    game: 'slots' | 'roulette',
    label: string,
    limits: { minBet: number; maxBet: number },
    gridX: number,
    maxSeats: number
  ): TableSummary => ({
    tableId: id,
    label,
    gameType: game,
    phase: game === 'roulette' ? (roulette.settled ? 'POT_SETTLEMENT' : 'BETTING') : 'IDLE',
    pot: game === 'roulette' ? roulette.bets.reduce((sum, b) => sum + b.amount, 0) : 0,
    occupiedSeats: game === 'roulette' && roulette.bets.length > 0 ? 1 : 0,
    maxSeats,
    minBet: limits.minBet * scale(),
    maxBet: limits.maxBet * scale(),
    gridX,
    gridY: 11,
  });

  const lobbyState = (): LobbyStateEvent => {
    refreshDay();
    const seatedAt = [...felts.values()].find((f) => f.heroSeatIndex() !== null);
    const hero: FloorPlayer = {
      ...me,
      ...position,
      xpLevel: level(),
      equippedCosmetics: { ...save.equipped },
      seatedTableId: seatedAt?.config.tableId ?? null,
      seatIndex: seatedAt?.heroSeatIndex() ?? null,
      loungeSpotId: loungeSpot?.spotId ?? null,
      heldDrinkId: heldDrink()?.drinkId ?? null,
    };
    const regulars: FloorPlayer[] = [...felts.values()].flatMap((felt) =>
      felt.seats
        .filter((s) => s.profile !== null && s.playerId !== null && !s.playerId.startsWith('left:'))
        .map((s) => ({
          playerId: s.playerId!,
          displayName: s.displayName,
          avatarPreset: s.avatarPreset,
          gridX: felt.config.gridX,
          gridY: felt.config.gridY + 2,
          facing: 'N' as const,
          xpLevel: s.xpLevel,
          seatedTableId: felt.config.tableId,
          seatIndex: s.seatIndex,
          isBot: true,
        }))
    );
    const room = ROOM_TIERS.find((t) => t.id === tier)!;
    return {
      roomCode: SOLO_ROOM_CODE[tier],
      lobbyName: `Solo House · ${room.name}`,
      lobbyType: 'public',
      roomTier: tier,
      isHost: false,
      hostPlayerId: null,
      players: [hero, ...regulars],
      tables: [
        ...[...felts.values()].map((f) => f.summary()),
        ...SLOT_MACHINE_IDS.map((machine, i) =>
          walletTable(
            machineTableId(machine),
            'slots',
            `Vintage Noir Slots ${SLOT_NUMERAL[i]}`,
            SLOT_LIMITS,
            11 + i,
            0
          )
        ),
        walletTable(tableId('roulette'), 'roulette', 'European Roulette', ROULETTE_LIMITS, 20, 8),
      ],
      yourPlayerId: me.playerId,
      yourChips: save.bankroll,
      yourXp: save.xp,
      yourXpLevel: level(),
      xpToNextLevel: xpRemainingToNextLevel(save.xp),
      unlockedRooms: unlockedRoomsForLevel(level()),
      unlockedCosmetics: [...save.unlockedCosmetics],
      equippedCosmetics: { ...save.equipped },
      missions: missionViews(),
      freeSpinsRemaining: save.freeSpins,
      walletChips: save.bankroll,
      yourCash: save.cashBalance,
      dailyStreak: save.dailyStreak,
      ...(save.lastWheelSpinAt === null ? {} : { lastWheelSpinAt: save.lastWheelSpinAt }),
      ...(save.vipPass === 'bronze' ? {} : { vipPassTier: save.vipPass }),
      ...(save.account ? { accountHandle: save.account.handle } : {}),
    };
  };

  /** Coalesced: one fresh floor per tick, however many things changed. */
  const floorChanged = () => {
    if (!joined || lobbyQueued) return;
    lobbyQueued = true;
    post(() => {
      lobbyQueued = false;
      if (joined) dispatch('lobby_state', structuredClone(lobbyState()));
    });
  };

  // ---------------- lounge & stage ----------------

  const sendLounge = () =>
    send('lounge_occupancy', {
      roomCode: SOLO_ROOM_CODE[tier],
      spots: LOUNGE_SPOT_IDS.map((spotId) =>
        loungeSpot?.spotId === spotId
          ? {
              spotId,
              playerId: me.playerId,
              displayName: me.displayName,
              since: loungeSpot.since,
            }
          : { spotId, playerId: null }
      ),
    });

  const stageState = (): StageShowStateEvent => {
    const act = JAZZ_SHOW_ACTS[stage.act % JAZZ_SHOW_ACTS.length]!;
    const step = STAGE_PHASES[stage.step]!;
    return {
      roomCode: SOLO_ROOM_CODE[tier],
      actId: act.actId,
      title: act.title,
      artist: act.artist,
      genre: act.genre,
      phase: step.phase,
      soloInstrument: act.soloInstrument,
      bpm: Math.max(40, act.bpm + step.bpmShift),
      startedAt: stage.startedAt,
      endsAt: stage.endsAt,
      applauseCount: stage.applause,
      totalTips: stage.tips,
      topTipperName: stage.top,
    };
  };

  const playStage = () => {
    const step = STAGE_PHASES[stage.step]!;
    if (stage.step === 0) {
      Object.assign(stage, { startedAt: now(), applause: 0, tips: 0, top: null, mine: 0 });
      stage.endsAt = now() + STAGE_PHASES.reduce((sum, p) => sum + p.ms, 0);
    } else if (step.phase !== 'INTERMISSION') {
      // The room shows its appreciation between solos.
      stage.applause += 1 + Math.floor(rng() * 3);
    }
    send('stage_show_state', stageState());
    after('stage', step.ms, () => {
      stage.step = (stage.step + 1) % STAGE_PHASES.length;
      if (stage.step === 0) stage.act += 1;
      playStage();
    });
  };

  const openRoom = () => {
    openTables();
    newRouletteRound();
    stage.step = 0;
  };

  const closeRoom = () => {
    for (const felt of felts.values()) felt.dispose();
    felts.clear();
    // Unspun chips come back off the roulette felt.
    save.bankroll += rouletteStaked();
    roulette.bets = [];
    roulette.viewing = false;
    for (const key of [...timers.keys()]) cancel(key);
    loungeSpot = null;
    joined = false;
  };

  const enterRoom = () => {
    joined = true;
    floorChanged();
    sendLounge();
    announceAll();
    playStage();
  };

  // ---------------- roulette ----------------

  const rouletteSnapshot = (): TableSnapshotEvent => ({
    tableId: tableId('roulette'),
    gameType: 'roulette',
    handId: roulette.roundId,
    phase: roulette.settled ? 'POT_SETTLEMENT' : 'BETTING',
    pot: roulette.bets.reduce((sum, b) => sum + b.amount, 0),
    sidePots: [],
    dealerSeatIndex: -1,
    activeSeatIndex: -1,
    turnExpiresAtMs: 0,
    communityCards: [],
    seats: [],
    spectatorCount: roulette.viewing ? 1 : 0,
    isSpectator: roulette.bets.length === 0,
    minBet: ROULETTE_LIMITS.minBet * scale(),
    maxBet: ROULETTE_LIMITS.maxBet * scale(),
    currentStake: 0,
    serverSeedHash: roulette.seed.serverSeedHash,
    rouletteBets: roulette.bets.map((b) => ({
      ...b,
      playerId: me.playerId,
      displayName: me.displayName,
    })),
    rouletteHistory: roulette.history,
  });

  const sendRoulette = () => {
    if (roulette.viewing) send('table_snapshot', rouletteSnapshot());
  };

  function newRouletteRound(): void {
    roulette.round += 1;
    roulette.roundId = `${tableId('roulette')}-${now()}-${roulette.round}`;
    roulette.seed = createFairSeedCommitment();
    roulette.bets = [];
    roulette.settled = false;
  }

  const layRouletteBets = (bets: readonly RouletteBet[]): Refusal | null => {
    if (roulette.settled) return refuse('INVALID_STATE', 'No more bets: the wheel has spun');
    if (roulette.bets.length + bets.length > ROULETTE_LIMITS.maxBets) {
      return refuse('INVALID_ACTION', `At most ${ROULETTE_LIMITS.maxBets} bets per spin`);
    }
    for (const bet of bets) {
      if (!isLegalRouletteBet(bet.betType, bet.numbers)) {
        return refuse('INVALID_INPUT', 'That is not a bet the felt takes');
      }
      if (
        !isAmount(bet.amount) ||
        bet.amount < ROULETTE_LIMITS.minBet * scale() ||
        bet.amount > ROULETTE_LIMITS.maxBet * scale()
      ) {
        return refuse('INVALID_INPUT', 'Outside the table limits');
      }
    }
    const total = bets.reduce((sum, b) => sum + b.amount, 0);
    if (total > save.bankroll) return refuse('INSUFFICIENT_CHIPS', 'Not enough Velvet Chips');
    save.bankroll -= total;
    const first = roulette.bets.length === 0;
    for (const bet of bets) {
      roulette.bets.push({
        betType: bet.betType,
        numbers: normalizeBetNumbers(bet.betType, bet.numbers),
        amount: bet.amount,
      });
      send('table_chip_event', {
        tableId: tableId('roulette'),
        handId: roulette.roundId,
        seatIndex: -1,
        playerId: me.playerId,
        isBot: false,
        action: 'BET',
        amount: bet.amount,
        potAfter: roulette.bets.reduce((sum, b) => sum + b.amount, 0),
        ts: now(),
      });
    }
    if (first) after('wheel', ROULETTE_WINDOW_MS, () => void spinWheel(''));
    sendRoulette();
    floorChanged();
    return null;
  };

  const spinWheel = (clientSeed: string): Refusal | null => {
    if (roulette.settled) return refuse('INVALID_STATE', 'The wheel is already spinning');
    if (roulette.bets.length === 0) return refuse('INVALID_STATE', 'No bets on the felt yet');
    cancel('wheel');
    const { serverSeed, serverSeedHash } = roulette.seed;
    const cleanSeed = sanitizeClientSeedWeb(clientSeed, 'seat-0-default');
    const seatClientSeeds = [{ seatIndex: 0, playerId: me.playerId, clientSeed: cleanSeed }];
    const concat = concatenateClientSeedsWeb(seatClientSeeds);
    const winning = new PureHmacSha512Stream(serverSeed, concat, roulette.round).nextInt(37);
    const color = colorOf(winning);
    const bets = roulette.bets.map((b) => ({
      ...b,
      playerId: me.playerId,
      displayName: me.displayName,
      payout: rouletteBetWins(b.betType, b.numbers, winning)
        ? b.amount * (payoutOdds(b.betType) + 1)
        : 0,
    }));
    const staked = bets.reduce((sum, b) => sum + b.amount, 0);
    const paid = bets.reduce((sum, b) => sum + b.payout, 0);
    roulette.settled = true;
    roulette.lastBets = roulette.bets.map((b) => ({ ...b }));
    save.bankroll += paid;
    roulette.history = [{ number: winning, color }, ...roulette.history].slice(0, 12);
    send('roulette_result', {
      tableId: tableId('roulette'),
      roundId: roulette.roundId,
      winningNumber: winning,
      winningColor: color,
      totalPayouts: { [me.playerId]: paid },
      bets,
      serverSeedHash,
      serverSeed,
      nonce: roulette.round,
      seatClientSeeds,
      newBalances: { [me.playerId]: save.bankroll },
      ts: now(),
    });
    sendRoulette();
    award(computeHandXp({ won: paid > staked, netChipsWon: paid - staked, roomTier: tier }), 'roulette');
    won(paid - staked, 'roulette');
    floorChanged();
    after('wheel', ROULETTE_SETTLE_MS, () => {
      newRouletteRound();
      sendRoulette();
      floorChanged();
    });
    return null;
  };

  // ---------------- wallet games ----------------

  const checkStakes = (
    bets: ReadonlyArray<{ amount: number }>,
    limits: { minBet: number; maxBet: number }
  ): Refusal | null => {
    if (!Array.isArray(bets) || bets.length === 0) return refuse('INVALID_INPUT', 'Place a bet first');
    const min = limits.minBet * scale();
    const max = limits.maxBet * scale();
    if (bets.some((b) => !isAmount(b.amount) || b.amount < min || b.amount > max)) {
      return refuse('INVALID_INPUT', `Each bet must be ${min}–${max}`);
    }
    return bets.reduce((sum, b) => sum + b.amount, 0) > save.bankroll
      ? refuse('INSUFFICIENT_CHIPS', 'Not enough Velvet Chips')
      : null;
  };

  const settleWalletGame = (net: number, reason: string) => {
    save.bankroll += net;
    award(computeHandXp({ won: net > 0, netChipsWon: net, roomTier: tier }), reason);
    if (net > 0) trackMissions([{ metric: 'HANDS_WON_TOTAL', value: 1 }]);
    won(net, reason);
    floorChanged();
  };

  const seatedFelt = (id: string): SoloFelt | Refusal =>
    felts.get(id) ?? refuse('TABLE_NOT_FOUND', 'No such table');
  const onFelt = (id: string, run: (felt: SoloFelt) => Refusal | null): Refusal | null => {
    const felt = seatedFelt(id);
    return 'code' in felt ? felt : run(felt);
  };

  // ---------------- intents ----------------

  const intents: IntentHandlers = {
    join_lobby: (p) => {
      me.playerId = p.playerId || me.playerId;
      me.displayName = p.displayName || me.displayName;
      me.avatarPreset = p.avatarPreset || me.avatarPreset;
      if (!joined) {
        if (p.roomTier && unlockedRoomsForLevel(level()).includes(p.roomTier)) tier = p.roomTier;
        openRoom();
        enterRoom();
      } else {
        floorChanged();
      }
    },
    create_private_lobby: () => refuse('INVALID_ACTION', 'Private rooms need the live house'),
    leave_lobby: () => closeRoom(),
    enter_room_tier: (p) => {
      const room = ROOM_TIERS.find((t) => t.id === p.roomTier);
      if (!room) return refuse('ROOM_NOT_FOUND', 'No such floor');
      if (level() < room.requiredLevel) {
        return refuse('LEVEL_TOO_LOW', `${room.name} requires XP Level ${room.requiredLevel}`);
      }
      if (save.bankroll < room.minBankroll) {
        return refuse(
          'BANKROLL_TOO_LOW',
          `${room.name} requires ${room.minBankroll.toLocaleString()} Velvet Chips`
        );
      }
      closeRoom();
      tier = room.id;
      openRoom();
      enterRoom();
    },
    sync_state: (p) => {
      floorChanged();
      sendLounge();
      announceAll();
      send('stage_show_state', stageState());
      if (p.tableId === tableId('roulette')) sendRoulette();
      else if (p.tableId) felts.get(p.tableId)?.sync();
    },
    player_move: (p) => {
      Object.assign(position, { gridX: p.gridX, gridY: p.gridY, facing: p.facing, pos3d: p.pos3d });
    },
    floor_emote: (p) =>
      send('floor_emote', {
        playerId: me.playerId,
        displayName: me.displayName,
        emoteCode: p.emoteCode,
        message: p.message,
        ts: now(),
      }),

    // ---- seated tables ----
    sit_at_seat: (p) => {
      if ([...felts.values()].some((f) => f.heroSeatIndex() !== null)) {
        return refuse('ALREADY_SEATED', 'Stand up first');
      }
      const refusal = onFelt(p.tableId, (f) => f.sit(p.seatIndex, p.buyInChips, p.clientSeed));
      // Taking a table chair gives up the lounge seat.
      if (!refusal && loungeSpot) {
        loungeSpot = null;
        sendLounge();
      }
      return refusal;
    },
    leave_seat: (p) => onFelt(p.tableId, (f) => f.leaveSeat()),
    spectate_table: (p) => {
      if (p.tableId === tableId('roulette')) {
        roulette.viewing = p.active;
        sendRoulette();
        return null;
      }
      return onFelt(p.tableId, (f) => {
        f.spectate(p.active);
        return null;
      });
    },
    place_bet: (p) => onFelt(p.tableId, (f) => f.placeBet(p.amount)),
    deal_cards: (p) => onFelt(p.tableId, (f) => f.dealRequest(p.clientSeed)),
    player_action: (p) => onFelt(p.tableId, (f) => f.action(p)),
    sideshow_respond: (p) => onFelt(p.tableId, (f) => f.respondSideshow(p.accept)),
    toggle_sit_out: (p) => onFelt(p.tableId, (f) => f.toggleSitOut(p.sitOut)),
    table_rebuy: (p) => onFelt(p.tableId, (f) => f.rebuy(p.amount)),
    queue_for_seat: (p) => {
      if (!p.join) {
        cancel(`queue:${p.tableId}`);
        return null;
      }
      return onFelt(p.tableId, (felt) => {
        after(`queue:${p.tableId}`, 2500, () => {
          const seat =
            felt.seats.find((s) => s.playerId === null) ??
            (felt.isHandInProgress() ? undefined : felt.seats.find((s) => s.profile !== null));
          if (!seat) return;
          send('seat_open_offer', {
            tableId: p.tableId,
            seatIndex: seat.seatIndex,
            expiresAtMs: now() + 20_000,
          });
        });
        return null;
      });
    },

    // ---- slots & roulette ----
    slot_spin: (p) => {
      const machine = slotMachineId(p.machineId);
      if (!machine || (p.machineId !== machine && p.machineId !== machineTableId(machine))) {
        return refuse('TABLE_NOT_FOUND', 'No such machine');
      }
      refreshDay();
      const limits = { min: SLOT_LIMITS.minBet * scale(), max: SLOT_LIMITS.maxBet * scale() };
      if (p.useFreeSpin) {
        if (save.freeSpins <= 0) return refuse('INVALID_STATE', 'No daily free spins remaining');
      } else {
        if (!isAmount(p.betAmount) || p.betAmount < limits.min || p.betAmount > limits.max) {
          return refuse('INVALID_INPUT', `Machine limits ${limits.min}–${limits.max}`);
        }
        if (p.betAmount > save.bankroll) return refuse('INSUFFICIENT_CHIPS', 'Not enough Velvet Chips');
      }
      const bet = p.useFreeSpin ? SOLO_FREE_SPIN_BET * scale() : p.betAmount;
      const { serverSeed, serverSeedHash } = sealedFor(machine);
      const nonce = nextNonce(machine);
      const usedSeed = (p.clientSeed ?? '').trim().slice(0, 64) || `slot-${me.playerId}`;
      const reels = spinReels(new PureHmacSha512Stream(serverSeed, usedSeed, nonce));
      spend(machine);
      const { payout, isJackpot } = slotPayout(reels, bet);
      if (p.useFreeSpin) save.freeSpins -= 1;
      else save.bankroll -= bet;
      save.bankroll += payout;
      send('slot_spin_result', {
        machineId: p.machineId,
        spinId: `${p.machineId}-${now()}-${nonce}`,
        reels,
        betAmount: bet,
        payout,
        isJackpot,
        usedFreeSpin: p.useFreeSpin,
        freeSpinsRemaining: save.freeSpins,
        newBalance: save.bankroll,
        serverSeedHash,
        serverSeed,
        clientSeed: usedSeed,
        nonce,
      });
      announce(machine);
      award(computeSlotXp({ betAmount: bet, payout, roomTier: tier }), 'slots');
      trackMissions([{ metric: 'SLOT_SPINS_TOTAL', value: 1 }]);
      won(payout - (p.useFreeSpin ? 0 : bet), 'slots', isJackpot);
    },
    roulette_bet: (p) => {
      if (p.tableId !== tableId('roulette')) return refuse('TABLE_NOT_FOUND', 'No such wheel');
      return layRouletteBets([p]);
    },
    roulette_spin: (p) => spinWheel(p.clientSeed ?? ''),
    roulette_clear_bets: () => {
      if (roulette.settled) return refuse('INVALID_STATE', 'No more bets: the wheel has spun');
      save.bankroll += rouletteStaked();
      roulette.bets = [];
      cancel('wheel');
      sendRoulette();
      floorChanged();
    },
    roulette_undo_bet: () => {
      if (roulette.settled) return refuse('INVALID_STATE', 'No more bets: the wheel has spun');
      const bet = roulette.bets.pop();
      if (!bet) return refuse('INVALID_ACTION', 'Nothing to take back');
      save.bankroll += bet.amount;
      if (roulette.bets.length === 0) cancel('wheel');
      sendRoulette();
      floorChanged();
    },
    roulette_rebet: () => {
      if (roulette.lastBets.length === 0) return refuse('INVALID_ACTION', 'No previous bets to repeat');
      // Asking again before the felt clears opens the next round at once.
      if (roulette.settled) {
        cancel('wheel');
        newRouletteRound();
      }
      return layRouletteBets(roulette.lastBets);
    },

    // ---- baccarat, dice & the daily wheel ----
    hilo_play: (p) => {
      const open = save.hilo?.status === 'playing' ? save.hilo : null;
      if (p.action === 'start') {
        if (open) return refuse('INVALID_STATE', 'Finish the open round first');
        const refusal = checkStakes([{ amount: p.stake ?? 0 }], HILO_LIMITS);
        if (refusal) return refusal;
        if (p.stake! > save.bankroll) return refuse('INSUFFICIENT_CHIPS', 'Not enough chips for that stake');
        save.hilo = startHiLo({
          stake: p.stake!,
          ...sealedFor('hilo'),
          clientSeed: p.clientSeed ?? 'hilo',
          nonce: nextNonce('hilo'),
        });
        save.bankroll -= p.stake!;
        spend('hilo');
        sendHiLo();
        announce('hilo');
        floorChanged();
        persist();
        return;
      }
      if (!open) return refuse('INVALID_STATE', 'No Hi-Lo round is open');
      if (p.action === 'cashout' && open.climbed.length === 0) {
        return refuse('INVALID_STATE', 'Climb a rung before cashing out');
      }
      save.hilo = p.action === 'cashout' ? cashOutHiLo(open) : guessHiLo(open, p.action);
      if (save.hilo.status === 'playing') {
        sendHiLo();
        persist();
        return;
      }
      // The stake already left the bankroll: put it back, then book the round's net result.
      const { pot, stake } = save.hilo;
      save.bankroll += stake;
      settleWalletGame(pot - stake, 'hilo');
      sendHiLo();
      persist();
    },

    baccarat_play: (p) => {
      const refusal = checkStakes(p.bets, BACCARAT_LIMITS);
      if (refusal) return refusal;
      const round = playBaccaratRound({
        ...sealedFor('baccarat'),
        bets: p.bets,
        clientSeed: p.clientSeed,
        nonce: nextNonce('baccarat'),
      });
      if (!round.ok) return refuse('INVALID_INPUT', round.message);
      spend('baccarat');
      const { fairness, ...coup } = round.value;
      send('baccarat_result', {
        ...coup,
        ...fairness,
        roundId: `bac-${now()}-${fairness.nonce}`,
        tableId: p.tableId,
        newBalance: save.bankroll + coup.netChipDelta,
        ts: now(),
      });
      announce('baccarat');
      settleWalletGame(coup.netChipDelta, 'baccarat');
    },
    dice_play: (p) => {
      const refusal = checkStakes(p.bets, DICE_LIMITS);
      if (refusal) return refusal;
      const roll = rollNoirDice({
        ...sealedFor('dice'),
        bets: p.bets,
        clientSeed: p.clientSeed,
        nonce: nextNonce('dice'),
      });
      if (!roll.ok) return refuse('INVALID_INPUT', roll.message);
      spend('dice');
      const { fairness, ...result } = roll.value;
      send('dice_result', {
        ...result,
        ...fairness,
        roundId: `dice-${now()}-${fairness.nonce}`,
        tableId: p.tableId,
        newBalance: save.bankroll + result.netChipDelta,
        ts: now(),
      });
      announce('dice');
      settleWalletGame(result.netChipDelta, 'dice');
    },
    daily_wheel_spin: (p) => {
      refreshDay();
      const at = now();
      const commit = sealedFor('wheel');
      const nonce = nextNonce('wheel');
      const spin = spinLuckyWheel({
        lastSpinAt: save.lastWheelSpinAt,
        clientSeed: p.clientSeed,
        nonce,
        serverSeed: commit.serverSeed,
        serverSeedHash: commit.serverSeedHash,
        nowMs: at,
      });
      if (!spin.ok) return refuse('RATE_LIMITED', spin.message);
      spend('wheel');
      const { segment, fairness } = spin.value;
      const bonus = vipTierInfo(vipNow()).wheelBonusPct;
      const chips = Math.floor(segment.chips * (1 + bonus / 100));
      save.dailyStreak =
        save.lastWheelSpinAt !== null && at - save.lastWheelSpinAt <= 2 * DAY_MS
          ? save.dailyStreak + 1
          : 1;
      save.lastWheelSpinAt = at;
      save.bankroll += chips;
      // Every spin also pays a small Velvet Cash bonus (N$5-20, more for a streak).
      const cash = velvetCashForWheel({ dailyStreak: save.dailyStreak, prizeKind: segment.kind });
      save.cashBalance += cash;
      save.freeSpins += segment.freeSpins;
      if (segment.xpBoostDurationMs > 0) {
        save.xpBoost = { multiplier: segment.xpMultiplier, until: at + segment.xpBoostDurationMs };
      }
      send('daily_wheel_result', {
        segmentIndex: segment.index,
        segmentId: segment.id,
        label: segment.label,
        kind: segment.kind,
        chips,
        freeSpins: segment.freeSpins,
        xpMultiplier: segment.xpMultiplier,
        xpBoostDurationMs: segment.xpBoostDurationMs,
        landingAngleDeg: spin.value.landingAngleDeg,
        newBalance: save.bankroll,
        cash,
        cashBalance: save.cashBalance,
        freeSpinsRemaining: save.freeSpins,
        dailyStreak: save.dailyStreak,
        nextSpinAvailableAt: spin.value.nextSpinAvailableAt,
        serverSeedHash: fairness.serverSeedHash,
        serverSeed: fairness.serverSeed,
        clientSeed: fairness.clientSeed,
        nonce: fairness.nonce,
        ts: at,
      });
      announce('wheel');
      floorChanged();
    },

    // ---- the bar ----
    order_bar_drink: (p) => {
      if (!isBarDrinkId(p.drinkId)) return refuse('INVALID_INPUT', 'Not on the menu');
      const drink = BAR_DRINK_MENU[p.drinkId];
      const cost = barPrice(drink.cost);
      if (cost > save.bankroll) return refuse('INSUFFICIENT_CHIPS', 'Not enough for that glass');
      save.bankroll -= cost;
      save.drink = { drinkId: drink.id, sipsLeft: drink.sips, expiresAt: now() + drink.durationMs };
      send('bar_drink_served', {
        playerId: me.playerId,
        displayName: me.displayName,
        drinkId: drink.id,
        drinkName: drink.name,
        cost,
        newBalance: save.bankroll,
        ts: now(),
      });
      award(drink.xp, 'bar');
      trackMissions([{ metric: 'BAR_DRINKS_ORDERED', value: 1 }]);
      floorChanged();
    },
    order_bar_round: (p) => {
      if (!isBarDrinkId(p.drinkId)) return refuse('INVALID_INPUT', 'Not on the menu');
      const drink = BAR_DRINK_MENU[p.drinkId];
      const here = lobbyState().players.filter(
        (q) => q.isBot && (!p.tableId || q.seatedTableId === p.tableId)
      );
      const guests = p.recipientPlayerIds ?? here.slice(0, 3).map((q) => q.playerId);
      const recipients = [...new Set([me.playerId, ...guests])];
      const total = barPrice(drink.cost) * recipients.length;
      if (total > save.bankroll) return refuse('INSUFFICIENT_CHIPS', `A round costs ${total} chips`);
      save.bankroll -= total;
      save.drink = { drinkId: drink.id, sipsLeft: drink.sips, expiresAt: now() + drink.durationMs };
      send('bar_round_served', {
        buyerPlayerId: me.playerId,
        buyerDisplayName: me.displayName,
        drinkId: drink.id,
        drinkName: drink.name,
        recipientPlayerIds: recipients,
        totalCost: total,
        newBalance: save.bankroll,
        toastLine: drink.toastLine,
        tableId: p.tableId,
        ts: now(),
      });
      award(drink.xp, 'bar');
      trackMissions([{ metric: 'BAR_DRINKS_ORDERED', value: 1 }]);
      floorChanged();
    },
    sip_drink: () => {
      const drink = heldDrink();
      if (!drink) return refuse('INVALID_STATE', 'Your glass is empty');
      drink.sipsLeft -= 1;
      const finished = drink.sipsLeft <= 0;
      send('drink_sipped', {
        playerId: me.playerId,
        displayName: me.displayName,
        drinkId: drink.drinkId,
        sipsLeft: Math.max(0, drink.sipsLeft),
        finished,
        ts: now(),
      });
      if (finished) {
        save.drink = null;
        floorChanged();
      }
    },
    toast_glass: (p) => {
      const drink = heldDrink();
      send('glass_toasted', {
        playerId: me.playerId,
        displayName: me.displayName,
        drinkName: drink ? BAR_DRINK_MENU[drink.drinkId].name : undefined,
        tableId: p.tableId,
        ts: now(),
      });
      const felt = p.tableId ? felts.get(p.tableId) : undefined;
      const friend = felt?.seats.find((s) => s.profile !== null && s.playerId !== null);
      if (friend) {
        after('toast', 900, () =>
          send('glass_toasted', {
            playerId: friend.playerId!,
            displayName: friend.displayName,
            tableId: p.tableId,
            ts: now(),
          })
        );
      }
    },

    // ---- lounge & stage ----
    sit_lounge: (p) => {
      if (!LOUNGE_SPOT_IDS.includes(p.spotId)) return refuse('INVALID_INPUT', 'No such seat');
      if ([...felts.values()].some((f) => f.heroSeatIndex() !== null)) {
        return refuse('ALREADY_SEATED', 'Leave your table seat first');
      }
      loungeSpot = { spotId: p.spotId, since: now() };
      sendLounge();
    },
    leave_lounge: () => {
      if (!loungeSpot) return refuse('INVALID_STATE', 'You are not sitting in the lounge');
      loungeSpot = null;
      sendLounge();
    },
    stage_tip: (p) => {
      const { min, max } = STAGE_TIP_LIMITS;
      if (!isAmount(p.amount) || p.amount < min || p.amount > max) {
        return refuse('INVALID_INPUT', `Tip ${min}–${max} chips`);
      }
      if (STAGE_PHASES[stage.step]!.phase === 'INTERMISSION') {
        return refuse('INVALID_STATE', 'The band is on a break');
      }
      if (p.amount > save.bankroll) return refuse('INSUFFICIENT_CHIPS', 'Not enough Velvet Chips');
      save.bankroll -= p.amount;
      stage.tips += p.amount;
      stage.mine += p.amount;
      stage.top = me.displayName;
      send('stage_tipped', {
        playerId: me.playerId,
        displayName: me.displayName,
        amount: p.amount,
        totalTips: stage.tips,
        topTipperName: stage.top,
        newBalance: save.bankroll,
        ts: now(),
      });
      award(computeDealerTipXp(p.amount), 'stage-tip');
      floorChanged();
    },
    stage_applaud: () => {
      stage.applause += 1;
      send('stage_applauded', {
        playerId: me.playerId,
        displayName: me.displayName,
        applauseCount: stage.applause,
        ts: now(),
      });
    },
    tip_dealer: (p) => {
      if (!isAmount(p.amount) || p.amount > DEALER_TIP_RULES.maxTip) {
        return refuse('INVALID_INPUT', `Tip ${DEALER_TIP_RULES.minTip}–${DEALER_TIP_RULES.maxTip} chips`);
      }
      if (p.amount > save.bankroll) return refuse('INSUFFICIENT_CHIPS', 'Not enough Velvet Chips');
      save.bankroll -= p.amount;
      send('dealer_tipped', {
        tableId: p.tableId,
        playerId: me.playerId,
        displayName: me.displayName,
        amount: p.amount,
        newBalance: save.bankroll,
        ts: now(),
      });
      award(computeDealerTipXp(p.amount), 'dealer-tip');
      floorChanged();
    },
    table_chat: (p) => {
      const stamp = now();
      send('chat_message', {
        id: `solo-${stamp}-${(save.nonce += 1)}`,
        roomCode: p.roomCode,
        tableId: p.tableId,
        playerId: me.playerId,
        displayName: me.displayName,
        message: p.message,
        ts: stamp,
      });
      const bots = lobbyState().players.filter(
        (q) => q.isBot && (!p.tableId || q.seatedTableId === p.tableId)
      );
      const bot = bots[Math.floor(rng() * bots.length)];
      if (!bot || rng() > 0.5) return;
      after('chat', 1600, () =>
        send('chat_message', {
          id: `solo-${now()}-${(save.nonce += 1)}`,
          roomCode: p.roomCode,
          tableId: p.tableId,
          playerId: bot.playerId,
          displayName: bot.displayName,
          isBot: true,
          message: BANTER[Math.floor(rng() * BANTER.length)]!,
          ts: now(),
        })
      );
    },
    report_chat_message: () => {},

    // ---- wardrobe, shop, VIP & missions ----
    equip_cosmetic: (p) => {
      if (p.itemId === null) {
        delete save.equipped[p.slot];
      } else {
        if (!save.unlockedCosmetics.includes(p.itemId) || COSMETIC_CATALOG[p.itemId]?.slot !== p.slot) {
          return refuse('INVALID_ACTION', 'You do not own that piece');
        }
        save.equipped[p.slot] = p.itemId;
      }
      send('cosmetics_equipped', { playerId: me.playerId, equippedCosmetics: { ...save.equipped } });
      floorChanged();
    },
    shop_buy_cosmetic: (p) => {
      const check = checkCosmeticPurchase(
        { bankroll: save.bankroll, xpLevel: level(), unlockedCosmetics: save.unlockedCosmetics },
        p.itemId
      );
      if (!check.allowed) {
        return refuse(
          check.code === 'LEVEL_TOO_LOW' || check.code === 'INSUFFICIENT_CHIPS'
            ? check.code
            : 'INVALID_ACTION',
          check.reason
        );
      }
      save.bankroll -= check.item.price;
      save.unlockedCosmetics.push(check.item.id);
      if (p.equip) save.equipped[check.item.slot] = check.item.id;
      send('cosmetic_purchased', {
        playerId: me.playerId,
        item: check.item,
        newBalance: save.bankroll,
        unlockedCosmetics: [...save.unlockedCosmetics],
        equippedCosmetics: { ...save.equipped },
        ts: now(),
      });
      floorChanged();
    },
    vip_upgrade: (p) => {
      const current = vipNow();
      if (!p.targetTier) {
        send('vip_status', { playerId: me.playerId, vipTier: current, ts: now() });
        return;
      }
      const next = VIP_TIERS[VIP_TIERS.findIndex((t) => t.id === current) + 1];
      if (!next || next.id !== p.targetTier) {
        return refuse('INVALID_ACTION', `Club passes go one tier at a time; next is ${next?.name ?? 'none'}`);
      }
      const price = VIP_PASS_PRICES[next.id];
      if (price > save.bankroll) {
        return refuse('INSUFFICIENT_CHIPS', `The ${next.name} pass costs ${price.toLocaleString()} chips`);
      }
      save.bankroll -= price;
      save.vipPass = next.id;
      send('vip_status', {
        playerId: me.playerId,
        vipTier: next.id,
        previousTier: current,
        ts: now(),
      });
      floorChanged();
    },
    claim_mission: (p) => {
      const mission = activeMissions().find((m) => m.id === p.missionId);
      const entry = save.missions[p.missionId];
      if (!mission || !entry?.completed) return refuse('INVALID_STATE', 'That mission is not complete');
      if (entry.claimed) return refuse('INVALID_STATE', 'Already paid');
      entry.claimed = true;
      save.bankroll += mission.rewardChips;
      save.cashBalance += VELVET_CASH_RULES.missionClaim;
      if (mission.rewardUnlock && !save.unlockedCosmetics.includes(mission.rewardUnlock)) {
        save.unlockedCosmetics.push(mission.rewardUnlock);
      }
      send('mission_claimed', {
        playerId: me.playerId,
        missionId: mission.id,
        rewardChips: mission.rewardChips,
        rewardXp: mission.rewardXp,
        rewardUnlock: mission.rewardUnlock,
        newBalance: save.bankroll,
        rewardCash: VELVET_CASH_RULES.missionClaim,
        cashBalance: save.cashBalance,
        missions: missionViews(),
        ts: now(),
      });
      award(mission.rewardXp, 'mission');
      floorChanged();
    },
  };

  // ---------------- socket surface ----------------

  const socket = {
    get connected() {
      return connected;
    },
    on(event: string, handler: Handler) {
      const set = handlers.get(event) ?? new Set<Handler>();
      handlers.set(event, set.add(handler));
      return socket;
    },
    off(event: string, handler?: Handler) {
      if (handler) handlers.get(event)?.delete(handler);
      else handlers.delete(event);
      return socket;
    },
    removeAllListeners() {
      handlers.clear();
      return socket;
    },
    connect() {
      if (connected) return socket;
      connected = true;
      if (typeof window !== 'undefined') window.addEventListener('storage', onExternalSave);
      post(() => dispatch('connect'));
      return socket;
    },
    disconnect() {
      if (!connected) return socket;
      if (typeof window !== 'undefined') window.removeEventListener('storage', onExternalSave);
      closeRoom();
      persist();
      connected = false;
      clearTimeout(flushing ?? undefined);
      flushing = null;
      lobbyQueued = false;
      queue.length = 0;
      dispatch('disconnect', 'io client disconnect');
      return socket;
    },
    emit(event: string, payload: unknown, ack?: (res: unknown) => void) {
      if (!connected || lostSave()) return socket;
      const run = intents[event as Intent] as ((p: unknown) => Refusal | null | void) | undefined;
      if (!run) return socket;
      let refusal: Refusal | null | void;
      if (!joined && event !== 'join_lobby' && event !== 'leave_lobby') {
        refusal = refuse('UNAUTHENTICATED', 'Join the floor first');
      } else {
        refusal = run(payload ?? {});
      }
      persist();
      if (refusal) {
        const rejection: ActionRejectedEvent = { event, ...refusal };
        post(() => (ack ? ack(rejection) : dispatch('action_rejected', rejection)));
      } else if (ack) {
        post(() => ack({ event, seq: 1, serverTs: now() }));
      }
      return socket;
    },
    onExternalChange(listener: () => void) {
      externalListener = listener;
    },
    houseReload(): ReloadResult {
      if (lostSave()) return { ok: false, message: 'Solo House is open in another tab' };
      const seated = [...felts.values()].reduce((sum, f) => sum + f.chipsAtRisk(), 0);
      const ladder = save.hilo?.status === 'playing' ? save.hilo.stake : 0;
      const total = save.bankroll + seated + rouletteStaked() + ladder;
      if (total >= HOUSE_RELOAD_RULES.threshold) {
        return {
          ok: false,
          message: `House Reload is available below ${HOUSE_RELOAD_RULES.threshold} chips`,
        };
      }
      const granted = HOUSE_RELOAD_RULES.target - total;
      save.bankroll += granted;
      persist();
      floorChanged();
      return { ok: true, bankroll: save.bankroll, granted };
    },
    purchaseBundle(bundleId: string): StorePurchasedEvent | { error: string } | null {
      const bundle = storeBundle(bundleId);
      if (!bundle || !joined || lostSave()) return null;
      // One synchronous step: the balance check, the Velvet Cash debit and the grant can
      // never interleave with another unlock.
      if (save.cashBalance < bundle.priceCash) {
        return {
          error: `${bundle.name} needs ${formatVelvetCash(bundle.priceCash)} Velvet Cash (you have ${formatVelvetCash(save.cashBalance)}). Win hands, level up and claim missions to earn more.`,
        };
      }
      const newlyUnlockedCosmetics = bundle.cosmeticIds.filter(
        (id) => !save.unlockedCosmetics.includes(id)
      );
      save.cashBalance -= bundle.priceCash;
      save.bankroll += bundle.bonusChips;
      save.vipPass = higherVipTier(save.vipPass, bundle.vipTierGrant);
      save.unlockedCosmetics.push(...newlyUnlockedCosmetics);
      persist();
      floorChanged();
      return {
        playerId: me.playerId,
        bundleId: bundle.id,
        mode: 'cash',
        granted: true,
        chipsGranted: bundle.bonusChips,
        vipPassTier: save.vipPass,
        newlyUnlockedCosmetics,
        newBalance: save.bankroll,
        cashSpent: bundle.priceCash,
        cashBalance: save.cashBalance,
        ts: now(),
      };
    },
    linkAccount(handle: string, pin: string): SoloLinkResult {
      const problem = checkCredentials(handle, pin);
      if (problem) return { ok: false, error: problem };
      const name = normalizeAccountHandle(handle);
      const recoveryCode = generateRecoveryCode();
      save.account = {
        handle: name,
        playerId: me.playerId,
        pinHash: pinHash(name, pin),
        recoveryHash: codeHash(recoveryCode),
      };
      persist();
      floorChanged();
      return { ok: true, handle: name, recoveryCode };
    },
    recoverAccount(handleOrRecoveryCode: string, pin?: string): SoloRecoverResult {
      const account = save.account;
      const refused = { ok: false as const, error: 'No account in this browser matches that' };
      if (!account) return refused;
      const byPin =
        pin !== undefined &&
        pin !== '' &&
        normalizeAccountHandle(handleOrRecoveryCode) === account.handle &&
        pinHash(account.handle, pin) === account.pinHash;
      const byCode = !byPin && codeHash(handleOrRecoveryCode) === account.recoveryHash;
      if (!byPin && !byCode) return refused;
      // A recovery code works once.
      if (byCode) account.recoveryHash = null;
      persist();
      return { ok: true, handle: account.handle, playerId: account.playerId };
    },
    profileSummary(): SoloProfileSummary {
      return {
        dailyStreak: save.dailyStreak,
        nextWheelSpinAt: save.lastWheelSpinAt === null ? 0 : save.lastWheelSpinAt + DAY_MS,
        vipTier: vipNow(),
        myDrink: heldDrink(),
      };
    },
  };

  return socket as unknown as LocalHouseSocket;
}
