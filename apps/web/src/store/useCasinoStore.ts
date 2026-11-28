'use client';

import type {
  ActionRejectedEvent,
  LobbyStateEvent,
  ProgressionSummary,
  TableSnapshotEvent,
} from '@velvet-noir/shared-events';
import { SOCKET_EVENTS } from '@velvet-noir/shared-events';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import {
  AckResponse,
  CasinoSocket,
  CasinoSocketFactory,
  createCasinoSocket,
  emitEnterRoomTier,
  emitOrderBarDrink,
  emitPlayerMove,
  isRejection,
  randomSeed,
  requestHouseReload,
} from '../network/socketClient';
import { heldDrink } from '../lib/cosmetics';
import { selectionLabel } from '../lib/roulette';
import {
  activeSnapshot,
  activeTableSummary,
  currentPrompt,
  mySeat,
  wagerAmount,
  wagering,
} from './selectors';
import type {
  CasinoData,
  CasinoState,
  CreatePrivateParams,
  JoinPrivateParams,
  JoinPublicParams,
  Notice,
} from './types';

export type { CasinoState } from './types';

type SessionIntent =
  | { kind: 'join'; params: JoinPublicParams | JoinPrivateParams }
  | { kind: 'create'; params: CreatePrivateParams };

const SIT_TIMEOUT_MS = 7000;
const SPIN_TIMEOUT_MS = 7000;
const REVEAL_FALLBACK_MS = 3200;
const NOTICE_MS = 4500;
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
  provenHand: null,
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
  socketFactory: CasinoSocketFactory = createCasinoSocket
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
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const later = (key: string, ms: number, fn: () => void) => {
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(fn, ms));
  };
  const cancelTimer = (key: string) => {
    clearTimeout(timers.get(key));
    timers.delete(key);
  };

  return createStore<CasinoState>()((set, get) => {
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

    const rememberSeed = (tableId: string): string => {
      const clientSeed = randomSeed();
      set((s) => ({ clientSeeds: { ...s.clientSeeds, [tableId]: clientSeed } }));
      return clientSeed;
    };

    const enterTable = (tableId: string, seatIndex: number) => {
      cancelTimer('sit');
      leftTableId = null;
      set((s) => ({ waitlist: without(s.waitlist, tableId) }));
      set({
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
      if (rejection.event === SOCKET_EVENTS.ORDER_BAR_DRINK) {
        cancelTimer('drink');
        set({ drinkPending: null });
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
        set((s) => ({
          snapshots: {},
          recentChipEvents: [],
          barDrinks: [],
          emotes: {},
          myDrink: null,
          roulette: { spinning: false, spinSerial: s.roulette.spinSerial, result: null, revealed: false },
          rouletteHistory: {},
          chatLog: [],
          bubbles: {},
          lastToast: null,
          clientSeeds: {},
          waitlist: {},
          seatOffer: null,
          provenHand: null,
        }));
      }
      // Keep a reconnect on the floor the elevator last reached.
      if (lobby.roomTier && session?.kind === 'join' && session.params.lobbyType === 'public') {
        session = { kind: 'join', params: { lobbyType: 'public', roomTier: lobby.roomTier } };
      }
      const current = get();
      const roomTier = lobby.roomTier ?? current.roomTier;
      if (current.tierPending === roomTier) cancelTimer('tier');
      set({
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
        // A ball still in the air must not be spoiled by the wallet.
        chips: wheelInMotion(current.roulette) ? current.chips : lobby.yourChips,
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

    const applyProgression = (summary: ProgressionSummary) =>
      set((s) => ({
        xp: summary.xp,
        xpLevel: summary.xpLevel,
        xpToNextLevel: summary.xpToNextLevel,
        unlockedRooms: summary.unlockedRooms,
        unlockedCosmetics: summary.unlockedCosmetics ?? s.unlockedCosmetics,
      }));

    const connectSocket = (): CasinoSocket => {
      if (socket) return socket;
      const s = socketFactory();
      socket = s;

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
          actionPending: false,
          roulette: { ...st.roulette, spinning: false },
          slot: st.slot.result ? st.slot : { ...st.slot, spinning: false },
        }));
      });
      s.on('connect_error', () => set({ connection: 'offline' }));

      s.on('lobby_state', applyLobby);
      s.on('player_moved', (event) => {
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
        // Private rooms have their own wallet, and a spinning reel must not be spoiled.
        if (lobby.lobbyType === 'public' && !slot.spinning && !wheelInMotion(roulette)) {
          set({ chips: event.bankroll });
        }
        if (levelled) notify(`Level ${event.xpLevel} reached`);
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
          ...(mine
            ? { drinkPending: null, chips: event.newBalance, myDrink: event.drinkId }
            : {}),
        }));
        if (mine) notify(`${event.drinkName} served · ${event.cost} chips`);
      });
      s.on('pot_settlement', (event) => {
        const me = get().lobby?.yourPlayerId;
        const mine = me ? event.progressionUpdates?.[me] : undefined;
        if (mine) applyProgression(mine);
        if (get().table?.tableId !== event.tableId) return;
        set({
          settlement: event,
          turnPrompt: null,
          sideshowPrompt: null,
          actionPending: false,
          stagedBet: 0,
        });
        later('settlement', SETTLEMENT_MS, () => set({ settlement: null }));
      });
      s.on('slot_spin_result', (event) => {
        if (!get().slot.spinning) return;
        cancelTimer('spin');
        set((st) => ({ slot: { ...st.slot, result: event, revealed: false } }));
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
        set((st) => ({
          roulette: {
            spinning: false,
            // Someone else's spin starts the wheel here too.
            spinSerial: st.roulette.spinning ? st.roulette.spinSerial : st.roulette.spinSerial + 1,
            result: event,
            revealed: false,
          },
        }));
        later('rreveal', ROULETTE_REVEAL_MS, () => get().revealRoulette(event.roundId));
      });
      s.on('chat_message', (event) => {
        if (get().chatLog.some((m) => m.id === event.id)) return;
        set((st) => ({ chatLog: [...st.chatLog.slice(1 - MAX_CHAT), event] }));
        say(event.playerId, event.id, event.message);
      });
      s.on('glass_toasted', (event) => {
        const mine = event.playerId === get().lobby?.yourPlayerId;
        // My own glass already rose when I pressed the key.
        if (mine && performance.now() - toastedAt < TOAST_COOLDOWN_MS) return;
        raiseGlass(event.playerId, event.tableId);
        if (!mine) say(event.playerId, `toast:${event.ts}`, 'Cheers!');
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
        notify(`You tipped the dealer ${event.amount.toLocaleString()} chips`);
      });
      s.on('seat_open_offer', (event) => {
        set({ seatOffer: event });
        later('offer', Math.max(0, event.expiresAtMs - Date.now()), () =>
          set((st) => ({ seatOffer: null, waitlist: without(st.waitlist, event.tableId) }))
        );
      });
      s.on('seed_commitment', (event) => {
        if (get().table?.tableId === event.tableId) set({ seedCommitment: event });
      });
      s.on('seed_reveal', (event) => {
        if (get().table?.tableId !== event.tableId) return;
        const commitment = get().seedCommitment;
        set({
          seedReveal: event,
          // The next deal overwrites the commitment, so pair them now.
          ...(commitment?.handId === event.handId
            ? {
                provenHand: {
                  tableId: event.tableId,
                  handId: event.handId,
                  nonce: event.nonce,
                  serverSeed: event.serverSeed,
                  serverSeedHash: commitment.serverSeedHash,
                  deckOrder: event.deckOrder,
                },
              }
            : {}),
        });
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
      joinLobby: (params) => begin({ kind: 'join', params }),
      createPrivateLobby: (params) => begin({ kind: 'create', params }),

      leaveLobby: () => {
        const { lobby, profile } = get();
        if (socket) {
          if (lobby) socket.emit('leave_lobby', { roomCode: lobby.roomCode });
          socket.removeAllListeners();
          socket.disconnect();
          socket = null;
        }
        session = null;
        leftTableId = null;
        for (const timer of timers.values()) clearTimeout(timer);
        timers.clear();
        set({ ...initialData(), profile });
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
        set((s) => ({
          table: { tableId: machineId, mode: 'slot', seatIndex: null },
          seatIntent: null,
          stagedBet: summary?.minBet ?? 0,
          slot: { spinning: false, spinSerial: s.slot.spinSerial, result: null, revealed: false },
        }));
      },

      leaveTable: () => {
        const { table, lobby, slot } = get();
        if (!table) return;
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
        set({
          slot: { ...slot, spinning: false, revealed: true },
          chips: slot.result.newBalance,
          freeSpinsRemaining: slot.result.freeSpinsRemaining,
        });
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
        const tableId = state.table.tableId;
        // A new chip opens a new round: yesterday's result comes off the felt.
        if (state.roulette.result) {
          set({ roulette: { ...state.roulette, result: null, revealed: false } });
        }
        socket?.emit(
          'roulette_bet',
          { tableId, betType, numbers, amount, clientSeed: rememberSeed(tableId) },
          ack(() =>
            notify(
              `Bet placed: ${selectionLabel({ betType, numbers })} · ${amount.toLocaleString()}`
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
        const outcome = `${result.winningNumber} ${result.winningColor.toLowerCase()}`;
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
        if (!lobby || !heldDrink(mySeat(state)?.activeDrink ?? state.myDrink, state.equippedCosmetics)) {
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

      dismissNotice: (id) => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) })),
      reloadChips: async () => {
        const playerId = get().profile.playerId || get().lobby?.yourPlayerId;
        if (!playerId) return;
        const result = await requestHouseReload(playerId);
        if (!result.ok) {
          notify(result.message, 'alert');
          return;
        }
        set({ chips: result.bankroll });
        notify(`House Reload: +${result.granted.toLocaleString()} Velvet Chips`, 'info');
      },
      dismissSettlement: () => set({ settlement: null }),
      dismissSideshowResult: () => set({ sideshowResult: null }),
    };
  });
}

export const casinoStore = createCasinoStore();

export function useCasinoStore<T>(selector: (state: CasinoState) => T): T {
  return useStore(casinoStore, selector);
}
