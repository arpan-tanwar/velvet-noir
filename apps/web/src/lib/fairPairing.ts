import type { SeedCommitmentEvent, SeedRevealEvent } from '@velvet-noir/shared-events';
import type { ProvenHand } from '../store/types';

/** Upcoming-round hashes kept per browser session (oldest dropped first). */
export const MAX_PRE_COMMITMENTS = 64;

export const preCommitmentKey = (tableId: string, nonce: number) => `${tableId}#${nonce}`;

/**
 * Records a `…-next:` commitment the first time it is seen. A later announcement for the
 * same round never replaces it: the hash that counts is the one published first.
 */
export function rememberPreCommitment(
  current: Record<string, SeedCommitmentEvent>,
  event: SeedCommitmentEvent
): Record<string, SeedCommitmentEvent> {
  const key = preCommitmentKey(event.tableId, event.nonce);
  if (current[key]) return current;
  const next = { ...current, [key]: event };
  const keys = Object.keys(next);
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_PRE_COMMITMENTS))) delete next[old];
  return next;
}

/**
 * Pairs a reveal with the hash to verify it against. Prefers the hash published before the
 * round (by table + nonce); falls back to the commitment sent at the deal, flagged so the
 * verifier does not claim it was sealed before the client seeds.
 */
export function pairSeedReveal(
  reveal: SeedRevealEvent,
  preCommitments: Record<string, SeedCommitmentEvent>,
  liveCommitment: SeedCommitmentEvent | null
): ProvenHand | null {
  const pre = preCommitments[preCommitmentKey(reveal.tableId, reveal.nonce)];
  const live = liveCommitment?.handId === reveal.handId ? liveCommitment : null;
  const sealed = pre ?? live;
  if (!sealed) return null;
  return {
    tableId: reveal.tableId,
    handId: reveal.handId,
    nonce: reveal.nonce,
    serverSeed: reveal.serverSeed,
    serverSeedHash: sealed.serverSeedHash,
    deckOrder: reveal.deckOrder,
    ...(reveal.seatClientSeeds ? { seatClientSeeds: reveal.seatClientSeeds } : {}),
    sealedBeforeSeeds: Boolean(pre),
  };
}
