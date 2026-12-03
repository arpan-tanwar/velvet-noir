import { RejectionCode } from '@velvet-noir/shared-protocol';
import { FairByteStream, FairRoundSeedInput, ResolvedFairSeed, resolveFairSeed } from '../crypto/pureFairRng';

/**
 * Noir High-Roller — two six-sided dice. Browser-safe & pure (no `node:crypto`).
 *
 * Profit multipliers (stake is returned on top of a win; a fraction of a chip rounds up):
 *   UNDER_7 1.25:1 (93.75% RTP) · OVER_7 1.25:1 (93.75%)
 *   LUCKY_7 4.6:1 (~93.33%)     · DOUBLES 4.7:1 (95.00%)
 *   SNAKE_EYES (1+1) 33:1 (94.44%) · BOXCARS (6+6) 33:1 (94.44%)
 *   FIELD: 3,4,9,10,11 pay 1:1; 2 and 12 pay 2:1; 5,6,7,8 lose (94.44%).
 *
 * Every bet sits in a fair 91%–96.5% RTP band: no ≥100% exploitable bet, no ~83% drainer.
 */

export type NoirDiceBetType =
  | 'UNDER_7'
  | 'LUCKY_7'
  | 'OVER_7'
  | 'DOUBLES'
  | 'SNAKE_EYES'
  | 'BOXCARS'
  | 'FIELD';

export interface NoirDiceBet {
  type: NoirDiceBetType;
  amount: number;
}

export const NOIR_DICE_BET_TYPES: readonly NoirDiceBetType[] = [
  'UNDER_7',
  'LUCKY_7',
  'OVER_7',
  'DOUBLES',
  'SNAKE_EYES',
  'BOXCARS',
  'FIELD',
];

/** Headline profit multipliers (FIELD shows its base 1:1; 2 & 12 pay 2:1). */
export const NOIR_DICE_PAYOUTS: Readonly<Record<NoirDiceBetType, number>> = {
  UNDER_7: 1.25,
  LUCKY_7: 4.6,
  OVER_7: 1.25,
  DOUBLES: 4.7,
  SNAKE_EYES: 33,
  BOXCARS: 33,
  FIELD: 1,
};

/** Human-readable odds labels for UIs (e.g. bet chips / paytable). */
export const DICE_PAYOUT_LABELS: Readonly<Record<NoirDiceBetType, string>> = {
  UNDER_7: '1.25:1',
  LUCKY_7: '4.6:1',
  OVER_7: '1.25:1',
  DOUBLES: '4.7:1',
  SNAKE_EYES: '33:1',
  BOXCARS: '33:1',
  FIELD: '1:1 · 2 & 12 pay 2:1',
};

/**
 * Returns the profit multiplier for a bet given the two dice, or 0 if the bet loses.
 */
export function noirDiceProfitMultiplier(type: NoirDiceBetType, d1: number, d2: number): number {
  const sum = d1 + d2;
  switch (type) {
    case 'UNDER_7':
      return sum < 7 ? NOIR_DICE_PAYOUTS.UNDER_7 : 0;
    case 'LUCKY_7':
      return sum === 7 ? NOIR_DICE_PAYOUTS.LUCKY_7 : 0;
    case 'OVER_7':
      return sum > 7 ? NOIR_DICE_PAYOUTS.OVER_7 : 0;
    case 'DOUBLES':
      return d1 === d2 ? NOIR_DICE_PAYOUTS.DOUBLES : 0;
    case 'SNAKE_EYES':
      return sum === 2 ? NOIR_DICE_PAYOUTS.SNAKE_EYES : 0;
    case 'BOXCARS':
      return sum === 12 ? NOIR_DICE_PAYOUTS.BOXCARS : 0;
    case 'FIELD':
      if (sum === 2 || sum === 12) return 2;
      return sum === 3 || sum === 4 || sum === 9 || sum === 10 || sum === 11 ? 1 : 0;
  }
}

/** Exact theoretical return-to-player per bet type, enumerated over all 36 outcomes. */
export function noirDiceTheoreticalRtp(type: NoirDiceBetType): number {
  let total = 0;
  for (let a = 1; a <= 6; a++) {
    for (let b = 1; b <= 6; b++) {
      const m = noirDiceProfitMultiplier(type, a, b);
      total += m > 0 ? m + 1 : 0;
    }
  }
  return total / 36;
}

/**
 * Total chips returned for a winning bet: stake + stake × multiplier, with any fraction of
 * a chip rounded in the player's favour. Integer hundredths keep 5 × 4.6 exactly 23.
 */
export function noirDiceTotalReturn(amount: number, profitMultiplier: number): number {
  if (profitMultiplier <= 0) return 0;
  const hundredths = Math.round(profitMultiplier * 100);
  return amount + Math.ceil((amount * hundredths) / 100);
}

export interface NoirDiceBetResult {
  type: NoirDiceBetType;
  amount: number;
  /** Total chips returned (stake + profit on win, 0 on loss). */
  payout: number;
  won: boolean;
}

export interface RollNoirDiceInput extends FairRoundSeedInput {
  bets: readonly NoirDiceBet[];
  maxTotalStake?: number;
}

export interface NoirDiceRollResult {
  dice: [number, number];
  sum: number;
  isDoubles: boolean;
  bets: NoirDiceBetResult[];
  totalWagered: number;
  totalReturned: number;
  netChipDelta: number;
  fairness: ResolvedFairSeed;
}

export type NoirDiceRollResponse =
  | { ok: true; value: NoirDiceRollResult }
  | { ok: false; code: RejectionCode; message: string };

export function settleNoirDiceBets(
  bets: readonly NoirDiceBet[],
  d1: number,
  d2: number
): NoirDiceBetResult[] {
  return bets.map((bet) => {
    const m = noirDiceProfitMultiplier(bet.type, d1, d2);
    return { type: bet.type, amount: bet.amount, payout: noirDiceTotalReturn(bet.amount, m), won: m > 0 };
  });
}

export function rollNoirDice(input: RollNoirDiceInput): NoirDiceRollResponse {
  const { bets } = input;
  if (!Array.isArray(bets) || bets.length === 0) {
    return { ok: false, code: RejectionCode.INVALID_INPUT, message: 'At least one bet is required' };
  }
  let totalWagered = 0;
  for (const bet of bets) {
    if (!NOIR_DICE_BET_TYPES.includes(bet.type)) {
      return { ok: false, code: RejectionCode.INVALID_INPUT, message: `Unknown dice bet: ${String(bet.type)}` };
    }
    if (!Number.isInteger(bet.amount) || bet.amount <= 0) {
      return { ok: false, code: RejectionCode.INVALID_INPUT, message: 'Bet amounts must be positive integers' };
    }
    totalWagered += bet.amount;
  }
  if (input.maxTotalStake !== undefined && totalWagered > input.maxTotalStake) {
    return { ok: false, code: RejectionCode.INSUFFICIENT_CHIPS, message: 'Insufficient chips for dice bets' };
  }

  let fairness: ResolvedFairSeed;
  try {
    fairness = resolveFairSeed(input, 'noir-dice');
  } catch (err) {
    return { ok: false, code: RejectionCode.INVALID_INPUT, message: (err as Error).message };
  }

  const stream = new FairByteStream(fairness.serverSeed, fairness.clientSeed, fairness.nonce);
  const d1 = stream.nextInt(6) + 1;
  const d2 = stream.nextInt(6) + 1;
  const results = settleNoirDiceBets(bets, d1, d2);
  const totalReturned = results.reduce((acc, r) => acc + r.payout, 0);

  return {
    ok: true,
    value: {
      dice: [d1, d2],
      sum: d1 + d2,
      isDoubles: d1 === d2,
      bets: results,
      totalWagered,
      totalReturned,
      netChipDelta: totalReturned - totalWagered,
      fairness,
    },
  };
}
