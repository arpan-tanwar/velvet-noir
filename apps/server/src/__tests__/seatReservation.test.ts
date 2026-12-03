import { describe, expect, it } from 'vitest';
import { createHarness } from './helpers';

const TP = 'PUBLIC-1:teen-patti-1';

/** One human and House Regulars with a Teen Patti hand running. */
async function busyTable() {
  const h = await createHarness({ bots: { enabled: true, perTable: 2 } });
  await h.join('p1');
  await h.sit('p1', 'teen-patti', 0, 1_000);
  h.scheduler.advance(1_000);
  const table = h.table('teen-patti');
  expect(table.deal('p1', { tableId: TP }).ok).toBe(true);
  const botSeat = table.snapshotFor(null).seats.findIndex((s) => s.isBot);
  expect(botSeat).toBeGreaterThanOrEqual(0);
  await h.join('p2');
  const request = (playerId: string) =>
    h.tableManager.sit(
      playerId,
      { displayName: playerId, avatarPreset: 'fedora' },
      { tableId: TP, seatIndex: botSeat, buyInChips: 1_000, clientSeed: 'seed' },
      'PUBLIC-1'
    );
  const statuses = () => h.broadcaster.forPlayer('p2', 'seat_reserved').map((e) => e.status);
  /** Folds whoever is to act until the hand is over. */
  const finishHand = async () => {
    for (let i = 0; i < 200 && table.isHandInProgress(); i++) {
      const active = table.activePlayerId();
      if (active === 'p1') table.action('p1', { tableId: TP, handId: table.currentHandId(), action: 'FOLD' });
      h.scheduler.advance(2_000);
    }
    h.scheduler.advance(2_000);
    await h.tableManager.idle();
  };
  return { h, table, botSeat, request, statuses, finishHand };
}

describe('Seat reservation behind a House Regular', () => {
  it('holds the chair and seats the player when the hand ends', async () => {
    const t = await busyTable();
    expect(await t.request('p2')).toMatchObject({ ok: true });
    expect(t.statuses()).toEqual(['waiting']);
    // Nothing is taken until they actually sit.
    expect(await t.h.wallet('p2')).toBe(10_000);
    await t.h.join('p3');
    expect(await t.request('p3')).toMatchObject({ ok: false, code: 'SEAT_OCCUPIED' });

    await t.finishHand();
    expect(t.table.seatIndexOf('p2')).toBe(t.botSeat);
    expect(t.statuses()).toEqual(['waiting', 'seated']);
    expect(await t.h.wallet('p2')).toBe(9_000);
  });

  it('can be given up, and nothing is charged', async () => {
    const t = await busyTable();
    await t.request('p2');
    expect(await t.h.tableManager.leaveSeat('p2', TP, 'PUBLIC-1')).toMatchObject({ ok: true });
    await t.finishHand();
    expect(t.table.seatIndexOf('p2')).toBe(-1);
    expect(t.statuses()).toEqual(['waiting', 'cancelled']);
    expect(await t.h.wallet('p2')).toBe(10_000);
  });

  it('is released when the player disconnects', async () => {
    const t = await busyTable();
    await t.request('p2');
    t.h.tableManager.handleDisconnect('p2');
    expect(t.h.tableManager.reservationOf('p2')).toBeUndefined();
    await t.finishHand();
    expect(t.table.seatIndexOf('p2')).toBe(-1);
  });
});
