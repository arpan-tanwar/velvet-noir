import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { uiStore } from '../store/uiStore';
import { createCasinoStore } from '../store/useCasinoStore';
import { interact } from '../three/interactions';
import { wrapText } from '../three/textures';
import { buildTargets, layoutTables } from '../three/world/layout';
import { fakeSocket, lobbyState, TABLES } from './fixtures3d';

function joined() {
  const net = fakeSocket();
  const store = createCasinoStore(() => net.socket);
  store.getState().setProfile({ playerId: 'me', displayName: 'Me' });
  store.getState().joinLobby({ lobbyType: 'public' });
  net.receive('lobby_state', lobbyState());
  net.receive('connect', undefined);
  return { net, store };
}
const OK = { event: 'x', seq: 1, serverTs: 1 };
const message = (id: string, text = 'hello') => ({
  id,
  roomCode: 'PUBLIC-1',
  playerId: 'other',
  displayName: 'O',
  message: text,
  ts: 1,
});

describe('table talk and glasses', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('sends trimmed chat and floats a bubble that fades after five seconds', () => {
    const { net, store } = joined();
    store.getState().sendChat('   ');
    expect(net.sent.some((s) => s.event === 'table_chat')).toBe(false);
    store.getState().sendChat('  good evening  ');
    expect(net.last('table_chat').payload).toMatchObject({ message: 'good evening' });

    net.receive('chat_message', message('m1'));
    net.receive('chat_message', message('m1'));
    expect(store.getState().chatLog).toHaveLength(1);
    expect(store.getState().bubbles.other).toEqual({ id: 'm1', text: 'hello' });
    vi.advanceTimersByTime(5100);
    expect(store.getState().bubbles.other).toBeUndefined();
  });

  it('toasts only with a glass in hand, and ignores the echo of its own', () => {
    const { net, store } = joined();
    store.getState().toastGlass();
    expect(net.sent.some((s) => s.event === 'toast_glass')).toBe(false);
    store.setState({ myDrink: { drinkId: 'gold-champagne', sipsLeft: 5, expiresAt: Date.now() + 60_000 } });
    store.getState().toastGlass();
    expect(net.last('toast_glass').payload).toMatchObject({ roomCode: 'PUBLIC-1' });
    const seq = store.getState().lastToast!.seq;
    net.receive('glass_toasted', { playerId: 'me', displayName: 'Me', ts: 1 });
    expect(store.getState().lastToast!.seq).toBe(seq);
    net.receive('glass_toasted', { playerId: 'other', displayName: 'O', ts: 2 });
    expect(store.getState().lastToast!.playerId).toBe('other');
    expect(store.getState().bubbles.other.text).toBe('Cheers!');
  });

  it('speaks to the floor from a slot cabinet and takes a tip from the wallet', () => {
    const { net, store } = joined();
    store.getState().openSlot('sl');
    store.getState().sendChat('x'.repeat(400));
    expect(net.last('table_chat').payload.tableId).toBeUndefined();
    expect(net.last('table_chat').payload.message).toHaveLength(160);

    store.setState({ table: { tableId: 'tp', mode: 'seated', seatIndex: 0 } });
    net.receive('dealer_tipped', {
      tableId: 'tp',
      playerId: 'me',
      displayName: 'Me',
      amount: 25,
      newBalance: 9975,
      ts: 3,
    });
    expect(store.getState().chips).toBe(9975);
    expect(store.getState().bubbles['dealer:tp'].text).toContain('Much obliged');
  });

  it('wraps long speech and caps its height', () => {
    expect(wrapText('short line')).toEqual(['short line']);
    expect(wrapText('x'.repeat(60), 24)).toHaveLength(3);
    const long = wrapText('word '.repeat(80), 12, 3);
    expect(long).toHaveLength(3);
    expect(long[2].endsWith('…')).toBe(true);
  });
});

describe('seat services', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    uiStore.setState({ panel: null });
  });
  afterEach(() => vi.useRealTimers());

  it('opens the leaderboard from its board in the hall', () => {
    const { store } = joined();
    const target = buildTargets(layoutTables(TABLES), []).find((t) => t.kind === 'leaderboard')!;
    interact(target, store);
    expect(uiStore.getState().panel).toBe('leaderboard');
  });

  it('tips and sits out only from a seat', () => {
    const { net, store } = joined();
    store.getState().tipDealer(25);
    store.getState().toggleSitOut(true);
    expect(net.sent.some((s) => s.event === 'tip_dealer' || s.event === 'toggle_sit_out')).toBe(false);
    store.setState({ table: { tableId: 'tp', mode: 'seated', seatIndex: 0 } });
    store.getState().tipDealer(25);
    expect(net.last('tip_dealer').payload).toEqual({ tableId: 'tp', amount: 25 });
    store.getState().toggleSitOut(true);
    expect(net.last('toggle_sit_out').payload).toEqual({ tableId: 'tp', sitOut: true });
  });

  it('queues, receives an offer and walks to the seat', () => {
    const { net, store } = joined();
    store.getState().queueForSeat('pk', true);
    expect(store.getState().waitlist).toEqual({});
    net.last('queue_for_seat').ack!(OK);
    expect(store.getState().waitlist).toEqual({ pk: true });

    net.receive('seat_open_offer', { tableId: 'pk', seatIndex: 2, expiresAtMs: Date.now() + 20_000 });
    store.getState().acceptSeatOffer();
    expect(store.getState()).toMatchObject({
      seatOffer: null,
      waitlist: {},
      seatIntent: { tableId: 'pk', seatIndex: 2 },
    });
  });

  it('lets an unanswered offer lapse', () => {
    const { net, store } = joined();
    net.receive('seat_open_offer', { tableId: 'pk', seatIndex: 2, expiresAtMs: Date.now() + 1000 });
    expect(store.getState().seatOffer).not.toBeNull();
    vi.advanceTimersByTime(1100);
    expect(store.getState().seatOffer).toBeNull();
  });
});
