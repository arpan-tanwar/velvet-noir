import { CardRank, CardSuit, ProtoCard } from '@velvet-noir/shared-protocol';

export interface WebSeatClientSeedInput {
  seatIndex: number;
  playerId: string;
  clientSeed: string;
}

export interface WebVerifyShuffleInput {
  serverSeedHex: string;
  expectedServerSeedHash: string;
  seatedClientSeeds: readonly WebSeatClientSeedInput[];
  nonce: number;
  observedDeck: readonly ProtoCard[];
}

export interface WebVerifyShuffleResult {
  valid: boolean;
  commitmentMatched: boolean;
  deckMatched: boolean;
  recomputedHash: string;
  recomputedDeck: ProtoCard[];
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

function createOrderedDeckPure(): ProtoCard[] {
  const deck: ProtoCard[] = [];
  for (const suit of ORDERED_SUITS) {
    for (const rank of ORDERED_RANKS) {
      deck.push({ rank, suit, faceUp: false });
    }
  }
  return deck;
}

function sanitizeSeedPure(rawSeed: string | undefined, fallback: string): string {
  const trimmed = (rawSeed ?? '').trim();
  return trimmed.length === 0 ? fallback : trimmed.slice(0, 64);
}

function toHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function concatenateClientSeedsWeb(
  seatedSeeds: readonly WebSeatClientSeedInput[]
): string {
  const enc = new TextEncoder();
  const ordered = [...seatedSeeds].sort((a, b) => a.seatIndex - b.seatIndex);
  return ordered
    .map((entry) => {
      const seed = sanitizeSeedPure(entry.clientSeed, `seat-${entry.seatIndex}-default`);
      const byteLen = enc.encode(seed).byteLength;
      return `${entry.seatIndex}:${byteLen}:${seed}`;
    })
    .join('|');
}

/**
 * Browser-safe WebCrypto SHA-256 + HMAC-SHA512 Provably Fair shuffle verifier.
 */
export async function verifyFairShuffleWeb(
  input: WebVerifyShuffleInput
): Promise<WebVerifyShuffleResult> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WebCrypto SubtleCrypto is unavailable in this environment');
  }

  const normalizedServerSeed = input.serverSeedHex.trim().toLowerCase();
  const enc = new TextEncoder();

  const hashBuf = await subtle.digest('SHA-256', enc.encode(normalizedServerSeed));
  const recomputedHash = toHex(hashBuf);
  const commitmentMatched =
    recomputedHash === input.expectedServerSeedHash.trim().toLowerCase();

  const concatenatedClientSeeds = concatenateClientSeedsWeb(input.seatedClientSeeds);
  const hmacKey = await subtle.importKey(
    'raw',
    enc.encode(normalizedServerSeed),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );

  let counter = 0;
  let block = new Uint8Array(0);
  let offset = 0;

  const nextByte = async (): Promise<number> => {
    if (offset >= block.length) {
      const msg = `${normalizedServerSeed}:${concatenatedClientSeeds}:${input.nonce}:${counter}`;
      const sig = await subtle.sign('HMAC', hmacKey, enc.encode(msg));
      block = new Uint8Array(sig);
      counter += 1;
      offset = 0;
    }
    const b = block[offset];
    offset += 1;
    return b;
  };

  const deck = createOrderedDeckPure();
  for (let i = deck.length - 1; i >= 1; i--) {
    const range = i + 1;
    const limit = 256 - (256 % range);
    let byte = await nextByte();
    while (byte >= limit) {
      byte = await nextByte();
    }
    const j = byte % range;
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }

  const deckMatched =
    deck.length === input.observedDeck.length &&
    deck.every(
      (c, idx) =>
        c.rank === input.observedDeck[idx]?.rank &&
        c.suit === input.observedDeck[idx]?.suit
    );

  return {
    valid: commitmentMatched && deckMatched,
    commitmentMatched,
    deckMatched,
    recomputedHash,
    recomputedDeck: deck,
  };
}
