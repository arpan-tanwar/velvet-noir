import { describe, expect, it } from 'vitest';
import {
  BAR_DRINK_MENU,
  buildProgressionSummary,
  checkCosmeticPurchase,
  COSMETIC_CATALOG,
  computeDealerTipXp,
  isBarDrinkId,
  isCosmeticSlot,
  isVipTierId,
  nextVipTier,
  SHOP_COSMETICS,
  VIP_TIERS,
  vipTierForXp,
} from '../index';

describe('Dealer tip XP (anti-farming fix)', () => {
  it('scales XP with chips tipped: 0 below 25 chips, 1 XP per 25 chips, capped at 15', () => {
    expect(computeDealerTipXp(1)).toBe(0);
    expect(computeDealerTipXp(24)).toBe(0);
    expect(computeDealerTipXp(25)).toBe(1);
    expect(computeDealerTipXp(49)).toBe(1);
    expect(computeDealerTipXp(100)).toBe(4);
    expect(computeDealerTipXp(375)).toBe(15);
    expect(computeDealerTipXp(1_000)).toBe(15);
    expect(computeDealerTipXp(Number.NaN)).toBe(0);
  });

  it('a thousand 1-chip tips no longer earn 10,000 XP', () => {
    let xp = 0;
    for (let i = 0; i < 1000; i++) xp += computeDealerTipXp(1);
    expect(xp).toBe(0);
  });
});

describe('VIP tiers', () => {
  it('are ordered by XP and map XP to the right tier', () => {
    expect(VIP_TIERS.map((t) => t.id)).toEqual(['bronze', 'silver', 'gold', 'velvet', 'obsidian', 'noir-elite']);
    for (let i = 1; i < VIP_TIERS.length; i++) expect(VIP_TIERS[i].minXp).toBeGreaterThan(VIP_TIERS[i - 1].minXp);
    expect(vipTierForXp(0)).toBe('bronze');
    expect(vipTierForXp(-50)).toBe('bronze');
    expect(vipTierForXp(2_499)).toBe('bronze');
    expect(vipTierForXp(2_500)).toBe('silver');
    expect(vipTierForXp(10_000)).toBe('gold');
    expect(vipTierForXp(30_000)).toBe('velvet');
    expect(vipTierForXp(75_000)).toBe('obsidian');
    expect(vipTierForXp(10_000_000)).toBe('noir-elite');
    expect(isVipTierId('velvet')).toBe(true);
    expect(isVipTierId('platinum')).toBe(false);
  });

  it('reports the next tier and includes vipTier in progression summaries', () => {
    expect(nextVipTier(0)).toMatchObject({ tier: { id: 'silver' }, xpNeeded: 2_500 });
    expect(nextVipTier(150_000)).toBeNull();
    expect(buildProgressionSummary(12_000).vipTier).toBe('gold');
  });
});

describe('Velvet Bar menu', () => {
  it('includes Midnight Absinthe and full sip/duration/toast/aura metadata for every drink', () => {
    expect(isBarDrinkId('midnight-absinthe')).toBe(true);
    expect(BAR_DRINK_MENU['midnight-absinthe']).toMatchObject({ name: 'Midnight Absinthe', cost: 200 });
    for (const [id, d] of Object.entries(BAR_DRINK_MENU)) {
      expect(d.id).toBe(id);
      expect(d.sips).toBeGreaterThan(0);
      expect(d.durationMs).toBeGreaterThan(0);
      expect(d.toastLine.length).toBeGreaterThan(0);
      expect(d.auraColor).toMatch(/^#[0-9a-f]{6}$/i);
      // Drink XP scales with price (1 XP / 25 chips, 1..15) — no cheap-drink VIP farming.
      expect(d.xp).toBe(Math.max(1, Math.min(15, Math.floor(d.cost / 25))));
    }
  });
});

describe('Cosmetic catalog & shop', () => {
  it('has 12 purchasable luxury cosmetics with full metadata, plus the original unlock-only rewards', () => {
    expect(SHOP_COSMETICS).toHaveLength(12);
    for (const id of ['crimson-cuffs', 'gold-chronograph', 'champagne-flute', 'emerald-signet', 'onyx-tuxedo', 'apex-crown-deck']) {
      expect(COSMETIC_CATALOG[id].price).toBe(0);
    }
    for (const [id, c] of Object.entries(COSMETIC_CATALOG)) {
      expect(c.id).toBe(id);
      expect(isCosmeticSlot(c.slot)).toBe(true);
      expect(['common', 'rare', 'epic', 'legendary']).toContain(c.rarity);
      expect(c.description.length).toBeGreaterThan(10);
      expect(c.minLevel).toBeGreaterThanOrEqual(1);
    }
    for (let i = 1; i < SHOP_COSMETICS.length; i++) {
      expect(SHOP_COSMETICS[i].price).toBeGreaterThanOrEqual(SHOP_COSMETICS[i - 1].price);
    }
    const rarities = new Set(SHOP_COSMETICS.map((c) => c.rarity));
    expect(rarities.size).toBe(4);
  });

  it('validates purchases', () => {
    const rich = { bankroll: 1_000_000, xpLevel: 50, unlockedCosmetics: ['havana-cigar'] };
    expect(checkCosmeticPurchase(rich, 'gilded-noir-deck')).toMatchObject({ allowed: true });
    expect(checkCosmeticPurchase(rich, 'nope')).toMatchObject({ allowed: false, code: 'UNKNOWN_ITEM' });
    expect(checkCosmeticPurchase(rich, 'toString')).toMatchObject({ allowed: false, code: 'UNKNOWN_ITEM' });
    expect(checkCosmeticPurchase(rich, 'onyx-tuxedo')).toMatchObject({ allowed: false, code: 'NOT_FOR_SALE' });
    expect(checkCosmeticPurchase(rich, 'havana-cigar')).toMatchObject({ allowed: false, code: 'ALREADY_OWNED' });
    expect(checkCosmeticPurchase({ bankroll: 1_000_000, xpLevel: 1 }, 'obsidian-tourbillon')).toMatchObject({
      allowed: false,
      code: 'LEVEL_TOO_LOW',
    });
    expect(checkCosmeticPurchase({ bankroll: 100, xpLevel: 1 }, 'havana-cigar')).toMatchObject({
      allowed: false,
      code: 'INSUFFICIENT_CHIPS',
    });
  });
});
