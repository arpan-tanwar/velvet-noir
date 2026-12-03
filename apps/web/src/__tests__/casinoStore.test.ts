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
  yourCash: 120,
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

describe('accounts, store and moderation online', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const reply = (body: object, ok = true) =>
    vi.fn().mockResolvedValue({ ok, json: async () => body });
  const purchased = {
    playerId: 'me',
    bundleId: 'founders-velvet-pack',
    mode: 'cash',
    granted: true,
    chipsGranted: 25_000,
    vipPassTier: 'silver',
    newlyUnlockedCosmetics: ['red-velvet-deck'],
    newBalance: 30_000,
    cashSpent: 50,
    cashBalance: 70,
    ts: 7,
  };

  it('keeps my public wallet apart from a private room stack', () => {
    const { net, store } = joined();
    expect(store.getState()).toMatchObject({ chips: 5000, walletChips: 5000 });
    net.receive('lobby_state', {
      ...lobby(),
      roomCode: 'VN-9',
      lobbyType: 'private',
      yourChips: 800,
      walletChips: 42_000,
      accountHandle: 'vesper',
    });
    expect(store.getState()).toMatchObject({
      chips: 800,
      walletChips: 42_000,
      accountHandle: 'vesper',
    });
    store.getState().upgradeVip('silver');
    net.receive('vip_status', { playerId: 'me', vipTier: 'silver', previousTier: 'bronze', ts: 1 });
    expect(store.getState()).toMatchObject({
      chips: 800,
      walletChips: 32_000,
      vipPassTier: 'silver',
      lastBalanceDelta: { amount: -10_000 },
    });
  });

  it('applies a purchase once, whether it arrives by REST, socket or both', async () => {
    const { net, store } = joined();
    store.setState({ profile: { ...store.getState().profile, sessionToken: 't' } });
    const fetcher = reply(purchased);
    vi.stubGlobal('fetch', fetcher);
    await store.getState().purchaseStoreBundle('founders-velvet-pack');
    // The house also reports the new standing; a bundle's pass must not be charged in chips.
    net.receive('vip_status', { playerId: 'me', vipTier: 'silver', previousTier: 'bronze', ts: 6 });
    net.receive('store_purchased', purchased);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]![0]).toMatch(/\/api\/store\/checkout$/);
    expect(fetcher.mock.calls[0]![1].headers['x-session-token']).toBe('t');
    expect(JSON.parse(fetcher.mock.calls[0]![1].body)).toMatchObject({ bundleId: 'founders-velvet-pack', mode: 'cash' });
    expect(store.getState()).toMatchObject({
      chips: 30_000,
      cashBalance: 70,
      vipPassTier: 'silver',
      storePending: null,
      unlockedCosmetics: ['red-velvet-deck'],
    });
    expect(store.getState().lastBalanceDelta).toMatchObject({ amount: 25_000, kind: 'win' });
    expect(store.getState().notices.filter((n) => n.text.includes('Velvet Chips'))).toHaveLength(1);
  });

  it('shows Velvet Cash from the floor, progression, wheel and missions', () => {
    const { net, store } = joined();
    expect(store.getState().cashBalance).toBe(120);
    net.receive('progression_updated', {
      playerId: 'me',
      bankroll: 5000,
      xp: 500,
      xpLevel: 2,
      xpToNextLevel: 100,
      unlockedRooms: ['bronze-floor'],
      newlyUnlockedRooms: [],
      cashBalance: 135,
      cashEarned: 15,
      reason: 'hand-won',
    });
    expect(store.getState().cashBalance).toBe(135);
    expect(store.getState().notices.some((n) => n.text.includes('+N$15 Velvet Cash'))).toBe(true);
    net.receive('mission_claimed', {
      playerId: 'me',
      missionId: 'm1',
      rewardChips: 100,
      rewardXp: 0,
      newBalance: 5100,
      rewardCash: 10,
      cashBalance: 145,
      missions: [],
      ts: 2,
    });
    expect(store.getState().cashBalance).toBe(145);
  });

  it('refuses an unaffordable pack locally with a clear message and never calls the house', async () => {
    const { store } = joined();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const res = await store.getState().purchaseStoreBundle('high-roller-vault');
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/N\$150 Velvet Cash \(you have N\$120\)/);
    expect(fetcher).not.toHaveBeenCalled();
    expect(store.getState().cashBalance).toBe(120);
  });

  it('a replayed unlock re-syncs balances without celebrating or charging twice', async () => {
    const { store } = joined();
    vi.stubGlobal('fetch', reply({ ...purchased, cashSpent: 0, duplicate: true }));
    await expect(store.getState().purchaseStoreBundle('founders-velvet-pack')).resolves.toEqual({ ok: true, cashSpent: 0 });
    expect(store.getState()).toMatchObject({ cashBalance: 70, chips: 30_000 });
    expect(store.getState().notices.filter((n) => n.text.includes('unlocked'))).toHaveLength(0);
  });

  it('retries a lost checkout under the same request id', async () => {
    const { store } = joined();
    const fetcher = vi.fn().mockRejectedValue(new Error('down'));
    vi.stubGlobal('fetch', fetcher);
    await store.getState().purchaseStoreBundle('founders-velvet-pack');
    await store.getState().purchaseStoreBundle('founders-velvet-pack');
    const ids = fetcher.mock.calls.map((call) => JSON.parse(call[1].body).requestId);
    expect(ids[0]).toBe(ids[1]);
    expect(store.getState().storePending).toBeNull();
  });

  it('links an account, and rejoins as the card it recovers', async () => {
    const { net, store } = joined();
    vi.stubGlobal('fetch', reply({ handle: 'vesper', recoveryCode: 'AAAA-BBBB' }));
    await expect(store.getState().linkAccount('Vesper', '1234')).resolves.toEqual({
      ok: true,
      recoveryCode: 'AAAA-BBBB',
    });
    vi.stubGlobal('fetch', reply({ message: 'No such account' }, false));
    await expect(store.getState().recoverAccount('nobody', '1234')).resolves.toEqual({
      ok: false,
      error: 'No such account',
    });
    vi.stubGlobal('fetch', reply({ playerId: 'old', sessionToken: 'fresh', handle: 'vesper' }));
    net.sent.length = 0;
    await expect(store.getState().recoverAccount('AAAA-BBBB')).resolves.toEqual({ ok: true });
    expect(net.names()).toEqual(['leave_lobby', 'join_lobby']);
    expect(net.last('join_lobby').payload).toMatchObject({ playerId: 'old', sessionToken: 'fresh' });
    expect(store.getState().accountHandle).toBe('vesper');
  });

  it('hides muted players and reported lines', () => {
    const { net, store } = joined();
    const line = (id: string, playerId: string) => ({
      id,
      roomCode: 'VN-1',
      playerId,
      displayName: playerId,
      message: 'hi',
      ts: 1,
    });
    net.receive('chat_message', line('1', 'rude'));
    net.receive('chat_message', line('2', 'fine'));
    store.getState().mutePlayer('me');
    store.getState().mutePlayer('rude');
    expect(store.getState().mutedPlayerIds).toEqual(['rude']);
    net.receive('chat_message', line('3', 'rude'));
    expect(store.getState().chatLog.map((m) => m.id)).toEqual(['2']);
    expect(store.getState().bubbles.rude).toBeUndefined();
    store.getState().reportChatMessage('2');
    net.receive('chat_message', line('2', 'fine'));
    expect(store.getState().chatLog).toEqual([]);
    store.getState().unmutePlayer('rude');
    net.receive('chat_message', line('4', 'rude'));
    expect(store.getState().chatLog.map((m) => m.id)).toEqual(['4']);
  });
});

describe('reserved seat', () => {
  it('waits at the rail, then sits when the house frees the chair', () => {
    const { net, store } = joined();
    store.getState().requestSeat('tp', 0);
    store.getState().confirmSit(1000);
    store.getState().arriveAtSeat();
    net.receive('seat_reserved', { tableId: 'tp', seatIndex: 0, status: 'waiting' });
    net.last('sit_at_seat').ack?.({ ok: true });
    expect(store.getState().table).toMatchObject({ mode: 'spectating' });
    expect(store.getState().pendingSit).toBeNull();
    net.receive('seat_reserved', { tableId: 'tp', seatIndex: 0, status: 'seated' });
    expect(store.getState().table).toMatchObject({ mode: 'seated', seatIndex: 0 });
    expect(store.getState().reservedSeat).toBeNull();
  });

  it('gives the chair back on walking away', () => {
    const { net, store } = joined();
    store.getState().requestSeat('tp', 0);
    store.getState().confirmSit(1000);
    store.getState().arriveAtSeat();
    net.receive('seat_reserved', { tableId: 'tp', seatIndex: 0, status: 'waiting' });
    store.getState().leaveTable();
    expect(net.names()).toContain('leave_seat');
    expect(store.getState().reservedSeat).toBeNull();
    expect(store.getState().table).toBeNull();
  });
});
