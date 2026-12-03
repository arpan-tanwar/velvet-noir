import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BarMenuModal } from '../components/BarMenuModal';
import { isMidHand } from '../components/leave';
import { ShowModal } from '../components/ShowModal';
import { handTotalLabel } from '../components/TableStatus';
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

  it('shows mission progress and rewards, without a second wardrobe', () => {
    const html = renderToStaticMarkup(h(MissionsDrawer));
    expect(html).toContain('High Roller');
    expect(html).toContain('25%');
    expect(html).toContain('onyx card back');
    expect(html).toContain('Career');
    expect(html).not.toContain('gold cufflinks');
    expect(html).not.toContain('Claim Reward');
  });

  it('splits daily contracts from career and offers a claim only when one is owed', () => {
    const base = casinoStore.getState().missions[0]!;
    casinoStore.setState({
      missions: [
        { ...base, id: 'daily:2026-11-30:spins', title: 'Tonight', completed: true },
        { ...base, id: 'paid', title: 'Old news', completed: true, claimed: true },
        base,
      ],
    });
    const html = renderToStaticMarkup(h(MissionsDrawer));
    expect(html).toContain('Daily contracts');
    expect(html.match(/>Claim Reward</g)).toHaveLength(1);
    expect(html).toContain('Paid');
    // The badge counts what can be claimed, not what is merely unfinished.
    const top = renderToStaticMarkup(h(TopHud, { rootRef: () => undefined }));
    expect(top).toContain('aria-label="1 ready to claim"');
  });

  it('keeps standing, the glass and the band in sight', () => {
    casinoStore.setState({
      vipTier: 'gold',
      myDrink: { drinkId: 'midnight-absinthe', sipsLeft: 2, expiresAt: Date.now() + 60_000 },
      stageShow: {
        actId: 'act-1',
        title: 'Rain on Fifth Avenue',
        artist: 'The Midnight Quartet',
        genre: 'Noir jazz',
        phase: 'ENCORE',
        soloInstrument: 'sax',
        bpm: 74,
        startedAt: 0,
        endsAt: 0,
        applauseCount: 3,
        totalTips: 125,
        topTipperName: null,
      },
    });
    const html = renderToStaticMarkup(h(TopHud, { rootRef: () => undefined }));
    for (const text of [
      'Gold VIP',
      'Midnight Absinthe',
      '2 of 3 sips left',
      '>Sip<',
      '>Toast<',
      'The Midnight Quartet',
      'Encore',
      '>Watch<',
    ]) {
      expect(html).toContain(text);
    }
    const show = renderToStaticMarkup(h(ShowModal));
    for (const text of ['Take a Show Seat', 'Applaud', 'Tip the Band', '>500<', 'Saxophone']) {
      expect(show).toContain(text);
    }
    casinoStore.setState({ myLoungeSpotId: 'show-seat-1' });
    const dock = renderToStaticMarkup(h(FloorBar));
    for (const text of ['Show seat', 'Stand Up', 'Sip Drink', 'Applaud', 'Tip Band']) {
      expect(dock).toContain(text);
    }
  });

  it('keeps stack, pot and the price of a call on the table, with blackjack totals', () => {
    const seat = {
      seatIndex: 0,
      playerId: 'me',
      displayName: 'Me',
      avatarPreset: 'inspector',
      status: 'ACTIVE' as const,
      chips: 1_840,
      roundBet: 20,
      totalBet: 40,
      isSeen: false,
      blindTurnsUsed: 0,
      cards: [{ suit: 'hearts' as const, rank: 14 as const, faceUp: true }],
    };
    const snapshot = {
      handId: 'h1',
      phase: 'BETTING_LOOP' as const,
      pot: 260,
      sidePots: [],
      dealerSeatIndex: 1,
      activeSeatIndex: 0,
      turnExpiresAtMs: 0,
      communityCards: [],
      spectatorCount: 0,
      isSpectator: false,
      minBet: 20,
      maxBet: 500,
      currentStake: 80,
    };
    casinoStore.setState({
      table: { tableId: 'pk', mode: 'seated', seatIndex: 0 },
      snapshots: { pk: { ...snapshot, tableId: 'pk', gameType: 'poker', seats: [seat] } },
    });
    const poker = renderToStaticMarkup(h(TableHud, { rootRef: () => undefined }));
    for (const text of ['Your Table Stack', '1,840', '>Pot<', '260', 'To Call', '>60<', 'Add Chips']) {
      expect(poker).toContain(text);
    }
    expect(isMidHand(casinoStore.getState())).toBe(true);

    casinoStore.setState({
      table: { tableId: 'bj', mode: 'seated', seatIndex: 0 },
      snapshots: {
        bj: {
          ...snapshot,
          tableId: 'bj',
          gameType: 'blackjack',
          seats: [
            {
              ...seat,
              blackjackHands: [
                {
                  handIndex: 0,
                  cards: seat.cards,
                  bestTotal: 17,
                  isSoft: true,
                  isBlackjack: false,
                  isBusted: false,
                  isStood: false,
                  isDoubled: false,
                  bet: 40,
                  payout: 0,
                },
              ],
            },
          ],
        },
      },
      turnPrompt: {
        tableId: 'bj',
        handId: 'h1',
        seatIndex: 0,
        validActions: ['BJ_HIT', 'BJ_STAND', 'BJ_SURRENDER'],
        minBet: 20,
        maxBet: 500,
        expiresAtMs: Date.now() + 20_000,
      },
    });
    const blackjack = renderToStaticMarkup(h(TableHud, { rootRef: () => undefined }));
    expect(blackjack).toContain('Soft 17');
    expect(blackjack).toContain('>Surrender<');
    expect(handTotalLabel({ bestTotal: 21, isSoft: true, isBlackjack: true, isBusted: false })).toBe(
      'BLACKJACK'
    );
    expect(handTotalLabel({ bestTotal: 24, isSoft: false, isBlackjack: false, isBusted: true })).toBe(
      'BUST 24'
    );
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
    for (const name of ['Baccarat', 'Noir Dice', 'Cashier', 'Daily Wheel', 'Jazz Show', 'Rules']) {
      expect(html).toContain(name);
    }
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
