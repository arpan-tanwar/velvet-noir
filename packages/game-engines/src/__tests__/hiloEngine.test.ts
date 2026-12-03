import { describe, expect, it } from 'vitest';
import { createFairSeedCommitment } from '../crypto/pureFairRng';
import {
  HILO_MAX_MULTIPLE,
  cashOutHiLo,
  guessHiLo,
  hiLoCards,
  hiLoOffer,
  hiLoPot,
  startHiLo,
  viewHiLo,
  type HiLoRound,
} from '../hilo/hiloEngine';

const open = (stake = 100): HiLoRound =>
  startHiLo({ stake, ...createFairSeedCommitment(), clientSeed: 'tester', nonce: 1 });
const at = (rank: number, stake = 100): HiLoRound => ({ ...open(stake), cards: [{ rank, suit: 'spades' }] });

describe('Hi-Lo ladder', () => {
  it('returns at most 97% on any single rung, and never offers a certain win', () => {
    for (let rank = 2; rank <= 14; rank++) {
      for (const guess of ['higher', 'lower'] as const) {
        const offer = hiLoOffer(at(rank, 1_000), guess);
        expect(offer.ways).toBeGreaterThan(0);
        expect(offer.ways).toBeLessThan(13);
        const rtp = (offer.ways / 13) * (offer.pot / 1_000);
        expect(rtp).toBeLessThanOrEqual(0.97);
        expect(rtp).toBeGreaterThan(0.96);
      }
    }
  });

  it('takes the edge once and caps the pot', () => {
    expect(hiLoPot(1_300, [1])).toBe(16_393);
    expect(hiLoPot(100, [1, 1, 1])).toBe(100 * HILO_MAX_MULTIPLE);
  });

  it('plays exactly the cards the commitment fixes', () => {
    let round = open();
    const expected = hiLoCards(round.serverSeed, 'tester', 1, 9);
    while (round.status === 'playing') {
      round = guessHiLo(round, round.cards.at(-1)!.rank <= 8 ? 'higher' : 'lower');
    }
    expect(round.cards).toEqual(expected.slice(0, round.cards.length));
    expect(viewHiLo(round).serverSeed).toBe(round.serverSeed);
  });

  it('hides the seed while open and refuses an unearned cash out', () => {
    const round = open();
    expect(viewHiLo(round)).not.toHaveProperty('serverSeed');
    expect(() => cashOutHiLo(round)).toThrow();
    expect(() => startHiLo({ ...round, serverSeedHash: 'f'.repeat(64) })).toThrow();
  });
});
