'use client';

import type {
  ActionRejectedEvent,
  BarDrinkId,
  LobbyStateEvent,
  ProgressionSummary,
  StorePurchasedEvent,
  TableSnapshotEvent,
  VipTierId,
} from '@velvet-noir/shared-events';
import { formatVelvetCash, SOCKET_EVENTS } from '@velvet-noir/shared-events';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { noirAudio } from '../audio/noirAudio';
import { pairSeedReveal, rememberPreCommitment } from '../lib/fairPairing';
import { createLocalHouse, isLocalHouse } from '../network/localHouse';
import { seedLiveFloorPoses, setLiveFloorPose } from '../three/floorPositions';
import {
  AckResponse,
  CasinoSocket,
  CasinoSocketFactory,
  createCasinoSocket,
  emitBaccaratPlay,
  emitHiLoPlay,
  emitClaimMission,
  emitDailyWheelSpin,
  emitDicePlay,
  emitEnterRoomTier,
  emitLeaveLounge,
  emitOrderBarDrink,
  emitOrderBarRound,
  emitPlayerMove,
  emitRouletteClearBets,
  emitRouletteRebet,
  emitRouletteUndoBet,
  emitShopBuyCosmetic,
  emitSipDrink,
  emitSitLounge,
  emitStageApplaud,
  emitStageTip,
  emitTableRebuy,
  emitVipUpgrade,
  isRejection,
  randomSeed,
  requestAccountLink,
  requestAccountRecover,
  requestHouseReload,
  requestStoreCheckout,
} from '../network/socketClient';
import { checkCredentials, normalizeAccountHandle, rememberRecoveredCard } from '../lib/account';
import { BAR_DRINK_MENU, checkCosmeticPurchase, heldDrink } from '../lib/cosmetics';
import {
  higherVipTier,
  storeBundle,
  VIP_PASS_PRICES,
  vipTierForXp,
  vipTierInfo,
} from '../lib/progression';
import { isLegalRouletteBet, normalizeBetNumbers, selectionLabel } from '../lib/roulette';
import { recordLedgerPeak } from '../lib/storyArc';
import {
  activeSnapshot,
  activeTableSummary,
  allowsWinJingle,
  currentPrompt,
  mySeat,
  rouletteRebetTotal,
  settlementOutcome,
  wagerAmount,
  wagering,
} from './selectors';
import type {
  CasinoData,
  CasinoState,
  Celebration,
  CreatePrivateParams,
  FairProof,
  JoinPrivateParams,
  JoinPublicParams,
  MyDrink,
  Notice,
  StageEffect,
} from './types';

export type { CasinoState } from './types';

type SessionIntent =
  | { kind: 'join'; params: JoinPublicParams | JoinPrivateParams }
  | { kind: 'create'; params: CreatePrivateParams };

const SIT_TIMEOUT_MS = 7000;
const SPIN_TIMEOUT_MS = 7000;
const REVEAL_FALLBACK_MS = 3200;
const NOTICE_MS = 4500;
/** Matches the reveal holds in `components/reveal` (which imports this store). */
const LEDGER_DELAY_MS = { wheel: 4200, baccarat: 1600, dice: 1200 } as const;
const EMOTE_MS = 3200;
const SETTLEMENT_MS = 7000;
const REQUEST_TIMEOUT_MS = 7000;
const MAX_CHIP_EVENTS = 32;
const MAX_BAR_DRINKS = 12;
const MAX_CHAT = 60;
const MAX_HISTORY = 24;
export const BUBBLE_MS = 5000;
/** The house refuses anything longer. */
export const MAX_CHAT_LENGTH = 160;
/** Fallback if the 3D wheel never reports that the ball has landed. */
const ROULETTE_REVEAL_MS = 6500;
const ROULETTE_SPIN_TIMEOUT_MS = 9000;
const TOAST_COOLDOWN_MS = 1500;
const CELEBRATION_MS = 4500;
const STAGE_EFFECT_MS = 6000;
const APPLAUD_COOLDOWN_MS = 600;
const MAX_STAGE_EFFECTS = 12;
const MAX_ROUNDS = 20;
const DAY_MS = 24 * 60 * 60_000;
const MAX_REPORTED = 100;
const MUTED_KEY = 'vn.mutedPlayers';

function loadMuted(): string[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(MUTED_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function saveMuted(ids: readonly string[]): void {
  try {
    window.localStorage.setItem(MUTED_KEY, JSON.stringify(ids));
  } catch {
    // No storage here: the mutes last for this visit only.
  }
}
/** A win this large, or ten times the stake, earns the bigger curtain call. */
const BIG_WIN_CHIPS = 5000;
const CELEBRATION_RANK: Record<Celebration['tier'], number> = {
  win: 0,
  big: 1,
  level: 2,
  jackpot: 3,
};

const initialData = (): CasinoData => ({
  connection: 'idle',
  latencyMs: null,
  joining: false,
  joinError: null,
  profile: { playerId: '', displayName: '', avatarPreset: 'inspector' },
  lobby: null,
  chips: 0,
  freeSpinsRemaining: 0,
  focus: { tableId: null, nonce: 0 },
  table: null,
  snapshots: {},
  dealt: null,
  turnPrompt: null,
  actionPending: false,
  stagedBet: 0,
  seatIntent: null,
  pendingSit: null,
  sideshowPrompt: null,
  sideshowResult: null,
  settlement: null,
  seedCommitment: null,
  seedReveal: null,
  slot: { spinning: false, spinSerial: 0, result: null, revealed: false },
  disconnected: {},
  emotes: {},
  notices: [],
  roomTier: 'bronze-floor',
  tierPending: null,
  xp: 0,
  xpLevel: 1,
  xpToNextLevel: 150,
  unlockedRooms: ['bronze-floor'],
  unlockedCosmetics: [],
  missions: [],
  recentChipEvents: [],
  barDrinks: [],
  drinkPending: null,
  equippedCosmetics: {},
  myDrink: null,
  roulette: { spinning: false, spinSerial: 0, result: null, revealed: false },
  rouletteHistory: {},
  chatLog: [],
  bubbles: {},
  lastToast: null,
  clientSeeds: {},
  waitlist: {},
  seatOffer: null,
  reservedSeat: null,
  hilo: { round: null, pending: false },
  provenHand: null,
  isSoloMode: false,
  lastBalanceDelta: null,
  celebration: null,
  lastRouletteBets: [],
  stageShow: null,
  recentStageEffects: [],
  loungeOccupancy: {},
  myLoungeSpotId: null,
  baccarat: { playing: false, result: null, history: [] },
  dice: { rolling: false, result: null, history: [] },
  dailyWheel: { spinning: false, result: null, nextSpinAvailableAt: 0 },
  dailyStreak: 0,
  vipTier: 'bronze',
  vipPassTier: 'bronze',
  walletChips: 0,
  cashBalance: 0,
  accountHandle: null,
  storePending: null,
  fairCommitments: {},
  preCommitments: {},
  lastBaccaratProof: null,
  lastDiceProof: null,
  lastWheelProof: null,
  lastSlotProof: null,
  lastRouletteProof: null,
  slotResultsByMachine: {},
  mutedPlayerIds: loadMuted(),
  mutedPlayerNames: {},
  reportedMessageIds: [],
});

/** True from the moment a spin is requested until the ball has visibly landed. */
export const wheelInMotion = (roulette: CasinoData['roulette']): boolean =>
  roulette.spinning || (roulette.result !== null && !roulette.revealed);

const without = <T>(record: Record<string, T>, key: string): Record<string, T> => {
  const next = { ...record };
  delete next[key];
  return next;
};

export function createCasinoStore(
  socketFactory: CasinoSocketFactory = createCasinoSocket,
  soloFactory: CasinoSocketFactory = () => createLocalHouse()
): StoreApi<CasinoState> {
  let socket: CasinoSocket | null = null;
  let session: SessionIntent | null = null;
  let leftTableId: string | null = null;
  /** Set on a re-join: the next lobby state decides whether the seat survived. */
  let verifySeat = false;
  let noticeSeq = 0;
  let chipSeq = 0;
  let toastSeq = 0;
  let toastedAt = Number.NEGATIVE_INFINITY;
  let applaudedAt = Number.NEGATIVE_INFINITY;
  let effectSeq = 0;
  /** The room the lounge list describes; it can arrive before that room's floor. */
  let loungeRoom = '';
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const later = (key: string, ms: number, fn: () => void) => {
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(fn, ms));
  };
  const cancelTimer = (key: string) => {
    clearTimeout(timers.get(key));
    timers.delete(key);
  };

  /** The client seed sent with the last wheel spin; its result does not echo it. */
  let wheelSeed = '';
  /** Store grants already applied: the house may answer both over REST and the socket. */
  const grants = new Set<string>();
  /** The club pass I asked to buy: only that one is charged when the house confirms it. */
  let passOrdered: VipTierId | null = null;
  /** Kept until the house answers, so a retry after a lost reply cannot grant twice. */
  const checkoutIds = new Map<string, string>();

  return createStore<CasinoState>()((rawSet, get) => {
    /** On a public floor the chips on show are my wallet, so the two move together. */
    const set = (
      partial: Partial<CasinoState> | ((state: CasinoState) => Partial<CasinoState>)
    ) => {
      const before = get();
      rawSet((state) => {
        const next = typeof partial === 'function' ? partial(state) : partial;
        const lobby = next.lobby === undefined ? state.lobby : next.lobby;
        return next.chips === undefined ||
          next.walletChips !== undefined ||
          lobby?.lobbyType !== 'public'
          ? next
          : { ...next, walletChips: next.chips };
      });
      // Every chip movement goes through here: floor updates and every settlement alike.
      const after = get();
      if (after.chips !== before.chips) trackLedger(after.chips, revealDelay(before, after));
    };

    /** How long a result is still being told, so the Collector does not spoil it. */
    const revealDelay = (before: CasinoState, after: CasinoState): number => {
      if (after.dailyWheel.result !== before.dailyWheel.result) return LEDGER_DELAY_MS.wheel;
      if (after.baccarat.result !== before.baccarat.result) return LEDGER_DELAY_MS.baccarat;
      if (after.dice.result !== before.dice.result) return LEDGER_DELAY_MS.dice;
      return 0;
    };

    /** Writes my ledger high-water mark; a newly crossed hour brings word from the Collector. */
    const trackLedger = (total: number, delayMs = 0) => {
      const { lobby } = get();
      if (!lobby) return;
      const chapter = recordLedgerPeak(lobby.yourPlayerId, total);
      if (!chapter) return;
      const dispatch = () => notify(`Collector: ${chapter.title} — ${chapter.dispatch}`);
      if (delayMs > 0) later(`ledger:${chapter.id}`, delayMs, dispatch);
      else dispatch();
    };

    const notify = (text: string, tone: Notice['tone'] = 'info') => {
      if (get().notices.some((n) => n.text === text)) return;
      const id = ++noticeSeq;
      set((s) => ({ notices: [...s.notices.slice(-3), { id, tone, text }] }));
      later(`notice:${id}`, NOTICE_MS, () => get().dismissNotice(id));
    };

    const say = (speaker: string, id: string, text: string) => {
      set((s) => ({ bubbles: { ...s.bubbles, [speaker]: { id, text } } }));
      later(`bubble:${speaker}`, BUBBLE_MS, () =>
        set((s) => ({ bubbles: without(s.bubbles, speaker) }))
      );
    };

    const raiseGlass = (playerId: string, tableId?: string) =>
      set({ lastToast: { seq: ++toastSeq, playerId, tableId } });

    const celebrate = (moment: Omit<Celebration, 'ts'>) => {
      const next = { ...moment, ts: Date.now() };
      const current = get().celebration;
      // A level-up or jackpot is not shouted down by a small pot a moment later.
      if (
        current &&
        CELEBRATION_RANK[current.tier] > CELEBRATION_RANK[next.tier] &&
        next.ts - current.ts < 2000
      ) {
        return;
      }
      set({ celebration: next });
      later('celebration', CELEBRATION_MS, () => set({ celebration: null }));
    };

    const balanceChanged = (
      amount: number,
      label: string,
      kind: NonNullable<CasinoData['lastBalanceDelta']>['kind']
    ) => set({ lastBalanceDelta: { amount, label, kind, ts: Date.now() } });

    /** Only ever called with MY result: opponents' wins never celebrate. */
    const myResult = (net: number, label: string, stake: number, jackpot = false) => {
      if (net < 0) balanceChanged(net, label, 'loss');
      if (net <= 0) return;
      balanceChanged(net, label, jackpot ? 'jackpot' : 'win');
      const big = net >= BIG_WIN_CHIPS || (stake > 0 && net >= stake * 10);
      celebrate({
        tier: jackpot ? 'jackpot' : big ? 'big' : 'win',
        title: jackpot ? 'Jackpot!' : big ? 'Big win' : 'You win',
        subtitle: label,
        amount: net,
      });
    };

    const noteLevel = (before: number, after: number) => {
      if (after <= before) return;
      balanceChanged(0, `Level ${after}`, 'level');
      celebrate({ tier: 'level', title: `Level ${after}`, subtitle: 'Your name carries further' });
    };

    const holdDrink = (drink: MyDrink | null) => {
      cancelTimer('glass');
      set({ myDrink: drink });
      if (drink) {
        later('glass', Math.max(0, drink.expiresAt - Date.now()), () => set({ myDrink: null }));
      }
    };

    const pour = (drinkId: BarDrinkId) => {
      const drink = BAR_DRINK_MENU[drinkId];
      holdDrink({
        drinkId,
        sipsLeft: drink?.sips ?? 3,
        expiresAt: Date.now() + (drink?.durationMs ?? 300_000),
      });
    };

    const stageEffect = (effect: Omit<StageEffect, 'id'>) => {
      const id = `stage-${++effectSeq}`;
      set((s) => ({
        recentStageEffects: [
          ...s.recentStageEffects.slice(1 - MAX_STAGE_EFFECTS),
          { ...effect, id },
        ],
      }));
      later(id, STAGE_EFFECT_MS, () =>
        set((s) => ({ recentStageEffects: s.recentStageEffects.filter((e) => e.id !== id) }))
      );
    };

    /** Shop, wheel and missions pay into the public wallet, not a private room's stack. */
    const publicWallet = (balance: number): { chips?: number; walletChips?: number } =>
      get().lobby?.lobbyType === 'private'
        ? { walletChips: balance }
        : wheelInMotion(get().roulette)
          ? {}
          : { chips: balance };

    const fairProof = (
      game: FairProof['game'],
      roundId: string,
      seeds: {
        serverSeed: string;
        serverSeedHash: string;
        clientSeed: string;
        nonce: number | null;
        seatClientSeeds?: import('@velvet-noir/shared-events').SeatClientSeedView[];
      },
      ts: number,
      commitKey?: string
    ): FairProof => {
      const { lobby, fairCommitments } = get();
      const key = commitKey ?? (lobby ? `${lobby.roomCode}:${game}-1` : undefined);
      const sealed = key ? fairCommitments[key] : undefined;
      const paired =
        sealed !== undefined &&
        (sealed.handId === roundId ||
          sealed.nonce === seeds.nonce ||
          sealed.serverSeedHash === seeds.serverSeedHash);
      return {
        game,
        roundId,
        serverSeed: seeds.serverSeed,
        serverSeedHash: seeds.serverSeedHash,
        clientSeed: seeds.clientSeed,
        nonce: seeds.nonce,
        ...(seeds.seatClientSeeds ? { seatClientSeeds: seeds.seatClientSeeds } : {}),
        committedHash: paired ? sealed!.serverSeedHash : null,
        ts,
      };
    };

    /**
     * A Collector Pack unlock confirmed by the house. The same unlock can reach me over the
     * REST reply and the socket (and a retry replays it with nothing spent), so it is
     * celebrated once; a replay only re-syncs the balances.
     */
    const applyPurchase = (event: StorePurchasedEvent, replay = false) => {
      const bundle = storeBundle(event.bundleId);
      const me = get().lobby?.yourPlayerId ?? get().profile.playerId;
      const key = `${event.bundleId}:${event.ts}:${event.newBalance}`;
      if (!bundle || !event.granted || event.playerId !== me) return;
      const fresh = !replay && event.cashSpent > 0 && !grants.has(key);
      const pass = event.vipPassTier ?? bundle.vipTierGrant;
      set((s) => ({
        ...publicWallet(event.newBalance),
        cashBalance: event.cashBalance ?? s.cashBalance,
        vipPassTier: higherVipTier(s.vipPassTier, pass),
        vipTier: higherVipTier(s.vipTier, pass),
        unlockedCosmetics: [...new Set([...s.unlockedCosmetics, ...event.newlyUnlockedCosmetics])],
      }));
      if (!fresh) return;
      grants.add(key);
      balanceChanged(event.chipsGranted, bundle.name, 'win');
      // The level-tier curtain call also rings its own chord (see `soundCues`).
      celebrate({
        tier: 'level',
        title: bundle.name,
        subtitle: `Unlocked for ${formatVelvetCash(event.cashSpent)} Velvet Cash`,
        amount: event.chipsGranted,
      });
      notify(`${bundle.name} unlocked: +${event.chipsGranted.toLocaleString()} Velvet Chips`);
    };

    /** False (with a notice) when a request cannot leave the browser. */
    const lineOpen = (what: string): boolean => {
      if (!get().lobby) return false;
      if (get().connection === 'online') return true;
      notify(`Line is down — ${what} not sent`, 'alert');
      return false;
    };

    const affordable = (amount: number): boolean => {
      if (!Number.isInteger(amount) || amount <= 0) return false;
      if (amount <= get().chips) return true;
      notify('Not enough Velvet Chips', 'alert');
      return false;
    };

    const rememberSeed = (tableId: string): string => {
      const clientSeed = randomSeed();
      set((s) => ({ clientSeeds: { ...s.clientSeeds, [tableId]: clientSeed } }));
      return clientSeed;
    };

    const enterTable = (tableId: string, seatIndex: number) => {
      cancelTimer('sit');
      leftTableId = null;
      // The house frees my lounge seat when I sit at a table.
      set((s) => ({ waitlist: without(s.waitlist, tableId), myLoungeSpotId: null }));
      set({
        reservedSeat: null,
        table: { tableId, mode: 'seated', seatIndex },
        pendingSit: null,
        seatIntent: null,
        stagedBet: 0,
        settlement: null,
        sideshowPrompt: null,
        sideshowResult: null,
      });
    };

    const abandonSit = () => {
      cancelTimer('sit');
      set({ pendingSit: null });
    };

    const handleRejection = (rejection: ActionRejectedEvent) => {
      // The bankroll slipped below this floor while the line was down: rejoin at the entrance.
      if (
        rejection.event === SOCKET_EVENTS.JOIN_LOBBY &&
        (rejection.code === 'LEVEL_TOO_LOW' || rejection.code === 'BANKROLL_TOO_LOW') &&
        session?.kind === 'join' &&
        session.params.lobbyType === 'public' &&
        session.params.roomTier
      ) {
        session = { kind: 'join', params: { lobbyType: 'public' } };
        notify(rejection.message, 'alert');
        sendSessionIntent();
        return;
      }
      if (
        rejection.event === SOCKET_EVENTS.JOIN_LOBBY ||
        rejection.event === SOCKET_EVENTS.CREATE_PRIVATE_LOBBY
      ) {
        session = null;
        // Also covers a re-join refused after a reconnect (e.g. the room closed).
        set({ joining: false, joinError: rejection.message, lobby: null, table: null });
        return;
      }
      if (rejection.event === SOCKET_EVENTS.SIT_AT_SEAT) abandonSit();
      if (rejection.event === SOCKET_EVENTS.VIP_UPGRADE) passOrdered = null;
      if (
        rejection.event === SOCKET_EVENTS.SPECTATE_TABLE &&
        get().table?.mode === 'spectating'
      ) {
        walkAwayFromTable();
      }
      if (rejection.event === SOCKET_EVENTS.SLOT_SPIN) {
        cancelTimer('spin');
        set((s) => ({ slot: { ...s.slot, spinning: false, result: null, revealed: false } }));
      }
      if (rejection.event === SOCKET_EVENTS.ENTER_ROOM_TIER) {
        cancelTimer('tier');
        set({ tierPending: null });
      }
      if (rejection.event === SOCKET_EVENTS.ROULETTE_SPIN) {
        cancelTimer('rspin');
        set((s) => ({ roulette: { ...s.roulette, spinning: false } }));
      }
      if (
        rejection.event === SOCKET_EVENTS.ORDER_BAR_DRINK ||
        rejection.event === SOCKET_EVENTS.ORDER_BAR_ROUND
      ) {
        cancelTimer('drink');
        set({ drinkPending: null });
      }
      if (rejection.event === SOCKET_EVENTS.BACCARAT_PLAY) {
        cancelTimer('baccarat');
        set((s) => ({ baccarat: { ...s.baccarat, playing: false } }));
      }
      if (rejection.event === SOCKET_EVENTS.HILO_PLAY) {
        cancelTimer('hilo');
        set((s) => ({ hilo: { ...s.hilo, pending: false } }));
      }
      if (rejection.event === SOCKET_EVENTS.DICE_PLAY) {
        cancelTimer('dice');
        set((s) => ({ dice: { ...s.dice, rolling: false } }));
      }
      if (rejection.event === SOCKET_EVENTS.DAILY_WHEEL_SPIN) {
        cancelTimer('wheel');
        set((s) => ({ dailyWheel: { ...s.dailyWheel, spinning: false } }));
      }
      set({ actionPending: false });
      notify(`${rejection.code.replace(/_/g, ' ')} — ${rejection.message}`, 'alert');
    };

    const ack = (onOk?: () => void) => (res: AckResponse) => {
      if (isRejection(res)) handleRejection(res);
      else onOk?.();
    };

    const sendSessionIntent = () => {
      if (!socket || !session) return;
      const { profile, lobby } = get();
      const rejoin = lobby !== null;
      // Anything else must wait for the join ack: until then the socket is anonymous.
      const joined = ack(() => {
        const current = get();
        if (!rejoin || !current.lobby) return;
        // The house drops a held chair when the line does.
        if (current.reservedSeat) {
          set({ reservedSeat: null });
          notify('The line dropped, so your reserved seat was released', 'alert');
        }
        if (current.table?.mode === 'spectating' || current.table?.mode === 'roulette') {
          socket?.emit('spectate_table', { tableId: current.table.tableId, active: true });
        }
        socket?.emit('sync_state', { roomCode: current.lobby.roomCode });
      });
      verifySeat = rejoin;
      if (session.kind === 'join') {
        socket.emit('join_lobby', { ...profile, ...session.params }, joined);
      } else {
        socket.emit('create_private_lobby', { ...profile, ...session.params }, joined);
      }
    };

    const applyLobby = (lobby: LobbyStateEvent) => {
      // A created room must be re-joined, not re-created, after a reconnect.
      if (session?.kind === 'create') {
        session = {
          kind: 'join',
          params: {
            lobbyType: 'private',
            roomCode: lobby.roomCode,
            password: session.params.password,
          },
        };
      }
      const previousLobby = get().lobby;
      // A different room has different tables: nothing cached about them still applies.
      if (previousLobby && previousLobby.roomCode !== lobby.roomCode) {
        if (get().table) walkAwayFromTable();
        for (const speaker of Object.keys(get().bubbles)) cancelTimer(`bubble:${speaker}`);
        cancelTimer('offer');
        cancelTimer('rspin');
        cancelTimer('rreveal');
        // In the solo house the glass in my hand rides the elevator with me.
        if (!get().isSoloMode) holdDrink(null);
        cancelTimer('baccarat');
        cancelTimer('dice');
        set((s) => ({
          // The house may describe the new room's stage and lounge before its floor.
          ...(s.stageShow?.roomCode === lobby.roomCode ? {} : { stageShow: null }),
          ...(loungeRoom === lobby.roomCode ? {} : { loungeOccupancy: {}, myLoungeSpotId: null }),
          recentStageEffects: [],
          lastRouletteBets: [],
          baccarat: { ...s.baccarat, playing: false },
          dice: { ...s.dice, rolling: false },
          snapshots: {},
          recentChipEvents: [],
          barDrinks: [],
          emotes: {},
          roulette: { spinning: false, spinSerial: s.roulette.spinSerial, result: null, revealed: false },
          rouletteHistory: {},
          chatLog: [],
          bubbles: {},
          lastToast: null,
          clientSeeds: {},
          waitlist: {},
          seatOffer: null,
          reservedSeat: null,
          provenHand: null,
          slotResultsByMachine: {},
        }));
      }
      // Keep a reconnect on the floor the elevator last reached.
      if (lobby.roomTier && session?.kind === 'join' && session.params.lobbyType === 'public') {
        session = { kind: 'join', params: { lobbyType: 'public', roomTier: lobby.roomTier } };
      }
      const current = get();
      const roomTier = lobby.roomTier ?? current.roomTier;
      if (current.tierPending === roomTier) cancelTimer('tier');
      if (current.lobby && lobby.yourXpLevel) noteLevel(current.xpLevel, lobby.yourXpLevel);
      // A ball or a reel still in motion must not be spoiled by the wallet.
      const inMotion =
        wheelInMotion(current.roulette) ||
        (current.table?.mode === 'slot' && current.slot.spinning);
      const passTier = higherVipTier(current.vipPassTier, lobby.vipPassTier ?? 'bronze');
      const earned = lobby.yourXp === undefined ? 'bronze' : vipTierForXp(lobby.yourXp);
      seedLiveFloorPoses(lobby.players);
      set({
        // A bought pass outranks XP, so XP alone never lowers my standing.
        vipPassTier: passTier,
        vipTier: higherVipTier(higherVipTier(current.vipTier, earned), passTier),
        walletChips: inMotion
          ? current.walletChips
          : lobby.lobbyType === 'public'
            ? lobby.yourChips
            : (lobby.walletChips ?? current.walletChips),
        accountHandle: lobby.accountHandle ?? current.accountHandle,
        cashBalance: lobby.yourCash ?? current.cashBalance,
        dailyStreak: lobby.dailyStreak ?? current.dailyStreak,
        ...(lobby.lastWheelSpinAt
          ? {
              dailyWheel: {
                ...current.dailyWheel,
                nextSpinAvailableAt: lobby.lastWheelSpinAt + DAY_MS,
              },
            }
          : {}),
        roomTier,
        tierPending: current.tierPending === roomTier ? null : current.tierPending,
        xp: lobby.yourXp ?? current.xp,
        xpLevel: lobby.yourXpLevel ?? current.xpLevel,
        xpToNextLevel: lobby.xpToNextLevel ?? current.xpToNextLevel,
        unlockedRooms: lobby.unlockedRooms ?? current.unlockedRooms,
        unlockedCosmetics: lobby.unlockedCosmetics ?? current.unlockedCosmetics,
        missions: lobby.missions ?? current.missions,
        lobby,
        profile: lobby.sessionToken
          ? { ...get().profile, sessionToken: lobby.sessionToken }
          : get().profile,
        chips: inMotion ? current.chips : lobby.yourChips,
        equippedCosmetics:
          lobby.equippedCosmetics ??
          lobby.players.find((p) => p.playerId === lobby.yourPlayerId)?.equippedCosmetics ??
          current.equippedCosmetics,
        freeSpinsRemaining: lobby.freeSpinsRemaining,
        joining: false,
        joinError: null,
      });

      const me = lobby.players.find((p) => p.playerId === lobby.yourPlayerId);
      const { pendingSit, table } = get();
      if (me?.seatedTableId && me.seatIndex !== null) {
        const awaited = pendingSit?.tableId === me.seatedTableId;
        // Restore the seat after a refresh, but never undo a deliberate stand-up.
        const restoring = !pendingSit && !table && me.seatedTableId !== leftTableId;
        if (awaited || restoring) {
          enterTable(me.seatedTableId, me.seatIndex);
          socket?.emit('sync_state', { roomCode: lobby.roomCode, tableId: me.seatedTableId });
        }
      } else {
        leftTableId = null;
        if (verifySeat && table?.mode === 'seated') {
          walkAwayFromTable();
          notify('Your seat was released while the line was down', 'alert');
        }
      }
      verifySeat = false;
    };

    const applySnapshot = (snapshot: TableSnapshotEvent) => {
      const previous = get().snapshots[snapshot.tableId];
      const newHand =
        snapshot.gameType !== 'roulette' &&
        previous !== undefined &&
        previous.handId !== snapshot.handId;
      const active = get().table?.tableId === snapshot.tableId;
      const history =
        snapshot.rouletteHistory && !wheelInMotion(get().roulette)
          ? // The house already lists the newest spin first.
            snapshot.rouletteHistory.slice(0, MAX_HISTORY)
          : null;
      set((s) => ({
        snapshots: { ...s.snapshots, [snapshot.tableId]: snapshot },
        ...(snapshot.gameType === 'roulette' &&
        snapshot.serverSeedHash &&
        snapshot.phase === 'BETTING'
          ? {
              fairCommitments: {
                ...s.fairCommitments,
                [snapshot.tableId]: {
                  tableId: snapshot.tableId,
                  handId: snapshot.handId,
                  nonce: 0,
                  serverSeedHash: snapshot.serverSeedHash,
                },
              },
            }
          : {}),
        ...(history
          ? { rouletteHistory: { ...s.rouletteHistory, [snapshot.tableId]: history } }
          : {}),
        ...(active
          ? {
              actionPending: false,
              turnPrompt:
                s.turnPrompt &&
                s.turnPrompt.handId === snapshot.handId &&
                s.turnPrompt.seatIndex === snapshot.activeSeatIndex
                  ? s.turnPrompt
                  : null,
              ...(newHand
                ? { stagedBet: 0, settlement: null, sideshowResult: null, seedReveal: null }
                : {}),
              ...(snapshot.phase !== 'SIDESHOW_PENDING' ? { sideshowPrompt: null } : {}),
            }
          : {}),
      }));

      const { roulette } = get();
      if (
        roulette.revealed &&
        roulette.result?.tableId === snapshot.tableId &&
        roulette.result.roundId !== snapshot.handId &&
        (snapshot.rouletteBets?.length ?? 0) > 0
      ) {
        set({ roulette: { ...roulette, result: null, revealed: false } });
      }

      const { pendingSit, lobby } = get();
      if (pendingSit?.tableId === snapshot.tableId && pendingSit.stage === 'requested') {
        const seated = snapshot.seats.find(
          (seat) => seat.playerId !== null && seat.playerId === lobby?.yourPlayerId
        );
        if (seated) enterTable(snapshot.tableId, seated.seatIndex);
      }
    };

    const applyProgression = (summary: ProgressionSummary) => {
      noteLevel(get().xpLevel, summary.xpLevel);
      set((s) => ({
        xp: summary.xp,
        xpLevel: summary.xpLevel,
        xpToNextLevel: summary.xpToNextLevel,
        unlockedRooms: summary.unlockedRooms,
        unlockedCosmetics: summary.unlockedCosmetics ?? s.unlockedCosmetics,
        cashBalance: summary.cashBalance ?? s.cashBalance,
        vipTier: higherVipTier(s.vipTier, summary.vipTier ?? vipTierForXp(summary.xp)),
        dailyStreak: summary.dailyStreak ?? s.dailyStreak,
        freeSpinsRemaining: summary.freeSpinsRemaining ?? s.freeSpinsRemaining,
        ...(summary.lastWheelSpinAt
          ? {
              dailyWheel: {
                ...s.dailyWheel,
                nextSpinAvailableAt: summary.lastWheelSpinAt + DAY_MS,
              },
            }
          : {}),
      }));
      if (summary.heldDrink) holdDrink(summary.heldDrink);
    };

    const connectSocket = (): CasinoSocket => {
      if (socket) return socket;
      const s = get().isSoloMode ? soloFactory() : socketFactory();
      socket = s;
      if (isLocalHouse(s)) {
        s.onExternalChange(() => {
          get().leaveLobby();
          notify('Solo House was opened in another tab, so this one stepped out.');
        });
      }

      s.on('connect', () => {
        set({ connection: 'online' });
        sendSessionIntent();
      });
      s.on('disconnect', (reason) => {
        // socket.io does not retry on its own after a server-initiated drop.
        if (reason === 'io server disconnect') s.connect();
        cancelTimer('spin');
        cancelTimer('rspin');
        set((st) => ({
          connection: 'reconnecting',
          baccarat: { ...st.baccarat, playing: false },
          dice: { ...st.dice, rolling: false },
          dailyWheel: { ...st.dailyWheel, spinning: false },
          actionPending: false,
          roulette: { ...st.roulette, spinning: false },
          slot: st.slot.result ? st.slot : { ...st.slot, spinning: false },
        }));
      });
      s.on('connect_error', () => set({ connection: 'offline' }));

      s.on('lobby_state', applyLobby);
      s.on('player_moved', (event) => {
        if (event.pos3d) {
          setLiveFloorPose(event.playerId, event.pos3d);
        }
        const cur = get().lobby;
        if (!cur) return;
        const prev = cur.players.find((p) => p.playerId === event.playerId);
        if (
          prev &&
          event.pos3d &&
          prev.gridX === event.gridX &&
          prev.gridY === event.gridY &&
          prev.facing === event.facing
        ) {
          // 3D avatars read live poses directly in useFrame without re-rendering HUD/React trees.
          return;
        }
        set((st) =>
          st.lobby
            ? {
                lobby: {
                  ...st.lobby,
                  players: st.lobby.players.map((p) =>
                    p.playerId === event.playerId
                      ? {
                          ...p,
                          gridX: event.gridX,
                          gridY: event.gridY,
                          facing: event.facing,
                          pos3d: event.pos3d ?? p.pos3d,
                        }
                      : p
                  ),
                },
              }
            : {}
        );
      });
      s.on('floor_emote', (event) => {
        if (get().mutedPlayerIds.includes(event.playerId)) return;
        set((st) => ({
          emotes: {
            ...st.emotes,
            [event.playerId]: event.message || event.emoteCode.replace(/_/g, ' '),
          },
        }));
        later(`emote:${event.playerId}`, EMOTE_MS, () =>
          set((st) => ({ emotes: without(st.emotes, event.playerId) }))
        );
      });
      s.on('table_snapshot', applySnapshot);
      s.on('deal_cards', (event) => {
        const { table } = get();
        if (table?.tableId !== event.tableId || !event.yourCards) return;
        set({ dealt: { tableId: event.tableId, handId: event.handId, cards: event.yourCards } });
      });
      s.on('turn_prompt', (event) => set({ turnPrompt: event, actionPending: false }));
      s.on('sideshow_prompt', (event) => set({ sideshowPrompt: event }));
      s.on('sideshow_resolved', (event) => {
        if (get().table?.tableId !== event.tableId) return;
        set({ sideshowPrompt: null, sideshowResult: event });
        later('sideshow', SETTLEMENT_MS, () => set({ sideshowResult: null }));
      });
      s.on('table_chip_event', (event) => {
        const stored = { ...event, seq: ++chipSeq };
        set((st) => ({
          recentChipEvents: [...st.recentChipEvents.slice(1 - MAX_CHIP_EVENTS), stored],
        }));
      });
      s.on('progression_updated', (event) => {
        const { lobby, slot, roulette } = get();
        if (!lobby || event.playerId !== lobby.yourPlayerId) return;
        const levelled = event.xpLevel > get().xpLevel;
        applyProgression(event);
        // A spinning reel must not be spoiled, and a private room shows its own money.
        if (!slot.spinning && !wheelInMotion(roulette)) set(publicWallet(event.bankroll));
        if (levelled) {
          const bonus = event.cashEarned ? ` · +${formatVelvetCash(event.cashEarned)} Velvet Cash` : '';
          notify(`Level ${event.xpLevel} reached${bonus}`);
        }
        for (const room of event.newlyUnlockedRooms) {
          notify(`Elevator access granted: ${room.replace(/-/g, ' ')}`);
        }
        for (const item of event.newlyUnlockedCosmetics ?? []) {
          notify(`Wardrobe unlocked: ${item.replace(/[-_]/g, ' ')}`);
        }
      });
      s.on('mission_updated', (event) => {
        if (event.playerId !== get().lobby?.yourPlayerId) return;
        set({ missions: event.missions });
        for (const id of event.newlyCompletedIds) {
          const mission = event.missions.find((m) => m.id === id);
          if (mission) notify(`Mission complete: ${mission.title}`);
        }
      });
      s.on('bar_drink_served', (event) => {
        const mine = event.playerId === get().lobby?.yourPlayerId;
        if (mine) cancelTimer('drink');
        set((st) => ({
          barDrinks: [...st.barDrinks.slice(1 - MAX_BAR_DRINKS), event],
          ...(mine ? { drinkPending: null, chips: event.newBalance } : {}),
        }));
        if (!mine) return;
        pour(event.drinkId);
        balanceChanged(-event.cost, event.drinkName, 'drink');
        notify(`${event.drinkName} served · ${event.cost} chips`);
      });
      s.on('bar_round_served', (event) => {
        const me = get().lobby?.yourPlayerId;
        if (!me) return;
        const buying = event.buyerPlayerId === me;
        if (buying) {
          cancelTimer('drink');
          set({ drinkPending: null, chips: event.newBalance });
          balanceChanged(-event.totalCost, `A round of ${event.drinkName}`, 'drink');
        }
        if (!event.recipientPlayerIds.includes(me)) return;
        pour(event.drinkId);
        // My glass arrives on the bar like any other order of mine.
        set((st) => ({
          barDrinks: [
            ...st.barDrinks.slice(1 - MAX_BAR_DRINKS),
            {
              playerId: me,
              displayName: st.profile.displayName,
              drinkId: event.drinkId,
              drinkName: event.drinkName,
              cost: buying ? event.totalCost : 0,
              newBalance: buying ? event.newBalance : st.chips,
              ts: event.ts,
            },
          ],
        }));
        notify(
          buying
            ? `A round of ${event.drinkName} · ${event.totalCost} chips`
            : `${event.buyerDisplayName} bought you a ${event.drinkName}`
        );
      });
      s.on('drink_sipped', (event) => {
        if (event.playerId !== get().lobby?.yourPlayerId) return;
        const glass = get().myDrink;
        if (event.finished || event.sipsLeft <= 0) holdDrink(null);
        else if (glass) set({ myDrink: { ...glass, sipsLeft: event.sipsLeft } });
      });
      s.on('lounge_occupancy', (event) => {
        const me = get().lobby?.yourPlayerId ?? get().profile.playerId;
        loungeRoom = event.roomCode;
        set({
          loungeOccupancy: Object.fromEntries(event.spots.map((spot) => [spot.spotId, spot])),
          myLoungeSpotId: event.spots.find((spot) => spot.playerId === me)?.spotId ?? null,
        });
      });
      s.on('stage_show_state', (event) => set({ stageShow: event }));
      s.on('stage_tipped', (event) => {
        stageEffect({
          kind: 'tip',
          displayName: event.displayName,
          amount: event.amount,
          ts: event.ts,
        });
        set((st) =>
          st.stageShow
            ? {
                stageShow: {
                  ...st.stageShow,
                  totalTips: event.totalTips,
                  topTipperName: event.topTipperName,
                },
              }
            : {}
        );
        if (event.playerId !== get().lobby?.yourPlayerId) return;
        if (!wheelInMotion(get().roulette)) set({ chips: event.newBalance });
        balanceChanged(-event.amount, 'Tip for the band', 'loss');
      });
      s.on('stage_applauded', (event) => {
        stageEffect({ kind: 'applause', displayName: event.displayName, ts: event.ts });
        set((st) =>
          st.stageShow
            ? { stageShow: { ...st.stageShow, applauseCount: event.applauseCount } }
            : {}
        );
      });
      s.on('baccarat_result', (event) => {
        if (!get().baccarat.playing) return;
        cancelTimer('baccarat');
        set((st) => ({
          baccarat: {
            playing: false,
            result: event,
            history: [event, ...st.baccarat.history].slice(0, MAX_ROUNDS),
          },
          chips: event.newBalance,
        }));
        set({ lastBaccaratProof: fairProof('baccarat', event.roundId, event, event.ts) });
        myResult(event.netChipDelta, `Baccarat · ${event.winner.toLowerCase()}`, event.totalWagered);
      });
      s.on('hilo_state', (event) => {
        cancelTimer('hilo');
        const before = get().hilo.round;
        set({ hilo: { round: event, pending: false }, chips: event.newBalance });
        // Announce an ending once, not the same one re-sent after a reconnect.
        if (event.status !== 'playing' && before?.status === 'playing') {
          myResult(event.pot - event.stake, `Hi-Lo · ${event.rungs} rung${event.rungs === 1 ? '' : 's'}`, event.stake);
        }
      });
      s.on('dice_result', (event) => {
        if (!get().dice.rolling) return;
        cancelTimer('dice');
        set((st) => ({
          dice: {
            rolling: false,
            result: event,
            history: [event, ...st.dice.history].slice(0, MAX_ROUNDS),
          },
          chips: event.newBalance,
        }));
        set({ lastDiceProof: fairProof('dice', event.roundId, event, event.ts) });
        myResult(event.netChipDelta, `Noir Dice · ${event.sum}`, event.totalWagered);
      });
      s.on('daily_wheel_result', (event) => {
        if (!get().dailyWheel.spinning) return;
        cancelTimer('wheel');
        set((st) => ({
          dailyWheel: {
            spinning: false,
            result: event,
            nextSpinAvailableAt: event.nextSpinAvailableAt,
          },
          ...publicWallet(event.newBalance),
          cashBalance: event.cashBalance ?? st.cashBalance,
          freeSpinsRemaining: event.freeSpinsRemaining ?? st.freeSpinsRemaining,
          dailyStreak: event.dailyStreak ?? st.dailyStreak,
        }));
        set({
          lastWheelProof: fairProof(
            'wheel',
            `wheel-${event.ts}`,
            {
              ...event,
              clientSeed: event.clientSeed ?? wheelSeed,
              nonce: event.nonce ?? null,
            },
            event.ts,
            'wheel-1'
          ),
        });
        const jackpot = event.segmentId === 'chips-10000';
        if (event.chips > 0) myResult(event.chips, `Lucky Wheel · ${event.label}`, 0, jackpot);
        else celebrate({ tier: 'win', title: 'Lucky Wheel', subtitle: event.label });
        if (event.cash) notify(`Lucky Wheel bonus: +${formatVelvetCash(event.cash)} Velvet Cash`);
      });
      s.on('cosmetic_purchased', (event) => {
        if (event.playerId !== get().lobby?.yourPlayerId) return;
        set((st) => ({
          ...publicWallet(event.newBalance),
          unlockedCosmetics: event.unlockedCosmetics,
          equippedCosmetics: event.equippedCosmetics ?? st.equippedCosmetics,
        }));
        balanceChanged(-event.item.price, event.item.name, 'loss');
        notify(`${event.item.name} is yours`);
      });
      s.on('vip_status', (event) => {
        if (event.playerId !== get().lobby?.yourPlayerId) return;
        set({ vipTier: event.vipTier });
        // A plain status report carries no previous tier and needs no fanfare.
        if (!event.previousTier || event.previousTier === event.vipTier) return;
        const name = vipTierInfo(event.vipTier).name;
        celebrate({ tier: 'level', title: `${name} VIP`, subtitle: 'The house takes note' });
        notify(`VIP standing: ${name}`);
        // A bundle also changes my standing, and it is paid for elsewhere.
        if (passOrdered !== event.vipTier) return;
        passOrdered = null;
        // Take the price now; the floor update confirms it.
        const price = VIP_PASS_PRICES[event.vipTier];
        const { lobby, chips, walletChips } = get();
        const wallet = lobby?.lobbyType === 'private' ? walletChips : chips;
        set({
          vipPassTier: event.vipTier,
          ...publicWallet(Math.max(0, wallet - price)),
        });
        balanceChanged(-price, `${name} club pass`, 'loss');
      });
      s.on('store_purchased', (event) => applyPurchase(event));
      s.on('account_linked', (event) => {
        if (event.playerId === get().lobby?.yourPlayerId) set({ accountHandle: event.handle });
      });
      s.on('mission_claimed', (event) => {
        if (event.playerId !== get().lobby?.yourPlayerId) return;
        set((st) => ({
          missions: event.missions,
          ...publicWallet(event.newBalance),
          cashBalance: event.cashBalance ?? st.cashBalance,
          unlockedCosmetics:
            event.rewardUnlock && !st.unlockedCosmetics.includes(event.rewardUnlock)
              ? [...st.unlockedCosmetics, event.rewardUnlock]
              : st.unlockedCosmetics,
        }));
        const title = event.missions.find((m) => m.id === event.missionId)?.title ?? 'Mission';
        myResult(event.rewardChips, title, 0);
        notify(
          event.rewardCash
            ? `Mission paid: ${title} · +${formatVelvetCash(event.rewardCash)} Velvet Cash`
            : `Mission paid: ${title}`
        );
      });
      s.on('pot_settlement', (event) => {
        const me = get().lobby?.yourPlayerId;
        const mine = me ? event.progressionUpdates?.[me] : undefined;
        if (mine) applyProgression(mine);
        if (get().table?.tableId !== event.tableId) return;
        const outcome = settlementOutcome(get(), event);
        if (outcome.played) {
          const blackjack = activeTableSummary(get())?.gameType === 'blackjack';
          myResult(outcome.net, blackjack ? 'Round settled' : 'Pot settled', 0);
        }
        set({
          settlement: event,
          turnPrompt: null,
          sideshowPrompt: null,
          actionPending: false,
          stagedBet: 0,
        });
        later('settlement', SETTLEMENT_MS, () => set({ settlement: null }));
        // What I hold now is the wallet plus the stack this hand left in front of me.
        const stack = me ? (event.updatedBalances[me] ?? 0) : 0;
        trackLedger(get().chips + stack);
      });
      s.on('slot_spin_result', (event) => {
        const { slot } = get();
        // A late reply from another cabinet must not turn these reels.
        if (!slot.spinning || (slot.machineId && event.machineId !== slot.machineId)) return;
        cancelTimer('spin');
        set((st) => ({
          slot: { ...st.slot, result: event, revealed: false },
          lastSlotProof: fairProof(
            'slots',
            event.spinId,
            {
              serverSeed: event.serverSeed,
              serverSeedHash: event.serverSeedHash,
              clientSeed: event.clientSeed ?? `slot-${get().lobby?.yourPlayerId ?? ''}`,
              nonce: event.nonce ?? null,
            },
            Date.now(),
            event.machineId
          ),
        }));
        later('reveal', REVEAL_FALLBACK_MS, () => get().revealSpin(event.spinId));
      });
      s.on('cosmetics_equipped', (event) => {
        set((st) => {
          const wear = <T extends { playerId: string | null }>(item: T): T =>
            item.playerId === event.playerId
              ? { ...item, equippedCosmetics: event.equippedCosmetics }
              : item;
          return {
            ...(st.lobby
              ? { lobby: { ...st.lobby, players: st.lobby.players.map(wear) } }
              : {}),
            snapshots: Object.fromEntries(
              Object.entries(st.snapshots).map(([id, snap]) => [
                id,
                { ...snap, seats: snap.seats.map(wear) },
              ])
            ),
            ...(event.playerId === st.lobby?.yourPlayerId
              ? { equippedCosmetics: event.equippedCosmetics }
              : {}),
          };
        });
      });
      s.on('roulette_result', (event) => {
        cancelTimer('rspin');
        const me = get().lobby?.yourPlayerId;
        const mine = event.bets
          .filter((b) => b.playerId === me)
          .map(({ betType, numbers, amount }) => ({ betType, numbers: [...numbers], amount }));
        if (mine.length > 0) set({ lastRouletteBets: mine });
        set((st) => ({
          roulette: {
            spinning: false,
            // Someone else's spin starts the wheel here too.
            spinSerial: st.roulette.spinning ? st.roulette.spinSerial : st.roulette.spinSerial + 1,
            result: event,
            revealed: false,
          },
          lastRouletteProof: fairProof(
            'roulette',
            event.roundId,
            {
              serverSeed: event.serverSeed,
              serverSeedHash: event.serverSeedHash,
              clientSeed:
                event.seatClientSeeds
                  ?.map((c) => `${c.seatIndex}:${c.playerId}:${c.clientSeed}`)
                  .join('\n') ?? '',
              nonce: event.nonce ?? null,
              ...(event.seatClientSeeds ? { seatClientSeeds: event.seatClientSeeds } : {}),
            },
            event.ts,
            event.tableId
          ),
        }));
        later('rreveal', ROULETTE_REVEAL_MS, () => get().revealRoulette(event.roundId));
      });
      s.on('chat_message', (event) => {
        const { chatLog, mutedPlayerIds, reportedMessageIds } = get();
        if (
          mutedPlayerIds.includes(event.playerId) ||
          reportedMessageIds.includes(event.id) ||
          chatLog.some((m) => m.id === event.id)
        ) {
          return;
        }
        set((st) => ({ chatLog: [...st.chatLog.slice(1 - MAX_CHAT), event] }));
        say(event.playerId, event.id, event.message);
      });
      s.on('glass_toasted', (event) => {
        const mine = event.playerId === get().lobby?.yourPlayerId;
        // My own glass already rose when I pressed the key.
        if (mine && performance.now() - toastedAt < TOAST_COOLDOWN_MS) return;
        raiseGlass(event.playerId, event.tableId);
        if (!mine && !get().mutedPlayerIds.includes(event.playerId)) {
          say(event.playerId, `toast:${event.ts}`, 'Cheers!');
        }
      });
      s.on('dealer_tipped', (event) => {
        say(
          `dealer:${event.tableId}`,
          `tip:${event.ts}`,
          `Much obliged, ${event.displayName}.`
        );
        if (event.playerId !== get().lobby?.yourPlayerId) return;
        // Tips come from the lobby wallet, never from the stack on the felt.
        if (!wheelInMotion(get().roulette)) set({ chips: event.newBalance });
        balanceChanged(-event.amount, 'Dealer tip', 'loss');
        notify(`You tipped the dealer ${event.amount.toLocaleString()} chips`);
      });
      s.on('seat_reserved', (event) => {
        const { pendingSit, reservedSeat } = get();
        if (event.status === 'waiting') {
          cancelTimer('sit');
          leftTableId = null;
          set((st) => ({
            reservedSeat: { tableId: event.tableId, seatIndex: event.seatIndex },
            pendingSit: null,
            seatIntent: null,
            stagedBet: 0,
            settlement: null,
            myLoungeSpotId: null,
            waitlist: without(st.waitlist, event.tableId),
            table: { tableId: event.tableId, mode: 'spectating', seatIndex: null },
          }));
          return;
        }
        if (reservedSeat?.tableId !== event.tableId && pendingSit?.tableId !== event.tableId) return;
        set({ reservedSeat: null });
        if (event.status === 'seated') {
          enterTable(event.tableId, event.seatIndex);
          const roomCode = get().lobby?.roomCode;
          if (roomCode) socket?.emit('sync_state', { roomCode, tableId: event.tableId });
          notify('Your seat is ready. You are in.');
        } else if (event.message) {
          notify(event.message, 'alert');
        }
      });
      s.on('seat_open_offer', (event) => {
        set({ seatOffer: event });
        later('offer', Math.max(0, event.expiresAtMs - Date.now()), () =>
          set((st) => ({ seatOffer: null, waitlist: without(st.waitlist, event.tableId) }))
        );
      });
      s.on('seed_commitment', (event) => {
        const upcoming = event.handId?.includes('-next:') ?? false;
        set((st) => ({
          fairCommitments: { ...st.fairCommitments, [event.tableId]: event },
          // `…-next:` seals a future round before its client seeds are taken; keep it by nonce.
          ...(upcoming ? { preCommitments: rememberPreCommitment(st.preCommitments, event) } : {}),
          ...(st.table?.tableId === event.tableId && !upcoming ? { seedCommitment: event } : {}),
        }));
      });
      s.on('seed_reveal', (event) => {
        if (get().table?.tableId !== event.tableId) return;
        const proven = pairSeedReveal(event, get().preCommitments, get().seedCommitment);
        // The next deal overwrites the live commitment, so pair them now.
        set({ seedReveal: event, ...(proven ? { provenHand: proven } : {}) });
      });
      s.on('player_disconnected', (event) => {
        set((st) => ({ disconnected: { ...st.disconnected, [event.playerId]: event } }));
      });
      s.on('player_reconnected', (event) => {
        set((st) => ({ disconnected: without(st.disconnected, event.playerId) }));
      });
      s.on('action_ack', () => set({ actionPending: false }));
      s.on('action_rejected', handleRejection);

      return s;
    };

    const begin = (intent: SessionIntent) => {
      session = intent;
      set({ joining: true, joinError: null });
      const s = connectSocket();
      if (s.connected) {
        sendSessionIntent();
      } else {
        set({ connection: 'connecting' });
        s.connect();
      }
    };

    /** Hangs up whatever line is open, live or solo. */
    const hangUp = () => {
      const { lobby } = get();
      if (socket) {
        if (lobby) socket.emit('leave_lobby', { roomCode: lobby.roomCode });
        socket.removeAllListeners();
        socket.disconnect();
        socket = null;
      }
      session = null;
      leftTableId = null;
      verifySeat = false;
      grants.clear();
      passOrdered = null;
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };

    const connectLive = (intent: SessionIntent) => {
      if (get().isSoloMode) {
        hangUp();
        set({ ...initialData(), profile: get().profile });
      }
      begin(intent);
    };

    const walkAwayFromTable = () => {
      cancelTimer('rspin');
      set((s) => ({ roulette: { ...s.roulette, spinning: false } }));
      cancelTimer('settlement');
      cancelTimer('sideshow');
      set({
        table: null,
        dealt: null,
        turnPrompt: null,
        actionPending: false,
        stagedBet: 0,
        sideshowPrompt: null,
        sideshowResult: null,
        settlement: null,
        seedCommitment: null,
        seedReveal: null,
      });
    };

    return {
      ...initialData(),

      setProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
      joinLobby: (params) => connectLive({ kind: 'join', params }),
      createPrivateLobby: (params) => connectLive({ kind: 'create', params }),

      leaveLobby: () => {
        const { profile } = get();
        hangUp();
        set({ ...initialData(), profile });
      },

      enterSoloHouse: (patch) => {
        const merged = { ...get().profile, ...patch };
        const profile = {
          ...merged,
          playerId: merged.playerId || `solo-${randomSeed(6)}`,
          displayName: merged.displayName.trim() || 'Guest',
        };
        hangUp();
        set({ ...initialData(), profile, isSoloMode: true });
        begin({ kind: 'join', params: { lobbyType: 'public' } });
        if (!isLocalHouse(socket)) return;
        const saved = socket.profileSummary();
        set((s) => ({
          dailyStreak: saved.dailyStreak,
          vipTier: saved.vipTier,
          dailyWheel: { ...s.dailyWheel, nextSpinAvailableAt: saved.nextWheelSpinAt },
        }));
        holdDrink(saved.myDrink ? { ...saved.myDrink } : null);
      },

      setLatency: (latencyMs) => set({ latencyMs }),

      walkStep: (gridX, gridY, facing, pos3d) => {
        const { lobby } = get();
        if (!lobby) return;
        emitPlayerMove(socket, {
          roomCode: lobby.roomCode,
          gridX,
          gridY,
          facing,
          ...(pos3d ? { pos3d } : {}),
        });
        const me = lobby.players.find((p) => p.playerId === lobby.yourPlayerId);
        // The camera owns my 3D position, so only a new tile or heading re-renders React.
        if (me && me.gridX === gridX && me.gridY === gridY && me.facing === facing) return;
        set({
          lobby: {
            ...lobby,
            players: lobby.players.map((p) =>
              p.playerId === lobby.yourPlayerId ? { ...p, gridX, gridY, facing, pos3d } : p
            ),
          },
        });
      },

      enterRoomTier: (roomTier) => {
        const state = get();
        if (!state.lobby || state.tierPending || state.roomTier === roomTier) return;
        if (state.lobby.lobbyType !== 'public') {
          notify('The elevator only serves the public floors', 'alert');
          return;
        }
        if (state.table || state.pendingSit) {
          notify('Stand up before taking the elevator', 'alert');
          return;
        }
        set({ tierPending: roomTier, seatIntent: null });
        later('tier', REQUEST_TIMEOUT_MS, () => {
          set({ tierPending: null });
          notify('The elevator did not answer', 'alert');
        });
        emitEnterRoomTier(socket, { roomTier }, ack());
      },

      orderDrink: (drinkId) => {
        const { lobby, drinkPending, connection } = get();
        if (!lobby || drinkPending) return;
        if (connection !== 'online') {
          notify('Line is down — order not sent', 'alert');
          return;
        }
        set({ drinkPending: drinkId });
        later('drink', REQUEST_TIMEOUT_MS, () => {
          set({ drinkPending: null });
          notify('The bartender did not answer', 'alert');
        });
        emitOrderBarDrink(socket, { roomCode: lobby.roomCode, drinkId }, ack());
      },

      sendEmote: (emoteCode) => {
        const { lobby } = get();
        if (lobby) socket?.emit('floor_emote', { roomCode: lobby.roomCode, emoteCode });
      },

      focusTable: (tableId) => set((s) => ({ focus: { tableId, nonce: s.focus.nonce + 1 } })),

      requestSeat: (tableId, seatIndex) => {
        if (get().table || get().pendingSit) return;
        set({ seatIntent: { tableId, seatIndex } });
      },
      cancelSeatRequest: () => set({ seatIntent: null }),

      confirmSit: (buyInChips) => {
        const intent = get().seatIntent;
        if (!intent) return;
        set({ seatIntent: null, pendingSit: { ...intent, buyInChips, stage: 'walking' } });
        // Covers a stalled walk as well as a silent server.
        later('sit', SIT_TIMEOUT_MS * 2, () => {
          abandonSit();
          notify('Seat request timed out', 'alert');
        });
      },

      arriveAtSeat: () => {
        const pending = get().pendingSit;
        if (!pending || pending.stage !== 'walking') return;
        set({ pendingSit: { ...pending, stage: 'requested' } });
        later('sit', SIT_TIMEOUT_MS, () => {
          abandonSit();
          notify('The house did not answer your seat request', 'alert');
        });
        socket?.emit(
          'sit_at_seat',
          {
            tableId: pending.tableId,
            seatIndex: pending.seatIndex,
            buyInChips: pending.buyInChips,
            clientSeed: rememberSeed(pending.tableId),
          },
          ack(() => {
            if (get().pendingSit?.tableId === pending.tableId) {
              enterTable(pending.tableId, pending.seatIndex);
            }
          })
        );
      },

      spectate: (tableId) => {
        if (get().table || get().pendingSit) return;
        get().leaveLounge();
        set({
          table: { tableId, mode: 'spectating', seatIndex: null },
          seatIntent: null,
          stagedBet: 0,
        });
        // The server answers a new spectator with a snapshot of its own.
        socket?.emit('spectate_table', { tableId, active: true });
      },

      openSlot: (machineId) => {
        if (get().table || get().pendingSit) return;
        const summary = get().lobby?.tables.find((t) => t.tableId === machineId);
        get().leaveLounge();
        set((s) => ({
          table: { tableId: machineId, mode: 'slot', seatIndex: null },
          seatIntent: null,
          stagedBet: summary?.minBet ?? 0,
          slot: {
            spinning: false,
            spinSerial: s.slot.spinSerial,
            result: null,
            revealed: false,
            machineId,
          },
        }));
      },

      leaveTable: () => {
        const { table, lobby, slot } = get();
        if (!table) return;
        if (get().reservedSeat) {
          // Walking away gives the held chair up.
          set({ reservedSeat: null });
          socket?.emit('leave_seat', { tableId: table.tableId });
        }
        if (table.mode === 'seated') {
          leftTableId = table.tableId;
          socket?.emit('leave_seat', { tableId: table.tableId });
        } else if (table.mode === 'spectating') {
          socket?.emit('spectate_table', { tableId: table.tableId, active: false });
        } else if (table.mode === 'roulette') {
          const { roulette } = get();
          if (roulette.result && !roulette.revealed) get().revealRoulette(roulette.result.roundId);
          socket?.emit('spectate_table', { tableId: table.tableId, active: false });
        } else if (slot.result && !slot.revealed) {
          get().revealSpin(slot.result.spinId);
        }
        walkAwayFromTable();
        if (lobby) socket?.emit('sync_state', { roomCode: lobby.roomCode });
      },

      addChip: (value) => get().setStake(get().stagedBet + value),

      setStake: (amount) => {
        const state = get();
        const summary = activeTableSummary(state);
        if (!summary || !wagering(state).open) return;
        let staged = Math.max(0, Math.floor(amount));
        const capped =
          summary.gameType === 'slots' ||
          summary.gameType === 'blackjack' ||
          summary.gameType === 'roulette';
        if (capped && summary.maxBet > 0) {
          staged = Math.min(staged, summary.maxBet);
        }
        set({ stagedBet: staged });
        // Blackjack has an open betting window: each chip updates the wager.
        if (
          summary.gameType === 'blackjack' &&
          staged >= summary.minBet &&
          (summary.maxBet <= 0 || staged <= summary.maxBet)
        ) {
          get().placeBet(staged);
        }
      },

      clearStake: () => set({ stagedBet: 0 }),

      placeBet: (amount, seatHandIndex) => {
        const state = get();
        if (state.table?.mode !== 'seated' || amount <= 0) return;
        socket?.emit(
          'place_bet',
          {
            tableId: state.table.tableId,
            handId: activeSnapshot(state)?.handId ?? '',
            amount,
            seatHandIndex,
          },
          ack()
        );
      },

      dealCards: () => {
        const { table } = get();
        if (table?.mode !== 'seated') return;
        set({ settlement: null });
        socket?.emit(
          'deal_cards',
          { tableId: table.tableId, clientSeed: rememberSeed(table.tableId) },
          ack()
        );
      },

      playerAction: (action) => {
        const state = get();
        if (state.table?.mode !== 'seated') return;
        const prompt = currentPrompt(state);
        const handId = activeSnapshot(state)?.handId ?? prompt?.handId ?? '';
        // BET and RAISE carry a raise-to total; every other stake is fixed by the house.
        const amount =
          (action === 'BET' || action === 'RAISE') && prompt
            ? wagerAmount(state.stagedBet, prompt)
            : undefined;
        const handIndex = action.startsWith('BJ_')
          ? mySeat(state)?.activeBlackjackHandIndex
          : undefined;
        // PEEK is out of turn, so it must not lock the turn buttons.
        if (action !== 'PEEK') set({ actionPending: true, stagedBet: 0 });
        socket?.emit(
          'player_action',
          { tableId: state.table.tableId, handId, action, amount, handIndex },
          ack(() => set({ actionPending: false }))
        );
      },

      respondSideshow: (accept) => {
        const { sideshowPrompt } = get();
        if (!sideshowPrompt) return;
        socket?.emit(
          'sideshow_respond',
          { tableId: sideshowPrompt.tableId, handId: sideshowPrompt.handId, accept },
          ack()
        );
        set({ sideshowPrompt: null });
      },

      spinSlot: (useFreeSpin = false) => {
        const state = get();
        const summary = activeTableSummary(state);
        if (state.table?.mode !== 'slot' || !summary || state.slot.spinning) return;
        if (state.connection !== 'online') {
          notify('Line is down — spin not sent', 'alert');
          return;
        }
        const betAmount = state.stagedBet || summary.minBet;
        if (!useFreeSpin && (betAmount <= 0 || betAmount > state.chips)) {
          notify(
            betAmount <= 0 ? 'Stage a wager with the chips first' : 'Not enough Velvet Chips',
            'alert'
          );
          return;
        }
        set({
          slot: {
            spinning: true,
            spinSerial: state.slot.spinSerial + 1,
            result: null,
            revealed: false,
            machineId: state.table.tableId,
          },
        });
        later('spin', SPIN_TIMEOUT_MS, () => {
          set((s) => ({ slot: { ...s.slot, spinning: false } }));
          notify('The machine did not respond', 'alert');
        });
        socket?.emit(
          'slot_spin',
          { machineId: state.table.tableId, betAmount, useFreeSpin, clientSeed: randomSeed() },
          ack()
        );
      },

      revealSpin: (spinId) => {
        const { slot } = get();
        if (slot.result?.spinId !== spinId || slot.revealed) return;
        cancelTimer('reveal');
        const { payout, betAmount, usedFreeSpin, isJackpot } = slot.result;
        set({
          slot: { ...slot, spinning: false, revealed: true },
          chips: slot.result.newBalance,
          freeSpinsRemaining: slot.result.freeSpinsRemaining,
          slotResultsByMachine: {
            ...get().slotResultsByMachine,
            [slot.result.machineId]: slot.result,
          },
        });
        const stake = usedFreeSpin ? 0 : betAmount;
        myResult(payout - stake, 'Noir Slots', stake, isJackpot);
      },

      equipCosmetic: (slot, itemId) => {
        if (!get().lobby) return;
        if (get().connection !== 'online') {
          notify('Line is down — wardrobe unchanged', 'alert');
          return;
        }
        socket?.emit(
          'equip_cosmetic',
          { slot, itemId },
          ack(() =>
            set((s) => {
              const next = { ...s.equippedCosmetics };
              if (itemId === null) delete next[slot];
              else next[slot] = itemId;
              return { equippedCosmetics: next };
            })
          )
        );
      },

      openRoulette: (tableId) => {
        if (get().table || get().pendingSit) return;
        const summary = get().lobby?.tables.find((t) => t.tableId === tableId);
        get().leaveLounge();
        set((s) => ({
          table: { tableId, mode: 'roulette', seatIndex: null },
          seatIntent: null,
          stagedBet: summary?.minBet ?? 0,
          waitlist: without(s.waitlist, tableId),
        }));
        // Subscribes to the layout's bets and recent numbers.
        socket?.emit('spectate_table', { tableId, active: true });
      },

      placeRouletteBet: (betType, numbers) => {
        const state = get();
        const summary = activeTableSummary(state);
        if (state.table?.mode !== 'roulette' || !summary || wheelInMotion(state.roulette)) return;
        if (state.connection !== 'online') {
          notify('Line is down — bet not sent', 'alert');
          return;
        }
        const amount = state.stagedBet || summary.minBet;
        if (amount < summary.minBet || (summary.maxBet > 0 && amount > summary.maxBet)) {
          notify(`Table limits ${summary.minBet}–${summary.maxBet}`, 'alert');
          return;
        }
        if (amount > state.chips) {
          notify('Not enough Velvet Chips', 'alert');
          return;
        }
        if (!isLegalRouletteBet(betType, numbers)) {
          notify('That is not a bet the felt takes', 'alert');
          return;
        }
        const picked = normalizeBetNumbers(betType, numbers);
        const tableId = state.table.tableId;
        // A new chip opens a new round: yesterday's result comes off the felt.
        if (state.roulette.result) {
          set({ roulette: { ...state.roulette, result: null, revealed: false } });
        }
        socket?.emit(
          'roulette_bet',
          { tableId, betType, numbers: picked, amount, clientSeed: rememberSeed(tableId) },
          ack(() =>
            notify(
              `Bet placed: ${selectionLabel({ betType, numbers: picked })} · ${amount.toLocaleString()}`
            )
          )
        );
      },

      spinRoulette: () => {
        const state = get();
        if (state.table?.mode !== 'roulette' || wheelInMotion(state.roulette)) return;
        if (state.connection !== 'online') {
          notify('Line is down — spin not sent', 'alert');
          return;
        }
        set({
          roulette: {
            spinning: true,
            spinSerial: state.roulette.spinSerial + 1,
            result: null,
            revealed: false,
          },
        });
        later('rspin', ROULETTE_SPIN_TIMEOUT_MS, () => {
          set((s) => ({ roulette: { ...s.roulette, spinning: false } }));
          notify('The croupier did not respond', 'alert');
        });
        const tableId = state.table.tableId;
        socket?.emit('roulette_spin', { tableId, clientSeed: rememberSeed(tableId) }, ack());
      },

      revealRoulette: (roundId) => {
        const { roulette, lobby } = get();
        const result = roulette.result;
        if (!result || result.roundId !== roundId || roulette.revealed) return;
        cancelTimer('rreveal');
        const me = lobby?.yourPlayerId ?? '';
        const balance = result.newBalances[me];
        set((s) => ({
          roulette: { ...s.roulette, revealed: true },
          rouletteHistory: {
            ...s.rouletteHistory,
            [result.tableId]: [
              { number: result.winningNumber, color: result.winningColor },
              ...(s.rouletteHistory[result.tableId] ?? []),
            ].slice(0, MAX_HISTORY),
          },
          ...(balance !== undefined ? { chips: balance } : {}),
        }));
        const mine = result.bets.filter((b) => b.playerId === me);
        if (mine.length === 0) return;
        const paid = mine.reduce((n, b) => n + b.payout, 0);
        const staked = mine.reduce((n, b) => n + b.amount, 0);
        const outcome = `${result.winningNumber} ${result.winningColor.toLowerCase()}`;
        myResult(
          paid - staked,
          `Roulette · ${outcome}`,
          staked,
          mine.some((b) => b.betType === 'STRAIGHT' && b.payout > 0)
        );
        notify(
          paid > 0
            ? `${outcome} — you are paid ${paid.toLocaleString()} chips`
            : `${outcome} — the house takes this one`
        );
      },

      sendChat: (message) => {
        const { lobby, table } = get();
        const text = message.trim().slice(0, MAX_CHAT_LENGTH);
        if (!lobby || !text) return;
        // A slot cabinet has no table to talk to: speak to the floor instead.
        const tableId = table && table.mode !== 'slot' ? table.tableId : undefined;
        socket?.emit(
          'table_chat',
          { roomCode: lobby.roomCode, tableId, message: text },
          ack()
        );
      },

      toastGlass: () => {
        const state = get();
        const { lobby, table } = state;
        if (
          !lobby ||
          !heldDrink(mySeat(state)?.activeDrink ?? state.myDrink, state.equippedCosmetics)
        ) {
          return;
        }
        const now = performance.now();
        if (now - toastedAt < TOAST_COOLDOWN_MS) return;
        toastedAt = now;
        raiseGlass(lobby.yourPlayerId, table?.tableId);
        socket?.emit('toast_glass', { roomCode: lobby.roomCode, tableId: table?.tableId }, ack());
      },

      tipDealer: (amount) => {
        const { table } = get();
        if (!table || (table.mode !== 'seated' && table.mode !== 'roulette') || amount <= 0) return;
        socket?.emit('tip_dealer', { tableId: table.tableId, amount }, ack());
      },

      toggleSitOut: (sitOut) => {
        const { table } = get();
        if (table?.mode !== 'seated') return;
        socket?.emit(
          'toggle_sit_out',
          { tableId: table.tableId, sitOut },
          ack(() =>
            set((s) => {
              const snapshot = s.snapshots[table.tableId];
              if (!snapshot) return {};
              const seats = snapshot.seats.map((seat) =>
                seat.seatIndex === table.seatIndex ? { ...seat, isSittingOut: sitOut } : seat
              );
              return { snapshots: { ...s.snapshots, [table.tableId]: { ...snapshot, seats } } };
            })
          )
        );
      },

      queueForSeat: (tableId, join) => {
        if (!get().lobby) return;
        socket?.emit(
          'queue_for_seat',
          { tableId, join },
          ack(() => {
            set((s) => ({
              waitlist: join ? { ...s.waitlist, [tableId]: true } : without(s.waitlist, tableId),
            }));
          })
        );
      },

      acceptSeatOffer: () => {
        const offer = get().seatOffer;
        if (!offer) return;
        cancelTimer('offer');
        set((s) => ({ seatOffer: null, waitlist: without(s.waitlist, offer.tableId) }));
        if (get().pendingSit) return;
        if (get().table) get().leaveTable();
        // The buy-in dialog and the walk to the chair follow as for any other seat.
        get().requestSeat(offer.tableId, offer.seatIndex);
      },

      declineSeatOffer: () => {
        const offer = get().seatOffer;
        if (!offer) return;
        cancelTimer('offer');
        set({ seatOffer: null });
        get().queueForSeat(offer.tableId, false);
      },

      pushNotice: (text, tone = 'info') => notify(text, tone),
      dismissNotice: (id) => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) })),
      reloadChips: async () => {
        const playerId = get().profile.playerId || get().lobby?.yourPlayerId;
        if (!playerId) return;
        const result =
          get().isSoloMode && isLocalHouse(socket)
            ? socket.houseReload()
            : await requestHouseReload(playerId, undefined, {
                sessionToken: get().profile.sessionToken,
              });
        if (!result.ok) {
          notify(result.message, 'alert');
          return;
        }
        set(
          get().lobby?.lobbyType === 'private'
            ? { walletChips: result.bankroll }
            : { chips: result.bankroll, walletChips: result.bankroll }
        );
        notify(`House Reload: +${result.granted.toLocaleString()} Velvet Chips`, 'info');
      },
      tableRebuy: (amount) => {
        const { table } = get();
        if (table?.mode !== 'seated' || !lineOpen('rebuy') || !affordable(amount)) return;
        emitTableRebuy(
          socket,
          { tableId: table.tableId, amount },
          ack(() => notify(`Rebuy: ${amount.toLocaleString()} chips to your stack`))
        );
      },

      rouletteClearBets: () => {
        const { table, roulette } = get();
        if (table?.mode !== 'roulette' || wheelInMotion(roulette) || !lineOpen('request')) return;
        emitRouletteClearBets(socket, { tableId: table.tableId }, ack());
      },

      rouletteUndoBet: () => {
        const { table, roulette } = get();
        if (table?.mode !== 'roulette' || wheelInMotion(roulette) || !lineOpen('request')) return;
        emitRouletteUndoBet(socket, { tableId: table.tableId }, ack());
      },

      rouletteRebet: () => {
        const state = get();
        const { table, roulette } = state;
        if (table?.mode !== 'roulette' || wheelInMotion(roulette)) return;
        const total = rouletteRebetTotal(state);
        if (total <= 0) {
          notify('No previous bets to repeat', 'alert');
          return;
        }
        if (!lineOpen('bet') || !affordable(total)) return;
        if (roulette.result) set({ roulette: { ...roulette, result: null, revealed: false } });
        emitRouletteRebet(
          socket,
          { tableId: table.tableId, clientSeed: rememberSeed(table.tableId) },
          ack(() => notify(`Same again: ${total.toLocaleString()} chips`))
        );
      },

      sipDrink: () => {
        const { lobby, myDrink } = get();
        if (!lobby || !myDrink || !lineOpen('sip')) return;
        emitSipDrink(socket, { roomCode: lobby.roomCode }, ack());
      },

      orderBarRound: (drinkId) => {
        const { lobby, drinkPending, table } = get();
        if (!lobby || drinkPending || !lineOpen('order')) return;
        set({ drinkPending: drinkId });
        later('drink', REQUEST_TIMEOUT_MS, () => {
          set({ drinkPending: null });
          notify('The bartender did not answer', 'alert');
        });
        const tableId = table && table.mode !== 'slot' ? table.tableId : undefined;
        emitOrderBarRound(socket, { roomCode: lobby.roomCode, drinkId, tableId }, ack());
      },

      tipStage: (amount) => {
        const { lobby } = get();
        if (!lobby || !lineOpen('tip') || !affordable(amount)) return;
        emitStageTip(socket, { roomCode: lobby.roomCode, amount }, ack());
      },

      applaudStage: () => {
        const { lobby } = get();
        const now = performance.now();
        if (!lobby || now - applaudedAt < APPLAUD_COOLDOWN_MS || !lineOpen('applause')) return;
        applaudedAt = now;
        emitStageApplaud(socket, { roomCode: lobby.roomCode }, ack());
      },

      sitLounge: (spotId) => {
        const { lobby, table, pendingSit, loungeOccupancy } = get();
        if (!lobby || table || pendingSit || !lineOpen('request')) return;
        const holder = loungeOccupancy[spotId]?.playerId;
        if (holder && holder !== lobby.yourPlayerId) {
          notify('That seat is taken', 'alert');
          return;
        }
        emitSitLounge(
          socket,
          { roomCode: lobby.roomCode, spotId },
          ack(() => set({ myLoungeSpotId: spotId }))
        );
      },

      leaveLounge: () => {
        const { lobby, myLoungeSpotId } = get();
        if (!lobby || !myLoungeSpotId) return;
        // Stand up at once; the house's occupancy list follows.
        set({ myLoungeSpotId: null });
        emitLeaveLounge(socket, { roomCode: lobby.roomCode }, ack());
      },

      playBaccarat: (bets) => {
        const total = bets.reduce((sum, b) => sum + b.amount, 0);
        if (get().baccarat.playing || !lineOpen('bet') || !affordable(total)) return;
        set((s) => ({ baccarat: { ...s.baccarat, playing: true, result: null } }));
        later('baccarat', REQUEST_TIMEOUT_MS, () => {
          set((s) => ({ baccarat: { ...s.baccarat, playing: false } }));
          notify('The punto banco table did not answer', 'alert');
        });
        emitBaccaratPlay(socket, { bets, clientSeed: randomSeed() }, ack());
      },

      playHiLo: (action, stake) => {
        if (get().hilo.pending || !lineOpen('bet')) return;
        if (action === 'start' && !affordable(stake ?? 0)) return;
        set((s) => ({ hilo: { ...s.hilo, pending: true } }));
        later('hilo', REQUEST_TIMEOUT_MS, () => {
          set((s) => ({ hilo: { ...s.hilo, pending: false } }));
          notify('The Hi-Lo ladder did not answer', 'alert');
        });
        emitHiLoPlay(
          socket,
          { action, ...(action === 'start' ? { stake, clientSeed: randomSeed() } : {}) },
          ack()
        );
      },

      playDice: (bets) => {
        const total = bets.reduce((sum, b) => sum + b.amount, 0);
        if (get().dice.rolling || !lineOpen('bet') || !affordable(total)) return;
        set((s) => ({ dice: { ...s.dice, rolling: true, result: null } }));
        later('dice', REQUEST_TIMEOUT_MS, () => {
          set((s) => ({ dice: { ...s.dice, rolling: false } }));
          notify('The dice table did not answer', 'alert');
        });
        emitDicePlay(socket, { bets, clientSeed: randomSeed() }, ack());
      },

      spinDailyWheel: () => {
        const { dailyWheel } = get();
        if (dailyWheel.spinning || !lineOpen('spin')) return;
        if (Date.now() < dailyWheel.nextSpinAvailableAt) {
          notify('The wheel rests until tomorrow', 'alert');
          return;
        }
        set({ dailyWheel: { ...dailyWheel, spinning: true, result: null } });
        later('wheel', REQUEST_TIMEOUT_MS, () => {
          set((s) => ({ dailyWheel: { ...s.dailyWheel, spinning: false } }));
          notify('The wheel did not answer', 'alert');
        });
        wheelSeed = randomSeed();
        emitDailyWheelSpin(socket, { clientSeed: wheelSeed }, ack());
      },

      buyCosmetic: (itemId, equip = false) => {
        const { chips, xpLevel, unlockedCosmetics, lobby } = get();
        if (!lineOpen('purchase')) return;
        // In a private room the shop charges a wallet I cannot see from here.
        const bankroll = lobby?.lobbyType === 'private' ? Number.MAX_SAFE_INTEGER : chips;
        const check = checkCosmeticPurchase({ bankroll, xpLevel, unlockedCosmetics }, itemId);
        if (!check.allowed) {
          notify(check.reason, 'alert');
          return;
        }
        emitShopBuyCosmetic(socket, { itemId, equip }, ack());
      },

      upgradeVip: (targetTier) => {
        if (!lineOpen('request')) return;
        passOrdered = targetTier ?? null;
        emitVipUpgrade(socket, targetTier ? { targetTier } : {}, ack());
      },

      claimMission: (missionId) => {
        const mission = get().missions.find((m) => m.id === missionId);
        if (!mission?.completed || mission.claimed || !lineOpen('claim')) return;
        emitClaimMission(socket, { missionId }, ack());
      },

      dismissCelebration: () => {
        cancelTimer('celebration');
        set({ celebration: null });
      },

      linkAccount: async (handle, pin) => {
        const error = checkCredentials(handle, pin);
        if (error) return { ok: false, error };
        if (get().isSoloMode) {
          if (!isLocalHouse(socket)) return { ok: false, error: 'The house is not open' };
          const linked = socket.linkAccount(handle, pin);
          if (!linked.ok) return linked;
          set({ accountHandle: linked.handle });
          return { ok: true, recoveryCode: linked.recoveryCode };
        }
        const playerId = get().lobby?.yourPlayerId || get().profile.playerId;
        if (!playerId) return { ok: false, error: 'Join the floor first' };
        const reply = await requestAccountLink(
          playerId,
          { handle: normalizeAccountHandle(handle), pin },
          get().profile.sessionToken
        );
        if (!reply.ok) return reply;
        set({ accountHandle: reply.data.handle });
        return { ok: true, recoveryCode: reply.data.recoveryCode };
      },

      recoverAccount: async (handleOrRecoveryCode, pin) => {
        const claim = handleOrRecoveryCode.trim();
        if (!claim) return { ok: false, error: 'Enter your handle or recovery code' };
        if (get().isSoloMode) {
          if (!isLocalHouse(socket)) return { ok: false, error: 'The house is not open' };
          const found = socket.recoverAccount(claim, pin);
          if (!found.ok) return found;
          get().enterSoloHouse({ playerId: found.playerId, sessionToken: undefined });
          return { ok: true };
        }
        const reply = await requestAccountRecover({
          handleOrRecoveryCode: claim,
          ...(pin ? { pin } : {}),
        });
        if (!reply.ok) return reply;
        const { playerId, sessionToken, handle } = reply.data;
        rememberRecoveredCard(playerId, sessionToken);
        const profile = { ...get().profile, playerId, sessionToken };
        const rejoin = get().lobby ? session : null;
        if (rejoin) {
          // The old card leaves the floor before the recovered one walks in.
          hangUp();
          set({ ...initialData(), profile, accountHandle: handle });
          begin(rejoin);
        } else {
          set({ profile, accountHandle: handle });
        }
        return { ok: true };
      },

      purchaseStoreBundle: async (bundleId) => {
        const bundle = storeBundle(bundleId);
        if (!bundle) return { ok: false, error: 'No such Collector Pack' };
        if (get().storePending) return { ok: false, error: 'An unlock is already under way' };
        if (!get().lobby) return { ok: false, error: 'Join the floor first' };
        const { cashBalance } = get();
        if (cashBalance < bundle.priceCash) {
          const error = `${bundle.name} needs ${formatVelvetCash(bundle.priceCash)} Velvet Cash (you have ${formatVelvetCash(cashBalance)}). Win hands, level up and claim missions to earn more.`;
          notify(error, 'alert');
          return { ok: false, error };
        }
        if (get().isSoloMode) {
          const result = isLocalHouse(socket) ? socket.purchaseBundle(bundleId) : null;
          if (!result) return { ok: false, error: 'The cashier is closed' };
          if ('error' in result) {
            notify(result.error, 'alert');
            return { ok: false, error: result.error };
          }
          applyPurchase(result);
          return { ok: true, cashSpent: result.cashSpent };
        }
        const playerId = get().lobby!.yourPlayerId;
        set({ storePending: bundleId });
        // Kept until the house answers, so a retry after a lost reply is never charged twice.
        const order = `${playerId}:${bundleId}`;
        const requestId = checkoutIds.get(order) ?? randomSeed();
        checkoutIds.set(order, requestId);
        const reply = await requestStoreCheckout(
          playerId,
          { bundleId, mode: 'cash', requestId },
          get().profile.sessionToken
        );
        set({ storePending: null });
        if (!reply.ok) {
          notify(reply.error, 'alert');
          return reply;
        }
        checkoutIds.delete(order);
        applyPurchase(reply.data, reply.data.duplicate === true);
        return { ok: true, cashSpent: reply.data.cashSpent };
      },

      mutePlayer: (playerId, displayName) => {
        const { mutedPlayerIds, lobby, profile, chatLog } = get();
        const me = lobby?.yourPlayerId ?? profile.playerId;
        if (!playerId || playerId === me || mutedPlayerIds.includes(playerId)) return;
        const resolvedName =
          displayName ||
          chatLog.find((m) => m.playerId === playerId)?.displayName ||
          lobby?.players.find((p) => p.playerId === playerId)?.displayName ||
          playerId.slice(0, 12);
        const muted = [...mutedPlayerIds, playerId];
        saveMuted(muted);
        cancelTimer(`bubble:${playerId}`);
        cancelTimer(`emote:${playerId}`);
        set((s) => ({
          mutedPlayerIds: muted,
          mutedPlayerNames: { ...s.mutedPlayerNames, [playerId]: resolvedName },
          chatLog: s.chatLog.filter((m) => m.playerId !== playerId),
          bubbles: without(s.bubbles, playerId),
          emotes: without(s.emotes, playerId),
        }));
      },

      unmutePlayer: (playerId) => {
        const muted = get().mutedPlayerIds.filter((id) => id !== playerId);
        saveMuted(muted);
        set((s) => ({ mutedPlayerIds: muted, mutedPlayerNames: without(s.mutedPlayerNames, playerId) }));
      },

      reportChatMessage: (id) => {
        const message = get().chatLog.find((m) => m.id === id);
        if (!message) return;
        socket?.emit(
          'report_chat_message',
          {
            messageId: id,
            targetPlayerId: message.playerId,
            snippet: message.message.slice(0, 120),
          },
          ack()
        );
        set((s) => ({
          reportedMessageIds: [...s.reportedMessageIds.slice(1 - MAX_REPORTED), id],
          chatLog: s.chatLog.filter((m) => m.id !== id),
          bubbles:
            s.bubbles[message.playerId]?.id === id
              ? without(s.bubbles, message.playerId)
              : s.bubbles,
        }));
        notify('Message reported to moderation and hidden');
      },

      dismissSettlement: () => set({ settlement: null }),
      dismissSideshowResult: () => set({ sideshowResult: null }),
    };
  });
}

export const casinoStore = createCasinoStore();

// The band follows whatever the stage is playing.
casinoStore.subscribe((state, previous) => {
  if (state.stageShow !== previous.stageShow) noirAudio.setStageShow(state.stageShow);
});

// Chips sliding to an opponent must not ring my win jingle.
noirAudio.setWinGate(() => allowsWinJingle(casinoStore.getState()));

export function useCasinoStore<T>(selector: (state: CasinoState) => T): T {
  return useStore(casinoStore, selector);
}
