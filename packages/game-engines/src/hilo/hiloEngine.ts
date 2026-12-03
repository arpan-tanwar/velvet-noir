/**
 * Hi-Lo Ladder: guess whether the next card is higher or lower, climb, and cash out before
 * you miss. Cards come from an endless deck derived from (serverSeed, clientSeed, nonce), so
 * every rung is fixed once the stake is down. Browser-safe and pure.
 *
 * Pot after n rungs = floor(stake × 0.97 × Π (13 / winning ranks)), so the house edge is taken
 * once, not per rung. The figure offered on a button is exactly what that rung pays.
 */
import { FairByteStream, sha256Hex } from '../crypto/pureFairRng';

export const HILO_LIMITS = { minBet: 20, maxBet: 2_000 } as const;
export const HILO_MAX_RUNGS = 8;
export const HILO_MAX_MULTIPLE = 100;
const RETURN_PERCENT = 97n;

export type HiLoGuess = 'higher' | 'lower';
export type HiLoStatus = 'playing' | 'cashed' | 'lost';

export interface HiLoCard {
  /** 2..14, ace high. */
  rank: number;
  suit: 'spades' | 'hearts' | 'diamonds' | 'clubs';
}

export interface HiLoRound {
  stake: number;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  cards: HiLoCard[];
  /** Winning ranks (of 13) for every rung climbed. */
  climbed: number[];
  status: HiLoStatus;
  /** Chips returned if the round ends now (0 once lost). */
  pot: number;
}

export interface HiLoOffer {
  /** Winning ranks out of 13. */
  ways: number;
  /** True when a card of the same rank also wins. */
  orSame: boolean;
  /** Chips this guess takes the pot to. */
  pot: number;
}

const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const;

/** The first `count` cards of a round; the verifier calls this with the revealed seed. */
export function hiLoCards(serverSeed: string, clientSeed: string, nonce: number, count: number): HiLoCard[] {
  const stream = new FairByteStream(serverSeed, `hilo:${clientSeed}`, nonce);
  return Array.from({ length: count }, () => ({ rank: 2 + stream.nextInt(13), suit: SUITS[stream.nextInt(4)]! }));
}

export function hiLoPot(stake: number, climbed: readonly number[]): number {
  let numerator = BigInt(stake) * RETURN_PERCENT;
  let denominator = 100n;
  for (const ways of climbed) {
    numerator *= 13n;
    denominator *= BigInt(ways);
  }
  return Math.min(Number(numerator / denominator), stake * HILO_MAX_MULTIPLE);
}

/** "Or same" is offered except where it could not lose (higher on a 2, lower on an ace). */
export function hiLoOffer(round: HiLoRound, guess: HiLoGuess): HiLoOffer {
  const rank = round.cards[round.cards.length - 1]!.rank;
  const inclusive = guess === 'higher' ? 15 - rank : rank - 1;
  const orSame = inclusive < 13;
  const ways = orSame ? inclusive : 12;
  return { ways, orSame, pot: hiLoPot(round.stake, [...round.climbed, ways]) };
}

export function startHiLo(input: {
  stake: number;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}): HiLoRound {
  if (!Number.isSafeInteger(input.stake) || input.stake <= 0) throw new RangeError('Stake must be a positive integer');
  if (sha256Hex(input.serverSeed) !== input.serverSeedHash) throw new Error('Server seed does not match its commitment');
  return {
    ...input,
    cards: hiLoCards(input.serverSeed, input.clientSeed, input.nonce, 1),
    climbed: [],
    status: 'playing',
    pot: input.stake,
  };
}

export function guessHiLo(round: HiLoRound, guess: HiLoGuess): HiLoRound {
  if (round.status !== 'playing') throw new Error('The round is over');
  const offer = hiLoOffer(round, guess);
  const cards = hiLoCards(round.serverSeed, round.clientSeed, round.nonce, round.cards.length + 1);
  const from = cards[cards.length - 2]!.rank;
  const to = cards[cards.length - 1]!.rank;
  const won = (offer.orSame && to === from) || (guess === 'higher' ? to > from : to < from);
  if (!won) return { ...round, cards, status: 'lost', pot: 0 };
  const climbed = [...round.climbed, offer.ways];
  // The top of the ladder (or the table maximum) pays out by itself.
  const topped = climbed.length >= HILO_MAX_RUNGS || offer.pot >= round.stake * HILO_MAX_MULTIPLE;
  return { ...round, cards, climbed, pot: offer.pot, status: topped ? 'cashed' : 'playing' };
}

/** Takes the pot. Before the first rung there is nothing to take. */
export function cashOutHiLo(round: HiLoRound): HiLoRound {
  if (round.status !== 'playing') throw new Error('The round is over');
  if (round.climbed.length === 0) throw new Error('Climb at least one rung before cashing out');
  return { ...round, status: 'cashed' };
}

/** Closes an abandoned round in the player's favour: the pot, or the stake if nothing was climbed. */
export function settleHiLo(round: HiLoRound): HiLoRound {
  return round.status === 'playing' ? { ...round, status: 'cashed' } : round;
}

/** What a player may see: the server seed only once the round is over. */
export function viewHiLo(round: HiLoRound) {
  const over = round.status !== 'playing';
  return {
    status: round.status,
    stake: round.stake,
    pot: round.pot,
    rungs: round.climbed.length,
    cards: round.cards,
    offers: over ? null : { higher: hiLoOffer(round, 'higher'), lower: hiLoOffer(round, 'lower') },
    serverSeedHash: round.serverSeedHash,
    ...(over ? { serverSeed: round.serverSeed } : {}),
    clientSeed: round.clientSeed,
    nonce: round.nonce,
  };
}
