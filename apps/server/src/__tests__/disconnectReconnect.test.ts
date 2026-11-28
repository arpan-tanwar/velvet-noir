import { beforeEach, describe, expect, it } from 'vitest';
import type { HoldemTableState, TeenPattiTableState } from '@velvet-noir/game-engines';
import { HoldemStreet, TeenPattiState } from '@velvet-noir/shared-protocol';
import type { BlackjackTableController } from '../state/tables/blackjackTable';
import type { PokerLikeTableController } from '../state/tables/pokerLikeTable';
import { fromCardView } from '../state/protocolMapping';
import { createHarness, type Harness } from './helpers';

type HoldemTable = PokerLikeTableController<HoldemTableState>;
const POKER = 'PUBLIC-1:poker-1';
const GRACE = 10_000;

describe('disconnect mid-betting-round / grace timeout / reconnect', () => {
  let h: Harness;
  let t: HoldemTable;

  beforeEach(async () => {
    h = await createHarness({ graceMs: GRACE });
    for (const id of ['p1', 'p2', 'p3']) await h.join(id);
    t = h.table<HoldemTable>('poker');
  });

  const act = (playerId: string, action: 'CHECK' | 'CALL' | 'FOLD') =>
    t.action(playerId, { tableId: POKER, handId: t.currentHandId(), action });

  it('emits player_disconnected with graceExpiresAtMs and auto-FOLDs on their turn when grace expires', async () => {
    await h.sit('p1', 'poker', 0, 1_000);
    await h.sit('p2', 'poker', 1, 1_000);
    const before = await h.totalChips(['p1', 'p2'], t);
    t.deal('p1', { tableId: POKER });
    expect(t.activePlayerId()).toBe('p1'); // SB faces 10 to call

    const now = h.scheduler.now();
    const { graceExpiresAtMs, seats } = h.tableManager.handleDisconnect('p1');
    expect(graceExpiresAtMs).toBe(now + GRACE);
    expect(seats).toEqual([{ tableId: POKER, roomCode: 'PUBLIC-1', seatIndex: 0 }]);
    expect(h.broadcaster.lastForPlayer('p2', 'player_disconnected')).toEqual({
      tableId: POKER,
      seatIndex: 0,
      playerId: 'p1',
      graceExpiresAtMs: now + GRACE,
    });
    const seatView = t.snapshotFor('p2').seats[0];
    expect(seatView.status).toBe('DISCONNECTED');
    expect(seatView.disconnectedAtMs).toBe(now);

    h.scheduler.advance(GRACE - 1);
    expect(t.activePlayerId()).toBe('p1'); // seat held during grace
    h.scheduler.advance(1);
    expect(h.graceExpired).toEqual(['p1']);
    expect(t.state.seats[0].lastAction).toBe('FOLD'); // could not check facing the BB
    const settlement = h.broadcaster.lastForPlayer('p2', 'pot_settlement')!;
    expect(settlement).toMatchObject({ wonByFold: true, awards: [{ amount: 30, winnerSeats: [1] }] });

    // The round never stalls: settlement clears and the abandoned seat is vacated + cashed out.
    h.scheduler.advance(1_000);
    await h.tableManager.idle();
    expect(t.state.state).toBe(TeenPattiState.IDLE);
    expect(t.isSeated('p1')).toBe(false);
    expect(await h.wallet('p1')).toBe(9_000 + 990);
    expect(await h.totalChips(['p1', 'p2'], t)).toBe(before);
  });

  it('auto-CHECKs when checking is valid, then keeps auto-playing the abandoned seat', async () => {
    await h.sit('p1', 'poker', 0, 1_000);
    await h.sit('p2', 'poker', 1, 1_000);
    t.deal('p1', { tableId: POKER });
    expect(act('p1', 'CALL').ok).toBe(true);
    expect(t.activePlayerId()).toBe('p2'); // BB option: may check

    h.tableManager.handleDisconnect('p2');
    h.scheduler.advance(GRACE);
    // BB auto-checked pre-flop, and auto-checked again as first actor on the flop.
    expect(t.state.street).toBe(HoldemStreet.FLOP);
    expect(t.state.seats[1].lastAction).toBe('CHECK');
    expect(t.activePlayerId()).toBe('p1');
    expect(t.state.seats[1].status).not.toBe(3 /* folded */);
  });

  it('reconnecting before grace expiry restores the seat and private hole cards', async () => {
    await h.sit('p1', 'poker', 0, 1_000);
    await h.sit('p2', 'poker', 1, 1_000);
    t.deal('p1', { tableId: POKER });
    h.tableManager.handleDisconnect('p1');
    h.scheduler.advance(GRACE / 2);
    h.broadcaster.clear();

    const rec = h.tableManager.handleReconnect('p1');
    expect(rec.wasPending).toBe(true);
    expect(rec.seats).toEqual([{ tableId: POKER, roomCode: 'PUBLIC-1', seatIndex: 0 }]);
    expect(h.broadcaster.lastForPlayer('p2', 'player_reconnected')).toEqual({ tableId: POKER, seatIndex: 0, playerId: 'p1' });

    const restored = h.broadcaster.lastForPlayer('p1', 'table_snapshot')!;
    expect(restored.isSpectator).toBe(false);
    expect(restored.seats[0].status).toBe('ACTIVE');
    expect(restored.seats[0].disconnectedAtMs).toBeUndefined();
    expect(restored.seats[0].cards.map(fromCardView)).toEqual(t.state.seats[0].holeCards.map((c) => ({ ...c, faceUp: true })));
    expect(restored.seats[1].cards.every((c) => !c.faceUp)).toBe(true);

    // The cancelled grace timer must not auto-act afterwards.
    h.scheduler.advance(GRACE);
    expect(t.activePlayerId()).toBe('p1');
    expect(t.state.seats[0].lastAction).not.toBe('FOLD');
    expect(act('p1', 'CALL').ok).toBe(true);
    expect(h.graceExpired).toEqual([]);
  });

  it('grace expiring off-turn waits, then auto-acts the moment their turn arrives', async () => {
    await h.sit('p1', 'poker', 0, 1_000);
    await h.sit('p2', 'poker', 1, 1_000);
    await h.sit('p3', 'poker', 2, 1_000);
    t.deal('p1', { tableId: POKER }); // dealer 0, SB 1, BB 2; UTG = seat 0
    h.tableManager.handleDisconnect('p3');
    h.scheduler.advance(GRACE);
    expect(t.state.seats[2].lastAction).toBe('BB 20'); // not their turn: untouched (only the blind post)
    expect(act('p1', 'CALL').ok).toBe(true);
    expect(act('p2', 'CALL').ok).toBe(true);
    h.scheduler.flush(); // autopilot delay = 0
    expect(t.state.street).toBe(HoldemStreet.FLOP); // BB checked automatically
  });

  it('a connected player whose turn timer expires is also auto-acted (no stall)', async () => {
    await h.sit('p1', 'poker', 0, 1_000);
    await h.sit('p2', 'poker', 1, 1_000);
    t.deal('p1', { tableId: POKER });
    act('p1', 'CALL');
    h.scheduler.advance(20_000);
    expect(t.state.street).toBe(HoldemStreet.FLOP);
  });

  it('vacates a seat immediately at grace expiry when no hand is running', async () => {
    await h.sit('p1', 'poker', 0, 1_500);
    h.tableManager.handleDisconnect('p1');
    h.scheduler.advance(GRACE - 1);
    expect(t.isSeated('p1')).toBe(true);
    h.scheduler.advance(1);
    await h.tableManager.idle();
    expect(t.isSeated('p1')).toBe(false);
    expect(await h.wallet('p1')).toBe(10_000);
  });

  it('Teen Patti: grace expiry on turn auto-FOLDs (no check exists)', async () => {
    const tp = h.table<PokerLikeTableController<TeenPattiTableState>>('teen-patti');
    await h.sit('p1', 'teen-patti', 0, 1_000);
    await h.sit('p2', 'teen-patti', 1, 1_000);
    tp.deal('p1', { tableId: 'PUBLIC-1:teen-patti-1' });
    expect(tp.activePlayerId()).toBe('p2');
    h.tableManager.handleDisconnect('p2');
    h.scheduler.advance(GRACE);
    expect(tp.state.seats[1].lastAction).toBe('FOLD');
    expect(tp.state.state).toBe(TeenPattiState.POT_SETTLEMENT);
  });

  it('Teen Patti: a sideshow target who disconnects auto-declines', async () => {
    const tp = h.table<PokerLikeTableController<TeenPattiTableState>>('teen-patti');
    const tpAct = (p: string, action: 'PEEK' | 'CHAAL' | 'REQUEST_SIDESHOW') =>
      tp.action(p, { tableId: 'PUBLIC-1:teen-patti-1', handId: tp.currentHandId(), action });
    await h.sit('p1', 'teen-patti', 0, 1_000);
    await h.sit('p2', 'teen-patti', 1, 1_000);
    await h.sit('p3', 'teen-patti', 2, 1_000);
    tp.deal('p1', { tableId: 'PUBLIC-1:teen-patti-1' });
    tpAct('p2', 'PEEK');
    tpAct('p2', 'CHAAL');
    tpAct('p3', 'PEEK');
    expect(tpAct('p3', 'REQUEST_SIDESHOW').ok).toBe(true);
    h.tableManager.handleDisconnect('p2'); // the sideshow target
    h.scheduler.advance(GRACE);
    expect(h.broadcaster.lastForPlayer('p3', 'sideshow_resolved')).toMatchObject({ accepted: false });
    expect(tp.state.state).toBe(TeenPattiState.BETTING_LOOP);
  });

  it('Blackjack: grace expiry on turn auto-STANDs, then the seat is vacated after settlement', async () => {
    const bj = h.table<BlackjackTableController>('blackjack');
    await h.sit('p1', 'blackjack', 0, 1_000);
    for (let i = 0; i < 100 && bj.state.phase !== 'PLAYER_TURN'; i++) {
      h.scheduler.advance(1_000);
      bj.placeBet('p1', { tableId: 'PUBLIC-1:blackjack-1', handId: '', amount: 50 });
      bj.deal('p1', { tableId: 'PUBLIC-1:blackjack-1' });
      if (bj.state.phase === 'INSURANCE') {
        bj.action('p1', { tableId: 'PUBLIC-1:blackjack-1', handId: bj.currentHandId(), action: 'BJ_DECLINE_INSURANCE' });
      }
    }
    expect(bj.state.phase).toBe('PLAYER_TURN');
    h.tableManager.handleDisconnect('p1');
    h.scheduler.advance(GRACE);
    expect(bj.state.seats[0].hands[0].isStood).toBe(true);
    expect(bj.state.phase).toBe('SETTLEMENT');
    h.scheduler.advance(1_000);
    expect(bj.isSeated('p1')).toBe(false);
  });

  it('spectators are dropped on disconnect and floor-only players leave the floor after grace', async () => {
    h.tableManager.spectate('p3', { tableId: POKER, active: true }, 'PUBLIC-1');
    expect(t.isSpectating('p3')).toBe(true);
    h.lobbyManager.handleDisconnect('p3');
    h.tableManager.handleDisconnect('p3');
    expect(t.isSpectating('p3')).toBe(false);
    expect(h.lobbyManager.floorPlayers('PUBLIC-1').map((p) => p.playerId)).toContain('p3');
    h.scheduler.advance(GRACE);
    await Promise.resolve();
    await h.tableManager.idle();
    expect(h.lobbyManager.floorPlayers('PUBLIC-1').map((p) => p.playerId)).not.toContain('p3');

    // Reconnect within grace keeps a floor player in place.
    h.lobbyManager.handleDisconnect('p2');
    h.tableManager.handleDisconnect('p2');
    h.scheduler.advance(GRACE / 2);
    h.tableManager.handleReconnect('p2');
    await h.join('p2');
    h.scheduler.advance(GRACE);
    expect(h.lobbyManager.floorPlayers('PUBLIC-1').map((p) => p.playerId)).toContain('p2');
  });
});
