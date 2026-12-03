import { CardRank, CardSuit, ProtoCard } from '@velvet-noir/shared-protocol';
import { NOIR_REEL_STRIP, type SlotSymbol } from '../roulette-slots/slotSymbols';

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
  deckCount?: number;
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

function createOrderedDeckPure(deckCount = 1): ProtoCard[] {
  const deck: ProtoCard[] = [];
  for (let d = 0; d < deckCount; d++) {
    for (const suit of ORDERED_SUITS) {
      for (const rank of ORDERED_RANKS) {
        deck.push({ rank, suit, faceUp: false });
      }
    }
  }
  return deck;
}

/**
 * Browser twin of the server's `sanitizeClientSeed`: control characters (newlines, tabs,
 * NUL, DEL) become a space, then trim and cap at 64 UTF-16 units. Must stay byte-for-byte
 * identical to the server, or a seed typed with a newline would replay a different deck.
 */
export function sanitizeClientSeedWeb(rawSeed: string | undefined, fallback: string): string {
  const trimmed = (rawSeed ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  return trimmed.length === 0 ? fallback : trimmed.slice(0, 64);
}

const sanitizeSeedPure = sanitizeClientSeedWeb;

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

async function openHmacSha512Session(
  serverSeedHex: string,
  expectedServerSeedHash: string,
  seedString: string,
  nonce: number
): Promise<{
  commitmentMatched: boolean;
  recomputedHash: string;
  nextByte: () => Promise<number>;
}> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WebCrypto SubtleCrypto is unavailable in this environment');
  }
  const normalizedServerSeed = serverSeedHex.trim().toLowerCase();
  const enc = new TextEncoder();
  const hashBuf = await subtle.digest('SHA-256', enc.encode(normalizedServerSeed));
  const recomputedHash = toHex(hashBuf);
  const commitmentMatched =
    recomputedHash === expectedServerSeedHash.trim().toLowerCase();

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
      const msg = `${normalizedServerSeed}:${seedString}:${nonce}:${counter}`;
      const sig = await subtle.sign('HMAC', hmacKey, enc.encode(msg));
      block = new Uint8Array(sig);
      counter += 1;
      offset = 0;
    }
    const b = block[offset];
    offset += 1;
    return b;
  };

  return { commitmentMatched, recomputedHash, nextByte };
}

/**
 * Browser-safe WebCrypto SHA-256 + HMAC-SHA512 Provably Fair shuffle verifier.
 * Supports single-deck (52) and multi-deck shoes (e.g. 312 for 6-deck Blackjack).
 */
export async function verifyFairShuffleWeb(
  input: WebVerifyShuffleInput
): Promise<WebVerifyShuffleResult> {
  const concatenatedClientSeeds = concatenateClientSeedsWeb(input.seatedClientSeeds);
  const { commitmentMatched, recomputedHash, nextByte } = await openHmacSha512Session(
    input.serverSeedHex,
    input.expectedServerSeedHash,
    concatenatedClientSeeds,
    input.nonce
  );

  const deckCount =
    input.deckCount ??
    (input.observedDeck.length > 52 && input.observedDeck.length % 52 === 0
      ? input.observedDeck.length / 52
      : 1);
  const deck = createOrderedDeckPure(deckCount);
  if (deckCount > 1) {
    for (let i = deck.length - 1; i >= 1; i--) {
      const range = i + 1;
      const limit = 65536 - (65536 % range);
      let val = ((await nextByte()) << 8) | (await nextByte());
      while (val >= limit) {
        val = ((await nextByte()) << 8) | (await nextByte());
      }
      const j = val % range;
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
  } else {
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

export interface WebVerifyRouletteResult {
  commitmentMatched: boolean;
  recomputedHash: string;
  winningNumber: number;
  outcomeMatched: boolean | null;
}

export async function verifyFairRouletteWeb(input: {
  serverSeedHex: string;
  expectedServerSeedHash: string;
  seatedClientSeeds: readonly WebSeatClientSeedInput[];
  nonce: number;
  observedNumber?: number;
}): Promise<WebVerifyRouletteResult> {
  const concat = concatenateClientSeedsWeb(input.seatedClientSeeds);
  const { commitmentMatched, recomputedHash, nextByte } = await openHmacSha512Session(
    input.serverSeedHex,
    input.expectedServerSeedHash,
    concat,
    input.nonce
  );
  const limit = 256 - (256 % 37);
  let b = await nextByte();
  while (b >= limit) b = await nextByte();
  const winningNumber = b % 37;
  return {
    commitmentMatched,
    recomputedHash,
    winningNumber,
    outcomeMatched: input.observedNumber === undefined ? null : winningNumber === input.observedNumber,
  };
}

export interface WebVerifySlotsResult {
  commitmentMatched: boolean;
  recomputedHash: string;
  reels: [SlotSymbol, SlotSymbol, SlotSymbol];
  outcomeMatched: boolean | null;
}

export async function verifyFairSlotsWeb(input: {
  serverSeedHex: string;
  expectedServerSeedHash: string;
  clientSeed: string;
  nonce: number;
  observedReels?: readonly string[];
}): Promise<WebVerifySlotsResult> {
  const { commitmentMatched, recomputedHash, nextByte } = await openHmacSha512Session(
    input.serverSeedHex,
    input.expectedServerSeedHash,
    sanitizeSeedPure(input.clientSeed, ''),
    input.nonce
  );
  const stripLen = NOIR_REEL_STRIP.length;
  const limit = 256 - (256 % stripLen);
  const pick = async (): Promise<SlotSymbol> => {
    let b = await nextByte();
    while (b >= limit) b = await nextByte();
    return NOIR_REEL_STRIP[b % stripLen]!;
  };
  const reels: [SlotSymbol, SlotSymbol, SlotSymbol] = [await pick(), await pick(), await pick()];
  const outcomeMatched =
    input.observedReels && input.observedReels.length === 3
      ? reels.every((sym, i) => sym === input.observedReels![i])
      : null;
  return { commitmentMatched, recomputedHash, reels, outcomeMatched };
}
