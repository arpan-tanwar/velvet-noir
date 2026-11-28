import { describe, expect, it } from 'vitest';
import {
  checkRoomAccess,
  computeLevelFromXp,
  InMemoryEconomyRepository,
  InsufficientBankrollError,
  ROOM_TIER_CATALOG,
  totalXpForLevel,
  unlockedRoomsForLevel,
} from '../index';

describe('Progression Economy & Repository', () => {
  it('computes levels and room unlocks across Bronze, Onyx, and Apex tiers', () => {
    expect(ROOM_TIER_CATALOG.map((r) => [r.id, r.requiredLevel])).toEqual([
      ['bronze-floor', 1],
      ['onyx-lounge', 5],
      ['apex-penthouse', 15],
    ]);

    expect(computeLevelFromXp(0)).toBe(1);
    expect(unlockedRoomsForLevel(1)).toEqual(['bronze-floor']);

    const xpL5 = totalXpForLevel(5);
    expect(computeLevelFromXp(xpL5 - 1)).toBe(4);
    expect(computeLevelFromXp(xpL5)).toBe(5);
    expect(unlockedRoomsForLevel(5)).toEqual(['bronze-floor', 'onyx-lounge']);

    const xpL15 = totalXpForLevel(15);
    expect(computeLevelFromXp(xpL15)).toBe(15);
    expect(unlockedRoomsForLevel(15)).toEqual([
      'bronze-floor',
      'onyx-lounge',
      'apex-penthouse',
    ]);
  });

  it('enforces level and bankroll gates on room entry', () => {
    const lvl1 = checkRoomAccess({ xpLevel: 1, bankroll: 100_000 }, 'onyx-lounge');
    expect(lvl1.allowed).toBe(false);
    if (!lvl1.allowed) expect(lvl1.code).toBe('LEVEL_TOO_LOW');

    const lowBankroll = checkRoomAccess({ xpLevel: 5, bankroll: 2_000 }, 'onyx-lounge');
    expect(lowBankroll.allowed).toBe(false);
    if (!lowBankroll.allowed) expect(lowBankroll.code).toBe('BANKROLL_TOO_LOW');

    const ok = checkRoomAccess({ xpLevel: 15, bankroll: 60_000 }, 'apex-penthouse');
    expect(ok.allowed).toBe(true);
  });

  it('persists bankroll, XP, and unlocked rooms atomically in repository', async () => {
    const repo = new InMemoryEconomyRepository();
    const user = await repo.ensureUser({
      id: 'player-1',
      displayName: 'Agent Zero',
      avatarPreset: 'inspector',
    });
    expect(user.bankroll).toBe(10_000);
    expect(user.xpLevel).toBe(1);
    expect(user.unlockedRooms).toEqual(['bronze-floor']);

    await expect(
      repo.applyEconomyDelta({
        userId: 'player-1',
        roomTier: 'bronze-floor',
        reason: 'HAND_BET',
        chipDelta: -12_000,
      })
    ).rejects.toThrow(InsufficientBankrollError);

    const win = await repo.applyEconomyDelta({
      userId: 'player-1',
      roomTier: 'bronze-floor',
      reason: 'HAND_WIN',
      chipDelta: 2_500,
      xpDelta: totalXpForLevel(5),
      tableId: 'tp-1',
      handId: 'hand-1',
    });
    expect(win.user.bankroll).toBe(12_500);
    expect(win.user.xpLevel).toBe(5);
    expect(win.newlyUnlockedRooms).toEqual(['onyx-lounge']);
    expect(win.user.unlockedRooms).toEqual(['bronze-floor', 'onyx-lounge']);
  });
});
