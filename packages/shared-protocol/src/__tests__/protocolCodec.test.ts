import { describe, expect, it } from 'vitest';
import {
  CardRank,
  CardSuit,
  CasinoFloor,
  ClientEnvelope,
  ClientIntentType,
  ClientPacket,
  CosmeticSlot,
  GameType,
  HoldemStreet,
  MissionStatus,
  ProtocolDecodeError,
  RejectionCode,
  RouletteBetType,
  SeatStatus,
  ServerEnvelope,
  ServerPacket,
  TableActionType,
  TableServiceItem,
  TeenPattiState,
  TeenPattiVariant,
  decodeClientEnvelope,
  decodeClientPacket,
  decodeServerEnvelope,
  decodeServerPacket,
  encodeClientEnvelope,
  encodeClientPacket,
  encodeServerEnvelope,
  encodeServerPacket,
} from '../index';

describe('shared-protocol Protobuf wire codec', () => {
  it('round-trips REQ_SIT_AT_SEAT and REQ_TABLE_ACTION intent packets cleanly', () => {
    const sitIntent: ClientPacket = {
      packetId: 'pkt-sit-1',
      intentType: ClientIntentType.REQ_SIT_AT_SEAT,
      clientTimestampMs: 1764041700000,
      reqSitAtSeat: {
        tableId: 'teen-patti-1',
        seatIndex: 2,
        buyInChips: 2500,
        clientSeed: 'velvet-client-alpha-99',
      },
    };

    const sitBytes = encodeClientPacket(sitIntent);
    expect(sitBytes).toBeInstanceOf(Uint8Array);
    expect(sitBytes.byteLength).toBeGreaterThan(10);

    const decodedSit = decodeClientPacket(sitBytes);
    expect(decodedSit).toEqual(sitIntent);

    const actionIntent: ClientPacket = {
      packetId: 'pkt-act-1',
      intentType: ClientIntentType.REQ_TABLE_ACTION,
      clientTimestampMs: 1764041705123,
      reqTableAction: {
        tableId: 'teen-patti-1',
        handId: 'hand-0001',
        action: TableActionType.RAISE_CHAAL,
        amount: 200,
        acceptSideshow: false,
        clientSeed: '',
      },
    };

    const actBytes = encodeClientPacket(actionIntent);
    const decodedAct = decodeClientPacket(actBytes);
    expect(decodedAct).toEqual(actionIntent);
  });

  it('round-trips EVT_TABLE_SNAPSHOT, EVT_SEED_COMMITMENT, EVT_SEED_REVEAL, and ERR_ACTION_REJECTED', () => {
    const snapshot: ServerPacket = {
      sequence: 42,
      serverTimestampMs: 1764041710000,
      tableId: 'teen-patti-1',
      kind: 'tableSnapshot',
      tableSnapshot: {
        state: TeenPattiState.BETTING_LOOP,
        handId: 'hand-42',
        nonce: 42,
        bootAmount: 20,
        pot: 180,
        currentBlindStake: 40,
        dealerSeatIndex: 0,
        activeSeatIndex: 1,
        turnExpiresAtMs: 1764041740000,
        turnRemainingMs: 30000,
        serverSeedHash: 'a'.repeat(64),
        seats: [
          {
            seatIndex: 0,
            playerId: 'p1',
            displayName: 'Ace',
            status: SeatStatus.SEAT_ACTIVE,
            chips: 2400,
            totalBet: 100,
            isSeen: true,
            blindTurnsUsed: 1,
            clientSeed: 'seed-1',
            cards: [
              { rank: CardRank.RANK_A, suit: CardSuit.SPADES, faceUp: true },
              { rank: CardRank.RANK_K, suit: CardSuit.HEARTS, faceUp: true },
              { rank: CardRank.RANK_Q, suit: CardSuit.DIAMONDS, faceUp: true },
            ],
            handCategory: '',
          },
          {
            seatIndex: 1,
            playerId: 'p2',
            displayName: 'Clara',
            status: SeatStatus.SEAT_ACTIVE,
            chips: 2420,
            totalBet: 80,
            isSeen: false,
            blindTurnsUsed: 2,
            clientSeed: 'seed-2',
            cards: [
              { rank: CardRank.RANK_UNSPECIFIED, suit: CardSuit.SUIT_UNSPECIFIED, faceUp: false },
              { rank: CardRank.RANK_UNSPECIFIED, suit: CardSuit.SUIT_UNSPECIFIED, faceUp: false },
              { rank: CardRank.RANK_UNSPECIFIED, suit: CardSuit.SUIT_UNSPECIFIED, faceUp: false },
            ],
            handCategory: '',
          },
        ],
        spectatorCount: 3,
        maxSeats: 5,
        maxBlindTurns: 4,
        maxBlindStake: 1280,
      },
    };

    const bytes = encodeServerPacket(snapshot);
    const decoded = decodeServerPacket(bytes);
    expect(decoded).toEqual(snapshot);

    const rej: ServerPacket = {
      sequence: 43,
      serverTimestampMs: 1764041710010,
      tableId: 'teen-patti-1',
      kind: 'actionRejected',
      actionRejected: {
        packetId: 'pkt-bad',
        code: RejectionCode.NOT_YOUR_TURN,
        message: 'It is seat 1 turn',
      },
    };
    expect(decodeServerPacket(encodeServerPacket(rej))).toEqual(rej);
  });

  it('throws ProtocolDecodeError on empty, truncated, or malformed binary frames', () => {
    expect(() => decodeClientPacket(new Uint8Array(0))).toThrow(ProtocolDecodeError);
    expect(() => decodeClientPacket(new Uint8Array([0xff, 0xff, 0x01]))).toThrow(ProtocolDecodeError);
    expect(() => decodeServerPacket(new Uint8Array(0))).toThrow(ProtocolDecodeError);
  });

  it('round-trips REQ_QUEUE_TABLE, REQ_LEAVE_QUEUE, EvtEmoteBroadcast, and EvtQueueUpdate', () => {
    const queueReq: ClientPacket = {
      packetId: 'pkt-q-1',
      intentType: ClientIntentType.REQ_QUEUE_TABLE,
      clientTimestampMs: 1764041720000,
      reqQueueTable: {
        tableId: 'teen-patti-1',
        preferredSeatIndex: 2,
        hasPreferredSeat: true,
      },
    };
    expect(decodeClientPacket(encodeClientPacket(queueReq))).toEqual(queueReq);

    const leaveQueueReq: ClientPacket = {
      packetId: 'pkt-q-2',
      intentType: ClientIntentType.REQ_LEAVE_QUEUE,
      clientTimestampMs: 1764041720500,
      reqLeaveQueue: {
        tableId: 'teen-patti-1',
      },
    };
    expect(decodeClientPacket(encodeClientPacket(leaveQueueReq))).toEqual(leaveQueueReq);

    const emoteEvt: ServerPacket = {
      sequence: 88,
      serverTimestampMs: 1764041721000,
      tableId: 'teen-patti-1',
      kind: 'emoteBroadcast',
      emoteBroadcast: {
        handId: 'teen-patti-1-hand-1',
        seatIndex: 1,
        playerId: 'bot-vikram',
        displayName: 'Vikram',
        emoteCode: 'TIP_HAT_FAREWELL',
        message: 'Time to refresh my drink, good luck!',
        isBot: true,
      },
    };
    expect(decodeServerPacket(encodeServerPacket(emoteEvt))).toEqual(emoteEvt);

    const queueEvt: ServerPacket = {
      sequence: 89,
      serverTimestampMs: 1764041722000,
      tableId: 'teen-patti-1',
      kind: 'queueUpdate',
      queueUpdate: {
        tableId: 'teen-patti-1',
        queuedPlayerIds: ['human-2'],
        availableSeatIndex: 1,
        nextPlayerId: 'human-2',
      },
    };
    expect(decodeServerPacket(encodeServerPacket(queueEvt))).toEqual(queueEvt);
  });

  it('round-trips Holdem snapshots, REQ_SYNC_FLOOR, REQ_FLOOR_EMOTE, EvtFloorState, and Envelope aliases', () => {
    const syncFloor: ClientEnvelope = {
      packetId: 'pkt-fl-1',
      intentType: ClientIntentType.REQ_SYNC_FLOOR,
      clientTimestampMs: 1764041730000,
      reqSyncFloor: {
        roomCode: 'VN8492',
        avatarPreset: 'crimson',
      },
    };
    expect(decodeClientEnvelope(encodeClientEnvelope(syncFloor))).toEqual(syncFloor);

    const floorEmote: ClientEnvelope = {
      packetId: 'pkt-fl-2',
      intentType: ClientIntentType.REQ_FLOOR_EMOTE,
      clientTimestampMs: 1764041730500,
      reqFloorEmote: {
        emoteCode: 'EMOTE_CHEER',
        tableId: 'holdem-1',
        message: 'Cheers!',
      },
    };
    expect(decodeClientEnvelope(encodeClientEnvelope(floorEmote))).toEqual(floorEmote);

    const holdemSnap: ServerEnvelope = {
      sequence: 90,
      serverTimestampMs: 1764041731000,
      tableId: 'holdem-1',
      kind: 'tableSnapshot',
      tableSnapshot: {
        state: TeenPattiState.BETTING_LOOP,
        handId: 'holdem-1-hand-3',
        nonce: 3,
        bootAmount: 20,
        pot: 150,
        currentBlindStake: 20,
        dealerSeatIndex: 0,
        activeSeatIndex: 2,
        turnExpiresAtMs: 1764041761000,
        turnRemainingMs: 30000,
        serverSeedHash: 'b'.repeat(64),
        seats: [
          {
            seatIndex: 0,
            playerId: 'bot-vikram',
            displayName: 'Vikram',
            status: SeatStatus.SEAT_ACTIVE,
            chips: 1960,
            totalBet: 40,
            isSeen: true,
            blindTurnsUsed: 0,
            clientSeed: 's0',
            cards: [
              { rank: CardRank.RANK_UNSPECIFIED, suit: CardSuit.SUIT_UNSPECIFIED, faceUp: false },
              { rank: CardRank.RANK_UNSPECIFIED, suit: CardSuit.SUIT_UNSPECIFIED, faceUp: false },
            ],
            handCategory: '',
            roundBet: 40,
            isBot: true,
            avatarPreset: 'danny',
            lastAction: 'CALL 40',
          },
        ],
        spectatorCount: 1,
        maxSeats: 6,
        maxBlindTurns: 0,
        maxBlindStake: 0,
        gameType: GameType.TEXAS_HOLDEM,
        street: HoldemStreet.FLOP,
        communityCards: [
          { rank: CardRank.RANK_A, suit: CardSuit.SPADES, faceUp: true },
          { rank: CardRank.RANK_K, suit: CardSuit.SPADES, faceUp: true },
          { rank: CardRank.RANK_10, suit: CardSuit.DIAMONDS, faceUp: true },
        ],
        smallBlind: 10,
        bigBlind: 20,
        currentStreetBet: 40,
        minRaise: 20,
        smallBlindSeatIndex: 1,
        bigBlindSeatIndex: 2,
        roomCode: 'VN8492',
        dealerStatus: 'Flop Betting',
      },
    };
    expect(decodeServerEnvelope(encodeServerEnvelope(holdemSnap))).toEqual(holdemSnap);

    const floorStateEvt: ServerEnvelope = {
      sequence: 91,
      serverTimestampMs: 1764041731500,
      tableId: '__floor__',
      kind: 'floorState',
      floorState: {
        roomCode: 'VN8492',
        assignedNumericId: 105,
        botsEnabled: true,
        players: [
          {
            playerId: 'p1',
            numericId: 105,
            displayName: 'Ace',
            avatarPreset: 'ace',
            isBot: false,
            badge: '',
          },
        ],
        tables: [
          {
            tableId: 'holdem-1',
            gameType: GameType.TEXAS_HOLDEM,
            state: TeenPattiState.BETTING_LOOP,
            street: HoldemStreet.FLOP,
            pot: 150,
            occupiedSeats: 3,
            maxSeats: 6,
            dealerStatus: 'Flop Betting',
            occupants: [
              {
                seatIndex: 0,
                playerId: 'bot-vikram',
                displayName: 'Vikram',
                avatarPreset: 'danny',
                isBot: true,
                numericId: 201,
              },
            ],
          },
        ],
      },
    };
    expect(decodeServerEnvelope(encodeServerEnvelope(floorStateEvt))).toEqual(floorStateEvt);
  });

  it('round-trips all Phase 2/3 client intents and server events (variants, blackjack, roulette, slots, lobby, cosmetics, missions, table service)', () => {
    const clientPackets: ClientPacket[] = [
      {
        packetId: 'pkt-hop-1',
        intentType: ClientIntentType.REQ_SHARD_HOP,
        clientTimestampMs: 1764041800000,
        reqShardHop: {
          preferredGameType: GameType.BLACKJACK,
          targetFloor: CasinoFloor.NEON_PIT,
        },
      },
      {
        packetId: 'pkt-priv-create',
        intentType: ClientIntentType.REQ_CREATE_PRIVATE_LOBBY,
        clientTimestampMs: 1764041800010,
        reqCreatePrivateLobby: {
          lobbyName: 'Midnight Noir',
          defaultTeenPattiVariant: TeenPattiVariant.MUFLIS,
          startingStack: 10000,
          turnTimerSeconds: 30,
          botsEnabled: false,
          useVipHostPass: true,
        },
      },
      {
        packetId: 'pkt-priv-join',
        intentType: ClientIntentType.REQ_JOIN_PRIVATE_LOBBY,
        clientTimestampMs: 1764041800020,
        reqJoinPrivateLobby: { roomCode: 'VN-8492' },
      },
      {
        packetId: 'pkt-priv-cfg',
        intentType: ClientIntentType.REQ_UPDATE_LOBBY_CONFIG,
        clientTimestampMs: 1764041800030,
        reqUpdateLobbyConfig: {
          roomCode: 'VN-8492',
          teenPattiVariant: TeenPattiVariant.AK47,
          startingStack: 25000,
          turnTimerSeconds: 15,
          botsEnabled: true,
          tableId: 'tp-1',
        },
      },
      {
        packetId: 'pkt-spec-react',
        intentType: ClientIntentType.REQ_SPECTATOR_REACTION,
        clientTimestampMs: 1764041800040,
        reqSpectatorReaction: { tableId: 'tp-1', reactionCode: 'APPLAUSE' },
      },
      {
        packetId: 'pkt-cosmetic',
        intentType: ClientIntentType.REQ_EQUIP_COSMETIC,
        clientTimestampMs: 1764041800050,
        reqEquipCosmetic: { slot: CosmeticSlot.WRISTWEAR, itemId: 'watch_chrono_89' },
      },
      {
        packetId: 'pkt-mission',
        intentType: ClientIntentType.REQ_CLAIM_MISSION,
        clientTimestampMs: 1764041800060,
        reqClaimMission: { missionId: 'blind-streak-3' },
      },
      {
        packetId: 'pkt-service',
        intentType: ClientIntentType.REQ_ORDER_TABLE_SERVICE,
        clientTimestampMs: 1764041800070,
        reqOrderTableService: { tableId: 'bj-1', item: TableServiceItem.VINTAGE_CHAMPAGNE },
      },
      {
        packetId: 'pkt-floor',
        intentType: ClientIntentType.REQ_CHANGE_FLOOR,
        clientTimestampMs: 1764041800080,
        reqChangeFloor: { targetFloor: CasinoFloor.CRIMSON_PENTHOUSE },
      },
      {
        packetId: 'pkt-slot',
        intentType: ClientIntentType.REQ_SLOT_SPIN,
        clientTimestampMs: 1764041800090,
        reqSlotSpin: {
          machineId: 'slot-noir-1',
          betAmount: 100,
          useFreeSpin: false,
          clientSeed: 'spin-seed-1',
        },
      },
      {
        packetId: 'pkt-roulette-act',
        intentType: ClientIntentType.REQ_TABLE_ACTION,
        clientTimestampMs: 1764041800100,
        reqTableAction: {
          tableId: 'roulette-1',
          handId: 'r-10',
          action: TableActionType.ROULETTE_PLACE_BET,
          amount: 250,
          acceptSideshow: false,
          clientSeed: 'r-seed',
          handIndex: 1,
          rouletteBetType: RouletteBetType.CORNER,
          rouletteNumbers: [1, 2, 4, 5],
        },
      },
    ];

    for (const pkt of clientPackets) {
      expect(decodeClientPacket(encodeClientPacket(pkt))).toEqual(pkt);
    }

    const serverPackets: ServerPacket[] = [
      {
        sequence: 101,
        serverTimestampMs: 1764041801000,
        tableId: '__lobby__',
        kind: 'privateLobbyState',
        privateLobbyState: {
          roomCode: 'VN-8492',
          hostPlayerId: 'p1',
          lobbyName: 'Midnight Noir',
          defaultTeenPattiVariant: TeenPattiVariant.HUKAM,
          startingStack: 10000,
          turnTimerSeconds: 30,
          botsEnabled: false,
          isVipUnlimited: true,
          expiresAtMs: 0,
          freeWeeklyPassesRemaining: 2,
        },
      },
      {
        sequence: 102,
        serverTimestampMs: 1764041801010,
        tableId: 'tp-1',
        kind: 'spectatorReaction',
        spectatorReaction: {
          tableId: 'tp-1',
          playerId: 'spec-1',
          displayName: 'Clara',
          reactionCode: 'GASP',
        },
      },
      {
        sequence: 103,
        serverTimestampMs: 1764041801020,
        tableId: '__floor__',
        kind: 'shardHopReady',
        shardHopReady: {
          targetShardId: 'shard-neon-02',
          targetTableId: 'bj-2',
          gameType: GameType.BLACKJACK,
          floor: CasinoFloor.NEON_PIT,
        },
      },
      {
        sequence: 104,
        serverTimestampMs: 1764041801030,
        tableId: '__player__',
        kind: 'wardrobeState',
        wardrobeState: {
          playerId: 'p1',
          equipped: [{ slot: CosmeticSlot.SUIT_JACKET, itemId: 'tux_crimson' }],
          unlockedItemIds: ['tux_crimson', 'watch_chrono_89'],
        },
      },
      {
        sequence: 105,
        serverTimestampMs: 1764041801040,
        tableId: '__player__',
        kind: 'missionsUpdate',
        missionsUpdate: {
          playerId: 'p1',
          missions: [
            {
              missionId: 'blind-streak-3',
              title: 'Eyes Closed',
              description: 'Win a pot on a 3-round Blind streak',
              progress: 3,
              target: 3,
              rewardChips: 1500,
              rewardPrestigeXp: 250,
              status: MissionStatus.MISSION_COMPLETED,
            },
          ],
        },
      },
      {
        sequence: 106,
        serverTimestampMs: 1764041801050,
        tableId: 'tp-1',
        kind: 'tableServiceBroadcast',
        tableServiceBroadcast: {
          tableId: 'tp-1',
          buyerPlayerId: 'p1',
          buyerDisplayName: 'Ace',
          item: TableServiceItem.VINTAGE_CHAMPAGNE,
          costChips: 500,
          prestigeXpAwarded: 100,
          buffExpiresAtMs: 1764042100000,
        },
      },
      {
        sequence: 107,
        serverTimestampMs: 1764041801060,
        tableId: 'slot-noir-1',
        kind: 'slotSpinResult',
        slotSpinResult: {
          machineId: 'slot-noir-1',
          spinId: 'spin-9',
          reels: ['VELVET_7', 'VELVET_7', 'VELVET_7'],
          betAmount: 100,
          payout: 5000,
          isJackpot: true,
          usedFreeSpin: false,
          freeSpinsRemaining: 1,
          serverSeedHash: 'b'.repeat(64),
          serverSeed: 'c'.repeat(64),
        },
      },
      {
        sequence: 108,
        serverTimestampMs: 1764041801070,
        tableId: 'bj-1',
        kind: 'blackjackSnapshot',
        blackjackSnapshot: {
          handId: 'bj-h1',
          phase: 'PLAYER_TURN',
          activeSeatIndex: 0,
          activeHandIndex: 0,
          dealerCards: [
            { rank: CardRank.RANK_A, suit: CardSuit.SPADES, faceUp: true },
            { rank: CardRank.RANK_UNSPECIFIED, suit: CardSuit.SUIT_UNSPECIFIED, faceUp: false },
          ],
          dealerTotal: 11,
          insuranceOffered: true,
          shoeCardsRemaining: 298,
          serverSeedHash: 'd'.repeat(64),
          seats: [
            {
              seatIndex: 0,
              playerId: 'p1',
              displayName: 'Ace',
              chips: 4800,
              insuranceBet: 0,
              activeHandIndex: 0,
              hands: [
                {
                  handIndex: 0,
                  cards: [
                    { rank: CardRank.RANK_10, suit: CardSuit.HEARTS, faceUp: true },
                    { rank: CardRank.RANK_8, suit: CardSuit.CLUBS, faceUp: true },
                  ],
                  bestTotal: 18,
                  isSoft: false,
                  isBlackjack: false,
                  isBusted: false,
                  isStood: false,
                  isDoubled: false,
                  bet: 200,
                  payout: 0,
                },
              ],
            },
          ],
        },
      },
      {
        sequence: 109,
        serverTimestampMs: 1764041801080,
        tableId: 'roulette-1',
        kind: 'rouletteSnapshot',
        rouletteSnapshot: {
          roundId: 'rl-4',
          phase: 'SETTLEMENT',
          bettingExpiresAtMs: 1764041820000,
          winningNumber: 17,
          winningColor: 'BLACK',
          serverSeedHash: 'e'.repeat(64),
          bets: [
            {
              playerId: 'p1',
              betType: RouletteBetType.STRAIGHT,
              numbers: [17],
              amount: 100,
              payout: 3600,
            },
          ],
        },
      },
    ];

    for (const pkt of serverPackets) {
      expect(decodeServerPacket(encodeServerPacket(pkt))).toEqual(pkt);
    }
  });
});
