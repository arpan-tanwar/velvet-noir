import { describe, expect, it } from 'vitest';
import {
  BAR_DRINK_MENU,
  computeHandXp,
  computeSlotXp,
  InMemoryEconomyRepository,
  isBarDrinkId,
  isRoomTierId,
  stakeScaleForTier,
} from '../index';

describe('Economy extensions: bankroll sync, cosmetics, missions, XP rules', () => {
  it('mirrors the wallet into users.bankroll with WALLET_SYNC ledger rows', async () => {
    const repo = new InMemoryEconomyRepository();
    await repo.ensureUser({ id: 'p1', displayName: 'P1', avatarPreset: 'fedora', initialBankroll: 10_000 });
    const same = await repo.syncBankroll({ userId: 'p1', roomTier: 'bronze-floor', bankroll: 10_000 });
    expect(same.bankroll).toBe(10_000);
    expect(repo.getLedgerEntries('p1')).toHaveLength(0);

    const synced = await repo.syncBankroll({ userId: 'p1', roomTier: 'bronze-floor', bankroll: 8_250 });
    expect(synced.bankroll).toBe(8_250);
    expect(repo.getLedgerEntries('p1')).toEqual([
      expect.objectContaining({ reason: 'WALLET_SYNC', chipDelta: -1_750, bankrollAfter: 8_250 }),
    ]);
  });

  it('grants cosmetics idempotently and persists mission progress', async () => {
    const repo = new InMemoryEconomyRepository();
    await repo.ensureUser({ id: 'p2', displayName: 'P2', avatarPreset: 'fedora' });
    const first = await repo.grantCosmetics('p2', ['crimson-cuffs', 'crimson-cuffs']);
    expect(first.newlyUnlocked).toEqual(['crimson-cuffs']);
    const second = await repo.grantCosmetics('p2', ['crimson-cuffs', 'gold-chronograph']);
    expect(second.newlyUnlocked).toEqual(['gold-chronograph']);
    expect(second.user.unlockedCosmetics).toEqual(['crimson-cuffs', 'gold-chronograph']);

    await repo.saveMissionProgress('p2', { 'first-blood': { current: 1, completed: true, claimed: true } });
    const user = await repo.getUser('p2');
    expect(user?.missionProgress['first-blood']).toEqual({ current: 1, completed: true, claimed: true });
    // Returned records are defensive copies.
    user!.missionProgress['first-blood']!.current = 99;
    expect((await repo.getUser('p2'))?.missionProgress['first-blood']?.current).toBe(1);
  });

  it('scales stakes and XP by room tier', () => {
    expect(stakeScaleForTier('bronze-floor')).toBe(1);
    expect(stakeScaleForTier('onyx-lounge')).toBe(10);
    expect(stakeScaleForTier('apex-penthouse')).toBe(100);

    expect(computeHandXp({ won: false, netChipsWon: 0, roomTier: 'bronze-floor' })).toBe(15);
    expect(computeHandXp({ won: true, netChipsWon: 500, roomTier: 'bronze-floor' })).toBe(15 + 60 + 20);
    // Onyx: x1.5 multiplier, chip XP normalised by 10x stakes.
    expect(computeHandXp({ won: true, netChipsWon: 5_000, roomTier: 'onyx-lounge' })).toBe(Math.round(95 * 1.5));
    expect(computeHandXp({ won: true, netChipsWon: 10_000_000, roomTier: 'bronze-floor' })).toBe(15 + 60 + 400);

    expect(computeSlotXp({ betAmount: 100, payout: 0, roomTier: 'bronze-floor' })).toBe(5);
    expect(computeSlotXp({ betAmount: 100, payout: 600, roomTier: 'bronze-floor' })).toBe(15);
  });

  it('exposes the Velvet Bar menu and type guards', () => {
    expect(BAR_DRINK_MENU['velvet-negroni'].cost).toBe(50);
    expect(BAR_DRINK_MENU['onyx-espresso'].cost).toBe(25);
    expect(BAR_DRINK_MENU['gold-champagne'].cost).toBe(150);
    expect(BAR_DRINK_MENU['crimson-old-fashioned'].cost).toBe(75);
    expect(isBarDrinkId('gold-champagne')).toBe(true);
    expect(isBarDrinkId('toString')).toBe(false);
    expect(isRoomTierId('onyx-lounge')).toBe(true);
    expect(isRoomTierId('vip')).toBe(false);
  });
});
