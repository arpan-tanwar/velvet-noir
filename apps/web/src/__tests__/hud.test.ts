import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BarMenuModal } from '../components/BarMenuModal';
import { fairEvidence } from '../components/FairVerifierModal';
import { FloorBar } from '../components/FloorBar';
import { TableHud } from '../components/TableHud';
import { MissionsDrawer } from '../components/MissionsDrawer';
import { RoomElevatorModal } from '../components/RoomElevatorModal';
import { TopHud } from '../components/TopHud';
import { ROOM_TIERS, tierStatus, xpProgress } from '../lib/progression';
import { casinoStore } from '../store/useCasinoStore';
import { lobbyState } from './fixtures3d';

describe('progression display rules', () => {
  it('fills the XP bar across each level span', () => {
    expect(xpProgress(1, 150 - 50)).toBe(0);
    expect(xpProgress(1, 50)).toBeCloseTo(0.5);
    expect(xpProgress(5, 0)).toBe(1);
  });

  it('locks floors by level first, then bankroll', () => {
    const base = {
      roomTier: 'bronze-floor' as const,
      unlockedRooms: ['bronze-floor' as const],
      xpLevel: 1,
      chips: 10_000,
    };
    expect(tierStatus(ROOM_TIERS[0], base)).toBe('current');
    expect(tierStatus(ROOM_TIERS[1], base)).toBe('level-locked');
    expect(tierStatus(ROOM_TIERS[1], { ...base, xpLevel: 5 })).toBe('open');
    expect(tierStatus(ROOM_TIERS[1], { ...base, xpLevel: 5, chips: 10 })).toBe('bankroll-locked');
  });
});

describe('HUD rendering', () => {
  const initial = casinoStore.getState();

  beforeEach(() => {
    // Server rendering reads the initial snapshot, so point it at the live state.
    vi.spyOn(casinoStore, 'getInitialState').mockImplementation(casinoStore.getState);
    casinoStore.setState({
      lobby: lobbyState(),
      chips: 12_500,
      xpLevel: 6,
      unlockedRooms: ['bronze-floor', 'onyx-lounge'],
      unlockedCosmetics: ['gold-cufflinks'],
      missions: [
        {
          id: 'm1',
          title: 'High Roller',
          description: 'Win chips',
          metric: 'CHIPS_WON_TOTAL',
          current: 2500,
          target: 10_000,
          rewardChips: 1000,
          rewardXp: 250,
          rewardUnlock: 'onyx-card-back',
          completed: false,
          claimed: false,
        },
      ],
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    casinoStore.setState(initial, true);
  });

  it('shows bankroll, level and the current floor', () => {
    const html = renderToStaticMarkup(h(TopHud, { rootRef: () => undefined }));
    expect(html).toContain('12,500');
    expect(html).toContain('Level 6');
    expect(html).toContain('The Bronze Floor');
    expect(html).toContain('role="progressbar"');
  });

  it('shows mission progress, rewards and the wardrobe', () => {
    const html = renderToStaticMarkup(h(MissionsDrawer));
    expect(html).toContain('High Roller');
    expect(html).toContain('25%');
    expect(html).toContain('onyx card back');
    expect(html).toContain('gold cufflinks');
  });

  it('marks locked and unlocked floors and lists the bar menu', () => {
    const elevator = renderToStaticMarkup(h(RoomElevatorModal));
    expect(elevator).toContain('You are here');
    expect(elevator).toContain('Unlocked');
    expect(elevator).toContain('🔒 Level');
    const bar = renderToStaticMarkup(h(BarMenuModal));
    expect(bar).toContain('Velvet Negroni');
    expect(bar).toContain('150 chips');
    expect(bar).toContain('Crimson Old Fashioned');
  });

  it('offers one quick seat per game and keeps emotes folded away', () => {
    const html = renderToStaticMarkup(h(FloorBar));
    for (const name of ['Teen Patti', 'Blackjack', 'Slots']) expect(html).toContain(name);
    expect(html).toContain('0/6 seated');
    expect(html).toContain('Emotes');
    expect(html).not.toContain('Applause');
  });

  it('shows only the moves that are legal now, with bet presets and folded proof', () => {
    casinoStore.setState({
      table: { tableId: 'pk', mode: 'seated', seatIndex: 0 },
      turnPrompt: {
        tableId: 'pk',
        handId: 'h1',
        seatIndex: 0,
        validActions: ['FOLD', 'CALL', 'RAISE'],
        minBet: 40,
        maxBet: 900,
        expiresAtMs: Date.now() + 20_000,
      },
      seedCommitment: { tableId: 'pk', handId: 'h1', serverSeedHash: 'a'.repeat(64) } as never,
    });
    const html = renderToStaticMarkup(h(TableHud, { rootRef: () => undefined }));
    for (const label of ['Fold', 'Call', 'Raise 40', '½ Pot', 'All-In', 'Stand up']) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain('>Check<');
    // The badge opens the verifier, which carries the sealed hash.
    expect(html).toContain('class="fair"');
    expect(fairEvidence(casinoStore.getState()).serverSeedHash).toBe('a'.repeat(64));
  });
});
