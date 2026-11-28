import type {
  LobbyStateEvent,
  SeatState,
  TableSnapshotEvent,
  TableSummary,
} from '@velvet-noir/shared-events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CasinoSocket } from '../network/socketClient';
import { myHoleCards, tableControls } from '../store/selectors';
import { createCasinoStore } from '../store/useCasinoStore';

type Handler = (...args: unknown[]) => void;

function fakeSocket() {
  const handlers = new Map<string, Handler>();
  const sent: Array<{ event: string; payload: Record<string, unknown>; ack?: Handler }> = [];
  const socket = {
    connected: false,
    on: (event: string, handler: Handler) => handlers.set(event, handler),
    emit: (event: string, payload: Record<string, unknown>, ack?: Handler) =>
      sent.push({ event, payload, ack }),
    connect: () => {
      socket.connected = true;
      handlers.get('connect')?.();
    },
    disconnect: () => (socket.connected = false),
    removeAllListeners: () => handlers.clear(),
  };
  return {
    socket: socket as unknown as CasinoSocket,
    sent,
    receive: (event: string, payload: unknown) => handlers.get(event)?.(payload),
    names: () => sent.map((s) => s.event),
    last: (event: string) => [...sent].reverse().find((s) => s.event === event)!,
  };
}

const table = (tableId: string, gameType: TableSummary['gameType']): TableSummary => ({
  tableId,
  label: tableId,
  gameType,
  phase: 'IDLE',
  pot: 0,
  occupiedSeats: 0,
  maxSeats: gameType === 'slots' ? 1 : 5,
  minBet: 20,
  maxBet: 500,
  gridX: 5,
  gridY: 5,
});

const lobby = (seatedTableId: string | null = null): LobbyStateEvent => ({
  roomCode: 'VN-1',
  lobbyName: 'Parlor',
  lobbyType: 'public',
  isHost: false,
  hostPlayerId: null,
  players: [
    {
      playerId: 'me',
      displayName: 'Me',
      avatarPreset: 'inspector',
      gridX: 1,
      gridY: 1,
      facing: 'S',
      seatedTableId,
      seatIndex: seatedTableId ? 0 : null,
    },
  ],
  tables: [table('tp', 'teen-patti'), table('bj', 'blackjack'), table('s1', 'slots')],
  yourPlayerId: 'me',
  yourChips: 5000,
  freeSpinsRemaining: 3,
});

const seat = (patch: Partial<SeatState> = {}): SeatState => ({
  seatIndex: 0,
  playerId: 'me',
  displayName: 'Me',
  avatarPreset: 'inspector',
  status: 'ACTIVE',
  chips: 1000,
  roundBet: 0,
  totalBet: 20,
  isSeen: false,
  blindTurnsUsed: 0,
  cards: [0, 1, 2].map(() => ({ suit: 'spades' as const, rank: 2 as const, faceUp: false })),
  ...patch,
});

const snapshot = (patch: Partial<TableSnapshotEvent> = {}): TableSnapshotEvent => ({
  tableId: 'tp',
  gameType: 'teen-patti',
  handId: 'h1',
  phase: 'BETTING_LOOP',
  pot: 40,
  sidePots: [],
  dealerSeatIndex: 1,
  activeSeatIndex: 0,
  turnExpiresAtMs: 0,
  communityCards: [],
  seats: [seat()],
  spectatorCount: 0,
  isSpectator: false,
  minBet: 20,
  maxBet: 500,
  currentStake: 20,
  ...patch,
});

function joined() {
  const net = fakeSocket();
  const store = createCasinoStore(() => net.socket);
  store.getState().setProfile({ playerId: 'me', displayName: 'Me' });
  store.getState().joinLobby({ lobbyType: 'public' });
  net.receive('lobby_state', lobby());
  return { net, store };
}

function seatedAt(tableId: string) {
  const ctx = joined();
  ctx.store.getState().requestSeat(tableId, 0);
  ctx.store.getState().confirmSit(1000);
  ctx.store.getState().arriveAtSeat();
  ctx.net.last('sit_at_seat').ack?.({ event: 'sit_at_seat', seq: 1, serverTs: 0 });
  return ctx;
}

describe('casino store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('joins on connect and sits only after the house confirms', () => {
    const { net, store } = joined();
    expect(net.last('join_lobby').payload).toMatchObject({ playerId: 'me', lobbyType: 'public' });
    store.getState().requestSeat('tp', 0);
    store.getState().confirmSit(1000);
    expect(net.names()).not.toContain('sit_at_seat');
    store.getState().arriveAtSeat();
    expect(net.last('sit_at_seat').payload).toMatchObject({ tableId: 'tp', buyInChips: 1000 });
    expect(store.getState().table).toBeNull();
    net.last('sit_at_seat').ack?.({ event: 'sit_at_seat', seq: 1, serverTs: 0 });
    expect(store.getState().table).toEqual({ tableId: 'tp', mode: 'seated', seatIndex: 0 });
  });

  it('stays on the floor when the seat is refused', () => {
    const { net, store } = joined();
    store.getState().requestSeat('tp', 0);
    store.getState().confirmSit(1000);
    store.getState().arriveAtSeat();
    net.receive('action_rejected', {
      event: 'sit_at_seat',
      code: 'SEAT_OCCUPIED',
      message: 'taken',
    });
    expect(store.getState().table).toBeNull();
    expect(store.getState().pendingSit).toBeNull();
    expect(store.getState().notices[0]?.text).toContain('SEAT OCCUPIED');
  });

  it('does not re-seat from a stale lobby state after standing up', () => {
    const { net, store } = seatedAt('tp');
    store.getState().leaveTable();
    expect(net.last('leave_seat').payload).toEqual({ tableId: 'tp' });
    net.receive('lobby_state', lobby('tp'));
    expect(store.getState().table).toBeNull();
  });

  it('keeps blind cards masked and sends PEEK without a turn', () => {
    const { net, store } = seatedAt('tp');
    net.receive('table_snapshot', snapshot({ activeSeatIndex: 1 }));
    net.receive('deal_cards', {
      tableId: 'tp',
      handId: 'h1',
      seatsDealt: [],
      yourCards: [{ suit: 'hearts', rank: 14, faceUp: true }],
    });
    expect(myHoleCards(store.getState()).every((c) => !c.faceUp)).toBe(true);
    expect(tableControls(store.getState()).find((c) => c.action === 'PEEK')?.enabled).toBe(true);
    store.getState().playerAction('PEEK');
    expect(net.last('player_action').payload).toMatchObject({ action: 'PEEK', handId: 'h1' });

    net.receive('table_snapshot', snapshot({ seats: [seat({ isSeen: true })] }));
    expect(myHoleCards(store.getState())[0]).toMatchObject({ rank: 14, faceUp: true });
  });

  it('enables only the actions the turn prompt allows', () => {
    const { net, store } = seatedAt('tp');
    net.receive('table_snapshot', snapshot());
    net.receive('turn_prompt', {
      tableId: 'tp',
      handId: 'h1',
      seatIndex: 0,
      validActions: ['CALL_BLIND', 'FOLD'],
      minBet: 20,
      maxBet: 500,
      expiresAtMs: Date.now() + 30_000,
    });
    const enabled = tableControls(store.getState())
      .filter((c) => c.enabled)
      .map((c) => c.action);
    expect(enabled).toEqual(['PEEK', 'CALL_BLIND', 'FOLD']);
    store.getState().playerAction('CALL_BLIND');
    expect(net.last('player_action').payload.amount).toBeUndefined();
    expect(tableControls(store.getState()).some((c) => c.enabled && c.action !== 'PEEK')).toBe(
      false
    );
  });

  it('places the blackjack wager once chips reach the table minimum', () => {
    const { net, store } = seatedAt('bj');
    store.getState().addChip(10);
    expect(net.names()).not.toContain('place_bet');
    store.getState().addChip(25);
    expect(net.last('place_bet').payload).toMatchObject({ tableId: 'bj', amount: 35 });
    store.getState().addChip(1000);
    expect(net.last('place_bet').payload).toMatchObject({ amount: 500 });
  });

  it('withholds the slot payout until the reels stop', () => {
    const { net, store } = joined();
    store.getState().openSlot('s1');
    store.getState().spinSlot();
    expect(net.last('slot_spin').payload).toMatchObject({ machineId: 's1', betAmount: 20 });
    net.receive('slot_spin_result', {
      machineId: 's1',
      spinId: 's1-1',
      reels: ['CHERRY', 'CHERRY', 'CIGAR'],
      betAmount: 20,
      payout: 40,
      isJackpot: false,
      usedFreeSpin: false,
      freeSpinsRemaining: 3,
      newBalance: 5020,
      serverSeedHash: 'h',
      serverSeed: 's',
    });
    expect(store.getState().chips).toBe(5000);
    store.getState().revealSpin('s1-1');
    expect(store.getState().chips).toBe(5020);
    expect(store.getState().slot.spinning).toBe(false);
  });

  it('re-joins a created room instead of creating another after a reconnect', () => {
    const net = fakeSocket();
    const store = createCasinoStore(() => net.socket);
    store.getState().createPrivateLobby({
      lobbyName: 'Back room',
      password: 'pw',
      startingStack: 5000,
      turnTimerSec: 30,
      allowedGames: ['poker'],
    });
    net.receive('lobby_state', { ...lobby(), lobbyType: 'private', roomCode: 'VN-77' });
    net.sent.length = 0;
    net.receive('connect', undefined);
    // Nothing else may be sent until the server has re-bound the socket.
    expect(net.names()).toEqual(['join_lobby']);
    net.last('join_lobby').ack?.({ event: 'join_lobby', seq: 2, serverTs: 0 });
    expect(net.names()).toEqual(['join_lobby', 'sync_state']);
    expect(net.last('join_lobby').payload).toMatchObject({ roomCode: 'VN-77', password: 'pw' });
  });
});
