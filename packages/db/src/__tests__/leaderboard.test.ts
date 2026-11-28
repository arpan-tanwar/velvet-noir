import { describe, expect, it } from 'vitest';
import { HOUSE_RELOAD_RULES, InMemoryEconomyRepository, LEADERBOARD_MAX_LIMIT } from '../index';

describe('Leaderboard & House Reload rules', () => {
  it('ranks by XP (ties broken by bankroll) and exposes only public-safe fields', async () => {
    const repo = new InMemoryEconomyRepository();
    await repo.ensureUser({ id: 'a', displayName: 'Ava', avatarPreset: 'fedora', initialBankroll: 1_000 });
    await repo.ensureUser({ id: 'b', displayName: 'Bo', avatarPreset: 'cloche', initialBankroll: 50_000 });
    await repo.ensureUser({ id: 'c', displayName: 'Cy', avatarPreset: 'beret', initialBankroll: 5_000 });
    await repo.applyEconomyDelta({ userId: 'a', roomTier: 'bronze-floor', reason: 'XP_AWARD', chipDelta: 0, xpDelta: 5_000 });
    await repo.applyEconomyDelta({ userId: 'c', roomTier: 'bronze-floor', reason: 'XP_AWARD', chipDelta: 0, xpDelta: 5_000 });

    const byXp = await repo.listLeaderboard({ sortBy: 'xp', limit: 10 });
    expect(byXp.map((r) => r.displayName)).toEqual(['Cy', 'Ava', 'Bo']);
    expect(byXp[0]).toEqual({ rank: 1, displayName: 'Cy', avatarPreset: 'beret', xpLevel: expect.any(Number), bankroll: 5_000 });
    expect(Object.keys(byXp[0]!).sort()).toEqual(['avatarPreset', 'bankroll', 'displayName', 'rank', 'xpLevel']);

    const byBankroll = await repo.listLeaderboard({ sortBy: 'bankroll', limit: 2 });
    expect(byBankroll.map((r) => [r.rank, r.displayName])).toEqual([
      [1, 'Bo'],
      [2, 'Cy'],
    ]);
  });

  it('clamps the limit and returns an empty board when nobody has played', async () => {
    const repo = new InMemoryEconomyRepository();
    expect(await repo.listLeaderboard()).toEqual([]);
    for (let i = 0; i < LEADERBOARD_MAX_LIMIT + 5; i++) {
      await repo.ensureUser({ id: `p${i}`, displayName: `P${i}`, avatarPreset: 'fedora' });
    }
    expect(await repo.listLeaderboard({ limit: 1_000 })).toHaveLength(LEADERBOARD_MAX_LIMIT);
    expect(await repo.listLeaderboard({ limit: 0 })).toHaveLength(1);
    expect(await repo.listLeaderboard({ limit: Number.NaN })).toHaveLength(10);
  });

  it('House Reload rules top a busted player up well inside the closed loop', () => {
    expect(HOUSE_RELOAD_RULES.threshold).toBeLessThan(HOUSE_RELOAD_RULES.target);
    expect(HOUSE_RELOAD_RULES).toEqual({ threshold: 500, target: 2_500 });
  });
});
