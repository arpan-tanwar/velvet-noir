import { describe, expect, it } from 'vitest';
import {
  CardRank,
  RejectionCode,
  SeatStatus,
  TableActionType,
  TeenPattiState,
} from '@velvet-noir/shared-protocol';
import { verifyFairShuffle } from '../crypto/provablyFairShuffle';
import {
  applyTableAction,
  createInitialTeenPattiTable,
  dealThreeCards,
  enterShowdown,
  finishHandToIdle,
  handleTurnTimeout,
  leavePlayerSeat,
  projectTableSnapshotForViewer,
  settlePot,
  sitPlayerAtSeat,
  startBettingLoop,
  startBootCollection,
  filterSideshowEventForViewer,
} from '../teen-patti/teenPattiFsm';

function setup3PlayerTable() {
  let state = createInitialTeenPattiTable({
    tableId: 'tp-test',
    bootAmount: 20,
    maxBlindTurns: 2,
    turnTimeoutMs: 10_000,
    sideshowTimeoutMs: 5_000,
  });

  state = (sitPlayerAtSeat(state, 'p0', 'Ace', 0, 1000, 'seed-0') as { ok: true; state: typeof state }).state;
  state = (sitPlayerAtSeat(state, 'p1', 'Clara', 1, 1000, 'seed-1') as { ok: true; state: typeof state }).state;
  state = (sitPlayerAtSeat(state, 'p2', 'Danny', 2, 1000, 'seed-2') as { ok: true; state: typeof state }).state;
  return state;
}

describe('Classic Teen Patti Isolated FSM & Fog-of-War', () => {
  it('walks through all 7 FSM states: IDLE -> BOOT_COLLECTION -> DEAL_3_CARDS -> BETTING_LOOP -> SIDESHOW_PENDING -> SHOWDOWN -> POT_SETTLEMENT -> IDLE', () => {
    let t = setup3PlayerTable();
    expect(t.state).toBe(TeenPattiState.IDLE);

    // 1. IDLE -> BOOT_COLLECTION
    const bootRes = startBootCollection(t, 1000);
    expect(bootRes.ok).toBe(true);
    if (!bootRes.ok) return;
    t = bootRes.state;
    expect(t.state).toBe(TeenPattiState.BOOT_COLLECTION);
    expect(t.pot).toBe(60);
    expect(t.dealerSeatIndex).toBe(0);
    expect(bootRes.effects.seedCommitment?.serverSeedHash).toBe(t.serverSeedHash);
    expect(t.serverSeedHash).toMatch(/^[0-9a-f]{64}$/);

    // 2. BOOT_COLLECTION -> DEAL_3_CARDS
    const dealRes = dealThreeCards(t, 1050);
    expect(dealRes.ok).toBe(true);
    if (!dealRes.ok) return;
    t = dealRes.state;
    expect(t.state).toBe(TeenPattiState.DEAL_3_CARDS);
    expect(t.seats[0].holeCards).toHaveLength(3);
    expect(t.seats[1].holeCards).toHaveLength(3);
    expect(t.seats[2].holeCards).toHaveLength(3);

    // Fog-of-War check BEFORE peek: even owning player gets MASKED cards while Blind!
    const blindSnapP1 = projectTableSnapshotForViewer(t, 'p1', 1050);
    expect(blindSnapP1.seats[1].cards.every((c) => c.rank === CardRank.RANK_UNSPECIFIED)).toBe(true);
    expect(blindSnapP1.seats[0].cards.every((c) => c.rank === CardRank.RANK_UNSPECIFIED)).toBe(true);

    // 3. DEAL_3_CARDS -> BETTING_LOOP (first actor clockwise left of dealer 0 is seat 1)
    const betRes = startBettingLoop(t, 1100);
    expect(betRes.ok).toBe(true);
    if (!betRes.ok) return;
    t = betRes.state;
    expect(t.state).toBe(TeenPattiState.BETTING_LOOP);
    expect(t.activeSeatIndex).toBe(1);
    expect(t.turnExpiresAtMs).toBe(11_100);

    // Out-of-turn action rejected
    const outOfTurn = applyTableAction(t, 'p2', {
      handId: t.handId,
      action: TableActionType.CALL_BLIND,
    });
    expect(outOfTurn.ok).toBe(false);
    if (!outOfTurn.ok) expect(outOfTurn.code).toBe(RejectionCode.NOT_YOUR_TURN);

    // Mid-hand SET_CLIENT_SEED rejected (prevents seed grinding!)
    const seedGrind = applyTableAction(t, 'p1', {
      handId: t.handId,
      action: TableActionType.SET_CLIENT_SEED,
      clientSeed: 'evil',
    });
    expect(seedGrind.ok).toBe(false);
    if (!seedGrind.ok) expect(seedGrind.code).toBe(RejectionCode.INVALID_STATE);

    // Seat 1 peeks at cards -> sees ONLY own cards; spectator & opponents still see MASKED
    const peek1 = applyTableAction(t, 'p1', {
      handId: t.handId,
      action: TableActionType.PEEK_CARDS,
    }, 1200);
    expect(peek1.ok).toBe(true);
    if (!peek1.ok) return;
    t = peek1.state;
    expect(t.seats[1].isSeen).toBe(true);

    const seenSnapP1 = projectTableSnapshotForViewer(t, 'p1', 1200);
    expect(seenSnapP1.seats[1].cards.every((c) => c.rank !== CardRank.RANK_UNSPECIFIED)).toBe(true);
    expect(seenSnapP1.seats[0].cards.every((c) => c.rank === CardRank.RANK_UNSPECIFIED)).toBe(true);

    const spectatorSnap = projectTableSnapshotForViewer(t, 'spectator-99', 1200);
    expect(spectatorSnap.seats[1].cards.every((c) => c.rank === CardRank.RANK_UNSPECIFIED)).toBe(true);

    // Seat 1 is Seen, so CALL_BLIND is rejected; CHAAL deducts 2 * 20 = 40
    const badBlind = applyTableAction(t, 'p1', {
      handId: t.handId,
      action: TableActionType.CALL_BLIND,
    });
    expect(badBlind.ok).toBe(false);

    const chaal1 = applyTableAction(t, 'p1', {
      handId: t.handId,
      action: TableActionType.CHAAL,
    }, 1300);
    expect(chaal1.ok).toBe(true);
    if (!chaal1.ok) return;
    t = chaal1.state;
    expect(t.pot).toBe(100);
    expect(t.activeSeatIndex).toBe(2);

    // Seat 2 peeks and requests SIDESHOW against previous Seen player (Seat 1)
    t = (applyTableAction(t, 'p2', { handId: t.handId, action: TableActionType.PEEK_CARDS }, 1400) as { ok: true; state: typeof t }).state;
    const ssReq = applyTableAction(t, 'p2', {
      handId: t.handId,
      action: TableActionType.REQUEST_SIDESHOW,
    }, 1500);
    expect(ssReq.ok).toBe(true);
    if (!ssReq.ok) return;
    t = ssReq.state;
    // 4. SIDESHOW_PENDING
    expect(t.state).toBe(TeenPattiState.SIDESHOW_PENDING);
    expect(t.sideshow?.requesterSeatIndex).toBe(2);
    expect(t.sideshow?.targetSeatIndex).toBe(1);
    expect(t.pot).toBe(140);

    // Seat 1 accepts sideshow -> private comparison only visible to p1 and p2
    const ssResp = applyTableAction(t, 'p1', {
      handId: t.handId,
      action: TableActionType.RESPOND_SIDESHOW,
      acceptSideshow: true,
    }, 1600);
    expect(ssResp.ok).toBe(true);
    if (!ssResp.ok) return;
    t = ssResp.state;
    expect(t.state).toBe(TeenPattiState.BETTING_LOOP);
    expect(ssResp.effects.sideshowResolved).toBeDefined();

    const p0Filtered = filterSideshowEventForViewer(
      ssResp.effects.sideshowResolved!.event,
      ssResp.effects.sideshowResolved!.participantPlayerIds,
      'p0'
    );
    expect(p0Filtered.requesterCards).toHaveLength(0);
    expect(p0Filtered.targetCards).toHaveLength(0);

    const p1Filtered = filterSideshowEventForViewer(
      ssResp.effects.sideshowResolved!.event,
      ssResp.effects.sideshowResolved!.participantPlayerIds,
      'p1'
    );
    expect(p1Filtered.requesterCards).toHaveLength(3);
    expect(p1Filtered.targetCards).toHaveLength(3);

    // Now 2 players remain (seat 0 and sideshow winner). Turn is at seat 0 (Blind).
    expect(t.activeSeatIndex).toBe(0);
    const showRes = applyTableAction(t, 'p0', {
      handId: t.handId,
      action: TableActionType.SHOW,
    }, 1700);
    expect(showRes.ok).toBe(true);
    if (!showRes.ok) return;
    t = showRes.state;
    // 5. SHOWDOWN (if 2 players remained; wait: showRes directly transitioned to SHOWDOWN)
    expect(t.state).toBe(TeenPattiState.SHOWDOWN);

    // Spectator now sees remaining showdown players' hole cards, NOT folded sideshow loser's cards
    const showdownSnap = projectTableSnapshotForViewer(t, 'spectator-99', 1700);
    expect(showdownSnap.seats[0].cards).toHaveLength(3);
    expect(showdownSnap.seats[0].cards[0].rank).not.toBe(CardRank.RANK_UNSPECIFIED);

    // 6. SHOWDOWN -> POT_SETTLEMENT
    const settleRes = settlePot(t, 1800);
    expect(settleRes.ok).toBe(true);
    if (!settleRes.ok) return;
    t = settleRes.state;
    expect(t.state).toBe(TeenPattiState.POT_SETTLEMENT);
    expect(settleRes.effects.seedReveal).toBeDefined();
    expect(settleRes.effects.potSettlement).toBeDefined();

    // Conservation of chips across the entire 3-player hand: sum == 3000
    const totalChipsAfter = t.seats.reduce((sum, s) => sum + s.chips, 0);
    expect(totalChipsAfter).toBe(3000);

    // Verify Provably Fair shuffle using the revealed seed!
    const reveal = settleRes.effects.seedReveal!;
    const verification = verifyFairShuffle({
      serverSeedHex: reveal.serverSeed,
      expectedServerSeedHash: reveal.serverSeedHash,
      seatedClientSeeds: bootRes.effects.seedCommitment!.seatedClientSeeds,
      nonce: reveal.nonce,
      observedDeck: reveal.deckOrder,
    });
    expect(verification.valid).toBe(true);

    // 7. POT_SETTLEMENT -> IDLE
    const idleRes = finishHandToIdle(t, 1900);
    expect(idleRes.ok).toBe(true);
    if (!idleRes.ok) return;
    expect(idleRes.state.state).toBe(TeenPattiState.IDLE);

    // Invalid direct SHOWDOWN from IDLE must fail cleanly
    const badShowdown = enterShowdown(idleRes.state, 1950);
    expect(badShowdown.ok).toBe(false);
    if (!badShowdown.ok) expect(badShowdown.code).toBe(RejectionCode.INVALID_STATE);
  });

  it('enforces max blind turn limits, turn timeout auto-fold, and multi-way side-pot splitting', () => {
    let t = setup3PlayerTable();
    // Give seat 0 a short stack (50 chips total: 20 boot + 30 remaining)
    t.seats[0].chips = 50;
    const totalBefore = t.seats.reduce((s, x) => s + x.chips, 0); // 2050

    t = (startBootCollection(t, 100) as { ok: true; state: typeof t }).state;
    t = (dealThreeCards(t, 110) as { ok: true; state: typeof t }).state;
    t = (startBettingLoop(t, 120) as { ok: true; state: typeof t }).state;

    // Seat 1 plays blind turn 1 (20), Seat 2 plays blind turn 1 (20)
    t = (applyTableAction(t, 'p1', { handId: t.handId, action: TableActionType.CALL_BLIND }, 130) as { ok: true; state: typeof t }).state;
    t = (applyTableAction(t, 'p2', { handId: t.handId, action: TableActionType.CALL_BLIND }, 140) as { ok: true; state: typeof t }).state;

    // Seat 0 raises blind to 40, but only has 30 left -> goes ALL_IN at totalBet 50? Wait: raise blind requires chips >= 40, so CALL_BLIND all-in for 20 (or 30 if stake 40)
    t = (applyTableAction(t, 'p0', { handId: t.handId, action: TableActionType.CALL_BLIND }, 150) as { ok: true; state: typeof t }).state;
    // Seat 1 raises blind to 40 (turn 2 of 2)
    t = (applyTableAction(t, 'p1', { handId: t.handId, action: TableActionType.RAISE_BLIND }, 160) as { ok: true; state: typeof t }).state;
    // Seat 2 calls blind 40 (turn 2 of 2)
    t = (applyTableAction(t, 'p2', { handId: t.handId, action: TableActionType.CALL_BLIND }, 170) as { ok: true; state: typeof t }).state;
    // Seat 0 calls blind with remaining 10 -> ALL_IN (totalBet=50)!
    t = (applyTableAction(t, 'p0', { handId: t.handId, action: TableActionType.CALL_BLIND }, 180) as { ok: true; state: typeof t }).state;
    expect(t.seats[0].status).toBe(SeatStatus.SEAT_ALL_IN);

    // Seat 1 has used 2 blind turns (maxBlindTurns = 2) -> CALL_BLIND rejected with BLIND_LIMIT_REACHED
    const blockedBlind = applyTableAction(t, 'p1', {
      handId: t.handId,
      action: TableActionType.CALL_BLIND,
    }, 190);
    expect(blockedBlind.ok).toBe(false);
    if (!blockedBlind.ok) expect(blockedBlind.code).toBe(RejectionCode.BLIND_LIMIT_REACHED);

    // Timeout on Seat 1 -> auto-folds Seat 1!
    const timedOut = handleTurnTimeout(t, 10_500);
    expect(timedOut.ok).toBe(true);
    if (!timedOut.ok) return;
    t = timedOut.state;
    expect(t.seats[1].status).toBe(SeatStatus.SEAT_FOLDED);
    // Now Seat 2 (ACTIVE, totalBet 80) and Seat 0 (ALL_IN, totalBet 50): sole active has >= all-in -> auto SHOWDOWN!
    expect(t.state).toBe(TeenPattiState.SHOWDOWN);

    const settled = settlePot(t, 10_600);
    expect(settled.ok).toBe(true);
    if (!settled.ok) return;
    t = settled.state;
    expect(t.seats.reduce((s, x) => s + x.chips, 0)).toBe(totalBefore);
    // Side pot structure: Pot 0 (150 = 50*3 eligible [0,2]), Pot 1 (60 = 30*2 eligible [2])
    expect(settled.effects.potSettlement!.awards).toHaveLength(2);
    expect(settled.effects.potSettlement!.awards[0].amount).toBe(150);
    expect(settled.effects.potSettlement!.awards[1].amount).toBe(60);
    expect(settled.effects.potSettlement!.awards[1].winnerSeatIndices).toEqual([2]);
  });

  it('vacates pending-leave player cleanly on finishHandToIdle without losing chips', () => {
    let t = setup3PlayerTable();
    t = (startBootCollection(t, 100) as { ok: true; state: typeof t }).state;
    t = (dealThreeCards(t, 110) as { ok: true; state: typeof t }).state;
    t = (startBettingLoop(t, 120) as { ok: true; state: typeof t }).state;

    // Seat 1 leaves mid-hand -> auto-folds and stays pendingLeave until settlement
    const leave1 = leavePlayerSeat(t, 'p1', 130);
    expect(leave1.ok).toBe(true);
    if (!leave1.ok) return;
    t = leave1.state;
    expect(t.seats[1].pendingLeave).toBe(true);
    expect(t.seats[1].status).toBe(SeatStatus.SEAT_FOLDED);

    // Seat 2 folds -> Seat 0 wins by fold -> POT_SETTLEMENT
    const fold2 = applyTableAction(t, 'p2', { handId: t.handId, action: TableActionType.PACK_FOLD }, 140);
    expect(fold2.ok).toBe(true);
    if (!fold2.ok) return;
    t = fold2.state;
    expect(t.state).toBe(TeenPattiState.POT_SETTLEMENT);

    const idle = finishHandToIdle(t, 150);
    expect(idle.ok).toBe(true);
    if (!idle.ok) return;
    expect(idle.value.departedPlayers).toEqual([{ playerId: 'p1', chips: 980 }]);
    expect(idle.state.seats[1].status).toBe(SeatStatus.SEAT_EMPTY);
  });

  it('conserves total chips across 200 randomized multi-player Teen Patti hands', () => {
    let t = setup3PlayerTable();
    t = (sitPlayerAtSeat(t, 'p3', 'Vikram', 3, 1000, 'seed-3') as { ok: true; state: typeof t }).state;
    const initialTotal = t.seats.reduce((s, x) => s + x.chips, 0);

    for (let h = 0; h < 200; h++) {
      // Ensure everyone stays funded for stress testing by topping up only via tracked delta if needed, or checking constant sum
      const sumBefore = t.seats.reduce((s, x) => s + x.chips, 0);
      expect(sumBefore).toBe(initialTotal);

      const boot = startBootCollection(t, h * 1000);
      if (!boot.ok) break;
      t = (dealThreeCards(boot.state, h * 1000 + 10) as { ok: true; state: typeof t }).state;
      t = (startBettingLoop(t, h * 1000 + 20) as { ok: true; state: typeof t }).state;

      let steps = 0;
      while (
        t.state === TeenPattiState.BETTING_LOOP ||
        t.state === TeenPattiState.SIDESHOW_PENDING
      ) {
        steps++;
        if (steps > 80) {
          t = (enterShowdown(t, h * 1000 + 900) as { ok: true; state: typeof t }).state;
          break;
        }
        const actor = t.seats[t.activeSeatIndex];
        if (!actor) break;
        const choice = (h + steps) % 5;

        if (t.state === TeenPattiState.SIDESHOW_PENDING) {
          t = (applyTableAction(t, actor.playerId, {
            handId: t.handId,
            action: TableActionType.RESPOND_SIDESHOW,
            acceptSideshow: (h + steps) % 2 === 0,
          }, h * 1000 + 30 + steps) as { ok: true; state: typeof t }).state;
          continue;
        }

        if (!actor.isSeen && choice === 0) {
          const p = applyTableAction(t, actor.playerId, {
            handId: t.handId,
            action: TableActionType.PEEK_CARDS,
          }, h * 1000 + 30 + steps);
          if (p.ok) t = p.state;
        }

        const currentActor = t.seats[t.activeSeatIndex];
        const act =
          choice === 4
            ? TableActionType.PACK_FOLD
            : currentActor.isSeen
            ? choice === 2
              ? TableActionType.RAISE_CHAAL
              : TableActionType.CHAAL
            : currentActor.blindTurnsUsed < t.config.maxBlindTurns
            ? choice === 2
              ? TableActionType.RAISE_BLIND
              : TableActionType.CALL_BLIND
            : TableActionType.PACK_FOLD;

        const r = applyTableAction(t, currentActor.playerId, {
          handId: t.handId,
          action: act,
        }, h * 1000 + 30 + steps);
        if (r.ok) {
          t = r.state;
        } else {
          const fallback = applyTableAction(t, currentActor.playerId, {
            handId: t.handId,
            action: TableActionType.PACK_FOLD,
          }, h * 1000 + 30 + steps);
          expect(fallback.ok).toBe(true);
          if (fallback.ok) t = fallback.state;
        }
      }

      if (t.state === TeenPattiState.SHOWDOWN) {
        t = (settlePot(t, h * 1000 + 950) as { ok: true; state: typeof t }).state;
      }
      expect(t.state).toBe(TeenPattiState.POT_SETTLEMENT);
      t = (finishHandToIdle(t, h * 1000 + 990) as { ok: true; state: typeof t }).state;
      expect(t.seats.reduce((s, x) => s + x.chips, 0)).toBe(initialTotal);
    }
  });
});
