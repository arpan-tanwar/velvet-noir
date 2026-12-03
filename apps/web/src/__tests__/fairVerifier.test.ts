import {
  createInitialRouletteTable,
  generateServerSeed,
  placeRouletteBet,
  provablyFairShuffle,
  provablyFairShuffleShoe,
  spinLuckyWheel,
  spinNoirSlots,
  spinRouletteWheel,
} from '@velvet-noir/game-engines';
import { RouletteBetType } from '@velvet-noir/shared-protocol';
import type { CardView, CardSuitName, CardRankValue } from '@velvet-noir/shared-events';
import { CardSuit } from '@velvet-noir/shared-protocol';
import { describe, expect, it } from 'vitest';
import { fairEvidence } from '../components/FairVerifierModal';
import { checkFairness, parseClientSeeds } from '../lib/fairCheck';
import { createLocalHouse } from '../network/localHouse';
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

  it('replays daily lucky wheel outcomes accurately when nonce >= 1', async () => {
    const seed = generateServerSeed();
    const spin = spinLuckyWheel({
      serverSeed: seed.serverSeedHex,
      serverSeedHash: seed.serverSeedHash,
      clientSeed: 'wheel-client-42',
      nonce: 5,
      ignoreCooldown: true,
    });
    expect(spin.ok).toBe(true);
    if (!spin.ok) return;

    const net = fakeSocket();
    const store = createCasinoStore(() => net.socket);
    store.getState().setProfile({ playerId: 'me', displayName: 'Me' });
    store.getState().joinLobby({ lobbyType: 'public' });
    net.receive('lobby_state', lobbyState());
    store.setState((st) => ({ dailyWheel: { ...st.dailyWheel, spinning: true } }));

    net.receive('daily_wheel_result', {
      segmentIndex: spin.value.segmentIndex,
      segmentId: spin.value.segment.id,
      label: spin.value.segment.label,
      kind: spin.value.segment.kind,
      chips: spin.value.segment.chips,
      freeSpins: spin.value.segment.freeSpins,
      xpMultiplier: spin.value.segment.xpMultiplier,
      xpBoostDurationMs: spin.value.segment.xpBoostDurationMs,
      landingAngleDeg: spin.value.landingAngleDeg,
      newBalance: 2500,
      nextSpinAvailableAt: spin.value.nextSpinAvailableAt,
      serverSeedHash: spin.value.fairness.serverSeedHash,
      serverSeed: spin.value.fairness.serverSeed,
      clientSeed: spin.value.fairness.clientSeed,
      nonce: spin.value.fairness.nonce,
      ts: 123456,
    });

    const ev = fairEvidence(store.getState(), 'wheel');
    expect(ev).toMatchObject({
      nonce: 5,
      clientSeeds: 'wheel-client-42',
      expectedOutcome: spin.value.segment.id,
      serverSeedHash: spin.value.fairness.serverSeedHash,
      serverSeed: spin.value.fairness.serverSeed,
    });

    const verifiedViaClientSeeds = await checkFairness({
      serverSeed: ev.serverSeed,
      serverSeedHash: ev.serverSeedHash,
      nonce: ev.nonce,
      clientSeeds: ev.clientSeeds,
      gameKind: 'wheel',
      expectedOutcome: ev.expectedOutcome,
    });
    expect(verifiedViaClientSeeds).toMatchObject({
      commitment: true,
      outcome: true,
      outcomeSummary: spin.value.segment.label,
    });

    const verifiedViaClientSeed = await checkFairness({
      serverSeed: ev.serverSeed,
      serverSeedHash: ev.serverSeedHash,
      nonce: ev.nonce,
      clientSeed: ev.clientSeeds,
      gameKind: 'wheel',
      expectedOutcome: ev.expectedOutcome,
    });
    expect(verifiedViaClientSeed).toMatchObject({
      commitment: true,
      outcome: true,
      outcomeSummary: spin.value.segment.label,
    });
  });

  it('replays 312-card 6-deck Blackjack shoes using revealed seatClientSeeds', async () => {
    const seed = generateServerSeed();
    const seats = [
      { seatIndex: 0, playerId: 'me', clientSeed: 'hero-bj' },
      { seatIndex: 2, playerId: 'npc:ruby-okafor', clientSeed: 'bot-bj' },
    ];
    const shoe = provablyFairShuffleShoe(seed.serverSeedHex, seats, 3, 6).deck;
    const deckOrder: CardView[] = shoe.map((c) => ({
      rank: c.rank as number as CardRankValue,
      suit: SUITS[c.suit]!,
      faceUp: true,
    }));

    const net = fakeSocket();
    const store = createCasinoStore(() => net.socket);
    store.getState().setProfile({ playerId: 'me', displayName: 'Me' });
    store.getState().joinLobby({ lobbyType: 'public' });
    net.receive('lobby_state', lobbyState());
    store.setState({ table: { tableId: 'bj-1', mode: 'seated', seatIndex: 0 } });
    net.receive('seed_commitment', {
      tableId: 'bj-1',
      handId: 'bj-h1',
      nonce: 3,
      serverSeedHash: seed.serverSeedHash,
    });
    net.receive('seed_reveal', {
      tableId: 'bj-1',
      handId: 'bj-h1',
      nonce: 3,
      serverSeed: seed.serverSeedHex,
      deckOrder,
      seatClientSeeds: seats,
    });

    const ev = fairEvidence(store.getState());
    expect(ev.clientSeeds).toBe('0:me:hero-bj\n2:npc:ruby-okafor:bot-bj');
    const verified = await checkFairness({
      serverSeed: ev.serverSeed,
      serverSeedHash: ev.serverSeedHash,
      nonce: ev.nonce,
      clientSeeds: ev.clientSeeds,
      deckOrder: ev.deckOrder,
    });
    expect(verified).toMatchObject({ commitment: true, deck: true });
  });

  it('replays European Roulette & Noir Slots outcomes against the house engines', async () => {
    // Roulette
    let rState = createInitialRouletteTable();
    const bet = placeRouletteBet(rState, 'me', RouletteBetType.RED, [], 50, 'r-seed-9');
    expect(bet.ok).toBe(true);
    if (!bet.ok) return;
    rState = bet.state;
    const spinRes = spinRouletteWheel(rState);
    expect(spinRes.ok).toBe(true);
    if (!spinRes.ok) return;

    const rVerify = await checkFairness({
      serverSeed: spinRes.value.serverSeedHex,
      serverSeedHash: spinRes.value.serverSeedHash,
      nonce: rState.nonce,
      clientSeeds: rState.clientSeeds.map((c) => `${c.seatIndex}:${c.playerId}:${c.clientSeed}`).join('\n'),
      gameKind: 'roulette',
      expectedOutcome: String(spinRes.value.winningNumber),
    });
    expect(rVerify).toMatchObject({ commitment: true, outcome: true });

    // Noir Slots
    const sCommit = generateServerSeed();
    const sOut = spinNoirSlots(
      'slots-1',
      { playerId: 'me', chips: 1000, freeSpinsRemaining: 3, lastFreeSpinResetDayUtc: '2026-01-01', nonce: 4 },
      50,
      false,
      'slot-seed-77',
      Date.now(),
      { serverSeed: sCommit.serverSeedHex, serverSeedHash: sCommit.serverSeedHash }
    );
    expect(sOut.ok).toBe(true);
    if (!sOut.ok) return;

    const sVerify = await checkFairness({
      serverSeed: sOut.value.result.serverSeed,
      serverSeedHash: sOut.value.result.serverSeedHash,
      nonce: sOut.value.player.nonce,
      clientSeed: 'slot-seed-77',
      gameKind: 'slots',
      expectedOutcome: sOut.value.result.reels.join('|'),
    });
    expect(sVerify).toMatchObject({ commitment: true, outcome: true });

    // Omitting expectedOutcome reports null instead of false pass
    const noExpected = await checkFairness({
      serverSeed: sOut.value.result.serverSeed,
      serverSeedHash: sOut.value.result.serverSeedHash,
      nonce: sOut.value.player.nonce,
      clientSeed: 'slot-seed-77',
      gameKind: 'slots',
    });
    expect(noExpected.outcome).toBeNull();
  });

  it('parses client seeds containing colons alongside npc:* player ids', async () => {
    const seed = generateServerSeed();
    const seats = [
      { seatIndex: 0, playerId: 'me', clientSeed: 'lucky:7' },
      { seatIndex: 1, playerId: 'npc:ruby-okafor', clientSeed: 'noir:88:beta' },
    ];
    expect(parseClientSeeds('0:me:lucky:7\n1:npc:ruby-okafor:noir:88:beta')).toEqual(seats);

    const shuffled = provablyFairShuffle(seed.serverSeedHex, seats, 2).deck;
    const deckOrder: CardView[] = shuffled.map((c) => ({
      rank: c.rank as number as CardRankValue,
      suit: SUITS[c.suit]!,
      faceUp: false,
    }));
    const verified = await checkFairness({
      serverSeed: seed.serverSeedHex,
      serverSeedHash: seed.serverSeedHash,
      nonce: 2,
      clientSeeds: '0:me:lucky:7\n1:npc:ruby-okafor:noir:88:beta',
      deckOrder,
    });
    expect(verified).toMatchObject({ commitment: true, deck: true });
  });

  it('pairs Solo House Daily Lucky Wheel results with their pre-spin committed hash', async () => {
    const waitUntil = async (pred: () => boolean, timeoutMs = 1500) => {
      const deadline = Date.now() + timeoutMs;
      while (!pred()) {
        if (Date.now() > deadline) throw new Error('Timed out waiting for Solo House state update');
        await new Promise((r) => setTimeout(r, 5));
      }
    };
    const store = createCasinoStore(() => createLocalHouse());
    store.getState().enterSoloHouse({ playerId: 'solo-wheel', displayName: 'Solo' });
    await waitUntil(() => Boolean(store.getState().fairCommitments['wheel-1']?.serverSeedHash));

    const preSpinCommit = store.getState().fairCommitments['wheel-1'];
    expect(preSpinCommit?.serverSeedHash).toBeTruthy();

    store.getState().spinDailyWheel();
    await waitUntil(() => store.getState().lastWheelProof !== null);

    const state = store.getState();
    expect(state.lastWheelProof).not.toBeNull();
    expect(state.lastWheelProof?.committedHash).toBe(preSpinCommit?.serverSeedHash);
    expect(state.fairCommitments['wheel-1']?.serverSeedHash).not.toBe(preSpinCommit?.serverSeedHash);

    const ev = fairEvidence(state, 'wheel');
    expect(ev.preCommitted).toBe(true);
    const verified = await checkFairness({
      serverSeed: ev.serverSeed,
      serverSeedHash: ev.serverSeedHash,
      nonce: ev.nonce,
      clientSeeds: ev.clientSeeds,
      gameKind: 'wheel',
      expectedOutcome: ev.expectedOutcome,
      preCommitted: ev.preCommitted,
    });
    expect(verified).toMatchObject({ commitment: true, outcome: true, preCommitted: true });
  });
});
