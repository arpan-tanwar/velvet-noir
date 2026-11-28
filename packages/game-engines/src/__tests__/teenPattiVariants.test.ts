import { describe, expect, it } from 'vitest';
import {
  CardRank,
  CardSuit,
  ProtoCard,
  TableActionType,
  TeenPattiState,
  TeenPattiVariant,
} from '@velvet-noir/shared-protocol';
import {
  applyTableAction,
  compareTeenPattiHands,
  createInitialTeenPattiTable,
  dealThreeCards,
  evaluateTeenPattiVariantHand,
  finishHandToIdle,
  settlePot,
  sitPlayerAtSeat,
  startBettingLoop,
  startBootCollection,
} from '../index';

const c = (rank: CardRank, suit: CardSuit = CardSuit.SPADES): ProtoCard => ({
  rank,
  suit,
  faceUp: true,
});

describe('Teen Patti Variants (Classic, Muflis, AK47, 999, Hukam)', () => {
  it('evaluates MUFLIS (Lowball) by strictly inverting Classic Teen Patti rankings', () => {
    const lowHighCard = [c(CardRank.RANK_5, CardSuit.SPADES), c(CardRank.RANK_3, CardSuit.HEARTS), c(CardRank.RANK_2, CardSuit.CLUBS)];
    const highCardAce = [c(CardRank.RANK_A, CardSuit.SPADES), c(CardRank.RANK_K, CardSuit.HEARTS), c(CardRank.RANK_J, CardSuit.CLUBS)];
    const trailAces = [c(CardRank.RANK_A, CardSuit.SPADES), c(CardRank.RANK_A, CardSuit.HEARTS), c(CardRank.RANK_A, CardSuit.CLUBS)];

    expect(
      compareTeenPattiHands(lowHighCard, highCardAce, { variant: TeenPattiVariant.MUFLIS })
    ).toBeGreaterThan(0);
    expect(
      compareTeenPattiHands(highCardAce, trailAces, { variant: TeenPattiVariant.MUFLIS })
    ).toBeGreaterThan(0);
  });

  it('evaluates AK47 with A, K, 4, 7 as wild jokers', () => {
    // Q + A(wild) + 4(wild) -> Trail of Queens
    const twoWilds = [c(CardRank.RANK_Q, CardSuit.SPADES), c(CardRank.RANK_A, CardSuit.HEARTS), c(CardRank.RANK_4, CardSuit.CLUBS)];
    // 10 + 9 + 7(wild) -> Pure Sequence J-10-9 of Spades if 10&9 are Spades!
    const oneWildFlush = [c(CardRank.RANK_10, CardSuit.SPADES), c(CardRank.RANK_9, CardSuit.SPADES), c(CardRank.RANK_7, CardSuit.HEARTS)];
    // 3 wilds -> Trail of Aces
    const threeWilds = [c(CardRank.RANK_A, CardSuit.SPADES), c(CardRank.RANK_K, CardSuit.HEARTS), c(CardRank.RANK_7, CardSuit.DIAMONDS)];

    const eTwo = evaluateTeenPattiVariantHand(twoWilds, { variant: TeenPattiVariant.AK47 });
    const eOne = evaluateTeenPattiVariantHand(oneWildFlush, { variant: TeenPattiVariant.AK47 });
    const eThree = evaluateTeenPattiVariantHand(threeWilds, { variant: TeenPattiVariant.AK47 });

    expect(eTwo.categoryLabel).toContain('Trail');
    expect(eOne.categoryLabel).toContain('Pure Sequence');
    expect(eThree.score).toBeGreaterThan(eTwo.score);
    expect(eTwo.score).toBeGreaterThan(eOne.score);
  });

  it('evaluates 999 closest to 999 with A=1 and 10/J/Q/K=0', () => {
    const nineNineNine = [c(CardRank.RANK_9, CardSuit.SPADES), c(CardRank.RANK_9, CardSuit.HEARTS), c(CardRank.RANK_9, CardSuit.CLUBS)];
    const nineEightAce = [c(CardRank.RANK_A, CardSuit.SPADES), c(CardRank.RANK_9, CardSuit.HEARTS), c(CardRank.RANK_8, CardSuit.CLUBS)];
    const nineKingTwo = [c(CardRank.RANK_K, CardSuit.SPADES), c(CardRank.RANK_2, CardSuit.HEARTS), c(CardRank.RANK_9, CardSuit.CLUBS)];

    const e999 = evaluateTeenPattiVariantHand(nineNineNine, { variant: TeenPattiVariant.NINE_NINE_NINE });
    const e981 = evaluateTeenPattiVariantHand(nineEightAce, { variant: TeenPattiVariant.NINE_NINE_NINE });
    const e920 = evaluateTeenPattiVariantHand(nineKingTwo, { variant: TeenPattiVariant.NINE_NINE_NINE });

    expect(e999.score).toBe(999);
    expect(e981.score).toBe(981);
    expect(e920.score).toBe(920);
  });

  it('evaluates HUKAM with designated wild rank and integrates in TeenPattiFSM', () => {
    const handWith6 = [c(CardRank.RANK_J, CardSuit.SPADES), c(CardRank.RANK_J, CardSuit.HEARTS), c(CardRank.RANK_6, CardSuit.CLUBS)];
    const res = evaluateTeenPattiVariantHand(handWith6, {
      variant: TeenPattiVariant.HUKAM,
      hukamRank: CardRank.RANK_6,
    });
    expect(res.categoryLabel).toContain('Hukam: Trail');

    // Full FSM hand under HUKAM
    let t = createInitialTeenPattiTable({ variant: TeenPattiVariant.HUKAM, bootAmount: 20 });
    const s1 = sitPlayerAtSeat(t, 'p1', 'Ace', 0, 1000, 's1');
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    t = s1.state;
    const s2 = sitPlayerAtSeat(t, 'p2', 'Clara', 1, 1000, 's2');
    expect(s2.ok).toBe(true);
    if (!s2.ok) return;
    t = s2.state;

    const boot = startBootCollection(t, 1000);
    expect(boot.ok).toBe(true);
    if (!boot.ok) return;
    const h = dealThreeCards(boot.state, 1000);
    expect(h.ok).toBe(true);
    if (!h.ok) return;
    expect(h.state.hukamWildCard).not.toBeNull();

    const b = startBettingLoop(h.state, 1001);
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    t = b.state;

    const actor = t.seats[t.activeSeatIndex].playerId;
    const other = t.seats.find((s) => s.playerId !== '' && s.playerId !== actor)!.playerId;

    const r1 = applyTableAction(t, actor, { handId: t.handId, action: TableActionType.CALL_BLIND }, 1002);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;

    const r2 = applyTableAction(r1.state, other, { handId: r1.state.handId, action: TableActionType.SHOW }, 1003);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.state).toBe(TeenPattiState.SHOWDOWN);
    const settled = settlePot(r2.state, 1004);
    expect(settled.ok).toBe(true);
    if (!settled.ok) return;
    expect(settled.state.state).toBe(TeenPattiState.POT_SETTLEMENT);
    const totalChips = settled.state.seats.reduce((sum, s) => sum + s.chips, 0);
    expect(totalChips).toBe(2000);
  });

  it('Monte Carlo: conserves total chips across 500 multi-variant Teen Patti hands', () => {
    const variants = [
      TeenPattiVariant.CLASSIC,
      TeenPattiVariant.MUFLIS,
      TeenPattiVariant.AK47,
      TeenPattiVariant.NINE_NINE_NINE,
      TeenPattiVariant.HUKAM,
    ];

    for (const variant of variants) {
      let t = createInitialTeenPattiTable({ variant, bootAmount: 10, minBuyIn: 100, maxBuyIn: 100000 });
      t = (sitPlayerAtSeat(t, 'p1', 'A', 0, 10000, 's1') as { ok: true; state: typeof t }).state;
      t = (sitPlayerAtSeat(t, 'p2', 'B', 1, 10000, 's2') as { ok: true; state: typeof t }).state;
      t = (sitPlayerAtSeat(t, 'p3', 'C', 2, 10000, 's3') as { ok: true; state: typeof t }).state;

      for (let i = 0; i < 100; i++) {
        const boot = startBootCollection(t, 2000 + i * 10);
        if (!boot.ok) break;
        const h = dealThreeCards(boot.state, 2000 + i * 10);
        if (!h.ok) break;
        const b = startBettingLoop(h.state, 2001 + i * 10);
        if (!b.ok) break;
        let cur = b.state;
        // Fold one player, then SHOW
        const first = cur.seats[cur.activeSeatIndex].playerId;
        const r1 = applyTableAction(cur, first, { handId: cur.handId, action: TableActionType.PACK_FOLD });
        if (!r1.ok) break;
        cur = r1.state;
        if (cur.state === TeenPattiState.BETTING_LOOP) {
          const second = cur.seats[cur.activeSeatIndex].playerId;
          const r2 = applyTableAction(cur, second, { handId: cur.handId, action: TableActionType.SHOW });
          if (!r2.ok) break;
          cur = r2.state;
        }
        if (cur.state === TeenPattiState.SHOWDOWN) {
          const settled = settlePot(cur, 2004 + i * 10);
          if (!settled.ok) break;
          cur = settled.state;
        }
        const sumChips = cur.seats.reduce((acc, s) => acc + s.chips, 0);
        expect(sumChips).toBe(30000);
        const reset = finishHandToIdle(cur, 2005 + i * 10);
        if (!reset.ok) break;
        t = reset.state;
      }
    }
  });
});
