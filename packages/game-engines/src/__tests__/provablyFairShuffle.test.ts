import { describe, expect, it } from 'vitest';
import {
  concatenateClientSeeds,
  createOrderedDeck,
  generateServerSeed,
  hashServerSeed,
  provablyFairShuffle,
  verifyFairShuffle,
} from '../crypto/provablyFairShuffle';

describe('Provably Fair Cryptographic Shuffle (HMAC-SHA512 + Fisher-Yates)', () => {
  it('generates a 256-bit server_seed and matching SHA-256 commitment hash', () => {
    const s1 = generateServerSeed();
    const s2 = generateServerSeed();

    expect(s1.serverSeedBytes).toHaveLength(32); // 256 bits
    expect(s1.serverSeedHex).toMatch(/^[0-9a-f]{64}$/);
    expect(s1.serverSeedHash).toMatch(/^[0-9a-f]{64}$/);
    expect(s1.serverSeedHash).toBe(hashServerSeed(s1.serverSeedHex));
    expect(s1.serverSeedHex).not.toBe(s2.serverSeedHex);
  });

  it('produces an exact 52-card bijection and verifies deterministically with client_seeds', () => {
    const { serverSeedHex, serverSeedHash } = generateServerSeed();
    const seats = [
      { seatIndex: 3, playerId: 'p4', clientSeed: 'delta' },
      { seatIndex: 0, playerId: 'p1', clientSeed: 'alpha' },
      { seatIndex: 1, playerId: 'p2', clientSeed: 'beta' },
    ];

    const res1 = provablyFairShuffle(serverSeedHex, seats, 7);
    const res2 = provablyFairShuffle(serverSeedHex, [...seats].reverse(), 7);

    // Order of input array must normalize by seatIndex ascending
    expect(res1.deck).toEqual(res2.deck);
    expect(res1.deck).toHaveLength(52);

    // Exact bijection of all 52 unique cards
    const keys = new Set(res1.deck.map((c) => `${c.rank}-${c.suit}`));
    expect(keys.size).toBe(52);

    // Changing any client_seed or nonce changes the shuffle completely
    const altered = provablyFairShuffle(
      serverSeedHex,
      [
        { seatIndex: 0, playerId: 'p1', clientSeed: 'alpha-modified' },
        { seatIndex: 1, playerId: 'p2', clientSeed: 'beta' },
        { seatIndex: 3, playerId: 'p4', clientSeed: 'delta' },
      ],
      7
    );
    expect(altered.deck).not.toEqual(res1.deck);

    const nextNonce = provablyFairShuffle(serverSeedHex, seats, 8);
    expect(nextNonce.deck).not.toEqual(res1.deck);

    // Verify helper checks both SHA-256 commitment and deterministic deck reconstruction
    const verification = verifyFairShuffle({
      serverSeedHex,
      expectedServerSeedHash: serverSeedHash,
      seatedClientSeeds: seats,
      nonce: 7,
      observedDeck: res1.deck,
    });
    expect(verification.valid).toBe(true);
    expect(verification.commitmentMatched).toBe(true);
    expect(verification.deckMatched).toBe(true);

    // Tampered observed deck fails verification
    const tamperedDeck = [...res1.deck];
    [tamperedDeck[0], tamperedDeck[1]] = [tamperedDeck[1], tamperedDeck[0]];
    const tamperedVerification = verifyFairShuffle({
      serverSeedHex,
      expectedServerSeedHash: serverSeedHash,
      seatedClientSeeds: seats,
      nonce: 7,
      observedDeck: tamperedDeck,
    });
    expect(tamperedVerification.valid).toBe(false);
    expect(tamperedVerification.deckMatched).toBe(false);
  });

  it('prevents seed-boundary concatenation collisions across seat boundaries', () => {
    const c1 = concatenateClientSeeds([
      { seatIndex: 0, playerId: 'p1', clientSeed: 'ab' },
      { seatIndex: 1, playerId: 'p2', clientSeed: 'c' },
    ]);
    const c2 = concatenateClientSeeds([
      { seatIndex: 0, playerId: 'p1', clientSeed: 'a' },
      { seatIndex: 1, playerId: 'p2', clientSeed: 'bc' },
    ]);
    expect(c1).not.toBe(c2);
  });

  it('exhibits statistical uniformity at index 0 across 52 positions (zero modulo bias)', () => {
    const ordered = createOrderedDeck();
    const aceOfSpades = ordered.find((c) => c.rank === 14 && c.suit === 1)!;
    const { serverSeedHex } = generateServerSeed();
    const counts = new Array<number>(52).fill(0);

    const trials = 5200;
    for (let nonce = 0; nonce < trials; nonce++) {
      const { deck } = provablyFairShuffle(
        serverSeedHex,
        [{ seatIndex: 0, playerId: 'p1', clientSeed: 'stat-test' }],
        nonce
      );
      const pos = deck.findIndex(
        (c) => c.rank === aceOfSpades.rank && c.suit === aceOfSpades.suit
      );
      counts[pos] += 1;
    }

    // Chi-squared goodness-of-fit test (df=51, expected=100 per bin, 99.9% critical value ~88)
    const expected = trials / 52;
    let chiSq = 0;
    for (const c of counts) {
      chiSq += ((c - expected) * (c - expected)) / expected;
    }
    expect(chiSq).toBeLessThan(95);
  });
});

describe('client seed control characters (server, browser and mini-games agree)', () => {
  it('replaces newlines / control characters with a space everywhere a seed is mixed in', async () => {
    const { sanitizeClientSeed } = await import('../crypto/provablyFairShuffle');
    const { sanitizeClientSeedWeb, concatenateClientSeedsWeb } = await import('../crypto/verifyFairWeb');
    const { resolveFairSeed } = await import('../crypto/pureFairRng');
    const raw = 'line one\r\nline\ttwo\u0000';
    expect(sanitizeClientSeed(raw, 'fb')).toBe('line one line two');
    expect(sanitizeClientSeedWeb(raw, 'fb')).toBe('line one line two');
    expect(resolveFairSeed({ clientSeed: raw }, 'fb').clientSeed).toBe('line one line two');
    const seats = [{ seatIndex: 0, playerId: 'p', clientSeed: raw }];
    expect(concatenateClientSeedsWeb(seats)).toBe(concatenateClientSeeds(seats));
  });
});
