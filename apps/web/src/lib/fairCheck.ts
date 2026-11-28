/** Replays the house's commitment and shuffle in the browser. */
import { verifyFairShuffleWeb, WebSeatClientSeedInput } from '@velvet-noir/game-engines/web';
import type { CardView } from '@velvet-noir/shared-events';
import { toProtoCard } from './handHelper';

export interface FairCheckInput {
  serverSeed: string;
  serverSeedHash: string;
  nonce?: number;
  /** One `seatIndex:playerId:clientSeed` per line. */
  clientSeeds?: string;
  deckOrder?: readonly CardView[];
}

export interface FairCheckResult {
  /** SHA-256 of the revealed seed equals the hash sealed beforehand. */
  commitment: boolean;
  recomputedHash: string;
  /** Null when the deck could not be replayed (no client seeds or no deck). */
  deck: boolean | null;
}

export function parseClientSeeds(text: string): WebSeatClientSeedInput[] {
  const seeds: WebSeatClientSeedInput[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Player ids may contain colons (`npc:…`), so split from both ends.
    const first = trimmed.indexOf(':');
    const last = trimmed.lastIndexOf(':');
    const seatIndex = Number(trimmed.slice(0, first));
    if (first < 0 || last <= first || !Number.isInteger(seatIndex)) {
      throw new Error(`Expected seat:player:seed, got "${trimmed}"`);
    }
    seeds.push({
      seatIndex,
      playerId: trimmed.slice(first + 1, last),
      clientSeed: trimmed.slice(last + 1),
    });
  }
  return seeds;
}

export async function checkFairness(input: FairCheckInput): Promise<FairCheckResult> {
  const seatedClientSeeds = parseClientSeeds(input.clientSeeds ?? '');
  const observedDeck = (input.deckOrder ?? []).map(toProtoCard);
  const result = await verifyFairShuffleWeb({
    serverSeedHex: input.serverSeed,
    expectedServerSeedHash: input.serverSeedHash,
    seatedClientSeeds,
    nonce: input.nonce ?? 0,
    observedDeck,
  });
  const replayable = seatedClientSeeds.length > 0 && observedDeck.length === 52;
  return {
    commitment: result.commitmentMatched,
    recomputedHash: result.recomputedHash,
    deck: replayable ? result.deckMatched : null,
  };
}
