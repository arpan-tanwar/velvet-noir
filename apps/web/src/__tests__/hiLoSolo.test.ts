import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hiLoVerified } from '../components/HiLoHud';
import { createLocalHouse } from '../network/localHouse';
import { SOLO_SAVE_KEY } from '../network/solo/save';
import { createCasinoStore } from '../store/useCasinoStore';
import { fakeSocket } from './fixtures3d';

describe('Hi-Lo in the Solo House', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('takes the stake, survives a reload, and settles verifiably', async () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const enter = async () => {
      const store = createCasinoStore(
        () => fakeSocket().socket,
        () => createLocalHouse({ storage })
      );
      store.getState().enterSoloHouse({ playerId: 'me', displayName: 'Me' });
      await vi.advanceTimersByTimeAsync(50);
      return store;
    };
    const first = await enter();
    const before = first.getState().chips;
    first.getState().playHiLo('start', 100);
    await vi.advanceTimersByTimeAsync(50);
    expect(first.getState().chips).toBe(before - 100);
    expect(JSON.parse(data.get(SOLO_SAVE_KEY)!).hilo.status).toBe('playing');

    const store = await enter();
    const open = store.getState().hilo.round!;
    expect(open.status).toBe('playing');
    expect(open.serverSeed).toBeUndefined();

    store.getState().playHiLo(open.cards[0]!.rank <= 8 ? 'higher' : 'lower');
    await vi.advanceTimersByTimeAsync(50);
    if (store.getState().hilo.round!.status === 'playing') {
      store.getState().playHiLo('cashout');
      await vi.advanceTimersByTimeAsync(50);
    }
    const end = store.getState().hilo.round!;
    expect(end.status).not.toBe('playing');
    expect(hiLoVerified(end)).toBe(true);
    expect(store.getState().chips).toBeGreaterThanOrEqual(before - 100 + end.pot);
  });
});
