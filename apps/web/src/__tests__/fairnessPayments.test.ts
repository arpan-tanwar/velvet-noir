import {
  generateServerSeed,
  provablyFairShuffle,
  sanitizeClientSeed,
} from '@velvet-noir/game-engines';
import { concatenateClientSeedsWeb, sanitizeClientSeedWeb } from '@velvet-noir/game-engines/web';
import type { CardRankValue, CardSuitName, CardView } from '@velvet-noir/shared-events';
import { CardSuit } from '@velvet-noir/shared-protocol';
import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy, connectOrigins } from '../../next.config';
import { commitmentVerdict, fairEvidence } from '../components/FairVerifierModal';
import { checkFairness } from '../lib/fairCheck';
import { MAX_PRE_COMMITMENTS, pairSeedReveal, rememberPreCommitment } from '../lib/fairPairing';
import { createCasinoStore } from '../store/useCasinoStore';
import { fakeSocket, lobbyState } from './fixtures3d';

const SUITS: Partial<Record<CardSuit, CardSuitName>> = {
  [CardSuit.SPADES]: 'spades',
  [CardSuit.HEARTS]: 'hearts',
  [CardSuit.DIAMONDS]: 'diamonds',
  [CardSuit.CLUBS]: 'clubs',
};

function seatedStore(tableId: string) {
  const net = fakeSocket();
  const store = createCasinoStore(() => net.socket);
  store.getState().setProfile({ playerId: 'me', displayName: 'Me' });
  store.getState().joinLobby({ lobbyType: 'public' });
  net.receive('lobby_state', lobbyState());
  store.setState({ table: { tableId, mode: 'seated', seatIndex: 0 } });
  return { net, store };
}

describe('card-table reveals verify against the hash published before the round', () => {
  it('pairs by nonce with the -next commitment, and verifies a newline seed end to end', async () => {
    const seed = generateServerSeed();
    // What the server reveals: seeds already sanitized (the newline became a space).
    const seats = [
      { seatIndex: 0, playerId: 'me', clientSeed: sanitizeClientSeed('lucky\nseven', 'x') },
      { seatIndex: 1, playerId: 'npc:dutch', clientSeed: 'zz9' },
    ];
    const deckOrder: CardView[] = provablyFairShuffle(seed.serverSeedHex, seats, 4).deck.map((c) => ({
      rank: c.rank as number as CardRankValue,
      suit: SUITS[c.suit]!,
      faceUp: true,
    }));
    const { net, store } = seatedStore('tp');
    net.receive('seed_commitment', { tableId: 'tp', handId: 'tp-next:4', nonce: 4, serverSeedHash: seed.serverSeedHash });
    // Live commitment at the deal, and the following round sealed straight after.
    net.receive('seed_commitment', { tableId: 'tp', handId: 'tp-hand-4', nonce: 4, serverSeedHash: seed.serverSeedHash });
    net.receive('seed_commitment', { tableId: 'tp', handId: 'tp-next:5', nonce: 5, serverSeedHash: 'f'.repeat(64) });
    net.receive('seed_reveal', { tableId: 'tp', handId: 'tp-hand-4', nonce: 4, serverSeed: seed.serverSeedHex, deckOrder, seatClientSeeds: seats });

    expect(store.getState().provenHand).toMatchObject({ serverSeedHash: seed.serverSeedHash, sealedBeforeSeeds: true });
    const ev = fairEvidence(store.getState());
    expect(ev).toMatchObject({ preCommitted: true, cardTable: true, structuredSeeds: seats });
    const result = await checkFairness({
      serverSeed: ev.serverSeed,
      serverSeedHash: ev.serverSeedHash,
      nonce: ev.nonce,
      clientSeeds: ev.clientSeeds,
      ...(ev.structuredSeeds ? { structuredSeeds: ev.structuredSeeds } : {}),
      deckOrder: ev.deckOrder,
      preCommitted: ev.preCommitted,
    });
    expect(result).toMatchObject({ commitment: true, deck: true });
    expect(commitmentVerdict(result, true)).toMatch(/before the round, before any of its client seeds/);
  });

  it('fails the check when the revealed seed differs from the pre-published hash (even if the live one matches)', async () => {
    const published = generateServerSeed();
    const swapped = generateServerSeed();
    const { net, store } = seatedStore('tp');
    net.receive('seed_commitment', { tableId: 'tp', handId: 'tp-next:9', nonce: 9, serverSeedHash: published.serverSeedHash });
    net.receive('seed_commitment', { tableId: 'tp', handId: 'tp-hand-9', nonce: 9, serverSeedHash: swapped.serverSeedHash });
    net.receive('seed_reveal', { tableId: 'tp', handId: 'tp-hand-9', nonce: 9, serverSeed: swapped.serverSeedHex, deckOrder: [] });
    const ev = fairEvidence(store.getState());
    expect(ev.serverSeedHash).toBe(published.serverSeedHash);
    const result = await checkFairness({ serverSeed: ev.serverSeed, serverSeedHash: ev.serverSeedHash });
    expect(result.commitment).toBe(false);
  });

  it('falls back to the deal-time commitment without claiming it preceded the seeds', () => {
    const { net, store } = seatedStore('tp');
    net.receive('seed_commitment', { tableId: 'tp', handId: 'h1', nonce: 1, serverSeedHash: 'hash1' });
    net.receive('seed_reveal', { tableId: 'tp', handId: 'h1', nonce: 1, serverSeed: 's1', deckOrder: [] });
    expect(store.getState().provenHand?.sealedBeforeSeeds).toBe(false);
    expect(fairEvidence(store.getState()).preCommitted).toBe(false);
    expect(commitmentVerdict({ commitment: true, recomputedHash: 'x', deck: null, preCommitted: false }, true)).toMatch(
      /cannot show the hash was published before the client seeds/
    );
  });

  it('keeps the first published hash per round and bounds the record', () => {
    let rec = {};
    rec = rememberPreCommitment(rec, { tableId: 't', handId: 't-next:1', nonce: 1, serverSeedHash: 'first' });
    rec = rememberPreCommitment(rec, { tableId: 't', handId: 't-next:1', nonce: 1, serverSeedHash: 'second' });
    expect(pairSeedReveal({ tableId: 't', handId: 'h', nonce: 1, serverSeed: 's', deckOrder: [] }, rec, null)?.serverSeedHash).toBe('first');
    for (let i = 2; i < MAX_PRE_COMMITMENTS + 10; i++) {
      rec = rememberPreCommitment(rec, { tableId: 't', handId: `t-next:${i}`, nonce: i, serverSeedHash: `h${i}` });
    }
    expect(Object.keys(rec)).toHaveLength(MAX_PRE_COMMITMENTS);
  });
});

describe('client seed control characters', () => {
  it('the browser sanitizer is identical to the server for newlines, tabs and DEL', () => {
    for (const raw of ['a\nb', '\tx\r\n', 'nul\u0000del\u007f', '  ', 'x'.repeat(80), 'plain seed']) {
      expect(sanitizeClientSeedWeb(raw, 'fb')).toBe(sanitizeClientSeed(raw, 'fb'));
    }
    expect(concatenateClientSeedsWeb([{ seatIndex: 0, playerId: 'p', clientSeed: 'a\nb' }])).toBe('0:3:a b');
  });
});

describe('Content-Security-Policy', () => {
  it("drops 'unsafe-eval' in production and limits connect-src to self + the API/socket origin", () => {
    const prod = buildContentSecurityPolicy({ production: true, serverUrl: 'https://api.velvet.example' });
    expect(prod).not.toContain('unsafe-eval');
    expect(prod).not.toContain('stripe.com');
    const connect = prod.split('; ').find((d) => d.startsWith('connect-src'))!;
    expect(connect).toBe("connect-src 'self' blob: https://api.velvet.example wss://api.velvet.example");
    expect(connect).not.toMatch(/ (http|https|ws|wss):( |$)/);
    expect(buildContentSecurityPolicy({ production: false, serverUrl: undefined })).toContain("'unsafe-eval'");
    expect(connectOrigins(undefined)).toEqual(['http://localhost:4000', 'ws://localhost:4000']);
    expect(connectOrigins('not a url')).toEqual([]);
  });
});
