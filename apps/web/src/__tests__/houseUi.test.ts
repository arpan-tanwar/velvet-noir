import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BaccaratHud } from '../components/BaccaratHud';
import { floorLimits, stakeList, stakeTotal } from '../components/BetBoard';
import { CashierStoreModal } from '../components/CashierStoreModal';
import { countdown, wheelRotation } from '../components/DailyWheel';
import { DiceHud } from '../components/DiceHud';
import { CardStorage, endGuest, loadIdentity, randomAlias, saveProfile, startGuest } from '../components/identity';
import { selfRowIndex } from '../components/LeaderboardModal';
import { RULES_PAGES, RulesModal } from '../components/RulesModal';
import { slotSteps } from '../components/SlotControls';
import { soundCues, wheelTickTimes } from '../components/soundCues';
import { rebuyPresets } from '../components/TableStatus';
import { BACCARAT_LIMITS } from '../lib/progression';
import { casinoStore } from '../store/useCasinoStore';
import { lobbyState } from './fixtures3d';

function memory(seed: Record<string, string> = {}): CardStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const fallback = { displayName: 'Velvet Fox', avatarPreset: 'inspector' };

describe('durable player card', () => {
  it('survives a closed tab', () => {
    const local = memory();
    const first = loadIdentity({ local, session: memory() }, fallback);
    // A new tab has an empty sessionStorage.
    const again = loadIdentity({ local, session: memory() }, fallback);
    expect(again.playerId).toBe(first.playerId);
    expect(again.sessionToken).toBe(first.sessionToken);
    expect(again.isGuest).toBe(false);
  });

  it('adopts the per-tab card of an earlier build', () => {
    const local = memory();
    const session = memory({ 'vn.playerId': 'vn-old', 'vn.sessionToken': 'secret' });
    const card = loadIdentity({ local, session }, fallback);
    expect(card).toMatchObject({ playerId: 'vn-old', sessionToken: 'secret' });
    expect(local.data.get('vn.playerId')).toBe('vn-old');
  });

  it('lays a guest card over the member without wiping it', () => {
    const stores = { local: memory(), session: memory() };
    const member = loadIdentity(stores, fallback);
    saveProfile({ ...member, displayName: 'The Regular' }, stores);
    const guest = startGuest({ displayName: 'Smoke Raven', avatarPreset: 'widow' }, stores);
    expect(guest.isGuest).toBe(true);
    expect(guest.playerId).not.toBe(member.playerId);
    saveProfile({ ...guest, sessionToken: 'from-server', displayName: 'Passer By' }, stores);
    expect(stores.local.data.get('vn.sessionToken')).toBe(member.sessionToken);
    expect(stores.local.data.get('vn.displayName')).toBe('The Regular');
    expect(loadIdentity(stores, fallback)).toMatchObject({ playerId: guest.playerId, sessionToken: 'from-server' });
    expect(endGuest(fallback, stores)).toMatchObject({ playerId: member.playerId, isGuest: false });
  });

  it('deals aliases the house will accept', () => {
    for (let i = 0; i < 20; i++) {
      const alias = randomAlias(() => i / 20);
      expect(alias.length).toBeGreaterThan(0);
      expect(alias.length).toBeLessThanOrEqual(20);
    }
  });
});

describe('house arithmetic', () => {
  it('scales steppers, rebuys and spot limits to the floor', () => {
    expect(slotSteps(10, 1_000)).toEqual([10, 25, 50, 100, 500]);
    expect(slotSteps(100, 10_000)).toEqual([100, 250, 500, 1000, 5000]);
    expect(rebuyPresets(20, 10_000)).toEqual([500, 1000, 2000]);
    expect(rebuyPresets(20, 90)).toEqual([90]);
    expect(rebuyPresets(20, 0)).toEqual([]);
    expect(floorLimits(BACCARAT_LIMITS, 'onyx-lounge', false)).toEqual({ minBet: 100, maxBet: 50_000 });
    expect(floorLimits(BACCARAT_LIMITS, 'onyx-lounge', true)).toEqual(BACCARAT_LIMITS);
    const stakes = { PLAYER: 50, TIE: 0 };
    expect(stakeTotal(stakes)).toBe(50);
    expect(stakeList(stakes)).toEqual([{ type: 'PLAYER', amount: 50 }]);
  });

  it('turns the wheel forward onto the house segment', () => {
    for (const landing of [15, 105, 345]) {
      const first = wheelRotation(0, landing);
      expect((first + landing) % 360).toBe(0);
      const second = wheelRotation(first, 45);
      expect(second).toBeGreaterThan(first + 1_700);
      expect((second + 45) % 360).toBe(0);
    }
    expect(countdown(3_661_000)).toBe('01:01:01');
    const ticks = wheelTickTimes(4000);
    expect(ticks[1]! - ticks[0]!).toBeLessThan(ticks.at(-1)! - ticks.at(-2)!);
  });

  it('marks my own leaderboard line and never guesses between namesakes', () => {
    const row = (rank: number, xpLevel: number, bankroll: number, avatarPreset = 'inspector') => ({
      rank,
      displayName: 'Me',
      avatarPreset,
      xpLevel,
      bankroll,
    });
    const me = { displayName: 'Me', avatarPreset: 'inspector', xpLevel: 3, bankroll: 500 };
    expect(selfRowIndex([row(1, 9, 9, 'widow'), row(2, 3, 500)], me)).toBe(1);
    expect(selfRowIndex([row(1, 9, 900), row(2, 3, 480)], me)).toBe(1);
    expect(selfRowIndex([row(1, 3, 500), row(2, 3, 500)], me)).toBe(-1);
    expect(selfRowIndex([], me)).toBe(-1);
  });
});

describe('sound cues', () => {
  const base = () => ({ ...casinoStore.getState(), lobby: lobbyState() });
  const names = (next: ReturnType<typeof base>, previous: ReturnType<typeof base>) =>
    soundCues(next, previous, 0, 100).map((c) => c.name);

  it('hears big moments, dice, sips and my own turn', () => {
    const before = base();
    expect(
      names({ ...before, celebration: { tier: 'jackpot', title: '', subtitle: '', ts: 1 } }, before)
    ).toEqual(['jackpot']);
    expect(
      names({ ...before, celebration: { tier: 'level', title: '', subtitle: '', ts: 1 } }, before)
    ).toEqual(['levelup']);
    expect(names({ ...before, dice: { ...before.dice, rolling: true } }, before)).toEqual(['dice']);
    const glass = { drinkId: 'velvet-negroni' as const, sipsLeft: 3, expiresAt: Date.now() + 1000 };
    expect(names({ ...before, myDrink: { ...glass, sipsLeft: 2 } }, { ...before, myDrink: glass })).toEqual(['sip']);
    expect(
      names({ ...before, recentStageEffects: [{ id: 's1', kind: 'applause', displayName: 'x', ts: 1 }] }, before)
    ).toEqual(['applause']);
  });

  it('mourns a lost bet but not a tip or a purchase', () => {
    const before = base();
    const loss = (label: string) => ({
      ...before,
      lastBalanceDelta: { amount: -10, label, kind: 'loss' as const, ts: 1 },
    });
    expect(names(loss('Roulette · 4 black'), before)).toEqual(['lose']);
    expect(names(loss('Tip for the band'), before)).toEqual([]);
  });
});

describe('house panels', () => {
  const initial = casinoStore.getState();
  beforeEach(() => {
    vi.spyOn(casinoStore, 'getInitialState').mockImplementation(casinoStore.getState);
    casinoStore.setState({ lobby: lobbyState(), chips: 5_000, connection: 'online' });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    casinoStore.setState(initial, true);
  });

  it('sells with chips only and offers one VIP pass at a time', () => {
    const vault = renderToStaticMarkup(h(CashierStoreModal));
    expect(vault).toContain('no cash value');
    expect(vault).toContain('House Reload');
    expect(vault.match(/Pass · /g)).toHaveLength(1);
    const wheel = renderToStaticMarkup(h(CashierStoreModal, { initialTab: 'wheel' }));
    expect(wheel).toContain('Spin the Wheel');
    expect(wheel).toContain('Daily streak');
    const shop = renderToStaticMarkup(h(CashierStoreModal, { initialTab: 'boutique' }));
    for (const text of ['Obsidian Tourbillon', 'Charcoal Pinstripe Suit', 'Mission reward', 'legendary', 'Level 25']) {
      expect(shop).toContain(text);
    }
  });

  it('lays out the baccarat felt, the dice board and the rules', () => {
    const baccarat = renderToStaticMarkup(h(BaccaratHud));
    for (const text of ['P. Pair', 'Player', 'Tie', 'Banker', 'B. Pair', '>Deal<']) {
      expect(baccarat).toContain(text);
    }
    const dice = renderToStaticMarkup(h(DiceHud));
    for (const text of ['Under 7', 'Lucky 7', 'Over 7', 'Doubles', 'Field', 'Snake Eyes', 'Boxcars', '>Roll<']) {
      expect(dice).toContain(text);
    }
    const rules = renderToStaticMarkup(h(RulesModal));
    for (const text of ['Muflis', 'AK47', 'Hukam', '999', 'Noir Dice', 'Fair Play', 'Credits &amp; Licenses']) {
      expect(rules).toContain(text);
    }
    // An idle tray says what goes there instead of showing a stray dash.
    expect(dice).toContain('dicetray__sum--idle');
    expect(dice).not.toMatch(/dicetray__sum">–</);
  });

  it('prices Collector Packs in earned Velvet Cash with no real money anywhere', () => {
    casinoStore.setState({ cashBalance: 60, unlockedCosmetics: [], vipPassTier: 'bronze' });
    const vault = renderToStaticMarkup(h(CashierStoreModal));
    for (const text of ['Velvet Cash', 'N$60', 'How to earn Velvet Cash', 'Unlock for N$50', 'Unlock for N$150', 'Unlock for N$300', 'Earn N$90 more']) {
      expect(vault).toContain(text);
    }
    expect(vault).not.toMatch(/stripe|sandbox|checkout|\$\d+\.\d\d|usd/i);
    casinoStore.setState({ cashBalance: 500, unlockedCosmetics: ['red-velvet-deck', 'silver-knot-cuffs'], vipPassTier: 'silver' });
    expect(renderToStaticMarkup(h(CashierStoreModal))).toContain('Owned');
  });

  it('documents both virtual currencies and credits every licensed asset', () => {
    const terms = renderToStaticMarkup(h(() => RULES_PAGES.terms()));
    for (const text of ['Velvet Chips', 'Velvet Cash (N$)', 'no real-money purchases', 'N$25']) {
      expect(terms).toContain(text);
    }
    expect(terms).not.toMatch(/stripe|checkout/i);
    const credits = renderToStaticMarkup(h(() => RULES_PAGES.credits()));
    for (const text of ['Quaternius', 'Kenney', 'Coffee Black', 'GrimFrenzy', 'CC BY 3.0', 'Bar Jazz Piano', 'VViard', 'CC BY 4.0', 'In a Sentimental Mood', 'Professorlamp', 'CC0']) {
      expect(credits).toContain(text);
    }
  });
});
