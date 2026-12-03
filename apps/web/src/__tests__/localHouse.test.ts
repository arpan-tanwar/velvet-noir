import {
  evaluateSlotPaytable,
  isRouletteBetWinner,
  NOIR_REEL_STRIP,
  provablyFairShuffle,
  rouletteBetTypeFromName,
  validateRouletteBet,
  verifyFairSeedCommitment,
} from '../../../../packages/game-engines/src/index';
import * as accountDb from '../../../../packages/db/src/accountSecurity';
import { MissionManager } from '../../../server/src/state/missionManager';
import * as db from '../../../../packages/db/src/progression';
import {
  JAZZ_SHOW_ACTS,
  type PotSettlementEvent,
  type TableActionKind,
} from '@velvet-noir/shared-events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_HANDLE_PATTERN, ACCOUNT_PIN_PATTERN } from '../lib/account';
import { BAR_DRINK_MENU, COSMETIC_CATALOG, COSMETIC_STYLES } from '../lib/cosmetics';
import { checkFairness } from '../lib/fairCheck';
import * as lib from '../lib/progression';
import { isLegalRouletteBet } from '../lib/roulette';
import { createLocalHouse, type LocalHouseOptions } from '../network/localHouse';
import {
  rouletteBetWins,
  slotPayout,
  SOLO_REEL_STRIP,
  webShuffle,
  type DeckShuffler,
} from '../network/solo/rules';
import { SOLO_SAVE_KEY } from '../network/solo/save';
import { currentPrompt, settlementOutcome } from '../store/selectors';
import { createCasinoStore } from '../store/useCasinoStore';
import { fakeSocket, lobbyState } from './fixtures3d';

function memory(seed?: object) {
  const data = new Map<string, string>();
  if (seed) data.set(SOLO_SAVE_KEY, JSON.stringify(seed));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    save: () => JSON.parse(data.get(SOLO_SAVE_KEY)!),
  };
}

/** A synchronous deal, so fake timers drive the whole hand. */
const quickShuffle: DeckShuffler = async () => {
  const deck = (['spades', 'hearts', 'diamonds', 'clubs'] as const).flatMap((suit) =>
    Array.from({ length: 13 }, (_, i) => ({ suit, rank: (i + 2) as 2, faceUp: false }))
  );
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { deck, serverSeed: 'a'.repeat(64), serverSeedHash: 'b'.repeat(64) };
};

const tick = (ms = 20) => vi.advanceTimersByTimeAsync(ms);
/** Captured before fake timers: lets real WebCrypto work (thread pool) finish between ticks. */
const realSetTimeout = globalThis.setTimeout;
const settle = async (ms = 20) => {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => realSetTimeout(r, 5));
    await tick(ms);
  }
};

async function solo(options: LocalHouseOptions = {}, storage = memory()) {
  const store = createCasinoStore(
    () => fakeSocket().socket,
    () => createLocalHouse({ storage, shuffle: quickShuffle, ...options })
  );
  store.getState().enterSoloHouse({ playerId: 'me', displayName: 'Me' });
  await tick();
  const id = (game: string) =>
    store.getState().lobby!.tables.find((t) => t.gameType === game)!.tableId;
  return { store, storage, id };
}

describe('solo house parity', () => {
  it('pays slots and roulette exactly as the house engines do', () => {
    expect(SOLO_REEL_STRIP).toEqual(NOIR_REEL_STRIP);
    for (const a of NOIR_REEL_STRIP) {
      for (const b of NOIR_REEL_STRIP) {
        for (const c of NOIR_REEL_STRIP) {
          const house = evaluateSlotPaytable([a, b, c], 10);
          const mine = slotPayout([a, b, c], 10);
          if (mine.payout !== house.payout || mine.isJackpot !== house.isJackpot) {
            expect({ reels: [a, b, c], ...mine }).toMatchObject(house);
          }
        }
      }
    }
    const kinds = ['RED', 'BLACK', 'ODD', 'EVEN', 'LOW_1_18', 'HIGH_19_36', 'DOZEN_1', 'DOZEN_2',
      'DOZEN_3', 'COLUMN_1', 'COLUMN_2', 'COLUMN_3', 'STRAIGHT'] as const;
    for (const kind of kinds) {
      for (let n = 0; n <= 36; n++) {
        expect(rouletteBetWins(kind, [7], n)).toBe(
          isRouletteBetWinner(rouletteBetTypeFromName(kind)!, [7], n)
        );
      }
    }
  });

  it('shuffles a deck the house verifier replays', async () => {
    const seeds = [{ seatIndex: 0, playerId: 'me', clientSeed: 'abc' }];
    const fair = await webShuffle(seeds, 3);
    const house = provablyFairShuffle(fair.serverSeed, seeds, 3);
    expect(fair.deck.map((c) => c.rank)).toEqual(house.deck.map((c) => c.rank));
    const check = await checkFairness({
      serverSeed: fair.serverSeed,
      serverSeedHash: fair.serverSeedHash,
      nonce: 3,
      clientSeeds: '0:me:abc',
      deckOrder: fair.deck,
    });
    expect(check).toMatchObject({ commitment: true, deck: true });
  });

  it('mirrors the house catalogue, menu, VIP ladder and XP curve', () => {
    expect(COSMETIC_CATALOG).toEqual(db.COSMETIC_CATALOG);
    expect(BAR_DRINK_MENU).toEqual(db.BAR_DRINK_MENU);
    expect(lib.VIP_TIERS).toEqual(db.VIP_TIERS.map(({ sortOrder: _, ...tier }) => tier));
    for (const level of [1, 2, 5, 15, 40]) {
      expect(lib.totalXpForLevel(level)).toBe(db.totalXpForLevel(level));
    }
    for (const input of [
      { won: true, netChipsWon: 50_000, roomTier: 'onyx-lounge' as const },
      { won: false, netChipsWon: 0, roomTier: 'bronze-floor' as const },
    ]) {
      expect(lib.computeHandXp(input)).toBe(db.computeHandXp(input));
    }
    expect(lib.STORE_BUNDLES).toEqual(db.STORE_BUNDLES);
    for (const cost of [0, 25, 150, 200, 9_999]) {
      expect(lib.computeBarDrinkXp(cost)).toBe(db.computeBarDrinkXp(cost));
    }
    expect(ACCOUNT_HANDLE_PATTERN).toEqual(accountDb.ACCOUNT_HANDLE_PATTERN);
    expect(ACCOUNT_PIN_PATTERN).toEqual(accountDb.ACCOUNT_PIN_PATTERN);
  });

  it('rotates the same daily contracts as the server', () => {
    const house = new MissionManager();
    for (let day = 0; day < 14; day++) {
      const at = Date.UTC(2026, 10, 1 + day, 12);
      expect(lib.dailyMissionsFor(at)).toEqual(
        house.dailyMissions(at).map(({ daily: _, ...mission }) => mission)
      );
    }
  });

  it('takes exactly the inside bets the house takes', () => {
    const check = (kind: 'STRAIGHT' | 'SPLIT' | 'STREET' | 'CORNER', numbers: number[]) => {
      const house = validateRouletteBet(rouletteBetTypeFromName(kind)!, numbers).valid;
      if (isLegalRouletteBet(kind, numbers) !== house) expect({ kind, numbers }).toBeNull();
    };
    for (let a = -1; a <= 37; a++) {
      check('STRAIGHT', [a]);
      for (let b = a + 1; b <= 37; b++) {
        check('SPLIT', [b, a]);
        check('STREET', [a, b, b + 1]);
        check('CORNER', [a, b, a + 3, b + 3]);
      }
    }
    check('CORNER', [0, 1, 2, 3]);
  });

  it('dresses every catalogue piece in its own colour', () => {
    expect(Object.keys(COSMETIC_STYLES).sort()).toEqual(Object.keys(COSMETIC_CATALOG).sort());
    expect(new Set(Object.values(COSMETIC_STYLES).map((s) => s.primary)).size).toBe(18);
  });
});

describe('solo house', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('opens a full floor with regulars at the tables', async () => {
    const { store } = await solo();
    const state = store.getState();
    expect(state).toMatchObject({ isSoloMode: true, connection: 'online', chips: 10_000 });
    expect(state.lobby!.tables.map((t) => t.gameType).sort()).toEqual(
      ['blackjack', 'poker', 'roulette', 'slots', 'slots', 'slots', 'slots', 'teen-patti']
    );
    expect(
      state.lobby!.tables.filter((t) => t.gameType === 'slots').map((t) => t.tableId)
    ).toEqual([1, 2, 3, 4].map((n) => `SOLO-HOUSE:slots-${n}`));
    expect(state.lobby!.players.filter((p) => p.isBot).length).toBeGreaterThanOrEqual(5);
    const ids = state.lobby!.players.map((p) => p.playerId);
    expect(new Set(ids).size).toBe(ids.length);
    const { actId, artist, genre, bpm } = JAZZ_SHOW_ACTS[0]!;
    expect(state.stageShow).toMatchObject({ actId, artist, genre, bpm, phase: 'OPENING' });
  });

  it('spins slots and roulette against my wallet and saves it', async () => {
    const { store, storage, id } = await solo();
    store.getState().openSlot(id('slots'));
    store.getState().spinSlot();
    await tick();
    const result = store.getState().slot.result!;
    expect(store.getState().chips).toBe(10_000);
    store.getState().revealSpin(result.spinId);
    expect(store.getState().chips).toBe(result.newBalance);
    expect(storage.save().bankroll).toBe(result.newBalance);
    store.getState().leaveTable();
    await tick();

    store.getState().openRoulette(id('roulette'));
    await tick();
    const before = store.getState().chips;
    store.getState().placeRouletteBet('RED', []);
    await tick();
    store.getState().rouletteUndoBet();
    await tick();
    expect(store.getState().chips).toBe(before);
    store.getState().placeRouletteBet('RED', []);
    await tick();
    store.getState().spinRoulette();
    await tick();
    const spin = store.getState().roulette.result!;
    store.getState().revealRoulette(spin.roundId);
    expect(store.getState().chips).toBe(spin.newBalances.me);
    expect(store.getState().lastRouletteBets).toEqual([{ betType: 'RED', numbers: [], amount: 10 }]);
    await tick(9000);
    store.getState().rouletteRebet();
    await tick();
    expect(store.getState().snapshots[id('roulette')].rouletteBets).toHaveLength(1);
  });

  it('plays baccarat, dice, the wheel, the bar, lounge, stage and shop', async () => {
    const { store, storage } = await solo();
    store.getState().playBaccarat([{ type: 'BANKER', amount: 100 }]);
    await tick();
    expect(store.getState().baccarat).toMatchObject({ playing: false });
    expect(store.getState().chips).toBe(store.getState().baccarat.result!.newBalance);

    store.getState().playDice([{ type: 'FIELD', amount: 100 }]);
    await tick();
    expect(store.getState().dice.history).toHaveLength(1);

    store.getState().spinDailyWheel();
    await tick();
    expect(store.getState().dailyWheel.result).not.toBeNull();
    expect(store.getState().dailyStreak).toBe(1);
    const again = store.getState().dailyWheel.nextSpinAvailableAt;
    expect(again).toBeGreaterThan(Date.now());

    store.getState().orderDrink('midnight-absinthe');
    await tick();
    expect(store.getState().myDrink).toMatchObject({ drinkId: 'midnight-absinthe', sipsLeft: 3 });
    store.getState().sipDrink();
    await tick();
    expect(store.getState().myDrink?.sipsLeft).toBe(2);
    store.getState().orderBarRound('onyx-espresso');
    await tick();
    expect(store.getState().myDrink?.drinkId).toBe('onyx-espresso');

    store.getState().sitLounge('lounge-booth-east');
    await tick();
    expect(store.getState().myLoungeSpotId).toBe('lounge-booth-east');
    expect(store.getState().loungeOccupancy['lounge-booth-east'].playerId).toBe('me');
    store.getState().leaveLounge();
    await tick();
    expect(store.getState().loungeOccupancy['lounge-booth-east'].playerId).toBeNull();

    const chips = store.getState().chips;
    store.getState().tipStage(100);
    store.getState().applaudStage();
    await tick();
    expect(store.getState().chips).toBe(chips - 100);
    expect(store.getState().recentStageEffects.map((e) => e.kind)).toEqual(['tip', 'applause']);

    store.getState().buyCosmetic('silver-knot-cuffs', true);
    await tick();
    expect(store.getState().equippedCosmetics.cuffs).toBe('silver-knot-cuffs');

    store.getState().claimMission('velvet-regular');
    await tick();
    expect(store.getState().unlockedCosmetics).toContain('champagne-flute');
    expect(store.getState().missions.find((m) => m.id === 'velvet-regular')?.claimed).toBe(true);

    // A fresh visit picks up the same wallet and wardrobe.
    const wallet = store.getState().chips;
    store.getState().leaveLobby();
    const next = await solo({}, storage);
    expect(next.store.getState().chips).toBe(wallet);
    expect(next.store.getState().unlockedCosmetics).toContain('silver-knot-cuffs');
    expect(next.store.getState().dailyWheel.nextSpinAvailableAt).toBe(again);
  });

  it('refuses what I cannot afford and releases the pending state', async () => {
    const { store } = await solo({}, memory({ v: 1, bankroll: 100, escrow: 0 }));
    store.getState().playDice([{ type: 'FIELD', amount: 500 }]);
    expect(store.getState().dice.rolling).toBe(false);
    await store.getState().reloadChips();
    await tick();
    expect(store.getState().chips).toBe(2500);
  });

  it('sells VIP passes one tier at a time and keeps the standing', async () => {
    const { store, storage } = await solo({}, memory({ v: 1, bankroll: 100_000, escrow: 0 }));
    store.getState().upgradeVip('gold');
    await tick();
    expect(store.getState().vipTier).toBe('bronze');
    store.getState().upgradeVip('silver');
    await tick();
    expect(store.getState()).toMatchObject({ vipTier: 'silver', chips: 90_000 });
    // XP alone (still Bronze) must not take the pass away.
    store.getState().orderDrink('onyx-espresso');
    await tick();
    expect(store.getState().vipTier).toBe('silver');
    expect((await solo({}, storage)).store.getState().vipTier).toBe('silver');
  });

  it('returns chips left on the felt after a closed tab', async () => {
    const { store, storage, id } = await solo();
    store.getState().requestSeat(id('teen-patti'), 0);
    store.getState().confirmSit(1000);
    store.getState().arriveAtSeat();
    await tick();
    expect(storage.save()).toMatchObject({ bankroll: 9000, escrow: 1000 });
    const next = await solo({}, storage);
    expect(next.store.getState().chips).toBe(10_000);
  });

  for (const game of ['teen-patti', 'poker', 'blackjack'] as const) {
    it(`plays many ${game} hands to settlement without losing a chip`, async () => {
      const { store, id } = await solo();
      const tableId = id(game);
      store.getState().requestSeat(tableId, 0);
      store.getState().confirmSit(2000);
      store.getState().arriveAtSeat();
      await tick();
      expect(store.getState().table).toMatchObject({ mode: 'seated', seatIndex: 0 });

      const settled = new Set<string>();
      // Chips behind plus chips in, as each pot game hand began.
      const opening = new Map<string, number>();
      for (let step = 0; step < 4000 && settled.size < 12; step++) {
        const state = store.getState();
        const snapshot = state.snapshots[tableId];
        const prompt = currentPrompt(state);
        const seat = snapshot?.seats[0];
        const dealt = snapshot && !['IDLE', 'DEAL_CARDS', 'POT_SETTLEMENT'].includes(snapshot.phase);
        if (dealt && game !== 'blackjack' && !opening.has(snapshot.handId)) {
          opening.set(
            snapshot.handId,
            snapshot.seats.reduce((sum, s) => sum + s.chips + s.totalBet, 0)
          );
        }
        if (state.settlement && !settled.has(state.settlement.handId)) {
          const { handId, updatedBalances } = state.settlement;
          settled.add(handId);
          const after = Object.values(updatedBalances);
          expect(after.every((b) => Number.isInteger(b) && b >= 0)).toBe(true);
          if (opening.has(handId)) {
            expect(after.reduce((sum, b) => sum + b, 0)).toBe(opening.get(handId));
          }
        }
        if (prompt && !state.actionPending) {
          const pick = prompt.validActions.filter((a) => a !== 'PEEK' && a !== 'FOLD');
          const action: TableActionKind = pick[step % Math.max(1, pick.length)] ?? 'FOLD';
          store.getState().playerAction(action);
        } else if (state.sideshowPrompt) {
          store.getState().respondSideshow(true);
        } else if (
          game === 'blackjack' &&
          (snapshot.phase === 'IDLE' && seat.chips >= 20)
        ) {
          store.getState().placeBet(20);
          await tick();
          store.getState().dealCards();
        } else if (game !== 'blackjack' && snapshot?.phase === 'IDLE' && seat.chips > 0) {
          store.getState().dealCards();
        } else if (seat && seat.chips < 20 && snapshot.phase === 'IDLE') {
          store.getState().tableRebuy(1000);
        }
        await tick(500);
      }
      expect(settled.size).toBe(12);
      if (game !== 'blackjack') expect(opening.size).toBeGreaterThan(8);
      expect(store.getState().notices.filter((n) => n.tone === 'alert')).toEqual([]);
      const stack = store.getState().snapshots[tableId].seats[0].chips;
      expect(Number.isInteger(stack) && stack >= 0).toBe(true);
      store.getState().leaveTable();
      await tick(20_000);
      expect(store.getState().table).toBeNull();
    });
  }

});

describe('live house event order', () => {
  it('keeps a new room\'s stage and lounge that arrive before its floor', () => {
    const net = fakeSocket();
    const store = createCasinoStore(() => net.socket);
    store.getState().setProfile({ playerId: 'me' });
    store.getState().joinLobby({ lobbyType: 'public' });
    net.receive('lobby_state', lobbyState());
    net.receive('stage_show_state', { roomCode: 'PUBLIC-ONYX-1', actId: 'a', bpm: 96 });
    net.receive('lounge_occupancy', {
      roomCode: 'PUBLIC-ONYX-1',
      spots: [{ spotId: 'bar-stool-0', playerId: null }],
    });
    net.receive('lobby_state', lobbyState({ roomCode: 'PUBLIC-ONYX-1' }));
    expect(store.getState().stageShow?.actId).toBe('a');
    expect(Object.keys(store.getState().loungeOccupancy)).toEqual(['bar-stool-0']);
    // A room that sent neither must not inherit them.
    net.receive('lobby_state', lobbyState({ roomCode: 'PUBLIC-2' }));
    expect(store.getState().stageShow).toBeNull();
    expect(store.getState().loungeOccupancy).toEqual({});
  });
});

describe('whose win it is', () => {
  const settlement: PotSettlementEvent = {
    tableId: 'tp',
    handId: 'h',
    wonByFold: false,
    awards: [{ potIndex: 0, amount: 400, winnerSeats: [2], winningRankName: 'Pair' }],
    showdownHands: [],
    updatedBalances: {},
  };
  const state = (seatIndex: number) => {
    const store = createCasinoStore(() => fakeSocket().socket);
    store.setState({ table: { tableId: 'tp', mode: 'seated', seatIndex } });
    return store.getState();
  };

  it('is only ever my own seat', () => {
    expect(settlementOutcome(state(0), settlement).won).toBe(false);
    expect(settlementOutcome(state(2), settlement)).toMatchObject({ won: true, net: 400 });
  });

  it('never celebrates an opponent', () => {
    const net = fakeSocket();
    const store = createCasinoStore(() => net.socket);
    store.getState().joinLobby({ lobbyType: 'public' });
    store.setState({ table: { tableId: 'tp', mode: 'seated', seatIndex: 0 } });
    net.receive('pot_settlement', settlement);
    expect(store.getState().celebration).toBeNull();
    expect(store.getState().lastBalanceDelta).toBeNull();
  });
});

/** Cards dealt from the top in the order given. */
const stacked = (ranks: number[]): DeckShuffler => async () => ({
  deck: Array.from({ length: 52 }, (_, i) => ({
    suit: 'spades' as const,
    rank: (ranks[i] ?? 2 + (i % 8)) as 2,
    faceUp: false,
  })),
  serverSeed: 'a'.repeat(64),
  serverSeedHash: 'b'.repeat(64),
});

async function sitAndDeal(store: ReturnType<typeof createCasinoStore>, tableId: string) {
  store.getState().requestSeat(tableId, 0);
  store.getState().confirmSit(2000);
  store.getState().arriveAtSeat();
  await tick();
  if (tableId.includes('blackjack')) {
    store.getState().placeBet(100);
    await tick();
  }
  store.getState().dealCards();
  await tick();
}

describe('solo house fairness and safety', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('publishes each card hand\'s hash before its seeds and reveals against it (solo felt)', async () => {
    const { store, id } = await solo({ shuffle: webShuffle });
    const table = id('teen-patti');
    store.getState().requestSeat(table, 0);
    store.getState().confirmSit(2000);
    store.getState().arriveAtSeat();
    await tick();
    const pre = () => store.getState().preCommitments;
    const first = Object.values(pre()).find((c) => c.tableId === table);
    expect(first?.handId).toContain('-next:');
    store.getState().dealCards();
    await settle();
    // Dealing consumed the sealed seed and sealed the following hand right away.
    expect(pre()[`${table}#${first!.nonce + 1}`]).toBeDefined();
    expect(store.getState().seedCommitment?.serverSeedHash).toBe(first!.serverSeedHash);
    for (let i = 0; i < 40 && !store.getState().provenHand; i++) {
      if (store.getState().turnPrompt) store.getState().playerAction('FOLD');
      await settle(250);
    }
    const proven = store.getState().provenHand!;
    expect(proven).toMatchObject({ nonce: first!.nonce, serverSeedHash: first!.serverSeedHash, sealedBeforeSeeds: true });
    const result = await checkFairness({
      serverSeed: proven.serverSeed,
      serverSeedHash: proven.serverSeedHash,
      nonce: proven.nonce,
      structuredSeeds: proven.seatClientSeeds!,
      deckOrder: proven.deckOrder,
    });
    expect(result).toMatchObject({ commitment: true, deck: true });
  });

  it('seals each seed before the round and spends it once', async () => {
    const { store } = await solo();
    const cabinet = 'SOLO-HOUSE:slots-2';
    const sealed = () => store.getState().fairCommitments;
    const slot = sealed()[cabinet]!;
    const untouched = sealed()['SOLO-HOUSE:slots-3']!.serverSeedHash;
    store.getState().openSlot(cabinet);
    store.getState().spinSlot();
    await tick();
    const spin = store.getState().slot.result!;
    expect(spin.serverSeedHash).toBe(slot.serverSeedHash);
    expect(verifyFairSeedCommitment(spin.serverSeed, slot.serverSeedHash)).toBe(true);
    expect(sealed()[cabinet]!.serverSeedHash).not.toBe(slot.serverSeedHash);
    expect(sealed()[cabinet]!.nonce).toBe(slot.nonce + 1);
    expect(sealed()['SOLO-HOUSE:slots-3']!.serverSeedHash).toBe(untouched);
    store.getState().revealSpin(spin.spinId);
    expect(Object.keys(store.getState().slotResultsByMachine)).toEqual([cabinet]);
    store.getState().leaveTable();

    const next = {
      baccarat: sealed()['SOLO-HOUSE:baccarat-1']!,
      dice: sealed()['SOLO-HOUSE:dice-1']!,
    };
    store.getState().playBaccarat([{ type: 'BANKER', amount: 100 }]);
    store.getState().playDice([{ type: 'FIELD', amount: 100 }]);
    await tick();
    for (const [game, proof] of [
      ['baccarat', store.getState().lastBaccaratProof!],
      ['dice', store.getState().lastDiceProof!],
    ] as const) {
      expect(proof.committedHash).toBe(next[game].serverSeedHash);
      expect(verifyFairSeedCommitment(proof.serverSeed, proof.committedHash!)).toBe(true);
      expect(proof.nonce).toBe(next[game].nonce);
      expect(sealed()[`SOLO-HOUSE:${game}-1`]!.nonce).toBe(next[game].nonce + 1);
    }
    store.getState().spinDailyWheel();
    await tick();
    const wheel = store.getState().lastWheelProof!;
    expect(verifyFairSeedCommitment(wheel.serverSeed, wheel.serverSeedHash)).toBe(true);
    expect(wheel.clientSeed).not.toBe('');
  });

  for (const game of ['teen-patti', 'poker', 'blackjack'] as const) {
    // Hero 10+6, the regular 9+8, dealer shows a 9: nobody's hand ends by itself.
    const shuffle = stacked([10, 9, 9, 6, 8, 7]);

    it(`returns every chip when a live ${game} hand is walked away from`, async () => {
      const { store, storage, id } = await solo({ shuffle });
      await sitAndDeal(store, id(game));
      if (game !== 'poker') expect(storage.save()).toMatchObject({ bankroll: 8000, escrow: 2000 });
      store.getState().leaveTable();
      await tick();
      expect(store.getState().chips).toBe(10_000);
      expect(storage.save()).toMatchObject({ bankroll: 10_000, escrow: 0 });
    });

    it(`returns every chip when the room closes on a live ${game} hand`, async () => {
      const { store, storage, id } = await solo({ shuffle });
      await sitAndDeal(store, id(game));
      store.getState().leaveLobby();
      expect(storage.save()).toMatchObject({ bankroll: 10_000, escrow: 0 });
    });
  }

  it('does not hand back a folded teen patti boot', async () => {
    const { store, id } = await solo({ shuffle: stacked([]) });
    await sitAndDeal(store, id('teen-patti'));
    for (let i = 0; i < 40 && !currentPrompt(store.getState()); i++) await tick(500);
    store.getState().playerAction('FOLD');
    await tick();
    store.getState().leaveTable();
    await tick();
    expect(store.getState().chips).toBe(9_980);
  });

  it('scales the free spin and refunds the roulette felt when the floor changes', async () => {
    const { store, id } = await solo({}, memory({ v: 1, bankroll: 20_000, escrow: 0, xp: 1_400 }));
    store.getState().openRoulette(id('roulette'));
    await tick();
    store.getState().placeRouletteBet('SPLIT', [2, 1]);
    store.getState().placeRouletteBet('STREET', [6, 4, 5]);
    store.getState().placeRouletteBet('CORNER', [5, 1, 4, 2]);
    store.getState().placeRouletteBet('SPLIT', [1, 9]);
    await tick();
    expect(store.getState().snapshots[id('roulette')].rouletteBets!.map((b) => b.numbers)).toEqual([
      [1, 2],
      [4, 5, 6],
      [1, 2, 4, 5],
    ]);
    expect(store.getState().chips).toBe(19_970);
    store.getState().leaveTable();
    await tick();
    store.getState().enterRoomTier('onyx-lounge');
    await tick();
    expect(store.getState()).toMatchObject({ roomTier: 'onyx-lounge', chips: 20_000 });
    store.getState().openSlot(id('slots'));
    store.getState().spinSlot(true);
    await tick();
    expect(store.getState().slot.result).toMatchObject({ betAmount: 500, usedFreeSpin: true });
  });

  it('posts three daily contracts and pays drink XP by price', async () => {
    const { store } = await solo();
    const daily = () => store.getState().missions.filter((m) => m.id.startsWith('daily:'));
    expect(daily().map((m) => m.id)).toEqual(lib.dailyMissionsFor(Date.now()).map((m) => m.id));
    expect(daily()).toHaveLength(3);
    store.getState().orderDrink('midnight-absinthe');
    await tick();
    expect(store.getState().xp).toBe(8);
  });

  it('credits a winning coup or throw toward hands won', async () => {
    const { store } = await solo();
    const won = () => store.getState().missions.find((m) => m.id === 'first-blood')!.current;
    for (let i = 0; i < 40 && won() === 0; i++) {
      store.getState().playDice([{ type: 'FIELD', amount: 10 }]);
      await tick();
      expect(won()).toBe(store.getState().dice.history.some((r) => r.netChipDelta > 0) ? 1 : 0);
    }
    expect(won()).toBe(1);
  });

  it('refuses a pack the save cannot afford in Velvet Cash, and changes nothing', async () => {
    const { store, storage } = await solo();
    expect(store.getState().cashBalance).toBe(25);
    const res = await store.getState().purchaseStoreBundle('founders-velvet-pack');
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/N\$50 Velvet Cash \(you have N\$25\)/);
    await tick();
    expect(store.getState()).toMatchObject({ chips: 10_000, cashBalance: 25, vipPassTier: 'bronze' });
    expect(storage.save()).toMatchObject({ bankroll: 10_000, cashBalance: 25 });
  });

  it('gives legacy saves the N$25 starter balance and keeps earned Velvet Cash', async () => {
    const legacy = memory({ v: 1, bankroll: 7_000, xp: 0 });
    const { store, storage } = await solo({}, legacy);
    expect(store.getState()).toMatchObject({ chips: 7_000, cashBalance: 25 });
    expect(storage.save().cashBalance ?? 25).toBe(25);
    const kept = memory({ v: 1, bankroll: 7_000, xp: 0, cashBalance: 210 });
    const again = await solo({}, kept);
    expect(again.store.getState().cashBalance).toBe(210);
  });

  it('pays N$15 per level gained, the same rule the online house uses', () => {
    expect(lib.STORE_BUNDLES.map((b) => b.priceCash)).toEqual([50, 150, 300]);
    expect(db.velvetCashForLevels(1, 4)).toBe(45);
    expect(db.velvetCashForWin(120)).toBe(3);
  });

  it('unlocks a bundle with Velvet Cash, links the save and recovers it', async () => {
    const { store, storage } = await solo({}, memory({ v: 1, bankroll: 10_000, xp: 0, cashBalance: 80 }));
    await expect(store.getState().purchaseStoreBundle('founders-velvet-pack')).resolves.toEqual({
      ok: true,
      cashSpent: 50,
    });
    await tick();
    expect(storage.save()).toMatchObject({ cashBalance: 30, bankroll: 35_000 });
    expect(store.getState()).toMatchObject({
      cashBalance: 30,
      chips: 35_000,
      walletChips: 35_000,
      vipPassTier: 'silver',
      vipTier: 'silver',
      lastBalanceDelta: { amount: 25_000, kind: 'win' },
      celebration: { title: "Founder's Velvet Pack" },
    });
    expect(store.getState().unlockedCosmetics).toContain('red-velvet-deck');

    await expect(store.getState().linkAccount('x', '1')).resolves.toMatchObject({ ok: false });
    const linked = await store.getState().linkAccount('Vesper_1', '4821');
    expect(linked.recoveryCode).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    expect(store.getState().accountHandle).toBe('vesper_1');
    expect(JSON.stringify(storage.save())).not.toContain('4821');
    expect(JSON.stringify(storage.save())).not.toContain(linked.recoveryCode);

    await expect(store.getState().recoverAccount('vesper_1', '0000')).resolves.toMatchObject({
      ok: false,
    });
    await expect(store.getState().recoverAccount(linked.recoveryCode!)).resolves.toEqual({
      ok: true,
    });
    await tick();
    expect(store.getState()).toMatchObject({ accountHandle: 'vesper_1', vipPassTier: 'silver' });
    expect(store.getState().profile.playerId).toBe('me');
    // The code is spent; the PIN still works.
    await expect(store.getState().recoverAccount(linked.recoveryCode!)).resolves.toMatchObject({
      ok: false,
    });
    await expect(store.getState().recoverAccount('Vesper_1', '4821')).resolves.toEqual({
      ok: true,
    });
  });
});

describe('two tabs on one save', () => {
  it('pays escrowed chips back once, to the newest house only', () => {
    const storage = memory({ v: 1, bankroll: 9_000, escrow: 0 });
    const first = createLocalHouse({ storage });
    first.connect();
    // The first tab sits down: 1,000 leaves the wallet for the felt.
    storage.setItem(SOLO_SAVE_KEY, JSON.stringify({ ...storage.save(), bankroll: 8_000, escrow: 1_000 }));

    createLocalHouse({ storage });
    expect(storage.save()).toMatchObject({ bankroll: 9_000, escrow: 0 });
    const claimed = storage.save().owner;

    // The old tab leaving (and refunding its own felt) must not write over the claim.
    first.disconnect();
    expect(storage.save()).toMatchObject({ bankroll: 9_000, escrow: 0, owner: claimed });
  });
});

describe('a house superseded by another tab', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('steps back to the gate and says why', async () => {
    const { store, storage } = await solo();
    createLocalHouse({ storage });
    // Any move in the old tab notices that the save has a new owner.
    store.getState().enterRoomTier('onyx-lounge');
    await tick();
    expect(store.getState().lobby).toBeNull();
    expect(store.getState().notices.map((n) => n.text).join()).toContain('another tab');
  });
});
