import { describe, expect, it } from 'vitest';
import { RejectionCode, RouletteBetType } from '@velvet-noir/shared-protocol';
import {
  NOIR_REEL_STRIP,
  clearRouletteBets,
  computeSlotsTheoreticalRtp,
  createInitialRouletteTable,
  createSlotCommitment,
  hashServerSeed,
  createSlotPlayerState,
  evaluateSlotPaytable,
  placeRouletteBet,
  refreshDailyFreeSpins,
  spinNoirSlots,
  spinRouletteWheel,
  startNewRouletteRound,
  validateRouletteBet,
} from '../index';

describe('European Single-Zero Roulette Engine', () => {
  it('validates all inside and outside bet types and payouts', () => {
    expect(validateRouletteBet(RouletteBetType.STRAIGHT, [0]).multiplier).toBe(35);
    expect(validateRouletteBet(RouletteBetType.SPLIT, [1, 2]).multiplier).toBe(17);
    expect(validateRouletteBet(RouletteBetType.SPLIT, [1, 5]).valid).toBe(false);
    expect(validateRouletteBet(RouletteBetType.STREET, [4, 5, 6]).multiplier).toBe(11);
    expect(validateRouletteBet(RouletteBetType.CORNER, [1, 2, 4, 5]).multiplier).toBe(8);
    expect(validateRouletteBet(RouletteBetType.DOZEN_2, []).multiplier).toBe(2);
    expect(validateRouletteBet(RouletteBetType.COLUMN_3, []).multiplier).toBe(2);
    expect(validateRouletteBet(RouletteBetType.RED, []).multiplier).toBe(1);
    expect(validateRouletteBet(RouletteBetType.ODD, []).multiplier).toBe(1);
  });

  it('supports up to 8 simultaneous bettors, bet clearing, and Monte Carlo pocket uniformity', () => {
    let t = createInitialRouletteTable();
    for (let i = 1; i <= 8; i++) {
      const r = placeRouletteBet(t, `p${i}`, RouletteBetType.RED, [], 100);
      expect(r.ok).toBe(true);
      if (r.ok) t = r.state;
    }
    const overCap = placeRouletteBet(t, 'p9', RouletteBetType.BLACK, [], 100);
    expect(overCap.ok).toBe(false);
    if (!overCap.ok) expect(overCap.code).toBe(RejectionCode.SEAT_OCCUPIED);

    const cleared = clearRouletteBets(t, 'p8');
    expect(cleared.ok).toBe(true);
    if (cleared.ok) {
      expect(cleared.value).toBe(100);
      t = cleared.state;
    }

    // Monte Carlo 3,700 spins (~100 expected per pocket)
    const counts = new Array(37).fill(0);
    let totalWagered = 0;
    let totalPaid = 0;
    for (let i = 0; i < 3700; i++) {
      let r = startNewRouletteRound(t, 1000 + i);
      r = (placeRouletteBet(r, 'p1', RouletteBetType.RED, [], 100) as { ok: true; state: typeof r }).state;
      totalWagered += 100;
      const spun = spinRouletteWheel(r, 1001 + i);
      expect(spun.ok).toBe(true);
      if (spun.ok) {
        counts[spun.value.winningNumber] += 1;
        totalPaid += spun.value.payoutsByPlayer.p1 ?? 0;
        t = spun.state;
      }
    }

    // Every pocket 0..36 must appear
    for (let p = 0; p < 37; p++) {
      expect(counts[p]).toBeGreaterThan(50);
    }
    expect(totalWagered - totalPaid).toBe(t.houseNetChips);
  });
});

describe('Vintage 3-Reel Noir Slots Engine', () => {
  it('evaluates paytable, wilds, jackpot, and daily free-spin resets', () => {
    expect(evaluateSlotPaytable(['VELVET_7', 'VELVET_7', 'VELVET_7'], 100)).toEqual({
      payout: 5000,
      multiplier: 50,
      isJackpot: true,
    });
    expect(evaluateSlotPaytable(['DIAMOND', 'WILD_NOIR', 'DIAMOND'], 100)).toEqual({
      payout: 1500,
      multiplier: 15,
      isJackpot: false,
    });
    expect(evaluateSlotPaytable(['CHERRY', 'CIGAR', 'CHERRY'], 100)).toEqual({
      payout: 200,
      multiplier: 2,
      isJackpot: false,
    });

    const day1 = Date.UTC(2026, 10, 26, 12, 0, 0);
    const day2 = Date.UTC(2026, 10, 27, 0, 5, 0);
    let p = createSlotPlayerState('p1', 1000, day1);
    expect(p.freeSpinsRemaining).toBe(3);

    const freeRes = spinNoirSlots('slot-1', p, 0, true, 's1', day1);
    expect(freeRes.ok).toBe(true);
    if (!freeRes.ok) return;
    p = freeRes.value.player;
    expect(p.freeSpinsRemaining).toBe(2);
    expect(freeRes.value.result.usedFreeSpin).toBe(true);

    // Next UTC day resets free spins to 3
    p = refreshDailyFreeSpins(p, day2);
    expect(p.freeSpinsRemaining).toBe(3);
  });

  it('exact enumeration of all 32^3 reel stop combinations yields RTP strictly in [94%, 96.5%]', () => {
    expect(NOIR_REEL_STRIP.length).toBe(32);
    // Independent enumeration (does not rely on computeSlotsTheoreticalRtp)
    let totalReturn = 0;
    let combos = 0;
    for (const a of NOIR_REEL_STRIP) {
      for (const b of NOIR_REEL_STRIP) {
        for (const c of NOIR_REEL_STRIP) {
          totalReturn += evaluateSlotPaytable([a, b, c], 1).payout;
          combos += 1;
        }
      }
    }
    const rtp = totalReturn / combos;
    expect(combos).toBe(32_768);
    expect(rtp).toBeGreaterThan(0.94);
    expect(rtp).toBeLessThan(0.965);
    expect(rtp).toBeCloseTo(0.95245, 4);
    expect(computeSlotsTheoreticalRtp()).toEqual({ combinations: 32_768, totalReturn, rtp });
  });

  it('pre-commits the server seed hash before the spin and reveals the matching seed', () => {
    const commitment = createSlotCommitment();
    expect(hashServerSeed(commitment.serverSeed)).toBe(commitment.serverSeedHash);
    const p = createSlotPlayerState('p1', 1000);
    const a = spinNoirSlots('slot-1', p, 10, false, 'client', Date.now(), commitment);
    const b = spinNoirSlots('slot-1', p, 10, false, 'client', Date.now(), commitment);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.value.result.serverSeedHash).toBe(commitment.serverSeedHash);
    expect(a.value.result.serverSeed).toBe(commitment.serverSeed);
    // Same committed seed + client seed + nonce => identical reels (reproducible/verifiable)
    expect(a.value.result.reels).toEqual(b.value.result.reels);

    const tampered = spinNoirSlots('slot-1', p, 10, false, 'client', Date.now(), {
      serverSeed: commitment.serverSeed,
      serverSeedHash: '0'.repeat(64),
    });
    expect(tampered.ok).toBe(false);
    if (!tampered.ok) expect(tampered.code).toBe(RejectionCode.INVALID_INPUT);
  });

  it('conserves chips across 2,000 deterministically seeded spins', () => {
    const now = Date.UTC(2026, 10, 26, 12, 0, 0);
    let p = createSlotPlayerState('p1', 1_000_000, now);
    let totalWagered = 0;
    let totalPayout = 0;
    for (let i = 0; i < 2000; i++) {
      const serverSeed = hashServerSeed(`fixed-seed-${i}`);
      const res = spinNoirSlots('slot-1', p, 100, false, `seed-${i}`, now, {
        serverSeed,
        serverSeedHash: hashServerSeed(serverSeed),
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        totalWagered += 100;
        totalPayout += res.value.result.payout;
        p = res.value.player;
      }
    }
    expect(p.chips).toBe(1_000_000 - totalWagered + totalPayout);
    // Fully deterministic seeds: bound is loose only as a sanity check on the sampler.
    const rtp = totalPayout / totalWagered;
    expect(rtp).toBeGreaterThan(0.7);
    expect(rtp).toBeLessThan(1.2);
  });
});
