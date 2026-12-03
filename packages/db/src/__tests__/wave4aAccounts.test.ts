import { describe, expect, it } from 'vitest';
import {
  AccountHandleTakenError,
  BAR_DRINK_MENU,
  COSMETIC_CATALOG,
  computeBarDrinkXp,
  DEFAULT_STARTING_CASH,
  economyLedger,
  generateRecoveryCode,
  generateSessionToken,
  hashAccountPin,
  hashRecoveryCode,
  hashSessionToken,
  InMemoryEconomyRepository,
  InsufficientCashError,
  isStoreBundleId,
  isValidAccountHandle,
  isValidAccountPin,
  maxVipTier,
  MemoryEconomyRepository,
  secretHashesEqual,
  STORE_BUNDLE_BY_ID,
  STORE_BUNDLES,
  storePurchases,
  users,
  velvetCashForLevels,
  velvetCashForWheel,
  velvetCashForWin,
  VELVET_CASH_RULES,
  VIP_TIER_BY_ID,
  XP_RULES,
} from '../index';
import { getTableColumns } from 'drizzle-orm';

async function seeded(...ids: string[]) {
  const repo = new InMemoryEconomyRepository();
  for (const id of ids) await repo.ensureUser({ id, displayName: id, avatarPreset: 'regular' });
  return repo;
}

describe('Scaled bar drink XP (arbitrage fix)', () => {
  it('awards 1 XP per 25 chips, min 1, max 15', () => {
    expect(computeBarDrinkXp(25)).toBe(1);
    expect(computeBarDrinkXp(50)).toBe(2);
    expect(computeBarDrinkXp(75)).toBe(3);
    expect(computeBarDrinkXp(150)).toBe(6);
    expect(computeBarDrinkXp(200)).toBe(8);
    expect(computeBarDrinkXp(0)).toBe(1);
    expect(computeBarDrinkXp(10)).toBe(1);
    expect(computeBarDrinkXp(100_000)).toBe(15);
    expect(computeBarDrinkXp(Number.NaN)).toBe(1);
    expect(XP_RULES.barDrinkMaxXp).toBe(15);
    expect(XP_RULES.barDrink).toBeLessThanOrEqual(1);
  });

  it('prices every menu drink by its cost', () => {
    expect(BAR_DRINK_MENU['onyx-espresso'].xp).toBe(1);
    expect(BAR_DRINK_MENU['velvet-negroni'].xp).toBe(2);
    expect(BAR_DRINK_MENU['crimson-old-fashioned'].xp).toBe(3);
    expect(BAR_DRINK_MENU['gold-champagne'].xp).toBe(6);
    expect(BAR_DRINK_MENU['midnight-absinthe'].xp).toBe(8);
    for (const d of Object.values(BAR_DRINK_MENU)) expect(d.xp).toBe(computeBarDrinkXp(d.cost));
  });

  it('makes Silver VIP via drinks cost far more than the 10,000-chip pass', () => {
    const silverXp = VIP_TIER_BY_ID.silver.minXp;
    const bestChipsPerXp = Math.min(...Object.values(BAR_DRINK_MENU).map((d) => d.cost / d.xp));
    expect(bestChipsPerXp).toBeGreaterThanOrEqual(25);
    expect(silverXp * bestChipsPerXp).toBeGreaterThanOrEqual(10_000 * 6);
  });
});

describe('Cashier Collector Packs (Velvet Cash only, zero real money)', () => {
  it('defines three curated packs priced in Velvet Cash, referencing real cosmetics', () => {
    expect(STORE_BUNDLES.map((b) => b.priceCash)).toEqual([50, 150, 300]);
    expect(STORE_BUNDLES.map((b) => b.name)).toEqual([
      "Founder's Velvet Pack",
      "High-Roller Collector's Vault",
      'Noir Syndicate Edition',
    ]);
    for (const b of STORE_BUNDLES) {
      expect(STORE_BUNDLE_BY_ID[b.id]).toBe(b);
      expect(isStoreBundleId(b.id)).toBe(true);
      expect(Number.isInteger(b.priceCash) && b.priceCash > 0).toBe(true);
      // No real-money price fields survive anywhere on a bundle.
      expect(Object.keys(b).some((k) => /usd|cents/i.test(k))).toBe(false);
      expect(JSON.stringify(b)).not.toMatch(/sandbox|stripe|\$\d/i);
      expect(VIP_TIER_BY_ID[b.vipTierGrant]).toBeDefined();
      expect(b.bonusChips).toBeGreaterThan(0);
      expect(b.badge.length).toBeGreaterThan(0);
      expect(b.description.length).toBeGreaterThan(0);
      expect(b.cosmeticIds.length).toBeGreaterThan(0);
      for (const c of b.cosmeticIds) expect(COSMETIC_CATALOG[c]).toBeDefined();
    }
    expect(isStoreBundleId('free-money')).toBe(false);
  });

  it('never downgrades an existing VIP pass', () => {
    expect(maxVipTier('gold', 'silver')).toBe('gold');
    expect(maxVipTier('silver', 'velvet')).toBe('velvet');
    expect(maxVipTier(undefined, 'silver')).toBe('silver');
    expect(maxVipTier(null, null)).toBe('bronze');
  });
});

describe('Account security helpers', () => {
  it('hashes deterministically and never returns the raw secret', () => {
    const token = generateSessionToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(hashSessionToken(token)).toBe(hashSessionToken(token));
    expect(hashSessionToken(token)).not.toContain(token);
    expect(hashAccountPin('Velvet_Ace', '1234')).toBe(hashAccountPin('velvet_ace', '1234'));
    expect(hashAccountPin('velvet_ace', '1234')).not.toBe(hashAccountPin('other_ace', '1234'));
    const code = generateRecoveryCode();
    expect(code).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    expect(hashRecoveryCode(code.toLowerCase().replace(/-/g, ' '))).toBe(hashRecoveryCode(code));
    expect(secretHashesEqual('abc', 'abc')).toBe(true);
    expect(secretHashesEqual('abc', 'abd')).toBe(false);
    expect(secretHashesEqual(null, null)).toBe(false);
    expect(isValidAccountHandle('Velvet_Ace')).toBe(true);
    expect(isValidAccountHandle('a!')).toBe(false);
    expect(isValidAccountPin('1234')).toBe(true);
    expect(isValidAccountPin('12a4')).toBe(false);
  });

  it('stores Velvet Cash on users / ledger and no card-payment columns on purchases', () => {
    expect(getTableColumns(users)).toHaveProperty('cashBalance');
    expect(getTableColumns(economyLedger)).toHaveProperty('cashDelta');
    expect(getTableColumns(economyLedger)).toHaveProperty('cashAfter');
    const purchaseCols = getTableColumns(storePurchases);
    expect(purchaseCols).toHaveProperty('priceCash');
    for (const gone of ['amountCents', 'paymentIntentId', 'reversalSeq']) expect(purchaseCols).not.toHaveProperty(gone);
  });

  it('adds the Wave 4A columns to the users schema', () => {
    const cols = getTableColumns(users);
    for (const c of [
      'sessionTokenHash',
      'accountHandle',
      'pinHash',
      'recoveryCodeHash',
      'vipPassTier',
      'dailyStreak',
      'lastWheelSpinAt',
      'xpBoostUntil',
      'xpBoostMultiplier',
    ]) {
      expect(cols).toHaveProperty(c);
    }
  });
});

describe('Session token persistence', () => {
  it('registers once, then rejects any other token (post-restart takeover guard)', async () => {
    const repo = await seeded('p1');
    const owner = hashSessionToken('owner-token');
    expect(await repo.verifyOrRegisterSessionToken('p1', owner)).toBe(true);
    expect(await repo.verifyOrRegisterSessionToken('p1', owner)).toBe(true);
    expect(await repo.verifyOrRegisterSessionToken('p1', hashSessionToken('attacker'))).toBe(false);
    expect(await repo.verifyOrRegisterSessionToken('p1', '')).toBe(false);
    expect(await repo.verifyOrRegisterSessionToken('ghost', owner)).toBe(false);
    // Secrets never leak through the public record.
    const user = await repo.getUser('p1');
    expect(JSON.stringify(user)).not.toContain(owner);
  });

  it('reports the backend kind', async () => {
    const repo = await seeded();
    expect(repo.isPersistentBackend()).toBe(false);
    expect(new MemoryEconomyRepository()).toBeInstanceOf(InMemoryEconomyRepository);
  });
});

describe('Account link & recovery', () => {
  it('links a unique handle and recovers by handle + PIN, rotating the session token', async () => {
    const repo = await seeded('p1', 'p2');
    const oldToken = hashSessionToken('device-a');
    await repo.verifyOrRegisterSessionToken('p1', oldToken);
    const code = generateRecoveryCode();
    const linked = await repo.linkAccount('p1', 'Velvet_Ace', hashAccountPin('Velvet_Ace', '4321'), hashRecoveryCode(code));
    expect(linked).toEqual({ playerId: 'p1', handle: 'velvet_ace' });
    expect((await repo.getUser('p1'))?.accountHandle).toBe('velvet_ace');

    await expect(
      repo.linkAccount('p2', 'VELVET_ACE', hashAccountPin('VELVET_ACE', '0000'), hashRecoveryCode('x'))
    ).rejects.toBeInstanceOf(AccountHandleTakenError);
    await expect(repo.linkAccount('p2', 'no', hashAccountPin('no', '0000'), hashRecoveryCode('x'))).rejects.toThrow(RangeError);

    expect(await repo.recoverAccount('velvet_ace', hashAccountPin('velvet_ace', '9999'), hashSessionToken('x'))).toBeNull();
    expect(await repo.recoverAccount('nobody', hashAccountPin('nobody', '4321'), hashSessionToken('x'))).toBeNull();

    const newToken = hashSessionToken('device-b');
    const recovered = await repo.recoverAccount('Velvet_Ace', hashAccountPin('velvet_ace', '4321'), newToken);
    expect(recovered).toEqual({ playerId: 'p1', newSessionTokenHash: newToken, handle: 'velvet_ace', method: 'pin' });
    expect(await repo.verifyOrRegisterSessionToken('p1', newToken)).toBe(true);
    expect(await repo.verifyOrRegisterSessionToken('p1', oldToken)).toBe(false);
  });

  it('recovers with a one-time recovery code that is burned after use', async () => {
    const repo = await seeded('p1');
    const code = generateRecoveryCode();
    await repo.linkAccount('p1', 'noir_fox', hashAccountPin('noir_fox', '1111'), hashRecoveryCode(code));
    const first = await repo.recoverAccount(code, hashRecoveryCode(code), hashSessionToken('t1'));
    expect(first).toMatchObject({ playerId: 'p1', handle: 'noir_fox', method: 'recovery-code' });
    expect(await repo.recoverAccount(code, hashRecoveryCode(code), hashSessionToken('t2'))).toBeNull();
    // PIN path still works after the code is burned.
    expect(await repo.recoverAccount('noir_fox', hashAccountPin('noir_fox', '1111'), hashSessionToken('t3'))).not.toBeNull();
  });
});

describe('VIP pass & daily wheel persistence', () => {
  it('defaults, patches and snapshots VIP/wheel/boost state with the public wallet', async () => {
    const repo = await seeded('p1');
    expect(await repo.getSnapshot('ghost')).toBeNull();
    expect(await repo.getSnapshot('p1')).toMatchObject({
      playerId: 'p1',
      accountHandle: null,
      vipPassTier: 'bronze',
      dailyStreak: 0,
      lastWheelSpinAt: null,
      xpBoostUntil: null,
      xpBoostMultiplier: 1,
      walletChips: 10_000,
      cashBalance: DEFAULT_STARTING_CASH,
    });

    const now = 1_700_000_000_000;
    const snap = await repo.saveVipAndWheelState('p1', {
      vipPassTier: 'gold',
      dailyStreak: 4,
      lastWheelSpinAt: now,
      xpBoostUntil: now + 30 * 60_000,
      xpBoostMultiplier: 2,
    });
    expect(snap).toMatchObject({ vipPassTier: 'gold', dailyStreak: 4, lastWheelSpinAt: now, xpBoostMultiplier: 2 });

    await repo.applyEconomyDelta({ userId: 'p1', roomTier: 'bronze-floor', reason: 'DAILY_WHEEL', chipDelta: 500 });
    await repo.saveVipAndWheelState('p1', { xpBoostUntil: null, xpBoostMultiplier: 1 });
    expect(await repo.getSnapshot('p1')).toMatchObject({
      vipPassTier: 'gold',
      dailyStreak: 4,
      lastWheelSpinAt: now,
      xpBoostUntil: null,
      xpBoostMultiplier: 1,
      walletChips: 10_500,
    });
    expect((await repo.getUser('p1'))?.vipPassTier).toBe('gold');
  });

  it('validates patches', async () => {
    const repo = await seeded('p1');
    await expect(repo.saveVipAndWheelState('p1', { vipPassTier: 'platinum' as never })).rejects.toThrow(RangeError);
    await expect(repo.saveVipAndWheelState('p1', { dailyStreak: -1 })).rejects.toThrow(RangeError);
    await expect(repo.saveVipAndWheelState('ghost', { dailyStreak: 1 })).rejects.toThrow(/not found/);
    expect((await repo.saveVipAndWheelState('p1', { xpBoostMultiplier: 0 })).xpBoostMultiplier).toBe(1);
  });
});

describe('Velvet Cash earning rules', () => {
  it('pays N$1 / N$3 / N$5 for wins by size and nothing for a loss or push', () => {
    expect(velvetCashForWin(0)).toBe(0);
    expect(velvetCashForWin(-50)).toBe(0);
    expect(velvetCashForWin(40)).toBe(VELVET_CASH_RULES.winBase);
    expect(velvetCashForWin(100)).toBe(VELVET_CASH_RULES.bigWin);
    expect(velvetCashForWin(499)).toBe(3);
    expect(velvetCashForWin(500)).toBe(VELVET_CASH_RULES.jackpot);
    expect(velvetCashForWin(5, { jackpot: true })).toBe(5);
  });

  it('pays N$15 per level gained and N$5-20 on the daily wheel', () => {
    expect(velvetCashForLevels(3, 3)).toBe(0);
    expect(velvetCashForLevels(3, 5)).toBe(30);
    expect(velvetCashForLevels(5, 3)).toBe(0);
    for (const kind of ['CHIPS', 'FREE_SPINS', 'XP_BOOST'] as const) {
      for (const streak of [0, 1, 2, 4, 30]) {
        const cash = velvetCashForWheel({ dailyStreak: streak, prizeKind: kind });
        expect(cash).toBeGreaterThanOrEqual(5);
        expect(cash).toBeLessThanOrEqual(20);
      }
    }
    expect(velvetCashForWheel({ dailyStreak: 1, prizeKind: 'CHIPS' })).toBe(5);
    expect(velvetCashForWheel({ dailyStreak: 30, prizeKind: 'XP_BOOST' })).toBe(20);
  });
});

describe('Collector Pack unlocks with Velvet Cash (repository)', () => {
  const pack = STORE_BUNDLE_BY_ID['founders-velvet-pack'];
  const unlock = (repo: InMemoryEconomyRepository, key: string, b = pack) =>
    repo.recordAndGrantStoreBundle({
      externalKey: key,
      playerId: 'p1',
      bundleId: b.id,
      priceCash: b.priceCash,
      chipsGranted: b.bonusChips,
      vipTierGrant: b.vipTierGrant,
      cosmeticIds: b.cosmeticIds,
    });

  it('starts every account with N$25 and rejects an unaffordable unlock without side effects', async () => {
    const repo = await seeded('p1');
    expect((await repo.getUser('p1'))?.cashBalance).toBe(DEFAULT_STARTING_CASH);
    await expect(unlock(repo, 'store:p1:req-0001')).rejects.toThrow(InsufficientCashError);
    const after = (await repo.getUser('p1'))!;
    expect(after).toMatchObject({ cashBalance: DEFAULT_STARTING_CASH, bankroll: 10_000, vipPassTier: 'bronze' });
    expect(after.unlockedCosmetics).toEqual([]);
    expect(await repo.listStorePurchases('p1')).toEqual([]);
  });

  it('deducts Velvet Cash and grants chips / VIP / cosmetics exactly once per key', async () => {
    const repo = await seeded('p1');
    await repo.adjustCash({ userId: 'p1', cashDelta: 100, reason: 'CASH_GRANT' });
    const first = await unlock(repo, 'store:p1:req-0002');
    expect(first).toMatchObject({ duplicate: false, cashSpent: 50, cashBalance: 75, chipsGranted: pack.bonusChips, vipPassTier: 'silver' });
    expect(first.newlyUnlockedCosmetics).toEqual([...pack.cosmeticIds]);
    const replay = await unlock(repo, 'store:p1:req-0002');
    expect(replay).toMatchObject({ duplicate: true, cashSpent: 0, cashBalance: 75 });
    expect((await repo.getUser('p1'))).toMatchObject({ cashBalance: 75, bankroll: 10_000 + pack.bonusChips });
    const rows = repo.getLedgerEntries('p1').filter((e) => e.reason === 'STORE_BUNDLE');
    expect(rows).toEqual([expect.objectContaining({ chipDelta: pack.bonusChips, cashDelta: -50, cashAfter: 75 })]);
    expect(await repo.listStorePurchases('p1')).toEqual([
      expect.objectContaining({ mode: 'cash', priceCash: 50, chipsGranted: pack.bonusChips, status: 'granted' }),
    ]);
  });

  it('lets only one of two concurrent unlocks through when the balance covers one', async () => {
    const repo = await seeded('p1');
    await repo.adjustCash({ userId: 'p1', cashDelta: 40, reason: 'CASH_GRANT' }); // N$65
    const results = await Promise.allSettled([unlock(repo, 'store:p1:race-a'), unlock(repo, 'store:p1:race-b')]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    expect((await repo.getUser('p1'))?.cashBalance).toBe(15);
  });

  it('never lets a cash debit go negative and erases everything on account deletion', async () => {
    const repo = await seeded('p1');
    await expect(repo.adjustCash({ userId: 'p1', cashDelta: -26, reason: 'CASH_GRANT' })).rejects.toThrow(InsufficientCashError);
    await expect(
      repo.applyEconomyDelta({ userId: 'p1', roomTier: 'bronze-floor', reason: 'XP_AWARD', chipDelta: 0, cashDelta: -26 })
    ).rejects.toThrow(InsufficientCashError);
    await repo.adjustCash({ userId: 'p1', cashDelta: 300, reason: 'CASH_GRANT' });
    await unlock(repo, 'store:p1:keep-0001', STORE_BUNDLE_BY_ID['noir-syndicate-edition']);
    expect(await repo.deleteAccount('p1')).toEqual({ erased: true });
    expect(await repo.getUser('p1')).toBeNull();
    expect(await repo.listStorePurchases('p1')).toEqual([]);
    expect(repo.getLedgerEntries('p1')).toEqual([]);
    expect(await repo.deleteAccount('p1')).toEqual({ erased: false });
  });
});
