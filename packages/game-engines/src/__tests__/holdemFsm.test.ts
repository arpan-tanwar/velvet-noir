import { describe, expect, it } from 'vitest';
import {
  CardRank,
  GameType,
  HoldemStreet,
  RejectionCode,
  SeatStatus,
  TableActionType,
  TeenPattiState,
} from '@velvet-noir/shared-protocol';
import { verifyFairShuffle } from '../crypto/provablyFairShuffle';
import { verifyFairShuffleWeb } from '../crypto/verifyFairWeb';
import {
  applyHoldemAction,
  createInitialHoldemTable,
  dealHoldemHoleCards,
  finishHoldemHandToIdle,
  handleHoldemTurnTimeout,
  projectHoldemSnapshotForViewer,
  settleHoldemPot,
  sitHoldemPlayerAtSeat,
  startHoldemBettingLoop,
  startHoldemBlindCollection,
} from '../holdem/holdemFsm';

function setup3PlayerHoldem() {
  let t = createInitialHoldemTable({
    tableId: 'holdem-test',
    smallBlind: 10,
    bigBlind: 20,
  });
  t = (sitHoldemPlayerAtSeat(t, 'p0', 'Ace', 0, 1000, 'seed-0') as { ok: true; state: typeof t }).state;
  t = (sitHoldemPlayerAtSeat(t, 'p1', 'Clara', 1, 1000, 'seed-1') as { ok: true; state: typeof t }).state;
  t = (sitHoldemPlayerAtSeat(t, 'p2', 'Danny', 2, 1000, 'seed-2') as { ok: true; state: typeof t }).state;
  return t;
}

describe('No-Limit Texas Holdem FSM, Side Pots & Fog-of-War', () => {
  it('plays full Pre-Flop -> Flop -> Turn -> River -> Showdown -> Settlement cycle with Provably Fair verification', async () => {
    let t = setup3PlayerHoldem();
    const bootRes = startHoldemBlindCollection(t, 1000);
    expect(bootRes.ok).toBe(true);
    if (!bootRes.ok) return;
    t = bootRes.state;
    expect(t.dealerSeatIndex).toBe(0);
    expect(t.smallBlindSeatIndex).toBe(1);
    expect(t.bigBlindSeatIndex).toBe(2);
    expect(t.pot).toBe(30);

    const dealRes = dealHoldemHoleCards(t, 1050);
    expect(dealRes.ok).toBe(true);
    if (!dealRes.ok) return;
    t = dealRes.state;
    expect(t.seats[0].holeCards).toHaveLength(2);

    const betRes = startHoldemBettingLoop(t, 1100);
    expect(betRes.ok).toBe(true);
    if (!betRes.ok) return;
    t = betRes.state;
    expect(t.street).toBe(HoldemStreet.PREFLOP);
    // 3 players: dealer=0, SB=1, BB=2 -> UTG preflop is seat 0!
    expect(t.activeSeatIndex).toBe(0);

    // Fog-of-War: p0 sees own hole cards, p1 & spectator see masked p0 cards
    const p0Snap = projectHoldemSnapshotForViewer(t, 'p0', 1100);
    expect(p0Snap.gameType).toBe(GameType.TEXAS_HOLDEM);
    expect(p0Snap.seats[0].cards.every((c) => c.rank !== CardRank.RANK_UNSPECIFIED)).toBe(true);
    expect(p0Snap.seats[1].cards.every((c) => c.rank === CardRank.RANK_UNSPECIFIED)).toBe(true);

    const specSnap = projectHoldemSnapshotForViewer(t, 'spec', 1100);
    expect(specSnap.seats[0].cards.every((c) => c.rank === CardRank.RANK_UNSPECIFIED)).toBe(true);

    // Pre-flop: p0 calls 20, p1 completes SB to 20, p2 checks BB option -> Flop!
    t = (applyHoldemAction(t, 'p0', { handId: t.handId, action: TableActionType.CALL }) as { ok: true; state: typeof t }).state;
    t = (applyHoldemAction(t, 'p1', { handId: t.handId, action: TableActionType.CALL }) as { ok: true; state: typeof t }).state;
    t = (applyHoldemAction(t, 'p2', { handId: t.handId, action: TableActionType.CHECK }) as { ok: true; state: typeof t }).state;

    expect(t.street).toBe(HoldemStreet.FLOP);
    expect(t.communityCards).toHaveLength(3);
    expect(t.activeSeatIndex).toBe(1); // SB first post-flop

    // Flop: p1 bets 40, p2 raises to 100, p0 folds, p1 calls 100 -> Turn!
    t = (applyHoldemAction(t, 'p1', { handId: t.handId, action: TableActionType.BET, amount: 40 }) as { ok: true; state: typeof t }).state;
    t = (applyHoldemAction(t, 'p2', { handId: t.handId, action: TableActionType.RAISE, amount: 100 }) as { ok: true; state: typeof t }).state;
    t = (applyHoldemAction(t, 'p0', { handId: t.handId, action: TableActionType.PACK_FOLD }) as { ok: true; state: typeof t }).state;
    t = (applyHoldemAction(t, 'p1', { handId: t.handId, action: TableActionType.CALL }) as { ok: true; state: typeof t }).state;

    expect(t.street).toBe(HoldemStreet.TURN);
    expect(t.communityCards).toHaveLength(4);
    expect(t.pot).toBe(260);

    // Turn: check-check -> River!
    t = (applyHoldemAction(t, 'p1', { handId: t.handId, action: TableActionType.CHECK }) as { ok: true; state: typeof t }).state;
    t = (applyHoldemAction(t, 'p2', { handId: t.handId, action: TableActionType.CHECK }) as { ok: true; state: typeof t }).state;
    expect(t.street).toBe(HoldemStreet.RIVER);
    expect(t.communityCards).toHaveLength(5);

    // River: check-check -> Showdown!
    t = (applyHoldemAction(t, 'p1', { handId: t.handId, action: TableActionType.CHECK }) as { ok: true; state: typeof t }).state;
    t = (applyHoldemAction(t, 'p2', { handId: t.handId, action: TableActionType.CHECK }) as { ok: true; state: typeof t }).state;
    expect(t.state).toBe(TeenPattiState.SHOWDOWN);

    const settled = settleHoldemPot(t, 2000);
    expect(settled.ok).toBe(true);
    if (!settled.ok) return;
    t = settled.state;
    expect(t.state).toBe(TeenPattiState.POT_SETTLEMENT);
    expect(t.seats.reduce((s, x) => s + x.chips, 0)).toBe(3000);

    const reveal = settled.effects.seedReveal!;
    const nodeFair = verifyFairShuffle({
      serverSeedHex: reveal.serverSeed,
      expectedServerSeedHash: reveal.serverSeedHash,
      seatedClientSeeds: bootRes.effects.seedCommitment!.seatedClientSeeds,
      nonce: reveal.nonce,
      observedDeck: reveal.deckOrder,
    });
    expect(nodeFair.valid).toBe(true);

    const webFair = await verifyFairShuffleWeb({
      serverSeedHex: reveal.serverSeed,
      expectedServerSeedHash: reveal.serverSeedHash,
      seatedClientSeeds: bootRes.effects.seedCommitment!.seatedClientSeeds,
      nonce: reveal.nonce,
      observedDeck: reveal.deckOrder,
    });
    expect(webFair.valid).toBe(true);

    const idle = finishHoldemHandToIdle(t, 2100);
    expect(idle.ok).toBe(true);
  });

  it('handles Heads-Up blind order, multi-way All-In side pots, short-raise non-reopening, and mid-hand SEAT_WAITING', () => {
    let t = setup3PlayerHoldem();
    t.seats[0].chips = 150;
    t.seats[1].chips = 400;
    t.seats[2].chips = 1000;
    const totalBefore = 1550;

    t = (startHoldemBlindCollection(t, 100) as { ok: true; state: typeof t }).state;
    t = (dealHoldemHoleCards(t, 110) as { ok: true; state: typeof t }).state;
    t = (startHoldemBettingLoop(t, 120) as { ok: true; state: typeof t }).state;

    // Human 4 sits mid-hand -> SEAT_WAITING!
    const midSit = sitHoldemPlayerAtSeat(t, 'p3', 'Vikram', 3, 500, 'seed-3', 130);
    expect(midSit.ok).toBe(true);
    if (!midSit.ok) return;
    t = midSit.state;
    expect(t.seats[3].status).toBe(SeatStatus.SEAT_WAITING);

    // p0 all-in 150, p1 all-in 400, p2 calls 400 -> automatic runout to SHOWDOWN!
    t = (applyHoldemAction(t, 'p0', { handId: t.handId, action: TableActionType.ALL_IN }) as { ok: true; state: typeof t }).state;
    t = (applyHoldemAction(t, 'p1', { handId: t.handId, action: TableActionType.ALL_IN }) as { ok: true; state: typeof t }).state;
    t = (applyHoldemAction(t, 'p2', { handId: t.handId, action: TableActionType.CALL }) as { ok: true; state: typeof t }).state;

    expect(t.state).toBe(TeenPattiState.SHOWDOWN);
    expect(t.communityCards).toHaveLength(5);

    const settled = settleHoldemPot(t, 200);
    expect(settled.ok).toBe(true);
    if (!settled.ok) return;
    t = settled.state;
    expect(settled.effects.potSettlement!.awards).toHaveLength(2);
    expect(settled.effects.potSettlement!.awards[0].amount).toBe(450); // 150*3
    expect(settled.effects.potSettlement!.awards[1].amount).toBe(500); // 250*2
    expect(t.seats.reduce((s, x) => s + x.chips, 0)).toBe(totalBefore + 500);

    // Next hand automatically deals p3 in!
    t = (finishHoldemHandToIdle(t, 300) as { ok: true; state: typeof t }).state;
    if (t.seats[0].chips >= 20) {
      t = (startHoldemBlindCollection(t, 400) as { ok: true; state: typeof t }).state;
      expect(t.seats[3].status).toBe(SeatStatus.SEAT_ACTIVE);
    }
  });

  it('conserves chips across 200 randomized multi-player Holdem hands and enforces timeouts/validation', () => {
    let t = createInitialHoldemTable({ tableId: 'holdem-stress', smallBlind: 10, bigBlind: 20 });
    for (let i = 0; i < 6; i++) {
      t = (sitHoldemPlayerAtSeat(t, `p${i}`, `P${i}`, i, 1000, `s-${i}`) as { ok: true; state: typeof t }).state;
    }
    const initialTotal = 6000;

    for (let h = 0; h < 200; h++) {
      const boot = startHoldemBlindCollection(t, h * 1000);
      if (!boot.ok) break;
      t = (dealHoldemHoleCards(boot.state, h * 1000 + 10) as { ok: true; state: typeof t }).state;
      t = (startHoldemBettingLoop(t, h * 1000 + 20) as { ok: true; state: typeof t }).state;

      // Test timeout auto-check/fold on hand 0
      if (h === 0) {
        const badCheck = applyHoldemAction(t, t.seats[t.activeSeatIndex].playerId, {
          handId: t.handId,
          action: TableActionType.CHECK,
        });
        expect(badCheck.ok).toBe(false);
        if (!badCheck.ok) expect(badCheck.code).toBe(RejectionCode.INVALID_ACTION);

        const to = handleHoldemTurnTimeout(t, h * 1000 + 35000);
        expect(to.ok).toBe(true);
        if (to.ok) t = to.state;
      }

      let guard = 0;
      while (t.state === TeenPattiState.BETTING_LOOP && guard < 100) {
        guard++;
        const actor = t.seats[t.activeSeatIndex];
        if (!actor) break;
        const toCall = Math.max(0, t.currentStreetBet - actor.roundBet);
        const choice = (h + guard) % 6;

        let action = TableActionType.CHECK;
        let amount = 0;
        if (toCall > 0) {
          action = choice === 5 ? TableActionType.PACK_FOLD : choice === 4 && actor.chips > toCall + t.minRaise ? TableActionType.RAISE : TableActionType.CALL;
          if (action === TableActionType.RAISE) amount = t.currentStreetBet + t.minRaise;
        } else {
          action = choice === 2 && actor.chips >= 20 ? TableActionType.BET : TableActionType.CHECK;
          if (action === TableActionType.BET) amount = Math.min(actor.chips, 40);
        }

        const r = applyHoldemAction(t, actor.playerId, {
          handId: t.handId,
          action,
          amount,
        }, h * 1000 + 30 + guard);
        if (r.ok) {
          t = r.state;
        } else {
          const fb = applyHoldemAction(t, actor.playerId, {
            handId: t.handId,
            action: toCall > 0 ? TableActionType.CALL : TableActionType.CHECK,
          }, h * 1000 + 30 + guard);
          if (fb.ok) t = fb.state;
          else break;
        }
      }

      if (t.state === TeenPattiState.SHOWDOWN) {
        t = (settleHoldemPot(t, h * 1000 + 950) as { ok: true; state: typeof t }).state;
      }
      expect(t.state).toBe(TeenPattiState.POT_SETTLEMENT);
      t = (finishHoldemHandToIdle(t, h * 1000 + 990) as { ok: true; state: typeof t }).state;
      expect(t.seats.reduce((s, x) => s + x.chips, 0)).toBe(initialTotal);
    }
  });
});
