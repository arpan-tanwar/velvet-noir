import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RejectionCode } from '@velvet-noir/shared-protocol';
import {
  BACCARAT_BANKER_STEP,
  BACCARAT_PAYOUTS,
  validateBaccaratBets,
  BaccaratCard,
  BaccaratRank,
  FairByteStream,
  HmacSha512DigestStream,
  PureHmacSha512Stream,
  NOIR_DICE_BET_TYPES,
  WHEEL_SEGMENTS,
  WHEEL_TOTAL_WEIGHT,
  bankerShouldDraw,
  createBaccaratShoe,
  createFairSeedCommitment,
  hashServerSeed,
  noirDiceProfitMultiplier,
  noirDiceTotalReturn,
  settleNoirDiceBets,
  DICE_PAYOUT_LABELS,
  NOIR_DICE_PAYOUTS,
  noirDiceTheoreticalRtp,
  playBaccaratCoup,
  playBaccaratRound,
  rollNoirDice,
  settleBaccaratBet,
  sha256Hex,
  spinLuckyWheel,
  verifyFairSeedCommitment,
  wheelExpectedChips,
  wheelSegmentForTicket,
} from '../index';
import * as web from '../web';

const seedFor = (i: number) => {
  const serverSeed = sha256Hex(`deterministic-${i}`);
  return { serverSeed, serverSeedHash: sha256Hex(serverSeed), clientSeed: 'tester', nonce: i };
};

describe('pure fair RNG (browser-safe)', () => {
  it('pure SHA-256 matches known vectors and node:crypto', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    for (const s of ['a', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), 'noir ♠♥ ' + 'q'.repeat(200)]) {
      expect(sha256Hex(s)).toBe(hashServerSeed(s));
    }
  });

  it('commitments verify and the byte stream is deterministic and unbiased in range', () => {
    const c = createFairSeedCommitment();
    expect(c.serverSeed).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyFairSeedCommitment(c.serverSeed, c.serverSeedHash)).toBe(true);
    expect(verifyFairSeedCommitment(c.serverSeed, '0'.repeat(64))).toBe(false);

    const a = new FairByteStream('seed', 'client', 1);
    const b = new FairByteStream('seed', 'client', 1);
    const counts = new Array(6).fill(0);
    for (let i = 0; i < 6000; i++) {
      const v = a.nextInt(6);
      expect(v).toBe(b.nextInt(6));
      counts[v] += 1;
    }
    for (const n of counts) expect(n).toBeGreaterThan(800);
  });

  it('web entry point exposes the new engines and none of their sources import node modules', () => {
    expect(typeof web.playBaccaratRound).toBe('function');
    expect(typeof web.rollNoirDice).toBe('function');
    expect(typeof web.spinLuckyWheel).toBe('function');
    expect(web.WHEEL_SEGMENTS).toHaveLength(12);
    const here = dirname(fileURLToPath(import.meta.url));
    for (const rel of [
      '../crypto/pureFairRng.ts',
      '../baccarat/baccaratEngine.ts',
      '../dice/diceEngine.ts',
      '../wheel/wheelEngine.ts',
      '../web.ts',
    ]) {
      const src = readFileSync(resolve(here, rel), 'utf8');
      expect(src).not.toMatch(/from ['"]node:|require\(|provablyFairShuffle/);
    }
  });
});

describe('Punto Banco Baccarat', () => {
  const C = (rank: BaccaratRank): BaccaratCard => ({ rank, suit: 'SPADES' });
  const seq = (ranks: BaccaratRank[]) => {
    let i = 0;
    return () => C(ranks[i++]);
  };

  it('builds an 8-deck shoe', () => {
    expect(createBaccaratShoe()).toHaveLength(416);
  });

  it('naturals end the coup with no third cards', () => {
    const coup = playBaccaratCoup(seq(['4', '7', '5', 'K']));
    expect(coup.isNatural).toBe(true);
    expect(coup.playerTotal).toBe(9);
    expect(coup.bankerTotal).toBe(7);
    expect(coup.playerCards).toHaveLength(2);
    expect(coup.bankerCards).toHaveLength(2);
    expect(coup.winner).toBe('PLAYER');
  });

  it('banker on 3 stands when player third card is an 8', () => {
    // P: 2,3 (5) draws 8 -> 3 ; B: 10,3 (3) stands vs 8 -> TIE
    const coup = playBaccaratCoup(seq(['2', '10', '3', '3', '8']));
    expect(coup.playerCards).toHaveLength(3);
    expect(coup.bankerCards).toHaveLength(2);
    expect(coup.winner).toBe('TIE');
  });

  it('banker on 6 draws when player third card is a 6 and detects banker pair', () => {
    // P: A,2 (3) draws 6 -> 9 ; B: 3,3 (6) draws K -> 6
    const coup = playBaccaratCoup(seq(['A', '3', '2', '3', '6', 'K']));
    expect(coup.bankerCards).toHaveLength(3);
    expect(coup.bankerPair).toBe(true);
    expect(coup.playerPair).toBe(false);
    expect(coup.winner).toBe('PLAYER');
  });

  it('player stands on 6-7; banker then draws on 0-5', () => {
    const coup = playBaccaratCoup(seq(['6', '2', 'K', '3', '4']));
    expect(coup.playerCards).toHaveLength(2);
    expect(coup.bankerCards).toHaveLength(3);
    expect(coup.bankerTotal).toBe(9);
    expect(coup.winner).toBe('BANKER');
  });

  it('banker drawing tableau matches the standard rules', () => {
    for (let p3 = 0; p3 <= 9; p3++) {
      expect(bankerShouldDraw(2, p3)).toBe(true);
      expect(bankerShouldDraw(3, p3)).toBe(p3 !== 8);
      expect(bankerShouldDraw(4, p3)).toBe(p3 >= 2 && p3 <= 7);
      expect(bankerShouldDraw(5, p3)).toBe(p3 >= 4 && p3 <= 7);
      expect(bankerShouldDraw(6, p3)).toBe(p3 === 6 || p3 === 7);
      expect(bankerShouldDraw(7, p3)).toBe(false);
    }
    expect(bankerShouldDraw(5, null)).toBe(true);
    expect(bankerShouldDraw(6, null)).toBe(false);
  });

  it('settles every bet type at the advertised odds', () => {
    expect(BACCARAT_PAYOUTS).toEqual({ PLAYER: 1, BANKER: 0.95, TIE: 8, PLAYER_PAIR: 11, BANKER_PAIR: 11 });
    const bankerWin = playBaccaratCoup(seq(['6', '2', 'K', '3', '4']));
    const tie = playBaccaratCoup(seq(['2', '10', '3', '3', '8']));
    const pairs = playBaccaratCoup(seq(['5', '3', '5', '3', '6', 'K']));
    expect(settleBaccaratBet({ type: 'BANKER', amount: 100 }, bankerWin).payout).toBe(195);
    expect(settleBaccaratBet({ type: 'BANKER', amount: 40 }, bankerWin).payout).toBe(78);
    expect(settleBaccaratBet({ type: 'PLAYER', amount: 100 }, bankerWin).payout).toBe(0);
    expect(settleBaccaratBet({ type: 'PLAYER', amount: 100 }, tie)).toMatchObject({ payout: 100, outcome: 'PUSH' });
    expect(settleBaccaratBet({ type: 'BANKER', amount: 100 }, tie)).toMatchObject({ payout: 100, outcome: 'PUSH' });
    expect(settleBaccaratBet({ type: 'TIE', amount: 100 }, tie).payout).toBe(900);
    expect(pairs.playerPair && pairs.bankerPair).toBe(true);
    expect(settleBaccaratBet({ type: 'PLAYER_PAIR', amount: 10 }, pairs).payout).toBe(120);
    expect(settleBaccaratBet({ type: 'BANKER_PAIR', amount: 10 }, pairs).payout).toBe(120);
    expect(settleBaccaratBet({ type: 'BANKER_PAIR', amount: 10 }, tie).payout).toBe(0);
  });

  it('validates bets and honours pre-committed seeds', () => {
    expect(playBaccaratRound({ bets: [] }).ok).toBe(false);
    const bad = playBaccaratRound({ bets: [{ type: 'PLAYER', amount: 1.5 }] });
    expect(!bad.ok && bad.code).toBe(RejectionCode.INVALID_INPUT);
    const broke = playBaccaratRound({ bets: [{ type: 'PLAYER', amount: 100 }], maxTotalStake: 50 });
    expect(!broke.ok && broke.code).toBe(RejectionCode.INSUFFICIENT_CHIPS);
    const mismatch = playBaccaratRound({ ...seedFor(1), serverSeedHash: 'f'.repeat(64), bets: [{ type: 'TIE', amount: 1 }] });
    expect(mismatch.ok).toBe(false);

    const a = playBaccaratRound({ ...seedFor(7), bets: [{ type: 'PLAYER', amount: 10 }] });
    const b = playBaccaratRound({ ...seedFor(7), bets: [{ type: 'PLAYER', amount: 10 }] });
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.value.playerCards).toEqual(b.value.playerCards);
      expect(a.value.bankerCards).toEqual(b.value.bankerCards);
      expect(a.value.fairness.serverSeedHash).toBe(seedFor(7).serverSeedHash);
    }
  });

  it('deterministic simulation: conserves chips and stays near theoretical Banker/Player RTP', () => {
    let wagered = 0;
    let returned = 0;
    let ties = 0;
    const N = 4000;
    for (let i = 0; i < N; i++) {
      const r = playBaccaratRound({ ...seedFor(i), bets: [{ type: 'PLAYER', amount: 100 }, { type: 'BANKER', amount: 100 }] });
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(r.value.netChipDelta).toBe(r.value.totalReturned - r.value.totalWagered);
      expect(r.value.playerCards.length).toBeGreaterThanOrEqual(2);
      expect(r.value.bankerCards.length).toBeLessThanOrEqual(3);
      wagered += r.value.totalWagered;
      returned += r.value.totalReturned;
      if (r.value.winner === 'TIE') ties++;
    }
    // Hedged Player+Banker returns ~98.9%; seeds are fixed so this is fully deterministic.
    expect(returned / wagered).toBeGreaterThan(0.95);
    expect(returned / wagered).toBeLessThan(1.0);
    expect(ties / N).toBeGreaterThan(0.06);
    expect(ties / N).toBeLessThan(0.13);
  });
});

describe('Noir High-Roller Dice', () => {
  it('pays each bet at its advertised odds', () => {
    expect(noirDiceProfitMultiplier('UNDER_7', 2, 4)).toBe(1.25);
    expect(noirDiceProfitMultiplier('UNDER_7', 3, 4)).toBe(0);
    expect(noirDiceProfitMultiplier('LUCKY_7', 3, 4)).toBe(4.6);
    expect(noirDiceProfitMultiplier('OVER_7', 4, 4)).toBe(1.25);
    expect(noirDiceProfitMultiplier('OVER_7', 3, 4)).toBe(0);
    expect(noirDiceProfitMultiplier('DOUBLES', 5, 5)).toBe(4.7);
    expect(noirDiceProfitMultiplier('DOUBLES', 5, 4)).toBe(0);
    expect(noirDiceProfitMultiplier('SNAKE_EYES', 1, 1)).toBe(33);
    expect(noirDiceProfitMultiplier('BOXCARS', 6, 6)).toBe(33);
    expect(noirDiceProfitMultiplier('BOXCARS', 5, 6)).toBe(0);
    const field = (s: number) => noirDiceProfitMultiplier('FIELD', Math.min(6, s - 1), s - Math.min(6, s - 1));
    expect([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(field)).toEqual([2, 1, 1, 0, 0, 0, 0, 1, 1, 1, 2]);
    for (const t of NOIR_DICE_BET_TYPES) expect(DICE_PAYOUT_LABELS[t].length).toBeGreaterThan(0);
  });

  it('settles whole chips, rounding fractions to the player', () => {
    expect(noirDiceTotalReturn(10, 1.25)).toBe(10 + 13);
    expect(noirDiceTotalReturn(5, 4.6)).toBe(5 + 23);
    expect(noirDiceTotalReturn(10, 4.7)).toBe(10 + 47);
    expect(noirDiceTotalReturn(3, 4.7)).toBe(3 + 15);
    expect(noirDiceTotalReturn(1, 33)).toBe(34);
    expect(noirDiceTotalReturn(7, 0)).toBe(0);
    for (let amount = 1; amount <= 500; amount++) {
      for (const m of Object.values(NOIR_DICE_PAYOUTS)) {
        const r = noirDiceTotalReturn(amount, m);
        expect(Number.isInteger(r)).toBe(true);
        expect(r).toBe(amount + Math.ceil((amount * Math.round(m * 100)) / 100));
      }
    }
    const [hit] = settleNoirDiceBets([{ type: 'LUCKY_7', amount: 5 }], 3, 4);
    expect(hit).toEqual({ type: 'LUCKY_7', amount: 5, payout: 28, won: true });
  });

  it('keeps every bet in a fair 91%–97% RTP band by exact 36-outcome enumeration', () => {
    // Enumerate actual settled chip returns (not just the theoretical formula).
    const stake = 100;
    const rtp = (t: (typeof NOIR_DICE_BET_TYPES)[number]) => {
      let returned = 0;
      for (let a = 1; a <= 6; a++) {
        for (let b = 1; b <= 6; b++) returned += settleNoirDiceBets([{ type: t, amount: stake }], a, b)[0]!.payout;
      }
      return returned / (36 * stake);
    };
    expect(rtp('UNDER_7')).toBeCloseTo(0.9375, 10);
    expect(rtp('OVER_7')).toBeCloseTo(0.9375, 10);
    expect(rtp('LUCKY_7')).toBeCloseTo(33.6 / 36, 10);
    expect(rtp('DOUBLES')).toBeCloseTo(0.95, 10);
    expect(rtp('SNAKE_EYES')).toBeCloseTo(34 / 36, 10);
    expect(rtp('BOXCARS')).toBeCloseTo(34 / 36, 10);
    expect(rtp('FIELD')).toBeCloseTo(34 / 36, 10);
    for (const t of NOIR_DICE_BET_TYPES) {
      expect(rtp(t)).toBeGreaterThan(0.91);
      expect(rtp(t)).toBeLessThan(0.97);
      expect(noirDiceTheoreticalRtp(t)).toBeCloseTo(rtp(t), 10);
      expect(noirDiceTheoreticalRtp(t)).toBeLessThanOrEqual(0.965);
    }
  });

  it('rolls deterministically from seeds, settles multi-bets, and validates input', () => {
    const bets = [
      { type: 'LUCKY_7' as const, amount: 10 },
      { type: 'FIELD' as const, amount: 20 },
    ];
    const a = rollNoirDice({ ...seedFor(3), bets });
    const b = rollNoirDice({ ...seedFor(3), bets });
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.value.dice).toEqual(b.value.dice);
    expect(a.value.sum).toBe(a.value.dice[0] + a.value.dice[1]);
    expect(a.value.totalWagered).toBe(30);
    expect(a.value.netChipDelta).toBe(a.value.totalReturned - 30);

    expect(rollNoirDice({ bets: [] }).ok).toBe(false);
    const bad = rollNoirDice({ bets: [{ type: 'NOPE' as never, amount: 5 }] });
    expect(!bad.ok && bad.code).toBe(RejectionCode.INVALID_INPUT);
    const broke = rollNoirDice({ bets: [{ type: 'FIELD', amount: 5 }], maxTotalStake: 4 });
    expect(!broke.ok && broke.code).toBe(RejectionCode.INSUFFICIENT_CHIPS);
  });

  it('every one of the 36 outcomes occurs across deterministic seeds', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1500; i++) {
      const r = rollNoirDice({ ...seedFor(i), bets: [{ type: 'OVER_7', amount: 1 }] });
      if (r.ok) {
        const [d1, d2] = r.value.dice;
        expect(d1).toBeGreaterThanOrEqual(1);
        expect(d2).toBeLessThanOrEqual(6);
        seen.add(`${d1}-${d2}`);
      }
    }
    expect(seen.size).toBe(36);
  });
});

describe('Daily Lucky Wheel', () => {
  it('has 12 segments with chip prizes from 250 to 10,000 plus free spins and XP boosts', () => {
    expect(WHEEL_SEGMENTS).toHaveLength(12);
    WHEEL_SEGMENTS.forEach((s, i) => expect(s.index).toBe(i));
    const chips = WHEEL_SEGMENTS.filter((s) => s.kind === 'CHIPS').map((s) => s.chips);
    expect(Math.min(...chips)).toBe(250);
    expect(Math.max(...chips)).toBe(10_000);
    expect(WHEEL_SEGMENTS.some((s) => s.kind === 'FREE_SPINS' && s.freeSpins > 0)).toBe(true);
    expect(WHEEL_SEGMENTS.some((s) => s.kind === 'XP_BOOST' && s.xpMultiplier > 1 && s.xpBoostDurationMs > 0)).toBe(true);
    expect(new Set(WHEEL_SEGMENTS.map((s) => s.id)).size).toBe(12);
    expect(WHEEL_TOTAL_WEIGHT).toBe(1000);
    expect(wheelExpectedChips()).toBeGreaterThan(250);
    expect(wheelExpectedChips()).toBeLessThan(1000);
  });

  it('ticket mapping matches segment weights exactly', () => {
    const counts = new Array(12).fill(0);
    for (let t = 0; t < WHEEL_TOTAL_WEIGHT; t++) counts[wheelSegmentForTicket(t).index] += 1;
    expect(counts).toEqual(WHEEL_SEGMENTS.map((s) => s.weight));
  });

  it('enforces the daily cooldown and is deterministic for a committed seed', () => {
    const now = Date.UTC(2026, 10, 30, 12);
    const first = spinLuckyWheel({ ...seedFor(5), nowMs: now });
    const again = spinLuckyWheel({ ...seedFor(5), nowMs: now });
    expect(first.ok && again.ok).toBe(true);
    if (!first.ok || !again.ok) return;
    expect(first.value.segmentIndex).toBe(again.value.segmentIndex);
    expect(first.value.segment).toBe(WHEEL_SEGMENTS[first.value.segmentIndex]);
    expect(first.value.landingAngleDeg).toBe(first.value.segmentIndex * 30 + 15);
    expect(first.value.nextSpinAvailableAt).toBe(now + 86_400_000);

    const blocked = spinLuckyWheel({ lastSpinAt: now, nowMs: now + 3_600_000 });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.code).toBe(RejectionCode.RATE_LIMITED);
      expect(blocked.nextSpinAvailableAt).toBe(now + 86_400_000);
    }
    expect(spinLuckyWheel({ lastSpinAt: now, nowMs: now + 86_400_000 }).ok).toBe(true);
    expect(spinLuckyWheel({ lastSpinAt: now, nowMs: now + 1, ignoreCooldown: true }).ok).toBe(true);
    expect(spinLuckyWheel({ ...seedFor(5), serverSeedHash: '0'.repeat(64) }).ok).toBe(false);
  });

  it('lands on every segment across deterministic seeds', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 3000; i++) {
      const r = spinLuckyWheel({ ...seedFor(i) });
      if (r.ok) seen.add(r.value.segmentIndex);
    }
    expect(seen.size).toBe(12);
  });

  it('PureHmacSha512Stream matches Node HmacSha512DigestStream byte-for-byte', () => {
    const a = new HmacSha512DigestStream('0123456789abcdef'.repeat(4), '0:4:seed|1:3:bot', 17);
    const b = new PureHmacSha512Stream('0123456789abcdef'.repeat(4), '0:4:seed|1:3:bot', 17);
    for (let i = 0; i < 200; i++) {
      expect(b.nextByte()).toBe(a.nextByte());
    }
  });
});

describe('Whole-chip payouts are never short', () => {
  const coup = { winner: 'BANKER' as const } as Parameters<typeof settleBaccaratBet>[1];

  it('Banker pays exactly 19/20 and refuses stakes that cannot', () => {
    for (let amount = BACCARAT_BANKER_STEP; amount <= 400; amount += BACCARAT_BANKER_STEP) {
      expect(settleBaccaratBet({ type: 'BANKER', amount }, coup).payout).toBe(amount * 1.95);
    }
    expect(validateBaccaratBets([{ type: 'BANKER', amount: 10 }])).toMatchObject({ ok: false });
    expect(validateBaccaratBets([{ type: 'PLAYER', amount: 10 }])).toMatchObject({ ok: true });
  });
});
