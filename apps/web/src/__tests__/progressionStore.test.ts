import type { MissionProgressView } from '@velvet-noir/shared-events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BAR_SECONDS, createNoirAudio } from '../audio/noirAudio';
import { uiStore } from '../store/uiStore';
import { createCasinoStore } from '../store/useCasinoStore';
import { interact } from '../three/interactions';
import { buildTargets, layoutSlots, layoutTables } from '../three/world/layout';
import { fakeSocket, lobbyState, TABLES } from './fixtures3d';

const mission: MissionProgressView = {
  id: 'm1',
  title: 'Night shift',
  description: 'Win hands',
  metric: 'HANDS_WON_TOTAL',
  current: 1,
  target: 5,
  rewardChips: 500,
  rewardXp: 100,
  completed: false,
  claimed: false,
};

function joined(patch = {}) {
  const net = fakeSocket();
  const store = createCasinoStore(() => net.socket);
  store.getState().setProfile({ playerId: 'me', displayName: 'Me' });
  store.getState().joinLobby({ lobbyType: 'public' });
  net.receive('lobby_state', lobbyState(patch));
  return { net, store };
}

describe('progression, bar and elevator wiring', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    uiStore.setState({ panel: null });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads progression from the lobby state', () => {
    const { store } = joined({
      roomTier: 'bronze-floor',
      yourXp: 1500,
      yourXpLevel: 5,
      xpToNextLevel: 300,
      unlockedRooms: ['bronze-floor', 'onyx-lounge'],
      missions: [mission],
    });
    expect(store.getState()).toMatchObject({ xp: 1500, xpLevel: 5, xpToNextLevel: 300 });
    expect(store.getState().missions).toHaveLength(1);
  });

  it('applies only my own progression and mission updates', () => {
    const { net, store } = joined();
    const update = {
      playerId: 'other',
      bankroll: 1,
      xp: 200,
      xpLevel: 2,
      xpToNextLevel: 125,
      unlockedRooms: ['bronze-floor'],
      newlyUnlockedRooms: [],
      reason: 'hand',
    };
    net.receive('progression_updated', update);
    expect(store.getState().xpLevel).toBe(1);
    net.receive('progression_updated', {
      ...update,
      playerId: 'me',
      bankroll: 12_345,
      newlyUnlockedCosmetics: ['gold-watch'],
    });
    expect(store.getState()).toMatchObject({ xpLevel: 2, chips: 12_345 });
    expect(store.getState().notices.map((n) => n.text)).toContain('Wardrobe unlocked: gold watch');

    net.receive('mission_updated', { playerId: 'me', missions: [mission], newlyCompletedIds: [] });
    expect(store.getState().missions).toEqual([mission]);
  });

  it('orders one drink at a time and charges only my glass', () => {
    const { net, store } = joined();
    store.getState().orderDrink('onyx-espresso');
    store.getState().orderDrink('gold-champagne');
    expect(net.sent.filter((s) => s.event === 'order_bar_drink')).toHaveLength(1);
    expect(net.last('order_bar_drink').payload).toEqual({
      roomCode: 'PUBLIC-1',
      drinkId: 'onyx-espresso',
    });
    const served = {
      playerId: 'other',
      displayName: 'O',
      drinkId: 'onyx-espresso',
      drinkName: 'Onyx Espresso',
      cost: 50,
      newBalance: 9,
      ts: 1,
    };
    net.receive('bar_drink_served', served);
    expect(store.getState()).toMatchObject({ chips: 10_000, drinkPending: 'onyx-espresso' });
    net.receive('bar_drink_served', { ...served, playerId: 'me', newBalance: 9950 });
    expect(store.getState()).toMatchObject({ chips: 9950, drinkPending: null });
    expect(store.getState().barDrinks).toHaveLength(2);
  });

  it('rides the elevator, clears the old room and rejoins on the new floor', () => {
    const { net, store } = joined();
    net.receive('table_snapshot', { tableId: 'tp', handId: 'h', seats: [] });
    store.getState().enterRoomTier('onyx-lounge');
    expect(net.last('enter_room_tier').payload).toEqual({ roomTier: 'onyx-lounge' });
    expect(store.getState().tierPending).toBe('onyx-lounge');
    net.receive(
      'lobby_state',
      lobbyState({ roomCode: 'PUBLIC-9', roomTier: 'onyx-lounge' })
    );
    expect(store.getState()).toMatchObject({ roomTier: 'onyx-lounge', tierPending: null });
    expect(store.getState().snapshots).toEqual({});
    net.sent.length = 0;
    net.receive('connect', undefined);
    expect(net.last('join_lobby').payload).toMatchObject({ roomTier: 'onyx-lounge' });
  });

  it('releases the elevator when the house refuses', () => {
    const { net, store } = joined();
    store.getState().enterRoomTier('apex-penthouse');
    net.receive('action_rejected', {
      event: 'enter_room_tier',
      code: 'LEVEL_TOO_LOW',
      message: 'no',
    });
    expect(store.getState().tierPending).toBeNull();
    expect(store.getState().roomTier).toBe('bronze-floor');
  });

  it('falls back to the entrance floor if a re-join is gated out', () => {
    const { net, store } = joined({ roomTier: 'onyx-lounge' });
    net.sent.length = 0;
    net.receive('connect', undefined);
    net.receive('action_rejected', {
      event: 'join_lobby',
      code: 'BANKROLL_TOO_LOW',
      message: 'short',
    });
    expect(net.last('join_lobby').payload).not.toHaveProperty('roomTier');
    expect(store.getState().lobby).not.toBeNull();
  });

  it('sends the 3D pose with a move and re-renders only on a new tile', () => {
    const { net, store } = joined();
    const before = store.getState().lobby;
    const pos3d = { x: 0.2, y: 1.65, z: 10.5, yaw: 0 };
    store.getState().walkStep(12, 15, 'N', pos3d);
    expect(net.last('player_move').payload).toMatchObject({ gridX: 12, pos3d });
    expect(store.getState().lobby).toBe(before);
    store.getState().walkStep(13, 15, 'E', pos3d);
    expect(store.getState().lobby!.players[0]).toMatchObject({ gridX: 13, facing: 'E', pos3d });
  });

  it('keeps a bounded, sequenced log of chip events', () => {
    const { net, store } = joined();
    for (let i = 0; i < 50; i++) net.receive('table_chip_event', { tableId: 'tp', amount: i });
    const events = store.getState().recentChipEvents;
    expect(events).toHaveLength(32);
    expect(events.at(-1)!.seq).toBe(50);
  });

  it('turns clicks on the floor into seats, slots and the bar menu', () => {
    const { store } = joined();
    const targets = buildTargets(layoutTables(TABLES), layoutSlots(TABLES));
    const target = (id: string) => targets.find((t) => t.id === id)!;
    interact(target('zone:bar'), store);
    expect(uiStore.getState().panel).toBe('bar');
    interact(target('tp'), store);
    expect(store.getState().seatIntent).toEqual({ tableId: 'tp', seatIndex: 0 });
    store.getState().cancelSeatRequest();
    interact(target('slot:2'), store);
    expect(store.getState().table).toMatchObject({ tableId: 'sl', mode: 'slot' });
    expect(uiStore.getState().slotIndex).toBe(2);
  });
});

describe('noir audio', () => {
  it('stays silent and builds no audio graph until switched on', () => {
    let built = 0;
    const audio = createNoirAudio(() => {
      built += 1;
      return null;
    });
    audio.play('chip');
    expect(built).toBe(0);
    audio.setMuted(false);
    expect(built).toBe(1);
    expect(uiStore.getState().soundMuted).toBe(false);
    audio.dispose();
  });
});

/** Just enough of WebAudio to run the scheduler. */
function fakeAudioContext() {
  const created: string[] = [];
  const param = () => ({
    value: 0,
    setValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
    setTargetAtTime: () => undefined,
  });
  const node = (kind: string) => {
    created.push(kind);
    return {
      connect: () => undefined,
      disconnect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
      gain: param(),
      frequency: param(),
      detune: param(),
      Q: param(),
      delayTime: param(),
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    };
  };
  const ctx = {
    currentTime: 0,
    sampleRate: 800,
    state: 'running',
    destination: {},
    resume: () => Promise.resolve(),
    close: () => Promise.resolve(),
    createGain: () => node('gain'),
    createOscillator: () => node('oscillator'),
    createBiquadFilter: () => node('filter'),
    createBufferSource: () => node('source'),
    createConvolver: () => node('convolver'),
    createDynamicsCompressor: () => node('compressor'),
    createDelay: () => node('delay'),
    createBuffer: (_channels: number, length: number) => {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
  };
  return { ctx, created };
}

describe('lounge music', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('is on by default but waits for a gesture, then keeps scheduling bars', () => {
    const { ctx, created } = fakeAudioContext();
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    expect(audio.isMuted()).toBe(false);
    audio.play('spin');
    expect(created).toHaveLength(0);

    expect(audio.unlockFromGesture()).toBe(true);
    const opening = created.filter((k) => k === 'oscillator').length;
    expect(opening).toBeGreaterThan(10);
    // A second gesture must not start a second band.
    audio.unlockFromGesture();
    expect(created.filter((k) => k === 'oscillator')).toHaveLength(opening);

    ctx.currentTime += BAR_SECONDS * 2;
    vi.advanceTimersByTime(400);
    expect(created.filter((k) => k === 'oscillator').length).toBeGreaterThan(opening);

    for (const name of ['chip', 'card', 'win', 'spin', 'drink'] as const) audio.play(name);
    audio.dispose();
  });

  it('stops for mute and stays quiet on later gestures', () => {
    const { ctx, created } = fakeAudioContext();
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    audio.unlockFromGesture();
    audio.toggle();
    expect(uiStore.getState().soundMuted).toBe(true);
    const before = created.length;
    ctx.currentTime += BAR_SECONDS * 4;
    vi.advanceTimersByTime(2000);
    expect(audio.unlockFromGesture()).toBe(false);
    audio.play('chip');
    expect(created).toHaveLength(before);
    audio.dispose();
  });
});
