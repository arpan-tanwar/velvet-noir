import { describe, expect, it } from 'vitest';
import {
  applyEquip,
  COSMETIC_CATALOG,
  CosmeticNotOwnedError,
  DEALER_TIP_RULES,
  InMemoryEconomyRepository,
  isCosmeticSlot,
} from '../index';

describe('Equipped cosmetics', () => {
  it('new players start with nothing equipped', async () => {
    const repo = new InMemoryEconomyRepository();
    const u = await repo.ensureUser({ id: 'p1', displayName: 'P1', avatarPreset: 'fedora' });
    expect(u.equippedCosmetics).toEqual({});
  });

  it('only equips unlocked items into their catalog slot, and unequips with null', async () => {
    const repo = new InMemoryEconomyRepository();
    await repo.ensureUser({ id: 'p1', displayName: 'P1', avatarPreset: 'fedora' });
    await expect(repo.equipCosmetic('p1', 'cuffs', 'crimson-cuffs')).rejects.toBeInstanceOf(CosmeticNotOwnedError);

    await repo.grantCosmetics('p1', ['crimson-cuffs', 'gold-chronograph', 'mystery-hat']);
    await expect(repo.equipCosmetic('p1', 'watch', 'crimson-cuffs')).rejects.toMatchObject({ reason: 'WRONG_SLOT' });

    let u = await repo.equipCosmetic('p1', 'cuffs', 'crimson-cuffs');
    u = await repo.equipCosmetic('p1', 'watch', 'gold-chronograph');
    // Items outside the catalog can go in any slot once owned.
    u = await repo.equipCosmetic('p1', 'prop', 'mystery-hat');
    expect(u.equippedCosmetics).toEqual({ cuffs: 'crimson-cuffs', watch: 'gold-chronograph', prop: 'mystery-hat' });

    u = await repo.equipCosmetic('p1', 'watch', null);
    expect(u.equippedCosmetics).toEqual({ cuffs: 'crimson-cuffs', prop: 'mystery-hat' });
    expect((await repo.getUser('p1'))!.equippedCosmetics).toEqual({ cuffs: 'crimson-cuffs', prop: 'mystery-hat' });
  });

  it('returned records are defensive copies', async () => {
    const repo = new InMemoryEconomyRepository();
    await repo.ensureUser({ id: 'p1', displayName: 'P1', avatarPreset: 'fedora' });
    await repo.grantCosmetics('p1', ['onyx-tuxedo']);
    const u = await repo.equipCosmetic('p1', 'suit', 'onyx-tuxedo');
    u.equippedCosmetics.suit = 'hacked';
    expect((await repo.getUser('p1'))!.equippedCosmetics.suit).toBe('onyx-tuxedo');
  });

  it('applyEquip and catalog helpers', () => {
    expect(isCosmeticSlot('deck')).toBe(true);
    expect(isCosmeticSlot('hat')).toBe(false);
    expect(() => applyEquip({ unlockedCosmetics: [], equippedCosmetics: {} }, 'hat' as never, null)).toThrow(RangeError);
    for (const c of Object.values(COSMETIC_CATALOG)) expect(isCosmeticSlot(c.slot)).toBe(true);
    // `xp: 10` is the deprecated legacy flat award; tip XP now scales via computeDealerTipXp
    // (see track1aEconomy.test.ts) so 1-chip tips can no longer farm +10 XP.
    expect(DEALER_TIP_RULES).toMatchObject({ minTip: 1, maxTip: 1000, chipsPerXp: 25, maxXpPerTip: 15 });
  });
});
