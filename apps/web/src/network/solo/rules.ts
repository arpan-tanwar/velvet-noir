/**
 * Browser copies of the house rules whose engines need `node:crypto`
 * (slots, roulette and the card shuffle). `localHouse.test.ts` checks them
 * against the real engines.
 */
import {
  createFairSeedCommitment,
  FairByteStream,
  PureHmacSha512Stream,
  verifyFairShuffleWeb,
  type WebSeatClientSeedInput,
} from '@velvet-noir/game-engines/web';
import type { CardRankValue, CardSuitName, CardView, RouletteBetKind } from '@velvet-noir/shared-events';
import { CardSuit, type ProtoCard } from '@velvet-noir/shared-protocol';
import { colorOf } from '../../lib/roulette';

export { isLegalRouletteBet } from '../../lib/roulette';
/** Dice are thrown and paid by the house's own browser-safe engine, so odds cannot drift. */
export {
  DICE_PAYOUT_LABELS,
  NOIR_DICE_PAYOUTS,
  noirDiceProfitMultiplier,
} from '@velvet-noir/game-engines/web';

/** The four cabinets, matching the `<room>:slots-<n>` table ids. */
export const SLOT_MACHINE_IDS = ['slots-1', 'slots-2', 'slots-3', 'slots-4'] as const;
export type SlotMachineId = (typeof SLOT_MACHINE_IDS)[number];

/** `slots-2` from `SOLO-HOUSE:slots-2` (or from itself); null when it is not a cabinet. */
export function slotMachineId(tableId: string): SlotMachineId | null {
  const short = tableId.slice(tableId.lastIndexOf(':') + 1);
  return SLOT_MACHINE_IDS.find((id) => id === short) ?? null;
}

// ---------------- slots ----------------

export type SoloSlotSymbol = 'VELVET_7' | 'WILD_NOIR' | 'DIAMOND' | 'CHAMPAGNE' | 'CIGAR' | 'CHERRY';

const S: Record<string, SoloSlotSymbol> = {
  '7': 'VELVET_7',
  W: 'WILD_NOIR',
  D: 'DIAMOND',
  P: 'CHAMPAGNE',
  C: 'CIGAR',
  H: 'CHERRY',
};

/** The same 32-stop strip as the house machines. */
export const SOLO_REEL_STRIP: readonly SoloSlotSymbol[] = Array.from(
  'HCPCDCHWPCH7CPCDHCPCHCDCPCHCPCH7',
  (key) => S[key]!
);

export const SOLO_FREE_SPIN_BET = 50;
export const SOLO_DAILY_FREE_SPINS = 3;

const THREE_OF: Record<Exclude<SoloSlotSymbol, 'WILD_NOIR'>, number> = {
  VELVET_7: 50,
  DIAMOND: 15,
  CHAMPAGNE: 12,
  CIGAR: 5,
  CHERRY: 4,
};

export function slotPayout(
  reels: readonly SoloSlotSymbol[],
  bet: number
): { payout: number; isJackpot: boolean } {
  const wilds = reels.filter((r) => r === 'WILD_NOIR').length;
  if (wilds === 3) return { payout: bet * 30, isJackpot: false };
  const plain = reels.filter((r): r is Exclude<SoloSlotSymbol, 'WILD_NOIR'> => r !== 'WILD_NOIR');
  if (plain.every((r) => r === plain[0])) {
    const symbol = plain[0]!;
    return { payout: bet * THREE_OF[symbol], isJackpot: symbol === 'VELVET_7' && wilds === 0 };
  }
  const cherries = reels.filter((r) => r === 'CHERRY').length;
  if (cherries >= 1 && cherries + wilds >= 2) return { payout: bet * 2, isJackpot: false };
  return { payout: 0, isJackpot: false };
}

export function spinReels(stream: FairByteStream | PureHmacSha512Stream): SoloSlotSymbol[] {
  return [0, 1, 2].map(() => SOLO_REEL_STRIP[stream.nextInt(SOLO_REEL_STRIP.length)]!);
}

// ---------------- roulette ----------------

export function rouletteBetWins(
  betType: RouletteBetKind,
  numbers: readonly number[],
  n: number
): boolean {
  switch (betType) {
    case 'RED':
      return colorOf(n) === 'RED';
    case 'BLACK':
      return colorOf(n) === 'BLACK';
    case 'ODD':
      return n > 0 && n % 2 === 1;
    case 'EVEN':
      return n > 0 && n % 2 === 0;
    case 'LOW_1_18':
      return n >= 1 && n <= 18;
    case 'HIGH_19_36':
      return n >= 19;
    case 'DOZEN_1':
      return n >= 1 && n <= 12;
    case 'DOZEN_2':
      return n >= 13 && n <= 24;
    case 'DOZEN_3':
      return n >= 25;
    case 'COLUMN_1':
      return n > 0 && n % 3 === 1;
    case 'COLUMN_2':
      return n > 0 && n % 3 === 2;
    case 'COLUMN_3':
      return n > 0 && n % 3 === 0;
    default:
      return numbers.includes(n);
  }
}

// ---------------- cards ----------------

const SUIT_NAME: Record<number, CardSuitName> = {
  [CardSuit.SPADES]: 'spades',
  [CardSuit.HEARTS]: 'hearts',
  [CardSuit.DIAMONDS]: 'diamonds',
  [CardSuit.CLUBS]: 'clubs',
};

const toView = (card: ProtoCard): CardView => ({
  suit: SUIT_NAME[card.suit]!,
  rank: card.rank as number as CardRankValue,
  faceUp: false,
});

export interface ShuffledDeck {
  deck: CardView[];
  serverSeed: string;
  serverSeedHash: string;
}

export type DeckShuffler = (
  seeds: readonly WebSeatClientSeedInput[],
  nonce: number,
  preCommit?: { serverSeed: string; serverSeedHash: string }
) => Promise<ShuffledDeck>;

/**
 * One 52-card deck shuffled exactly as the house does it (HMAC-SHA512), so the
 * fair-play verifier replays a solo hand too.
 */
export const webShuffle: DeckShuffler = async (seeds, nonce, preCommit) => {
  const { serverSeed, serverSeedHash } = preCommit ?? createFairSeedCommitment();
  if (globalThis.crypto?.subtle) {
    const result = await verifyFairShuffleWeb({
      serverSeedHex: serverSeed,
      expectedServerSeedHash: serverSeedHash,
      seatedClientSeeds: seeds,
      nonce,
      observedDeck: [],
    });
    return { deck: result.recomputedDeck.map(toView), serverSeed, serverSeedHash };
  }
  // No SubtleCrypto (plain http on a LAN address): still fair, but not replayable.
  const stream = new FairByteStream(serverSeed, seeds.map((s) => s.clientSeed).join('|'), nonce);
  const deck: CardView[] = (['spades', 'hearts', 'diamonds', 'clubs'] as const).flatMap((suit) =>
    Array.from({ length: 13 }, (_, i) => ({ suit, rank: (i + 2) as CardRankValue, faceUp: false }))
  );
  for (let i = deck.length - 1; i >= 1; i--) {
    const j = stream.nextInt(i + 1);
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return { deck, serverSeed, serverSeedHash };
};

export function blackjackValue(cards: readonly CardView[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.rank === 14) {
      total += 11;
      aces += 1;
    } else {
      total += Math.min(10, card.rank);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 };
}

export interface PotLayer {
  amount: number;
  eligible: number[];
}

/** Main and side pots from what each seat put in. Folded chips stay in the middle. */
export function layerPots(
  seats: ReadonlyArray<{ seatIndex: number; totalBet: number; live: boolean }>
): PotLayer[] {
  const levels = [...new Set(seats.filter((s) => s.live).map((s) => s.totalBet))]
    .filter((v) => v > 0)
    .sort((a, b) => a - b);
  const pots: PotLayer[] = [];
  let floor = 0;
  for (const level of levels) {
    const amount = seats.reduce(
      (sum, s) => sum + Math.max(0, Math.min(s.totalBet, level) - floor),
      0
    );
    pots.push({
      amount,
      eligible: seats.filter((s) => s.live && s.totalBet >= level).map((s) => s.seatIndex),
    });
    floor = level;
  }
  const dead = seats.reduce((sum, s) => sum + Math.max(0, s.totalBet - floor), 0);
  const last = pots.at(-1);
  if (last) last.amount += dead;
  return pots;
}
