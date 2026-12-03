import { describe, expect, it } from 'vitest';
import {
  CHARACTER_BANTER,
  HOUSE_BANTER,
  HOUSE_REGULARS,
  decideBlackjack,
  decideHoldem,
  decideTeenPatti,
  evaluateTeenPattiStrength,
  holdemEquity,
  holdemPreflopStrength,
  pickBanter,
  seededRng,
  teenPattiEquity,
  type HoldemContext,
  type TeenPattiContext,
} from '../index';

type CardView = {
  suit: 'spades' | 'hearts' | 'diamonds' | 'clubs';
  rank: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
  faceUp: boolean;
};

const RANKS: Record<string, CardView['rank']> = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, T: 10, J: 11, Q: 12, K: 13, A: 14,
};
const SUITS: Record<string, CardView['suit']> = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
const cards = (spec: string): CardView[] =>
  spec.split(' ').map((t) => ({ rank: RANKS[t[0]!]!, suit: SUITS[t[1]!]!, faceUp: true }));

describe('Upgraded Shared NPC Engine & Character Banter', () => {
  it('opens AKo/AKs preflop across every profile including CONSERVATIVE', () => {
    expect(holdemPreflopStrength(cards('As Kd'))).toBeGreaterThanOrEqual(0.78);
    expect(holdemPreflopStrength(cards('As Ks'))).toBeGreaterThan(holdemPreflopStrength(cards('As Kd')));
    const base: HoldemContext = {
      validActions: ['FOLD', 'CALL', 'RAISE', 'ALL_IN'],
      hole: cards('As Kd'),
      board: [],
      pot: 30,
      toCall: 20,
      chips: 4_000,
      roundBet: 0,
      minBet: 40,
      maxBet: 4_000,
      bigBlind: 20,
      opponents: 1,
      inPosition: true,
    };
    for (const profile of ['CONSERVATIVE', 'AGGRESSIVE', 'BLUFFER'] as const) {
      const d = decideHoldem(base, profile, () => 0.5);
      expect(d.action).toBe('RAISE');
    }
  });

  it('folds weak hands vs large overbet jams instead of paying off', () => {
    const jamCtx: HoldemContext = {
      validActions: ['FOLD', 'CALL'],
      hole: cards('9s 7d'),
      board: cards('Ks Qh 3c'),
      pot: 120,
      toCall: 1_800,
      chips: 1_800,
      roundBet: 0,
      minBet: 40,
      maxBet: 1_800,
      bigBlind: 20,
      opponents: 1,
      inPosition: false,
    };
    expect(decideHoldem(jamCtx, 'AGGRESSIVE', () => 0.5).action).toBe('FOLD');
  });

  it('respects Teen Patti variants (Muflis low hand & Hukam wild card)', () => {
    const junkLow = evaluateTeenPattiStrength(cards('5s 3d 2c'), 'MUFLIS');
    const highCards = evaluateTeenPattiStrength(cards('As Kd Jc'), 'MUFLIS');
    expect(junkLow!.headsUpWin).toBeGreaterThan(highCards!.headsUpWin);

    const withWild = evaluateTeenPattiStrength(cards('Ks Kd 7c'), 'HUKAM', cards('7s')[0]);
    expect(withWild?.category).toBe('TRAIL');

    const decision = decideTeenPatti(
      {
        validActions: ['FOLD', 'CHAAL', 'RAISE_CHAAL'],
        isSeen: true,
        cards: cards('Ks Kd 7c'),
        blindTurnsUsed: 0,
        maxBlindTurns: 4,
        chips: 5_000,
        minBet: 40,
        pot: 200,
        opponents: 2,
        currentStake: 20,
        variant: 'HUKAM',
        hukamWildCard: cards('7s')[0],
      },
      'AGGRESSIVE',
      () => 0.5
    );
    expect(decision.action).toBe('RAISE_CHAAL');
  });

  it('supports Blackjack split decisions for regulars', () => {
    const d = decideBlackjack(
      {
        validActions: ['BJ_HIT', 'BJ_STAND', 'BJ_DOUBLE', 'BJ_SPLIT'],
        hand: cards('8s 8d'),
        dealerUp: cards('9h')[0]!,
        chips: 1_000,
        bet: 50,
        insurancePhase: false,
      },
      'AGGRESSIVE',
      () => 0.9
    );
    expect(d.action).toBe('BJ_SPLIT');
  });

  it('provides signature dialogue for every House Regular within 160 chars', () => {
    for (const reg of HOUSE_REGULARS) {
      expect(reg.tagline.length).toBeGreaterThan(5);
      expect(CHARACTER_BANTER[reg.slug]?.BIG_RAISE?.length).toBeGreaterThan(0);
      expect(CHARACTER_BANTER[reg.slug]?.POT_WIN?.length).toBeGreaterThan(0);
      const line = pickBanter(reg.profile, 'POT_WIN', seededRng(7), 1, reg.slug);
      expect(line).toBeTruthy();
      expect(line!.length).toBeLessThanOrEqual(160);
    }
    expect(HOUSE_BANTER.BLUFFER.GREETING.length).toBeGreaterThan(0);
  });

  describe('board-playing guard, texture danger & pot odds', () => {
    const facingBet = (hole: string, board: string): HoldemContext => ({
      validActions: ['FOLD', 'CALL', 'RAISE', 'ALL_IN'],
      hole: cards(hole),
      board: cards(board),
      pot: 200,
      toCall: 150,
      chips: 4_000,
      roundBet: 0,
      minBet: 300,
      maxBet: 4_000,
      bigBlind: 20,
      opponents: 1,
      inPosition: true,
    });

    it('caps 2-3o on a 9-9-9 flop to kicker equity and folds to 150 into 200', () => {
      expect(holdemEquity(cards('2c 3d'), cards('9s 9h 9d'), 1)).toBeLessThanOrEqual(0.25);
      for (const profile of ['CONSERVATIVE', 'AGGRESSIVE', 'BLUFFER'] as const) {
        expect(decideHoldem(facingBet('2c 3d', '9s 9h 9d'), profile, () => 0.5).action).toBe('FOLD');
      }
    });

    it('caps 2-3o on a Q-Q-7-7 turn and folds instead of raising or shoving', () => {
      expect(holdemEquity(cards('2c 3d'), cards('Qs Qh 7d 7c'), 1)).toBeLessThanOrEqual(0.25);
      for (const profile of ['CONSERVATIVE', 'AGGRESSIVE', 'BLUFFER'] as const) {
        const d = decideHoldem(facingBet('2c 3d', 'Qs Qh 7d 7c'), profile, () => 0.5);
        expect(d.action).toBe('FOLD');
      }
    });

    it('still respects genuine holdings on a paired board (overpair / boat)', () => {
      expect(holdemEquity(cards('Ac Ad'), cards('Qs Qh 7d 7c'), 1)).toBeGreaterThan(0.5);
      expect(holdemEquity(cards('7s 2d'), cards('Qs Qh 7d 4c'), 1)).toBeGreaterThan(0.6);
      expect(holdemEquity(cards('7s 7h'), cards('Qs Qh 7d 4c'), 1)).toBeGreaterThan(0.9);
    });

    it('penalises one pair on a four-flush board unless holding the suit', () => {
      const naked = holdemEquity(cards('Kc 9d'), cards('Ks 7s 4s 2s'), 1);
      const withSuit = holdemEquity(cards('Kc 9s'), cards('Ks 7s 4s 2s'), 1);
      const rainbow = holdemEquity(cards('Kc 9d'), cards('Ks 7h 4d 2c'), 1);
      expect(rainbow - naked).toBeCloseTo(0.14, 5);
      expect(withSuit).toBeGreaterThan(naked);
    });

    it('rewards kicker strength and combo draws on one pair', () => {
      const bigKicker = holdemEquity(cards('9c Kd'), cards('9s 5h 2d'), 1);
      const smallKicker = holdemEquity(cards('9c 3d'), cards('9s 5h 2d'), 1);
      expect(bigKicker).toBeGreaterThan(smallKicker);
      const pairPlusFlushDraw = holdemEquity(cards('9h Th'), cards('9s 5h 2h'), 1);
      const pairNoDraw = holdemEquity(cards('9c Td'), cards('9s 5h 2h'), 1);
      expect(pairPlusFlushDraw).toBeGreaterThan(pairNoDraw + 0.1);
    });

    it('seen Teen Patti bots fold medium hands against steep pot odds', () => {
      const base: TeenPattiContext = {
        validActions: ['FOLD', 'CHAAL', 'RAISE_CHAAL'],
        isSeen: true,
        cards: cards('Ks Jd 9c'),
        blindTurnsUsed: 0,
        maxBlindTurns: 4,
        chips: 20_000,
        minBet: 20,
        pot: 2_000,
        opponents: 2,
        currentStake: 20,
      };
      const eq = teenPattiEquity(evaluateTeenPattiStrength(base.cards)!.headsUpWin, 2) * 1.18;
      expect(eq).toBeGreaterThan(0.28);
      expect(eq).toBeLessThan(0.58);
      // Cheap price: keeps chaaling.
      expect(decideTeenPatti(base, 'AGGRESSIVE', () => 0.99).action).toBe('CHAAL');
      // Steep price (1,600 into 400): the call price outweighs the hand.
      const steep = decideTeenPatti({ ...base, minBet: 1_600, pot: 400 }, 'AGGRESSIVE', () => 0.99);
      expect(steep.action).toBe('FOLD');
      expect(steep.reason).toMatch(/steep price/);
    });
  });
});
