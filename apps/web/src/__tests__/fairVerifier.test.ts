import { generateServerSeed, provablyFairShuffle } from '@velvet-noir/game-engines';
import type { CardView, CardSuitName, CardRankValue } from '@velvet-noir/shared-events';
import { CardSuit } from '@velvet-noir/shared-protocol';
import { describe, expect, it } from 'vitest';
import { fairEvidence } from '../components/FairVerifierModal';
import { checkFairness, parseClientSeeds } from '../lib/fairCheck';
import { createCasinoStore } from '../store/useCasinoStore';
import { fakeSocket, lobbyState } from './fixtures3d';

const SUITS: Partial<Record<CardSuit, CardSuitName>> = {
  [CardSuit.SPADES]: 'spades',
  [CardSuit.HEARTS]: 'hearts',
  [CardSuit.DIAMONDS]: 'diamonds',
  [CardSuit.CLUBS]: 'clubs',
};

function dealt() {
  const seed = generateServerSeed();
  const seats = [
    { seatIndex: 0, playerId: 'me', clientSeed: 'abc123' },
    { seatIndex: 1, playerId: 'npc:dutch', clientSeed: 'zz9' },
  ];
  const shuffled = provablyFairShuffle(seed.serverSeedHex, seats, 7).deck;
  const deckOrder: CardView[] = shuffled.map((c) => ({
    rank: c.rank as number as CardRankValue,
    suit: SUITS[c.suit]!,
    faceUp: false,
  }));
  return { seed, deckOrder, clientSeeds: '0:me:abc123\n1:npc:dutch:zz9' };
}

describe('fair verifier', () => {
  it('confirms an honest commitment and replays the deck', async () => {
    const { seed, deckOrder, clientSeeds } = dealt();
    const good = await checkFairness({
      serverSeed: seed.serverSeedHex,
      serverSeedHash: seed.serverSeedHash,
      nonce: 7,
      clientSeeds,
      deckOrder,
    });
    expect(good).toMatchObject({ commitment: true, deck: true });
  });

  it('flags a swapped deck or a wrong seed', async () => {
    const { seed, deckOrder, clientSeeds } = dealt();
    const swapped = [deckOrder[1], deckOrder[0], ...deckOrder.slice(2)];
    const base = {
      serverSeed: seed.serverSeedHex,
      serverSeedHash: seed.serverSeedHash,
      nonce: 7,
      clientSeeds,
    };
    expect((await checkFairness({ ...base, deckOrder: swapped })).deck).toBe(false);
    const wrong = await checkFairness({ ...base, serverSeed: 'ab'.repeat(32), deckOrder });
    expect(wrong.commitment).toBe(false);
  });

  it('does not claim a deck check it could not run', async () => {
    const { seed, deckOrder } = dealt();
    const result = await checkFairness({
      serverSeed: seed.serverSeedHex,
      serverSeedHash: seed.serverSeedHash,
      deckOrder,
    });
    expect(result).toMatchObject({ commitment: true, deck: null });
  });

  it('parses seeds whose player ids contain colons, and rejects junk', () => {
    expect(parseClientSeeds('1:npc:dutch:zz9\n\n')).toEqual([
      { seatIndex: 1, playerId: 'npc:dutch', clientSeed: 'zz9' },
    ]);
    expect(() => parseClientSeeds('nonsense')).toThrow();
  });

  it('pairs a reveal with its own commitment before the next deal replaces it', () => {
    const net = fakeSocket();
    const store = createCasinoStore(() => net.socket);
    store.getState().setProfile({ playerId: 'me', displayName: 'Me' });
    store.getState().joinLobby({ lobbyType: 'public' });
    net.receive('lobby_state', lobbyState());
    store.setState({ table: { tableId: 'tp', mode: 'seated', seatIndex: 0 } });
    net.receive('seed_commitment', { tableId: 'tp', handId: 'h1', nonce: 1, serverSeedHash: 'hash1' });
    net.receive('seed_reveal', { tableId: 'tp', handId: 'h1', nonce: 1, serverSeed: 's1', deckOrder: [] });
    net.receive('seed_commitment', { tableId: 'tp', handId: 'h2', nonce: 2, serverSeedHash: 'hash2' });
    expect(fairEvidence(store.getState())).toMatchObject({ serverSeed: 's1', serverSeedHash: 'hash1' });
  });
});
