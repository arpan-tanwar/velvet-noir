/** Replays the house's commitment and round outcome in the browser. */
import {
  hiLoCards,
  playBaccaratRound,
  rollNoirDice,
  sha256Hex,
  spinLuckyWheel,
  verifyFairRouletteWeb,
  verifyFairSeedCommitment,
  verifyFairShuffleWeb,
  verifyFairSlotsWeb,
  WebSeatClientSeedInput,
} from '@velvet-noir/game-engines/web';
import type { CardView } from '@velvet-noir/shared-events';
import { toProtoCard } from './handHelper';

export interface FairCheckInput {
  serverSeed: string;
  serverSeedHash: string;
  nonce?: number;
  /** One `seatIndex:playerId:clientSeed` per line. */
  clientSeeds?: string;
  /** Optional structured seat seeds (preserves playerIds/clientSeeds containing colons). */
  structuredSeeds?: WebSeatClientSeedInput[];
  deckOrder?: readonly CardView[];
  /** Non-table mini-game / machine replay support. */
  gameKind?: 'baccarat' | 'dice' | 'wheel' | 'roulette' | 'slots' | 'hilo';
  clientSeed?: string;
  expectedOutcome?: string;
  preCommitted?: boolean;
}

export interface FairCheckResult {
  /** SHA-256 of the revealed seed equals the hash sealed beforehand. */
  commitment: boolean;
  recomputedHash: string;
  /** Null when the deck could not be replayed (no client seeds or no deck). */
  deck: boolean | null;
  /** Null when no mini-game replay comparison ran; true/false when replayed. */
  outcome?: boolean | null;
  outcomeSummary?: string;
  preCommitted?: boolean;
}

export function parseClientSeeds(text: string): WebSeatClientSeedInput[] {
  const seeds: WebSeatClientSeedInput[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Match seatIndex, known `npc:<slug>` or colon-free playerId, and arbitrary trailing clientSeed (even with `:`).
    const m = trimmed.match(/^(-?\d+):(npc:[^:]+|[^:]+):(.*)$/);
    if (!m) {
      throw new Error(`Expected seat:player:seed, got "${trimmed}"`);
    }
    const seatIndex = Number(m[1]);
    if (!Number.isInteger(seatIndex)) {
      throw new Error(`Expected integer seat index, got "${trimmed}"`);
    }
    seeds.push({
      seatIndex,
      playerId: m[2]!,
      clientSeed: m[3]!,
    });
  }
  return seeds;
}

export async function checkFairness(input: FairCheckInput): Promise<FairCheckResult> {
  const isMiniOrSingle = input.gameKind !== undefined && input.gameKind !== 'roulette';
  if (isMiniOrSingle) {
    const cleanSeed = input.serverSeed.trim().toLowerCase();
    const expectedHash = input.serverSeedHash.trim().toLowerCase();
    const recomputedHash = sha256Hex(cleanSeed);
    const commitmentMatched = expectedHash.length > 0 && verifyFairSeedCommitment(cleanSeed, expectedHash);
    if (!commitmentMatched) {
      return {
        commitment: false,
        recomputedHash,
        deck: null,
        ...(input.preCommitted !== undefined ? { preCommitted: input.preCommitted } : {}),
      };
    }
    const clientSeed = input.clientSeed ?? input.clientSeeds ?? '';
    if (input.gameKind === 'baccarat') {
      const res = playBaccaratRound({
        bets: [{ type: 'PLAYER', amount: 10 }],
        clientSeed,
        nonce: input.nonce ?? 0,
        serverSeed: input.serverSeed,
        serverSeedHash: input.serverSeedHash,
      });
      if (!res.ok) throw new Error(res.message);
      const summary = `${res.value.winner} (${res.value.playerTotal}-${res.value.bankerTotal})`;
      return {
        commitment: true,
        recomputedHash,
        deck: null,
        outcome: input.expectedOutcome ? summary === input.expectedOutcome : null,
        outcomeSummary: summary,
        ...(input.preCommitted !== undefined ? { preCommitted: input.preCommitted } : {}),
      };
    }
    if (input.gameKind === 'dice') {
      const res = rollNoirDice({
        bets: [{ type: 'OVER_7', amount: 10 }],
        clientSeed,
        nonce: input.nonce ?? 0,
        serverSeed: input.serverSeed,
        serverSeedHash: input.serverSeedHash,
      });
      if (!res.ok) throw new Error(res.message);
      const summary = `${res.value.dice[0]}+${res.value.dice[1]}=${res.value.sum}`;
      return {
        commitment: true,
        recomputedHash,
        deck: null,
        outcome: input.expectedOutcome ? summary === input.expectedOutcome : null,
        outcomeSummary: summary,
        ...(input.preCommitted !== undefined ? { preCommitted: input.preCommitted } : {}),
      };
    }
    if (input.gameKind === 'wheel') {
      const res = spinLuckyWheel({
        clientSeed,
        nonce: input.nonce ?? 0,
        serverSeed: input.serverSeed,
        serverSeedHash: input.serverSeedHash,
        ignoreCooldown: true,
      });
      if (!res.ok) throw new Error(res.message);
      return {
        commitment: true,
        recomputedHash,
        deck: null,
        outcome: input.expectedOutcome ? res.value.segment.id === input.expectedOutcome : null,
        outcomeSummary: res.value.segment.label,
        ...(input.preCommitted !== undefined ? { preCommitted: input.preCommitted } : {}),
      };
    }
    if (input.gameKind === 'slots') {
      const obsReels = input.expectedOutcome ? input.expectedOutcome.split('|') : undefined;
      const res = await verifyFairSlotsWeb({
        serverSeedHex: input.serverSeed,
        expectedServerSeedHash: input.serverSeedHash,
        clientSeed,
        nonce: input.nonce ?? 0,
        ...(obsReels ? { observedReels: obsReels } : {}),
      });
      return {
        commitment: res.commitmentMatched,
        recomputedHash: res.recomputedHash,
        deck: null,
        outcome: res.outcomeMatched,
        outcomeSummary: res.reels.join(' · '),
        ...(input.preCommitted !== undefined ? { preCommitted: input.preCommitted } : {}),
      };
    }
    if (input.gameKind === 'hilo') {
      const count = Math.max(2, input.deckOrder?.length ?? 2);
      const replay = hiLoCards(cleanSeed, clientSeed, input.nonce ?? 0, count);
      const sym: Record<string, string> = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' };
      const face = (r: number) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[r] ?? String(r));
      const summary = replay.map((c) => `${face(c.rank)}${sym[c.suit] ?? ''}`).join(' → ');
      const outcomeMatched = input.deckOrder?.length
        ? replay.length === input.deckOrder.length &&
          replay.every((c, i) => c.rank === input.deckOrder![i]!.rank && c.suit === input.deckOrder![i]!.suit)
        : input.expectedOutcome
          ? summary === input.expectedOutcome
          : null;
      return {
        commitment: true,
        recomputedHash,
        deck: null,
        outcome: outcomeMatched,
        outcomeSummary: summary,
        ...(input.preCommitted !== undefined ? { preCommitted: input.preCommitted } : {}),
      };
    }
  }

  const seatedClientSeeds = input.structuredSeeds ?? parseClientSeeds(input.clientSeeds ?? '');
  const observedDeck = (input.deckOrder ?? []).map(toProtoCard);
  const deckCount = observedDeck.length > 52 && observedDeck.length % 52 === 0 ? observedDeck.length / 52 : 1;
  const result = await verifyFairShuffleWeb({
    serverSeedHex: input.serverSeed,
    expectedServerSeedHash: input.serverSeedHash,
    seatedClientSeeds,
    nonce: input.nonce ?? 0,
    observedDeck,
    deckCount,
  });

  if (input.gameKind === 'roulette' && result.commitmentMatched) {
    const obsNum = input.expectedOutcome !== undefined && input.expectedOutcome !== '' ? Number(input.expectedOutcome) : undefined;
    const res = await verifyFairRouletteWeb({
      serverSeedHex: input.serverSeed,
      expectedServerSeedHash: input.serverSeedHash,
      seatedClientSeeds,
      nonce: input.nonce ?? 0,
      ...(obsNum !== undefined && Number.isInteger(obsNum) ? { observedNumber: obsNum } : {}),
    });
    return {
      commitment: res.commitmentMatched,
      recomputedHash: res.recomputedHash,
      deck: null,
      outcome: res.outcomeMatched,
      outcomeSummary: `Pocket ${res.winningNumber}`,
      ...(input.preCommitted !== undefined ? { preCommitted: input.preCommitted } : {}),
    };
  }

  const replayable =
    seatedClientSeeds.length > 0 && (observedDeck.length === 52 || observedDeck.length === 312);
  return {
    commitment: result.commitmentMatched,
    recomputedHash: result.recomputedHash,
    deck: replayable ? result.deckMatched : null,
    ...(input.preCommitted !== undefined ? { preCommitted: input.preCommitted } : {}),
  };
}
