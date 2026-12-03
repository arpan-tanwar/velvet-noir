import { hiLoCards } from '@velvet-noir/game-engines';
import type { HiLoStateEvent } from '@velvet-noir/shared-events';
import { describe, expect, it } from 'vitest';
import { HiLoService } from '../state/hiLoService';
import { createHarness } from './helpers';

async function ladder() {
  const h = await createHarness();
  await h.join('p1');
  const hiLo = new HiLoService({
    store: h.store,
    broadcaster: h.broadcaster,
    scheduler: h.scheduler,
    runWallet: (scope, playerId, fn) => h.tableManager.runWallet(scope, playerId, fn),
  });
  h.tableManager.bindOpenRounds(hiLo);
  const ctx = h.lobbyManager.contextOf('PUBLIC-1')!;
  const play = (action: 'start' | 'higher' | 'lower' | 'cashout', stake?: number) =>
    hiLo.play('p1', ctx, { action, clientSeed: 'tester', ...(stake !== undefined ? { stake } : {}) });
  const state = (): HiLoStateEvent => h.broadcaster.lastForPlayer('p1', 'hilo_state')!;
  return { h, hiLo, play, state };
}

describe('Hi-Lo ladder (server)', () => {
  it('commits first, takes the stake, pays the pot once and reveals the seed', async () => {
    const t = await ladder();
    await t.hiLo.announce('p1', 'PUBLIC-1');
    const sealed = t.h.broadcaster.lastForPlayer('p1', 'seed_commitment')!.serverSeedHash;

    expect(await t.play('start', 5)).toMatchObject({ ok: false });
    expect(await t.play('start', 100)).toMatchObject({ ok: true });
    expect(await t.h.wallet('p1')).toBe(9_900);
    expect(t.h.tableManager.globalChipsSeated('p1')).toBe(100);
    expect(t.state().serverSeedHash).toBe(sealed);
    expect(t.state().serverSeed).toBeUndefined();
    expect(await t.play('start', 100)).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    expect(await t.play('cashout')).toMatchObject({ ok: false });

    const rank = t.state().cards[0]!.rank;
    await t.play(rank <= 8 ? 'higher' : 'lower');
    if (t.state().status === 'playing') await t.play('cashout');
    const end = t.state();
    expect(end.status).not.toBe('playing');
    expect(await t.h.wallet('p1')).toBe(9_900 + end.pot);
    expect(end.cards).toEqual(hiLoCards(end.serverSeed!, 'tester', end.nonce, end.cards.length));
    expect(await t.play('cashout')).toMatchObject({ ok: false });
    expect(await t.h.wallet('p1')).toBe(9_900 + end.pot);
  });

  it('refunds an untouched round when the player leaves the floor', async () => {
    const t = await ladder();
    await t.play('start', 200);
    await t.h.lobbyManager.leaveLobby('p1', 'PUBLIC-1');
    expect(await t.h.wallet('p1')).toBe(10_000);
    expect(t.h.tableManager.globalChipsSeated('p1')).toBe(0);
  });
});
