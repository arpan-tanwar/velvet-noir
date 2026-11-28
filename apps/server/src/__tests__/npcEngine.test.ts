import type { CardView, TableActionKind } from '@velvet-noir/shared-events';
import { describe, expect, it } from 'vitest';
import {
  basicStrategyMove,
  classifyHoldemHand,
  decideBlackjack,
  decideBlackjackBet,
  decideHoldem,
  decideTeenPatti,
  decideTeenPattiSideshow,
  evaluateTeenPattiStrength,
  HOUSE_REGULARS,
  holdemEquity,
  holdemPreflopStrength,
  seededRng,
  thinkDelayMs,
  type HoldemContext,
  type TeenPattiContext,
} from '../ai/npcEngine';

const RANKS: Record<string, CardView['rank']> = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, T: 10, J: 11, Q: 12, K: 13, A: 14,
};
const SUITS: Record<string, CardView['suit']> = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
/** `cards('As Kd 7c')` */
const cards = (spec: string): CardView[] =>
  spec.split(' ').map((t) => ({ rank: RANKS[t[0]!]!, suit: SUITS[t[1]!]!, faceUp: true }));
const fixed = (v: number) => () => v;

describe('NPC engine: House Regulars', () => {
  it('defines named regulars covering every risk profile', () => {
    const profiles = new Set(HOUSE_REGULARS.map((r) => r.profile));
    expect(profiles).toEqual(new Set(['AGGRESSIVE', 'CONSERVATIVE', 'BLUFFER']));
    for (const r of HOUSE_REGULARS) {
      expect(r.displayName.length).toBeLessThanOrEqual(32);
      expect(r.xpLevel).toBeGreaterThan(0);
    }
    expect(new Set(HOUSE_REGULARS.map((r) => r.slug)).size).toBe(HOUSE_REGULARS.length);
  });

  it('think delay stays inside the configured window and is reproducible', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    for (let i = 0; i < 50; i++) {
      const d = thinkDelayMs(600, 1200, a, 0.5);
      expect(d).toBeGreaterThanOrEqual(600);
      expect(d).toBeLessThanOrEqual(1200);
      expect(thinkDelayMs(600, 1200, b, 0.5)).toBe(d);
    }
  });
});

describe('NPC engine: Teen Patti probability matrix', () => {
  it('ranks trail > pure sequence > sequence > color > pair > high card', () => {
    const order = ['Qs Qh Qd', '9h Th Jh', '4s 5d 6c', '2h 9h Kh', '8s 8d Ac', 'As Kd Jc', '5s 3d 2c'].map(
      (h) => evaluateTeenPattiStrength(cards(h))!
    );
    expect(order.map((o) => o.category)).toEqual([
      'TRAIL', 'PURE_SEQUENCE', 'SEQUENCE', 'COLOR', 'PAIR', 'HIGH_CARD', 'HIGH_CARD',
    ]);
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.headsUpWin).toBeGreaterThanOrEqual(order[i]!.headsUpWin);
    expect(evaluateTeenPattiStrength(cards('As 2d 3c'))!.category).toBe('SEQUENCE');
    expect(evaluateTeenPattiStrength([{ rank: 2, suit: 'spades', faceUp: false }])).toBeNull();
  });

  const seenCtx = (hand: string, extra: Partial<TeenPattiContext> = {}): TeenPattiContext => ({
    validActions: ['FOLD', 'CHAAL', 'RAISE_CHAAL', 'REQUEST_SIDESHOW'] as TableActionKind[],
    isSeen: true,
    cards: cards(hand),
    blindTurnsUsed: 0,
    maxBlindTurns: 4,
    chips: 5_000,
    minBet: 40,
    pot: 200,
    opponents: 3,
    currentStake: 20,
    ...extra,
  });

  it('AGGRESSIVE presses a trail; CONSERVATIVE folds trash multi-way', () => {
    const trail = decideTeenPatti(seenCtx('Ks Kh Kd'), 'AGGRESSIVE', fixed(0.5));
    expect(trail.action).toBe('RAISE_CHAAL');
    const trash = decideTeenPatti(seenCtx('7s 4d 2c'), 'CONSERVATIVE', fixed(0.99));
    expect(trash.action).toBe('FOLD');
  });

  it('BLUFFER bluffs weak hands when the bluff roll hits', () => {
    const bluff = decideTeenPatti(seenCtx('7s 4d 2c'), 'BLUFFER', fixed(0.01));
    expect(['CHAAL', 'RAISE_CHAAL']).toContain(bluff.action);
    expect(bluff.reason).toMatch(/bluff/);
  });

  it('heads-up with SHOW available: shows a decent hand, folds a hopeless one', () => {
    const v = ['FOLD', 'CHAAL', 'SHOW'] as TableActionKind[];
    expect(decideTeenPatti(seenCtx('9s 9d 4c', { validActions: v, opponents: 1 }), 'CONSERVATIVE', fixed(0.99)).action).toBe('SHOW');
    expect(decideTeenPatti(seenCtx('6s 4d 2c', { validActions: v, opponents: 1 }), 'CONSERVATIVE', fixed(0.99)).action).toBe('FOLD');
  });

  it('blind play varies by profile: CONSERVATIVE peeks early, BLUFFER raises blind', () => {
    const blind = (extra: Partial<TeenPattiContext>): TeenPattiContext => ({
      ...seenCtx('2s 3s 4s'),
      isSeen: false,
      cards: [],
      validActions: ['FOLD', 'PEEK', 'CALL_BLIND', 'RAISE_BLIND'],
      minBet: 20,
      ...extra,
    });
    expect(decideTeenPatti(blind({ blindTurnsUsed: 1 }), 'CONSERVATIVE', fixed(0.9)).action).toBe('PEEK');
    expect(decideTeenPatti(blind({ blindTurnsUsed: 0 }), 'AGGRESSIVE', fixed(0.9)).action).toBe('CALL_BLIND');
    expect(decideTeenPatti(blind({ blindTurnsUsed: 1 }), 'BLUFFER', fixed(0.2)).action).toBe('RAISE_BLIND');
    // Out of blind turns -> must look.
    expect(decideTeenPatti(blind({ blindTurnsUsed: 4, validActions: ['FOLD', 'PEEK'] }), 'BLUFFER', fixed(0.9)).action).toBe('PEEK');
  });

  it('responds to sideshow prompts by hand strength', () => {
    expect(decideTeenPattiSideshow({ cards: cards('As Ah Ad'), isSeen: true }, 'CONSERVATIVE', fixed(0.99))).toBe(true);
    expect(decideTeenPattiSideshow({ cards: cards('3s 3h 5d'), isSeen: true }, 'CONSERVATIVE', fixed(0.99))).toBe(false);
    expect(decideTeenPattiSideshow({ cards: cards('Ks Kh 5d'), isSeen: true }, 'AGGRESSIVE', fixed(0.99))).toBe(true);
  });
});

describe("NPC engine: Texas Hold'em matrices", () => {
  it('preflop strength orders pairs / suited broadway / trash', () => {
    const aa = holdemPreflopStrength(cards('As Ah'));
    const aks = holdemPreflopStrength(cards('As Ks'));
    const jto = holdemPreflopStrength(cards('Js Td'));
    const sevenTwo = holdemPreflopStrength(cards('7s 2d'));
    expect(aa).toBeGreaterThan(aks);
    expect(aks).toBeGreaterThan(jto);
    expect(jto).toBeGreaterThan(sevenTwo);
  });

  it('classifies made hands including the wheel', () => {
    expect(classifyHoldemHand(cards('As 2d 3c 4h 5s Kd 9c'))).toBe('STRAIGHT');
    expect(classifyHoldemHand(cards('As 2s 9s 4s Ks Kd 9c'))).toBe('FLUSH');
    expect(classifyHoldemHand(cards('9s 9d 9c 4h 4s'))).toBe('FULL_HOUSE');
    expect(classifyHoldemHand(cards('9s Ts Js Qs Ks'))).toBe('STRAIGHT_FLUSH');
    expect(classifyHoldemHand(cards('9s 9d Jc 4h 2s'))).toBe('ONE_PAIR');
    // More opponents dilute equity.
    expect(holdemEquity(cards('Qs Qd'), [], 1)).toBeGreaterThan(holdemEquity(cards('Qs Qd'), [], 4));
  });

  const ctx = (hole: string, board: string, extra: Partial<HoldemContext> = {}): HoldemContext => ({
    validActions: ['FOLD', 'CALL', 'RAISE', 'ALL_IN'],
    hole: cards(hole),
    board: board ? cards(board) : [],
    pot: 30,
    toCall: 20,
    chips: 4_000,
    roundBet: 0,
    minBet: 40,
    maxBet: 4_000,
    bigBlind: 20,
    opponents: 1,
    ...extra,
  });

  it('raises premium pairs preflop within legal bounds', () => {
    const d = decideHoldem(ctx('As Ad', ''), 'CONSERVATIVE', fixed(0.5));
    expect(d.action).toBe('RAISE');
    expect(d.amount).toBeGreaterThanOrEqual(40);
    expect(d.amount).toBeLessThanOrEqual(4_000);
    expect(d.amount! % 20).toBe(0);
  });

  it('folds trash facing a big bet (pot odds), but calls cheap with a draw', () => {
    expect(decideHoldem(ctx('7s 2d', 'Ks Qh 9c', { pot: 600, toCall: 500 }), 'CONSERVATIVE', fixed(0.99)).action).toBe('FOLD');
    const draw = decideHoldem(ctx('7s 8s', 'Ks 6s 2c', { pot: 600, toCall: 40 }), 'CONSERVATIVE', fixed(0.99));
    expect(draw.action).toBe('CALL');
  });

  it('BLUFFER stabs when checked to; AGGRESSIVE shoves monsters', () => {
    const v = ['FOLD', 'CHECK', 'BET', 'ALL_IN'] as TableActionKind[];
    const stab = decideHoldem(ctx('7s 2d', 'Ks Qh 9c', { toCall: 0, validActions: v }), 'BLUFFER', fixed(0.01));
    expect(stab.action).toBe('BET');
    const check = decideHoldem(ctx('7s 2d', 'Ks Qh 9c', { toCall: 0, validActions: v }), 'CONSERVATIVE', fixed(0.99));
    expect(check.action).toBe('CHECK');
    const shove = decideHoldem(ctx('9s 9d', '9c 9h 2s', { toCall: 0, validActions: v }), 'AGGRESSIVE', fixed(0.1));
    expect(shove.action).toBe('ALL_IN');
  });

  it('never returns an action outside the valid set on random rolls', () => {
    const rng = seededRng(3);
    const valid = ['FOLD', 'CHECK', 'BET', 'ALL_IN'] as TableActionKind[];
    for (const profile of ['AGGRESSIVE', 'CONSERVATIVE', 'BLUFFER'] as const) {
      for (let i = 0; i < 100; i++) {
        const d = decideHoldem(ctx('Js Td', 'Ks 6s 2c', { toCall: 0, validActions: valid }), profile, rng);
        expect(valid).toContain(d.action);
      }
    }
  });
});

describe('NPC engine: Blackjack basic strategy + risk adjustments', () => {
  const up = (r: string) => cards(r)[0]!;
  const all: TableActionKind[] = ['BJ_HIT', 'BJ_STAND', 'BJ_DOUBLE', 'BJ_SPLIT'];
  const bj = (hand: string, dealer: string, profile: 'AGGRESSIVE' | 'CONSERVATIVE' | 'BLUFFER', rng = fixed(0.9), valid = all) =>
    decideBlackjack({ validActions: valid, hand: cards(hand), dealerUp: up(dealer), chips: 1_000, bet: 50, insurancePhase: false }, profile, rng)
      .action;

  it('follows the basic-strategy matrix', () => {
    expect(basicStrategyMove(cards('Ts 6d'), up('Th'))).toBe('H');
    expect(basicStrategyMove(cards('Ts 2d'), up('4h'))).toBe('S');
    expect(basicStrategyMove(cards('6s 5d'), up('6h'))).toBe('D');
    expect(basicStrategyMove(cards('8s 8d'), up('Ah'))).toBe('P');
    expect(basicStrategyMove(cards('As 7d'), up('9h'))).toBe('H');
    expect(basicStrategyMove(cards('As 7d'), up('4h'))).toBe('Ds');
    expect(bj('Ts 6d', 'Th', 'BLUFFER')).toBe('BJ_HIT');
    expect(bj('8s 8d', '6h', 'BLUFFER')).toBe('BJ_SPLIT');
  });

  it('AGGRESSIVE hits borderline 12-16 and doubles wider', () => {
    expect(bj('Ts 3d', '3h', 'AGGRESSIVE', fixed(0.1))).toBe('BJ_HIT'); // basic says stand
    expect(bj('5s 3d', '6h', 'AGGRESSIVE')).toBe('BJ_DOUBLE'); // hard 8 vs 6
    expect(bj('As 4d', '3h', 'AGGRESSIVE')).toBe('BJ_DOUBLE'); // soft 15 vs 3
  });

  it('CONSERVATIVE stands early and doubles only 10/11', () => {
    expect(bj('Ts 6d', 'Th', 'CONSERVATIVE')).toBe('BJ_STAND');
    expect(bj('Ts 2d', '3h', 'CONSERVATIVE')).toBe('BJ_STAND');
    expect(bj('5s 4d', '4h', 'CONSERVATIVE')).toBe('BJ_HIT'); // basic doubles 9 vs 4
    expect(bj('6s 5d', '6h', 'CONSERVATIVE')).toBe('BJ_DOUBLE');
    expect(bj('6s 6d', '4h', 'CONSERVATIVE')).toBe('BJ_STAND'); // refuses to split 6s
  });

  it('falls back when doubling / splitting is not offered', () => {
    expect(bj('6s 5d', '6h', 'CONSERVATIVE', fixed(0.9), ['BJ_HIT', 'BJ_STAND'])).toBe('BJ_HIT');
    expect(bj('8s 8d', '6h', 'BLUFFER', fixed(0.9), ['BJ_HIT', 'BJ_STAND'])).toBe('BJ_STAND');
  });

  it('insurance: CONSERVATIVE rarely insures, AGGRESSIVE insures strong hands', () => {
    const ins = (profile: 'AGGRESSIVE' | 'CONSERVATIVE', hand: string, r: number) =>
      decideBlackjack(
        { validActions: ['BJ_INSURANCE', 'BJ_DECLINE_INSURANCE'], hand: cards(hand), dealerUp: up('Ah'), chips: 1_000, bet: 50, insurancePhase: true },
        profile,
        fixed(r)
      ).action;
    expect(ins('CONSERVATIVE', 'Ts Kd', 0.2)).toBe('BJ_DECLINE_INSURANCE');
    expect(ins('AGGRESSIVE', 'Ts Kd', 0.5)).toBe('BJ_INSURANCE');
    expect(ins('AGGRESSIVE', '7s 5d', 0.5)).toBe('BJ_DECLINE_INSURANCE');
  });

  it('bet sizing: CONSERVATIVE 1-2x, AGGRESSIVE 3-6x, BLUFFER widest spread', () => {
    const sample = (profile: 'AGGRESSIVE' | 'CONSERVATIVE' | 'BLUFFER') => {
      const rng = seededRng(11);
      return Array.from({ length: 200 }, () => decideBlackjackBet({ chips: 1_000_000, minBet: 20, maxBet: 2_000 }, profile, rng));
    };
    const cons = sample('CONSERVATIVE');
    const agg = sample('AGGRESSIVE');
    const bluff = sample('BLUFFER');
    expect(Math.min(...cons)).toBeGreaterThanOrEqual(20);
    expect(Math.max(...cons)).toBeLessThanOrEqual(40);
    expect(Math.min(...agg)).toBeGreaterThanOrEqual(60);
    expect(Math.max(...agg)).toBeLessThanOrEqual(120);
    expect(Math.max(...bluff) - Math.min(...bluff)).toBeGreaterThan(Math.max(...agg) - Math.min(...agg));
    expect(decideBlackjackBet({ chips: 10, minBet: 20, maxBet: 2_000 }, 'AGGRESSIVE', fixed(0.5))).toBe(0);
    // Never more than a quarter of the stack.
    expect(decideBlackjackBet({ chips: 200, minBet: 20, maxBet: 2_000 }, 'AGGRESSIVE', fixed(0.99))).toBeLessThanOrEqual(50);
  });
});
