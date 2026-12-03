import { CardRank, CardSuit, ProtoCard } from '@velvet-noir/shared-protocol';
import { bytesToHex, hmacSha512Bytes, sha256Hex } from './pureFairRng';

export interface SeatClientSeedInput {
  seatIndex: number;
  playerId: string;
  clientSeed: string;
}

export interface GeneratedServerSeed {
  serverSeedBytes: Uint8Array;
  serverSeedHex: string;
  serverSeedHash: string;
}

export interface ProvablyFairShuffleResult {
  deck: ProtoCard[];
  serverSeedHex: string;
  serverSeedHash: string;
  concatenatedClientSeeds: string;
  nonce: number;
  bytesConsumed: number;
  rejectedBytes: number;
  digestBlocksComputed: number;
}

export interface VerifyShuffleInput {
  serverSeedHex: string;
  expectedServerSeedHash: string;
  seatedClientSeeds: readonly SeatClientSeedInput[];
  nonce: number;
  observedDeck: readonly ProtoCard[];
}

export interface VerifyShuffleResult {
  valid: boolean;
  commitmentMatched: boolean;
  deckMatched: boolean;
  recomputedDeck: ProtoCard[];
  recomputedHash: string;
}

const ORDERED_SUITS: readonly CardSuit[] = [
  CardSuit.SPADES,
  CardSuit.HEARTS,
  CardSuit.DIAMONDS,
  CardSuit.CLUBS,
];

const ORDERED_RANKS: readonly CardRank[] = [
  CardRank.RANK_2,
  CardRank.RANK_3,
  CardRank.RANK_4,
  CardRank.RANK_5,
  CardRank.RANK_6,
  CardRank.RANK_7,
  CardRank.RANK_8,
  CardRank.RANK_9,
  CardRank.RANK_10,
  CardRank.RANK_J,
  CardRank.RANK_Q,
  CardRank.RANK_K,
  CardRank.RANK_A,
];

/**
 * Returns the canonical unshuffled 52-card deck in deterministic order.
 */
export function createOrderedDeck(): ProtoCard[] {
  const deck: ProtoCard[] = [];
  for (const suit of ORDERED_SUITS) {
    for (const rank of ORDERED_RANKS) {
      deck.push({ rank, suit, faceUp: false });
    }
  }
  return deck;
}

/**
 * Generates a 256-bit (32-byte) cryptographic server seed from hardware entropy
 * and computes its SHA-256 commitment hash C = SHA256(server_seed).
 */
export function generateServerSeed(): GeneratedServerSeed {
  const serverSeedBytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(serverSeedBytes);
  const serverSeedHex = bytesToHex(serverSeedBytes);
  const serverSeedHash = hashServerSeed(serverSeedHex);
  return {
    serverSeedBytes,
    serverSeedHex,
    serverSeedHash,
  };
}

/**
 * Computes the SHA-256 commitment hash of the 256-bit server_seed hex string.
 */
export function hashServerSeed(serverSeedHex: string): string {
  return sha256Hex(serverSeedHex);
}

/**
 * Sanitizes a user-provided client_seed to single-line bounded printable UTF-8 (max 64 chars).
 */
export function sanitizeClientSeed(rawSeed: string | undefined, fallback: string): string {
  const trimmed = (rawSeed ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  if (trimmed.length === 0) {
    return fallback;
  }
  return trimmed.slice(0, 64);
}

const UTF8 = new TextEncoder();

/**
 * Concatenates seated client seeds in ascending seat_index order with unambiguous
 * length-prefixed framing so boundary collisions (e.g. "ab"+"c" vs "a"+"bc") are impossible.
 */
export function concatenateClientSeeds(
  seatedSeeds: readonly SeatClientSeedInput[]
): string {
  const ordered = [...seatedSeeds].sort((a, b) => a.seatIndex - b.seatIndex);
  return ordered
    .map((entry) => {
      const seed = sanitizeClientSeed(
        entry.clientSeed,
        `seat-${entry.seatIndex}-default`
      );
      const byteLen = UTF8.encode(seed).byteLength;
      return `${entry.seatIndex}:${byteLen}:${seed}`;
    })
    .join('|');
}

/**
 * Deterministic HMAC-SHA512 digest byte stream:
 *   D_counter = HMAC-SHA512(key = server_seed, msg = server_seed || ":" || S_clients || ":" || nonce || ":" || counter)
 *
 * Emits 64 cryptographic bytes per counter increment on demand.
 */
export class HmacSha512DigestStream {
  private readonly serverSeedHex: string;
  private readonly keyBytes: Uint8Array;
  private readonly concatenatedSeeds: string;
  private readonly nonce: number;
  private counter = 0;
  private currentBlock: Uint8Array = new Uint8Array(0);
  private offset = 0;
  public bytesConsumed = 0;
  public digestBlocksComputed = 0;

  constructor(serverSeedHex: string, concatenatedSeeds: string, nonce: number) {
    this.serverSeedHex = serverSeedHex;
    this.keyBytes = UTF8.encode(serverSeedHex);
    this.concatenatedSeeds = concatenatedSeeds;
    this.nonce = nonce;
  }

  public nextByte(): number {
    if (this.offset >= this.currentBlock.length) {
      const message = `${this.serverSeedHex}:${this.concatenatedSeeds}:${this.nonce}:${this.counter}`;
      this.currentBlock = hmacSha512Bytes(this.keyBytes, UTF8.encode(message));
      this.counter += 1;
      this.digestBlocksComputed += 1;
      this.offset = 0;
    }
    const byte = this.currentBlock[this.offset]!;
    this.offset += 1;
    this.bytesConsumed += 1;
    return byte;
  }
}

/**
 * Performs an unbiased Fisher-Yates permutation of a 52-card deck driven by an
 * HMAC-SHA512 digest stream over (server_seed, seated client_seeds, nonce).
 *
 * Modulo bias is eliminated via rejection sampling: for step range k = i + 1 (2 <= k <= 52),
 * any byte >= 256 - (256 % k) is discarded and re-sampled from the stream.
 */
export function provablyFairShuffle(
  serverSeedHex: string,
  seatedClientSeeds: readonly SeatClientSeedInput[],
  nonce: number
): ProvablyFairShuffleResult {
  if (!/^[0-9a-f]{64}$/i.test(serverSeedHex)) {
    throw new Error('serverSeedHex must be a 256-bit (64-char hex) string');
  }
  if (!Number.isInteger(nonce) || nonce < 0) {
    throw new Error('nonce must be a non-negative integer');
  }

  const normalizedServerSeed = serverSeedHex.toLowerCase();
  const serverSeedHash = hashServerSeed(normalizedServerSeed);
  const concatenatedClientSeeds = concatenateClientSeeds(seatedClientSeeds);
  const stream = new HmacSha512DigestStream(
    normalizedServerSeed,
    concatenatedClientSeeds,
    nonce
  );

  const deck = createOrderedDeck();
  let rejectedBytes = 0;

  for (let i = deck.length - 1; i >= 1; i--) {
    const range = i + 1;
    const limit = 256 - (256 % range);

    let byte = stream.nextByte();
    while (byte >= limit) {
      rejectedBytes += 1;
      byte = stream.nextByte();
    }

    const j = byte % range;
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }

  return {
    deck,
    serverSeedHash,
    serverSeedHex: normalizedServerSeed,
    concatenatedClientSeeds,
    nonce,
    bytesConsumed: stream.bytesConsumed,
    rejectedBytes,
    digestBlocksComputed: stream.digestBlocksComputed,
  };
}

/**
 * Verifies a completed hand's Provably Fair commitment and deck order.
 */
export function verifyFairShuffle(input: VerifyShuffleInput): VerifyShuffleResult {
  const recomputedHash = hashServerSeed(input.serverSeedHex.toLowerCase());
  const commitmentMatched =
    recomputedHash === input.expectedServerSeedHash.toLowerCase();

  const recomputed = provablyFairShuffle(
    input.serverSeedHex,
    input.seatedClientSeeds,
    input.nonce
  );

  const deckMatched =
    recomputed.deck.length === input.observedDeck.length &&
    recomputed.deck.every(
      (card, idx) =>
        card.rank === input.observedDeck[idx]?.rank &&
        card.suit === input.observedDeck[idx]?.suit
    );

  return {
    valid: commitmentMatched && deckMatched,
    commitmentMatched,
    deckMatched,
    recomputedDeck: recomputed.deck,
    recomputedHash,
  };
}

/**
 * Performs an unbiased Fisher-Yates permutation of an N-deck shoe (e.g. 6 decks = 312 cards)
 * using 16-bit rejection sampling on the HMAC-SHA512 digest stream.
 */
export function provablyFairShuffleShoe(
  serverSeedHex: string,
  seatedClientSeeds: readonly SeatClientSeedInput[],
  nonce: number,
  numDecks = 6
): ProvablyFairShuffleResult {
  if (!/^[0-9a-f]{64}$/i.test(serverSeedHex)) {
    throw new Error('serverSeedHex must be a 256-bit (64-char hex) string');
  }
  if (!Number.isInteger(nonce) || nonce < 0) {
    throw new Error('nonce must be a non-negative integer');
  }
  if (!Number.isInteger(numDecks) || numDecks < 1 || numDecks > 12) {
    throw new Error('numDecks must be an integer between 1 and 12');
  }

  const normalizedServerSeed = serverSeedHex.toLowerCase();
  const serverSeedHash = hashServerSeed(normalizedServerSeed);
  const concatenatedClientSeeds = concatenateClientSeeds(seatedClientSeeds);
  const stream = new HmacSha512DigestStream(
    normalizedServerSeed,
    concatenatedClientSeeds,
    nonce
  );

  const deck: ProtoCard[] = [];
  for (let d = 0; d < numDecks; d++) {
    deck.push(...createOrderedDeck());
  }

  let rejectedBytes = 0;
  for (let i = deck.length - 1; i >= 1; i--) {
    const range = i + 1;
    const limit = 65536 - (65536 % range);

    let val = (stream.nextByte() << 8) | stream.nextByte();
    while (val >= limit) {
      rejectedBytes += 2;
      val = (stream.nextByte() << 8) | stream.nextByte();
    }

    const j = val % range;
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }

  return {
    deck,
    serverSeedHash,
    serverSeedHex: normalizedServerSeed,
    concatenatedClientSeeds,
    nonce,
    bytesConsumed: stream.bytesConsumed,
    rejectedBytes,
    digestBlocksComputed: stream.digestBlocksComputed,
  };
}
