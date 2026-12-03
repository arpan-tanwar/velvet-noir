import { RejectionCode } from '@velvet-noir/shared-protocol';
import { FairByteStream, FairRoundSeedInput, ResolvedFairSeed, resolveFairSeed } from '../crypto/pureFairRng';

/**
 * Punto Banco Baccarat (8-deck shoe, standard tableau third-card rules).
 *
 * Browser-safe & pure: no `node:crypto`. Each coup is dealt from a freshly shuffled
 * 8-deck shoe (continuous-shuffler model) driven by a provably-fair SHA-256 byte stream.
 */

export type BaccaratSuit = 'SPADES' | 'HEARTS' | 'DIAMONDS' | 'CLUBS';
export type BaccaratRank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface BaccaratCard {
  rank: BaccaratRank;
  suit: BaccaratSuit;
}

export type BaccaratBetType = 'PLAYER' | 'BANKER' | 'TIE' | 'PLAYER_PAIR' | 'BANKER_PAIR';
export type BaccaratWinner = 'PLAYER' | 'BANKER' | 'TIE';

export interface BaccaratBet {
  type: BaccaratBetType;
  amount: number;
}

export const BACCARAT_NUM_DECKS = 8;

/** Profit multipliers (winnings per 1 chip staked, stake returned on top). */
export const BACCARAT_PAYOUTS: Readonly<Record<BaccaratBetType, number>> = {
  PLAYER: 1,
  BANKER: 0.95,
  TIE: 8,
  PLAYER_PAIR: 11,
  BANKER_PAIR: 11,
};

export const BACCARAT_BET_TYPES: readonly BaccaratBetType[] = [
  'PLAYER',
  'BANKER',
  'TIE',
  'PLAYER_PAIR',
  'BANKER_PAIR',
];

const SUITS: readonly BaccaratSuit[] = ['SPADES', 'HEARTS', 'DIAMONDS', 'CLUBS'];
const RANKS: readonly BaccaratRank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function baccaratCardValue(card: BaccaratCard): number {
  if (card.rank === 'A') return 1;
  if (card.rank === '10' || card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') return 0;
  return Number(card.rank);
}

export function baccaratHandTotal(cards: readonly BaccaratCard[]): number {
  return cards.reduce((acc, c) => acc + baccaratCardValue(c), 0) % 10;
}

export function createBaccaratShoe(numDecks = BACCARAT_NUM_DECKS): BaccaratCard[] {
  const shoe: BaccaratCard[] = [];
  for (let d = 0; d < numDecks; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) shoe.push({ rank, suit });
    }
  }
  return shoe;
}

/**
 * Banker drawing rule when the Player drew a third card.
 * `playerThirdValue` is the baccarat value (0-9) of the Player's third card.
 */
export function bankerShouldDraw(bankerTotal: number, playerThirdValue: number | null): boolean {
  if (playerThirdValue === null) return bankerTotal <= 5;
  switch (bankerTotal) {
    case 0:
    case 1:
    case 2:
      return true;
    case 3:
      return playerThirdValue !== 8;
    case 4:
      return playerThirdValue >= 2 && playerThirdValue <= 7;
    case 5:
      return playerThirdValue >= 4 && playerThirdValue <= 7;
    case 6:
      return playerThirdValue === 6 || playerThirdValue === 7;
    default:
      return false;
  }
}

export interface BaccaratCoup {
  playerCards: BaccaratCard[];
  bankerCards: BaccaratCard[];
  playerTotal: number;
  bankerTotal: number;
  winner: BaccaratWinner;
  isNatural: boolean;
  playerPair: boolean;
  bankerPair: boolean;
}

/**
 * Plays a coup by drawing cards in order from `draw` (P, B, P, B, then third cards).
 * Pure & deterministic — used by `playBaccaratRound` and by tests with fixed sequences.
 */
export function playBaccaratCoup(draw: () => BaccaratCard): BaccaratCoup {
  const playerCards: BaccaratCard[] = [draw()];
  const bankerCards: BaccaratCard[] = [draw()];
  playerCards.push(draw());
  bankerCards.push(draw());

  let playerTotal = baccaratHandTotal(playerCards);
  let bankerTotal = baccaratHandTotal(bankerCards);
  const isNatural = playerTotal >= 8 || bankerTotal >= 8;

  if (!isNatural) {
    let playerThirdValue: number | null = null;
    if (playerTotal <= 5) {
      const third = draw();
      playerCards.push(third);
      playerThirdValue = baccaratCardValue(third);
      playerTotal = baccaratHandTotal(playerCards);
    }
    if (bankerShouldDraw(bankerTotal, playerThirdValue)) {
      bankerCards.push(draw());
      bankerTotal = baccaratHandTotal(bankerCards);
    }
  }

  const winner: BaccaratWinner =
    playerTotal > bankerTotal ? 'PLAYER' : bankerTotal > playerTotal ? 'BANKER' : 'TIE';

  return {
    playerCards,
    bankerCards,
    playerTotal,
    bankerTotal,
    winner,
    isNatural,
    playerPair: playerCards[0].rank === playerCards[1].rank,
    bankerPair: bankerCards[0].rank === bankerCards[1].rank,
  };
}

export interface BaccaratBetResult {
  type: BaccaratBetType;
  amount: number;
  /** Total chips returned to the player for this bet (stake + winnings, stake on push, 0 on loss). */
  payout: number;
  outcome: 'WIN' | 'LOSE' | 'PUSH';
}

/**
 * Banker wins pay 0.95:1. Chips are whole, so Banker is staked in steps of 20: every stake
 * then pays exactly 19/20, never a rounded-down (higher-commission) amount.
 */
export const BACCARAT_BANKER_STEP = 20;

/** Settles a single bet against a finished coup. */
export function settleBaccaratBet(bet: BaccaratBet, coup: BaccaratCoup): BaccaratBetResult {
  const { amount, type } = bet;
  const win = (profit: number): BaccaratBetResult => ({ type, amount, payout: amount + profit, outcome: 'WIN' });
  const lose: BaccaratBetResult = { type, amount, payout: 0, outcome: 'LOSE' };
  const push: BaccaratBetResult = { type, amount, payout: amount, outcome: 'PUSH' };

  switch (type) {
    case 'PLAYER':
      if (coup.winner === 'TIE') return push;
      return coup.winner === 'PLAYER' ? win(amount) : lose;
    case 'BANKER':
      if (coup.winner === 'TIE') return push;
      return coup.winner === 'BANKER' ? win((amount * 19) / 20) : lose;
    case 'TIE':
      return coup.winner === 'TIE' ? win(amount * 8) : lose;
    case 'PLAYER_PAIR':
      return coup.playerPair ? win(amount * 11) : lose;
    case 'BANKER_PAIR':
      return coup.bankerPair ? win(amount * 11) : lose;
  }
}

export interface PlayBaccaratRoundInput extends FairRoundSeedInput {
  bets: readonly BaccaratBet[];
  /** Optional cap on total stake (e.g. the player's chip balance). */
  maxTotalStake?: number;
}

export interface BaccaratRoundResult extends BaccaratCoup {
  bets: BaccaratBetResult[];
  totalWagered: number;
  totalReturned: number;
  netChipDelta: number;
  fairness: ResolvedFairSeed;
}

export type BaccaratRoundResponse =
  | { ok: true; value: BaccaratRoundResult }
  | { ok: false; code: RejectionCode; message: string };

export function validateBaccaratBets(
  bets: readonly BaccaratBet[],
  maxTotalStake?: number
): { ok: true; totalWagered: number } | { ok: false; code: RejectionCode; message: string } {
  if (!Array.isArray(bets) || bets.length === 0) {
    return { ok: false, code: RejectionCode.INVALID_INPUT, message: 'At least one bet is required' };
  }
  let totalWagered = 0;
  for (const bet of bets) {
    if (!BACCARAT_BET_TYPES.includes(bet.type)) {
      return { ok: false, code: RejectionCode.INVALID_INPUT, message: `Unknown baccarat bet: ${String(bet.type)}` };
    }
    if (!Number.isInteger(bet.amount) || bet.amount <= 0) {
      return { ok: false, code: RejectionCode.INVALID_INPUT, message: 'Bet amounts must be positive integers' };
    }
    if (bet.type === 'BANKER' && bet.amount % BACCARAT_BANKER_STEP !== 0) {
      return {
        ok: false,
        code: RejectionCode.INVALID_INPUT,
        message: `Banker stakes go in steps of ${BACCARAT_BANKER_STEP}`,
      };
    }
    totalWagered += bet.amount;
  }
  if (maxTotalStake !== undefined && totalWagered > maxTotalStake) {
    return { ok: false, code: RejectionCode.INSUFFICIENT_CHIPS, message: 'Insufficient chips for baccarat bets' };
  }
  return { ok: true, totalWagered };
}

/**
 * Deals and settles one Punto Banco coup from a fresh, provably-fair shuffled 8-deck shoe.
 * Pass `serverSeed` + `serverSeedHash` to honour a hash published before the bets closed.
 */
export function playBaccaratRound(input: PlayBaccaratRoundInput): BaccaratRoundResponse {
  const validation = validateBaccaratBets(input.bets, input.maxTotalStake);
  if (!validation.ok) return validation;

  let fairness: ResolvedFairSeed;
  try {
    fairness = resolveFairSeed(input, 'baccarat');
  } catch (err) {
    return { ok: false, code: RejectionCode.INVALID_INPUT, message: (err as Error).message };
  }

  const stream = new FairByteStream(fairness.serverSeed, fairness.clientSeed, fairness.nonce);
  const shoe = createBaccaratShoe();
  let cursor = 0;
  // Lazy (partial) Fisher-Yates: each draw picks uniformly from the remaining shoe.
  const draw = (): BaccaratCard => {
    const j = cursor + stream.nextInt(shoe.length - cursor);
    const tmp = shoe[cursor];
    shoe[cursor] = shoe[j];
    shoe[j] = tmp;
    return shoe[cursor++];
  };

  const coup = playBaccaratCoup(draw);
  const bets = input.bets.map((b) => settleBaccaratBet(b, coup));
  const totalReturned = bets.reduce((acc, b) => acc + b.payout, 0);

  return {
    ok: true,
    value: {
      ...coup,
      bets,
      totalWagered: validation.totalWagered,
      totalReturned,
      netChipDelta: totalReturned - validation.totalWagered,
      fairness,
    },
  };
}
