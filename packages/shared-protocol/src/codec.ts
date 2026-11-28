import protobuf from 'protobufjs';
import { TABLE_PROTOCOL_DESCRIPTOR } from './generated/tableProtocolDescriptor';
import {
  BlackjackHandSnapshot,
  BlackjackSeatSnapshot,
  CardRank,
  CardSuit,
  CasinoFloor,
  ClientEnvelope,
  ClientIntentType,
  ClientPacket,
  CosmeticSlot,
  EquippedCosmetic,
  EvtBlackjackSnapshot,
  EvtEmoteBroadcast,
  EvtFloorState,
  EvtMissionsUpdate,
  EvtPotSettlement,
  EvtPrivateLobbyState,
  EvtQueueUpdate,
  EvtRouletteSnapshot,
  EvtSeedCommitment,
  EvtSeedReveal,
  EvtShardHopReady,
  EvtSideshowPrompt,
  EvtSideshowResolved,
  EvtSlotSpinResult,
  EvtSpectatorReaction,
  EvtTableServiceBroadcast,
  EvtTableSnapshot,
  EvtWardrobeState,
  FloorPlayerMeta,
  FloorSeatOccupant,
  FloorTableSummary,
  GameType,
  HoldemStreet,
  MissionProgress,
  MissionStatus,
  ProtoCard,
  RejectionCode,
  RouletteBetEntry,
  RouletteBetType,
  SeatSeed,
  SeatSnapshot,
  SeatStatus,
  ServerEnvelope,
  ServerPacket,
  ShowdownHand,
  TableActionType,
  TableServiceItem,
  TeenPattiState,
  TeenPattiVariant,
} from './types';

const root = protobuf.Root.fromJSON(
  TABLE_PROTOCOL_DESCRIPTOR as unknown as protobuf.INamespace
);
root.resolveAll();

const ClientPacketType = root.lookupType('velvet_noir.table.v1.ClientPacket');
const ServerPacketType = root.lookupType('velvet_noir.table.v1.ServerPacket');

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (v && typeof v === 'object' && 'toNumber' in v) {
    return (v as { toNumber: () => number }).toNumber();
  }
  return fallback;
}

function toStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function toBool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function normalizeCard(raw: Record<string, unknown> | undefined): ProtoCard {
  return {
    rank: toNum(raw?.rank, CardRank.RANK_UNSPECIFIED) as CardRank,
    suit: toNum(raw?.suit, CardSuit.SUIT_UNSPECIFIED) as CardSuit,
    faceUp: toBool(raw?.faceUp),
  };
}

function normalizeSeatSeed(raw: Record<string, unknown>): SeatSeed {
  return {
    seatIndex: toNum(raw.seatIndex),
    playerId: toStr(raw.playerId),
    clientSeed: toStr(raw.clientSeed),
  };
}

function normalizeSeatSnapshot(raw: Record<string, unknown>): SeatSnapshot {
  const rawCards = Array.isArray(raw.cards) ? raw.cards : [];
  const seat: SeatSnapshot = {
    seatIndex: toNum(raw.seatIndex),
    playerId: toStr(raw.playerId),
    displayName: toStr(raw.displayName),
    status: toNum(raw.status, SeatStatus.SEAT_EMPTY) as SeatStatus,
    chips: toNum(raw.chips),
    totalBet: toNum(raw.totalBet),
    isSeen: toBool(raw.isSeen),
    blindTurnsUsed: toNum(raw.blindTurnsUsed),
    clientSeed: toStr(raw.clientSeed),
    cards: rawCards.map((c) => normalizeCard(c as Record<string, unknown>)),
    handCategory: toStr(raw.handCategory),
  };
  if (raw.roundBet !== undefined) seat.roundBet = toNum(raw.roundBet);
  if (raw.isBot !== undefined) seat.isBot = toBool(raw.isBot);
  if (raw.avatarPreset !== undefined) seat.avatarPreset = toStr(raw.avatarPreset);
  if (raw.lastAction !== undefined) seat.lastAction = toStr(raw.lastAction);
  return seat;
}

function normalizeFloorPlayerMeta(raw: Record<string, unknown>): FloorPlayerMeta {
  return {
    playerId: toStr(raw.playerId),
    numericId: toNum(raw.numericId),
    displayName: toStr(raw.displayName),
    avatarPreset: toStr(raw.avatarPreset),
    isBot: toBool(raw.isBot),
    badge: toStr(raw.badge),
  };
}

function normalizeFloorSeatOccupant(raw: Record<string, unknown>): FloorSeatOccupant {
  return {
    seatIndex: toNum(raw.seatIndex),
    playerId: toStr(raw.playerId),
    displayName: toStr(raw.displayName),
    avatarPreset: toStr(raw.avatarPreset),
    isBot: toBool(raw.isBot),
    numericId: toNum(raw.numericId),
  };
}

function normalizeFloorTableSummary(raw: Record<string, unknown>): FloorTableSummary {
  const occs = Array.isArray(raw.occupants) ? raw.occupants : [];
  return {
    tableId: toStr(raw.tableId),
    gameType: toNum(raw.gameType, GameType.TEEN_PATTI) as GameType,
    state: toNum(raw.state, TeenPattiState.IDLE) as TeenPattiState,
    street: toNum(raw.street, HoldemStreet.STREET_UNSPECIFIED) as HoldemStreet,
    pot: toNum(raw.pot),
    occupiedSeats: toNum(raw.occupiedSeats),
    maxSeats: toNum(raw.maxSeats),
    dealerStatus: toStr(raw.dealerStatus),
    occupants: occs.map((o) => normalizeFloorSeatOccupant(o as Record<string, unknown>)),
  };
}

function normalizeShowdownHand(raw: Record<string, unknown>): ShowdownHand {
  const rawCards = Array.isArray(raw.cards) ? raw.cards : [];
  return {
    seatIndex: toNum(raw.seatIndex),
    playerId: toStr(raw.playerId),
    cards: rawCards.map((c) => normalizeCard(c as Record<string, unknown>)),
    handCategory: toStr(raw.handCategory),
    handScore: toNum(raw.handScore),
  };
}

export class ProtocolDecodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProtocolDecodeError';
  }
}

/**
 * Encodes a zero-trust client intent packet into binary Protobuf bytes.
 */
export function encodeClientPacket(packet: ClientPacket): Uint8Array {
  const raw: Record<string, unknown> = {
    packetId: packet.packetId,
    intentType: packet.intentType,
    clientTimestampMs: packet.clientTimestampMs,
  };

  switch (packet.intentType) {
    case ClientIntentType.REQ_SIT_AT_SEAT:
      raw.reqSitAtSeat = packet.reqSitAtSeat;
      break;
    case ClientIntentType.REQ_TABLE_ACTION:
      raw.reqTableAction = packet.reqTableAction;
      break;
    case ClientIntentType.REQ_LEAVE_SEAT:
      raw.reqLeaveSeat = packet.reqLeaveSeat;
      break;
    case ClientIntentType.REQ_SPECTATE_TABLE:
      raw.reqSpectateTable = packet.reqSpectateTable;
      break;
    case ClientIntentType.REQ_SYNC_TABLE:
      raw.reqSyncTable = packet.reqSyncTable;
      break;
    case ClientIntentType.REQ_QUEUE_TABLE:
      raw.reqQueueTable = packet.reqQueueTable;
      break;
    case ClientIntentType.REQ_LEAVE_QUEUE:
      raw.reqLeaveQueue = packet.reqLeaveQueue;
      break;
    case ClientIntentType.REQ_SYNC_FLOOR:
      raw.reqSyncFloor = packet.reqSyncFloor;
      break;
    case ClientIntentType.REQ_FLOOR_EMOTE:
      raw.reqFloorEmote = packet.reqFloorEmote;
      break;
    case ClientIntentType.REQ_SHARD_HOP:
      raw.reqShardHop = packet.reqShardHop;
      break;
    case ClientIntentType.REQ_CREATE_PRIVATE_LOBBY:
      raw.reqCreatePrivateLobby = packet.reqCreatePrivateLobby;
      break;
    case ClientIntentType.REQ_JOIN_PRIVATE_LOBBY:
      raw.reqJoinPrivateLobby = packet.reqJoinPrivateLobby;
      break;
    case ClientIntentType.REQ_UPDATE_LOBBY_CONFIG:
      raw.reqUpdateLobbyConfig = packet.reqUpdateLobbyConfig;
      break;
    case ClientIntentType.REQ_SPECTATOR_REACTION:
      raw.reqSpectatorReaction = packet.reqSpectatorReaction;
      break;
    case ClientIntentType.REQ_EQUIP_COSMETIC:
      raw.reqEquipCosmetic = packet.reqEquipCosmetic;
      break;
    case ClientIntentType.REQ_CLAIM_MISSION:
      raw.reqClaimMission = packet.reqClaimMission;
      break;
    case ClientIntentType.REQ_ORDER_TABLE_SERVICE:
      raw.reqOrderTableService = packet.reqOrderTableService;
      break;
    case ClientIntentType.REQ_CHANGE_FLOOR:
      raw.reqChangeFloor = packet.reqChangeFloor;
      break;
    case ClientIntentType.REQ_SLOT_SPIN:
      raw.reqSlotSpin = packet.reqSlotSpin;
      break;
  }

  const err = ClientPacketType.verify(raw);
  if (err) {
    throw new ProtocolDecodeError(`Invalid ClientPacket: ${err}`);
  }
  const msg = ClientPacketType.create(raw);
  return ClientPacketType.encode(msg).finish();
}

/**
 * Decodes and structurally validates an incoming binary Protobuf ClientPacket.
 * Rejects mismatched intent_type / oneof payloads or corrupt wire frames.
 */
export function decodeClientPacket(bytes: Uint8Array): ClientPacket {
  if (bytes.byteLength === 0) {
    throw new ProtocolDecodeError('Empty binary frame');
  }

  let decodedMsg: protobuf.Message<Record<string, unknown>>;
  try {
    decodedMsg = ClientPacketType.decode(bytes);
  } catch (err) {
    throw new ProtocolDecodeError(
      err instanceof Error ? err.message : 'Protobuf decode error'
    );
  }

  const obj = ClientPacketType.toObject(decodedMsg, {
    enums: Number,
    longs: Number,
    defaults: false,
    oneofs: true,
  }) as Record<string, unknown>;

  const packetId = toStr(obj.packetId);
  const intentType = toNum(obj.intentType) as ClientIntentType;
  const clientTimestampMs = toNum(obj.clientTimestampMs);

  switch (intentType) {
    case ClientIntentType.REQ_SIT_AT_SEAT: {
      const p = obj.reqSitAtSeat as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqSitAtSeat') {
        throw new ProtocolDecodeError('REQ_SIT_AT_SEAT missing reqSitAtSeat payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqSitAtSeat: {
          tableId: toStr(p.tableId),
          seatIndex: toNum(p.seatIndex),
          buyInChips: toNum(p.buyInChips),
          clientSeed: toStr(p.clientSeed),
        },
      };
    }
    case ClientIntentType.REQ_TABLE_ACTION: {
      const p = obj.reqTableAction as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqTableAction') {
        throw new ProtocolDecodeError('REQ_TABLE_ACTION missing reqTableAction payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqTableAction: {
          tableId: toStr(p.tableId),
          handId: toStr(p.handId),
          action: toNum(p.action, TableActionType.TABLE_ACTION_UNSPECIFIED) as TableActionType,
          amount: toNum(p.amount),
          acceptSideshow: toBool(p.acceptSideshow),
          clientSeed: toStr(p.clientSeed),
          ...(p.handIndex !== undefined ? { handIndex: toNum(p.handIndex) } : {}),
          ...(p.rouletteBetType !== undefined
            ? { rouletteBetType: toNum(p.rouletteBetType) as RouletteBetType }
            : {}),
          ...(Array.isArray(p.rouletteNumbers)
            ? { rouletteNumbers: p.rouletteNumbers.map((n) => toNum(n)) }
            : {}),
        },
      };
    }
    case ClientIntentType.REQ_LEAVE_SEAT: {
      const p = obj.reqLeaveSeat as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqLeaveSeat') {
        throw new ProtocolDecodeError('REQ_LEAVE_SEAT missing reqLeaveSeat payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqLeaveSeat: {
          tableId: toStr(p.tableId),
        },
      };
    }
    case ClientIntentType.REQ_SPECTATE_TABLE: {
      const p = obj.reqSpectateTable as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqSpectateTable') {
        throw new ProtocolDecodeError('REQ_SPECTATE_TABLE missing reqSpectateTable payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqSpectateTable: {
          tableId: toStr(p.tableId),
        },
      };
    }
    case ClientIntentType.REQ_SYNC_TABLE: {
      const p = obj.reqSyncTable as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqSyncTable') {
        throw new ProtocolDecodeError('REQ_SYNC_TABLE missing reqSyncTable payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqSyncTable: {
          tableId: toStr(p.tableId),
        },
      };
    }
    case ClientIntentType.REQ_QUEUE_TABLE: {
      const p = obj.reqQueueTable as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqQueueTable') {
        throw new ProtocolDecodeError('REQ_QUEUE_TABLE missing reqQueueTable payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqQueueTable: {
          tableId: toStr(p.tableId),
          preferredSeatIndex: toNum(p.preferredSeatIndex),
          hasPreferredSeat: toBool(p.hasPreferredSeat),
        },
      };
    }
    case ClientIntentType.REQ_LEAVE_QUEUE: {
      const p = obj.reqLeaveQueue as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqLeaveQueue') {
        throw new ProtocolDecodeError('REQ_LEAVE_QUEUE missing reqLeaveQueue payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqLeaveQueue: {
          tableId: toStr(p.tableId),
        },
      };
    }
    case ClientIntentType.REQ_SYNC_FLOOR: {
      const p = obj.reqSyncFloor as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqSyncFloor') {
        throw new ProtocolDecodeError('REQ_SYNC_FLOOR missing reqSyncFloor payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqSyncFloor: {
          roomCode: toStr(p.roomCode),
          avatarPreset: toStr(p.avatarPreset),
        },
      };
    }
    case ClientIntentType.REQ_FLOOR_EMOTE: {
      const p = obj.reqFloorEmote as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqFloorEmote') {
        throw new ProtocolDecodeError('REQ_FLOOR_EMOTE missing reqFloorEmote payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqFloorEmote: {
          emoteCode: toStr(p.emoteCode),
          tableId: toStr(p.tableId),
          message: toStr(p.message),
        },
      };
    }
    case ClientIntentType.REQ_SHARD_HOP: {
      const p = obj.reqShardHop as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqShardHop') {
        throw new ProtocolDecodeError('REQ_SHARD_HOP missing reqShardHop payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqShardHop: {
          preferredGameType: toNum(p.preferredGameType, GameType.GAME_TYPE_UNSPECIFIED) as GameType,
          targetFloor: toNum(p.targetFloor, CasinoFloor.FLOOR_UNSPECIFIED) as CasinoFloor,
        },
      };
    }
    case ClientIntentType.REQ_CREATE_PRIVATE_LOBBY: {
      const p = obj.reqCreatePrivateLobby as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqCreatePrivateLobby') {
        throw new ProtocolDecodeError('REQ_CREATE_PRIVATE_LOBBY missing reqCreatePrivateLobby payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqCreatePrivateLobby: {
          lobbyName: toStr(p.lobbyName),
          defaultTeenPattiVariant: toNum(
            p.defaultTeenPattiVariant,
            TeenPattiVariant.CLASSIC
          ) as TeenPattiVariant,
          startingStack: toNum(p.startingStack),
          turnTimerSeconds: toNum(p.turnTimerSeconds),
          botsEnabled: toBool(p.botsEnabled),
          useVipHostPass: toBool(p.useVipHostPass),
        },
      };
    }
    case ClientIntentType.REQ_JOIN_PRIVATE_LOBBY: {
      const p = obj.reqJoinPrivateLobby as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqJoinPrivateLobby') {
        throw new ProtocolDecodeError('REQ_JOIN_PRIVATE_LOBBY missing reqJoinPrivateLobby payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqJoinPrivateLobby: {
          roomCode: toStr(p.roomCode),
        },
      };
    }
    case ClientIntentType.REQ_UPDATE_LOBBY_CONFIG: {
      const p = obj.reqUpdateLobbyConfig as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqUpdateLobbyConfig') {
        throw new ProtocolDecodeError('REQ_UPDATE_LOBBY_CONFIG missing reqUpdateLobbyConfig payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqUpdateLobbyConfig: {
          roomCode: toStr(p.roomCode),
          teenPattiVariant: toNum(p.teenPattiVariant, TeenPattiVariant.CLASSIC) as TeenPattiVariant,
          startingStack: toNum(p.startingStack),
          turnTimerSeconds: toNum(p.turnTimerSeconds),
          botsEnabled: toBool(p.botsEnabled),
          tableId: toStr(p.tableId),
        },
      };
    }
    case ClientIntentType.REQ_SPECTATOR_REACTION: {
      const p = obj.reqSpectatorReaction as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqSpectatorReaction') {
        throw new ProtocolDecodeError('REQ_SPECTATOR_REACTION missing reqSpectatorReaction payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqSpectatorReaction: {
          tableId: toStr(p.tableId),
          reactionCode: toStr(p.reactionCode),
        },
      };
    }
    case ClientIntentType.REQ_EQUIP_COSMETIC: {
      const p = obj.reqEquipCosmetic as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqEquipCosmetic') {
        throw new ProtocolDecodeError('REQ_EQUIP_COSMETIC missing reqEquipCosmetic payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqEquipCosmetic: {
          slot: toNum(p.slot, CosmeticSlot.COSMETIC_SLOT_UNSPECIFIED) as CosmeticSlot,
          itemId: toStr(p.itemId),
        },
      };
    }
    case ClientIntentType.REQ_CLAIM_MISSION: {
      const p = obj.reqClaimMission as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqClaimMission') {
        throw new ProtocolDecodeError('REQ_CLAIM_MISSION missing reqClaimMission payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqClaimMission: {
          missionId: toStr(p.missionId),
        },
      };
    }
    case ClientIntentType.REQ_ORDER_TABLE_SERVICE: {
      const p = obj.reqOrderTableService as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqOrderTableService') {
        throw new ProtocolDecodeError('REQ_ORDER_TABLE_SERVICE missing reqOrderTableService payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqOrderTableService: {
          tableId: toStr(p.tableId),
          item: toNum(p.item, TableServiceItem.TABLE_SERVICE_UNSPECIFIED) as TableServiceItem,
        },
      };
    }
    case ClientIntentType.REQ_CHANGE_FLOOR: {
      const p = obj.reqChangeFloor as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqChangeFloor') {
        throw new ProtocolDecodeError('REQ_CHANGE_FLOOR missing reqChangeFloor payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqChangeFloor: {
          targetFloor: toNum(p.targetFloor, CasinoFloor.FLOOR_UNSPECIFIED) as CasinoFloor,
        },
      };
    }
    case ClientIntentType.REQ_SLOT_SPIN: {
      const p = obj.reqSlotSpin as Record<string, unknown> | undefined;
      if (!p || obj.payload !== 'reqSlotSpin') {
        throw new ProtocolDecodeError('REQ_SLOT_SPIN missing reqSlotSpin payload');
      }
      return {
        packetId,
        intentType,
        clientTimestampMs,
        reqSlotSpin: {
          machineId: toStr(p.machineId),
          betAmount: toNum(p.betAmount),
          useFreeSpin: toBool(p.useFreeSpin),
          clientSeed: toStr(p.clientSeed),
        },
      };
    }
    default:
      throw new ProtocolDecodeError(`Unsupported ClientIntentType: ${intentType}`);
  }
}

/**
 * Encodes a server-authoritative packet into binary Protobuf bytes.
 */
export function encodeServerPacket(packet: ServerPacket): Uint8Array {
  const raw: Record<string, unknown> = {
    sequence: packet.sequence,
    serverTimestampMs: packet.serverTimestampMs,
    tableId: packet.tableId,
  };

  switch (packet.kind) {
    case 'actionAck':
      raw.actionAck = packet.actionAck;
      break;
    case 'actionRejected':
      raw.actionRejected = packet.actionRejected;
      break;
    case 'seedCommitment':
      raw.seedCommitment = packet.seedCommitment;
      break;
    case 'seedReveal':
      raw.seedReveal = packet.seedReveal;
      break;
    case 'tableSnapshot':
      raw.tableSnapshot = packet.tableSnapshot;
      break;
    case 'sideshowPrompt':
      raw.sideshowPrompt = packet.sideshowPrompt;
      break;
    case 'sideshowResolved':
      raw.sideshowResolved = packet.sideshowResolved;
      break;
    case 'potSettlement':
      raw.potSettlement = packet.potSettlement;
      break;
    case 'emoteBroadcast':
      raw.emoteBroadcast = packet.emoteBroadcast;
      break;
    case 'queueUpdate':
      raw.queueUpdate = packet.queueUpdate;
      break;
    case 'floorState':
      raw.floorState = packet.floorState;
      break;
    case 'privateLobbyState':
      raw.privateLobbyState = packet.privateLobbyState;
      break;
    case 'spectatorReaction':
      raw.spectatorReaction = packet.spectatorReaction;
      break;
    case 'shardHopReady':
      raw.shardHopReady = packet.shardHopReady;
      break;
    case 'wardrobeState':
      raw.wardrobeState = packet.wardrobeState;
      break;
    case 'missionsUpdate':
      raw.missionsUpdate = packet.missionsUpdate;
      break;
    case 'tableServiceBroadcast':
      raw.tableServiceBroadcast = packet.tableServiceBroadcast;
      break;
    case 'slotSpinResult':
      raw.slotSpinResult = packet.slotSpinResult;
      break;
    case 'blackjackSnapshot':
      raw.blackjackSnapshot = packet.blackjackSnapshot;
      break;
    case 'rouletteSnapshot':
      raw.rouletteSnapshot = packet.rouletteSnapshot;
      break;
  }

  const err = ServerPacketType.verify(raw);
  if (err) {
    throw new ProtocolDecodeError(`Invalid ServerPacket: ${err}`);
  }
  const msg = ServerPacketType.create(raw);
  return ServerPacketType.encode(msg).finish();
}

/**
 * Decodes a binary Protobuf ServerPacket frame.
 */
export function decodeServerPacket(bytes: Uint8Array): ServerPacket {
  if (bytes.byteLength === 0) {
    throw new ProtocolDecodeError('Empty binary frame');
  }

  let decodedMsg: protobuf.Message<Record<string, unknown>>;
  try {
    decodedMsg = ServerPacketType.decode(bytes);
  } catch (err) {
    throw new ProtocolDecodeError(
      err instanceof Error ? err.message : 'Protobuf decode error'
    );
  }

  const obj = ServerPacketType.toObject(decodedMsg, {
    enums: Number,
    longs: Number,
    defaults: false,
    oneofs: true,
  }) as Record<string, unknown>;

  const base = {
    sequence: toNum(obj.sequence),
    serverTimestampMs: toNum(obj.serverTimestampMs),
    tableId: toStr(obj.tableId),
  };

  switch (obj.payload) {
    case 'actionAck': {
      const p = obj.actionAck as Record<string, unknown>;
      return {
        ...base,
        kind: 'actionAck',
        actionAck: {
          packetId: toStr(p.packetId),
          handId: toStr(p.handId),
          state: toNum(p.state, TeenPattiState.IDLE) as TeenPattiState,
        },
      };
    }
    case 'actionRejected': {
      const p = obj.actionRejected as Record<string, unknown>;
      return {
        ...base,
        kind: 'actionRejected',
        actionRejected: {
          packetId: toStr(p.packetId),
          code: toNum(p.code, RejectionCode.REJECTION_UNSPECIFIED) as RejectionCode,
          message: toStr(p.message),
        },
      };
    }
    case 'seedCommitment': {
      const p = obj.seedCommitment as Record<string, unknown>;
      const seeds = Array.isArray(p.seatedClientSeeds) ? p.seatedClientSeeds : [];
      const seedCommitment: EvtSeedCommitment = {
        handId: toStr(p.handId),
        nonce: toNum(p.nonce),
        serverSeedHash: toStr(p.serverSeedHash),
        seatedClientSeeds: seeds.map((s) => normalizeSeatSeed(s as Record<string, unknown>)),
      };
      return { ...base, kind: 'seedCommitment', seedCommitment };
    }
    case 'seedReveal': {
      const p = obj.seedReveal as Record<string, unknown>;
      const deckOrder = Array.isArray(p.deckOrder) ? p.deckOrder : [];
      const seedReveal: EvtSeedReveal = {
        handId: toStr(p.handId),
        nonce: toNum(p.nonce),
        serverSeed: toStr(p.serverSeed),
        serverSeedHash: toStr(p.serverSeedHash),
        concatenatedClientSeeds: toStr(p.concatenatedClientSeeds),
        deckOrder: deckOrder.map((c) => normalizeCard(c as Record<string, unknown>)),
      };
      return { ...base, kind: 'seedReveal', seedReveal };
    }
    case 'tableSnapshot': {
      const p = obj.tableSnapshot as Record<string, unknown>;
      const seats = Array.isArray(p.seats) ? p.seats : [];
      const ss = p.sideshow as Record<string, unknown> | undefined;
      const tableSnapshot: EvtTableSnapshot = {
        state: toNum(p.state, TeenPattiState.IDLE) as TeenPattiState,
        handId: toStr(p.handId),
        nonce: toNum(p.nonce),
        bootAmount: toNum(p.bootAmount),
        pot: toNum(p.pot),
        currentBlindStake: toNum(p.currentBlindStake),
        dealerSeatIndex: toNum(p.dealerSeatIndex, -1),
        activeSeatIndex: toNum(p.activeSeatIndex, -1),
        turnExpiresAtMs: toNum(p.turnExpiresAtMs),
        turnRemainingMs: toNum(p.turnRemainingMs),
        serverSeedHash: toStr(p.serverSeedHash),
        seats: seats.map((s) => normalizeSeatSnapshot(s as Record<string, unknown>)),
        ...(ss
          ? {
              sideshow: {
                requesterSeatIndex: toNum(ss.requesterSeatIndex),
                targetSeatIndex: toNum(ss.targetSeatIndex),
                expiresAtMs: toNum(ss.expiresAtMs),
              },
            }
          : {}),
        spectatorCount: toNum(p.spectatorCount),
        maxSeats: toNum(p.maxSeats),
        maxBlindTurns: toNum(p.maxBlindTurns),
        maxBlindStake: toNum(p.maxBlindStake),
        ...(p.gameType !== undefined
          ? { gameType: toNum(p.gameType, GameType.TEEN_PATTI) as GameType }
          : {}),
        ...(p.street !== undefined
          ? { street: toNum(p.street, HoldemStreet.STREET_UNSPECIFIED) as HoldemStreet }
          : {}),
        ...(Array.isArray(p.communityCards)
          ? {
              communityCards: p.communityCards.map((c) =>
                normalizeCard(c as Record<string, unknown>)
              ),
            }
          : {}),
        ...(p.smallBlind !== undefined ? { smallBlind: toNum(p.smallBlind) } : {}),
        ...(p.bigBlind !== undefined ? { bigBlind: toNum(p.bigBlind) } : {}),
        ...(p.currentStreetBet !== undefined
          ? { currentStreetBet: toNum(p.currentStreetBet) }
          : {}),
        ...(p.minRaise !== undefined ? { minRaise: toNum(p.minRaise) } : {}),
        ...(p.smallBlindSeatIndex !== undefined
          ? { smallBlindSeatIndex: toNum(p.smallBlindSeatIndex, -1) }
          : {}),
        ...(p.bigBlindSeatIndex !== undefined
          ? { bigBlindSeatIndex: toNum(p.bigBlindSeatIndex, -1) }
          : {}),
        ...(p.roomCode !== undefined ? { roomCode: toStr(p.roomCode) } : {}),
        ...(p.dealerStatus !== undefined ? { dealerStatus: toStr(p.dealerStatus) } : {}),
        ...(p.teenPattiVariant !== undefined
          ? { teenPattiVariant: toNum(p.teenPattiVariant, TeenPattiVariant.CLASSIC) as TeenPattiVariant }
          : {}),
        ...(p.hukamWildCard !== undefined
          ? { hukamWildCard: normalizeCard(p.hukamWildCard as Record<string, unknown>) }
          : {}),
        ...(p.floor !== undefined
          ? { floor: toNum(p.floor, CasinoFloor.VELVET_PARLOR) as CasinoFloor }
          : {}),
        ...(p.isSpectatorFogOfWar !== undefined
          ? { isSpectatorFogOfWar: toBool(p.isSpectatorFogOfWar) }
          : {}),
        ...(Array.isArray(p.dealerCards)
          ? { dealerCards: p.dealerCards.map((c) => normalizeCard(c as Record<string, unknown>)) }
          : {}),
        ...(p.winningRouletteNumber !== undefined
          ? { winningRouletteNumber: toNum(p.winningRouletteNumber) }
          : {}),
      };
      return { ...base, kind: 'tableSnapshot', tableSnapshot };
    }
    case 'sideshowPrompt': {
      const p = obj.sideshowPrompt as Record<string, unknown>;
      const sideshowPrompt: EvtSideshowPrompt = {
        handId: toStr(p.handId),
        requesterSeatIndex: toNum(p.requesterSeatIndex),
        targetSeatIndex: toNum(p.targetSeatIndex),
        expiresAtMs: toNum(p.expiresAtMs),
      };
      return { ...base, kind: 'sideshowPrompt', sideshowPrompt };
    }
    case 'sideshowResolved': {
      const p = obj.sideshowResolved as Record<string, unknown>;
      const reqCards = Array.isArray(p.requesterCards) ? p.requesterCards : [];
      const tgtCards = Array.isArray(p.targetCards) ? p.targetCards : [];
      const sideshowResolved: EvtSideshowResolved = {
        handId: toStr(p.handId),
        requesterSeatIndex: toNum(p.requesterSeatIndex),
        targetSeatIndex: toNum(p.targetSeatIndex),
        accepted: toBool(p.accepted),
        winnerSeatIndex: toNum(p.winnerSeatIndex, -1),
        loserSeatIndex: toNum(p.loserSeatIndex, -1),
        requesterCards: reqCards.map((c) => normalizeCard(c as Record<string, unknown>)),
        targetCards: tgtCards.map((c) => normalizeCard(c as Record<string, unknown>)),
      };
      return { ...base, kind: 'sideshowResolved', sideshowResolved };
    }
    case 'potSettlement': {
      const p = obj.potSettlement as Record<string, unknown>;
      const awards = Array.isArray(p.awards) ? p.awards : [];
      const hands = Array.isArray(p.showdownHands) ? p.showdownHands : [];
      const potSettlement: EvtPotSettlement = {
        handId: toStr(p.handId),
        awards: awards.map((a) => {
          const rec = a as Record<string, unknown>;
          const winners = Array.isArray(rec.winnerSeatIndices)
            ? rec.winnerSeatIndices.map((w) => toNum(w))
            : [];
          return {
            potIndex: toNum(rec.potIndex),
            amount: toNum(rec.amount),
            winnerSeatIndices: winners,
          };
        }),
        showdownHands: hands.map((h) => normalizeShowdownHand(h as Record<string, unknown>)),
        wonByFold: toBool(p.wonByFold),
      };
      return { ...base, kind: 'potSettlement', potSettlement };
    }
    case 'emoteBroadcast': {
      const p = obj.emoteBroadcast as Record<string, unknown>;
      const emoteBroadcast: EvtEmoteBroadcast = {
        handId: toStr(p.handId),
        seatIndex: toNum(p.seatIndex),
        playerId: toStr(p.playerId),
        displayName: toStr(p.displayName),
        emoteCode: toStr(p.emoteCode),
        message: toStr(p.message),
        isBot: toBool(p.isBot),
      };
      return { ...base, kind: 'emoteBroadcast', emoteBroadcast };
    }
    case 'queueUpdate': {
      const p = obj.queueUpdate as Record<string, unknown>;
      const queued = Array.isArray(p.queuedPlayerIds)
        ? p.queuedPlayerIds.map((id) => toStr(id))
        : [];
      const queueUpdate: EvtQueueUpdate = {
        tableId: toStr(p.tableId),
        queuedPlayerIds: queued,
        availableSeatIndex: toNum(p.availableSeatIndex, -1),
        nextPlayerId: toStr(p.nextPlayerId),
        ...(p.pagerExpiresAtMs !== undefined ? { pagerExpiresAtMs: toNum(p.pagerExpiresAtMs) } : {}),
        ...(p.recommendedShardId !== undefined ? { recommendedShardId: toStr(p.recommendedShardId) } : {}),
      };
      return { ...base, kind: 'queueUpdate', queueUpdate };
    }
    case 'floorState': {
      const p = obj.floorState as Record<string, unknown>;
      const players = Array.isArray(p.players) ? p.players : [];
      const tables = Array.isArray(p.tables) ? p.tables : [];
      const floorState: EvtFloorState = {
        roomCode: toStr(p.roomCode),
        assignedNumericId: toNum(p.assignedNumericId),
        botsEnabled: toBool(p.botsEnabled),
        players: players.map((pl) => normalizeFloorPlayerMeta(pl as Record<string, unknown>)),
        tables: tables.map((tb) => normalizeFloorTableSummary(tb as Record<string, unknown>)),
        ...(p.floor !== undefined ? { floor: toNum(p.floor) as CasinoFloor } : {}),
        ...(p.shardId !== undefined ? { shardId: toStr(p.shardId) } : {}),
        ...(p.isPrivateLobby !== undefined ? { isPrivateLobby: toBool(p.isPrivateLobby) } : {}),
        ...(p.freeWeeklyPassesRemaining !== undefined
          ? { freeWeeklyPassesRemaining: toNum(p.freeWeeklyPassesRemaining) }
          : {}),
        ...(p.hasVipHostPass !== undefined ? { hasVipHostPass: toBool(p.hasVipHostPass) } : {}),
      };
      return { ...base, kind: 'floorState', floorState };
    }
    case 'privateLobbyState': {
      const p = obj.privateLobbyState as Record<string, unknown>;
      const privateLobbyState: EvtPrivateLobbyState = {
        roomCode: toStr(p.roomCode),
        hostPlayerId: toStr(p.hostPlayerId),
        lobbyName: toStr(p.lobbyName),
        defaultTeenPattiVariant: toNum(
          p.defaultTeenPattiVariant,
          TeenPattiVariant.CLASSIC
        ) as TeenPattiVariant,
        startingStack: toNum(p.startingStack),
        turnTimerSeconds: toNum(p.turnTimerSeconds),
        botsEnabled: toBool(p.botsEnabled),
        isVipUnlimited: toBool(p.isVipUnlimited),
        expiresAtMs: toNum(p.expiresAtMs),
        freeWeeklyPassesRemaining: toNum(p.freeWeeklyPassesRemaining),
      };
      return { ...base, kind: 'privateLobbyState', privateLobbyState };
    }
    case 'spectatorReaction': {
      const p = obj.spectatorReaction as Record<string, unknown>;
      const spectatorReaction: EvtSpectatorReaction = {
        tableId: toStr(p.tableId),
        playerId: toStr(p.playerId),
        displayName: toStr(p.displayName),
        reactionCode: toStr(p.reactionCode),
      };
      return { ...base, kind: 'spectatorReaction', spectatorReaction };
    }
    case 'shardHopReady': {
      const p = obj.shardHopReady as Record<string, unknown>;
      const shardHopReady: EvtShardHopReady = {
        targetShardId: toStr(p.targetShardId),
        targetTableId: toStr(p.targetTableId),
        gameType: toNum(p.gameType, GameType.GAME_TYPE_UNSPECIFIED) as GameType,
        floor: toNum(p.floor, CasinoFloor.VELVET_PARLOR) as CasinoFloor,
      };
      return { ...base, kind: 'shardHopReady', shardHopReady };
    }
    case 'wardrobeState': {
      const p = obj.wardrobeState as Record<string, unknown>;
      const eq = Array.isArray(p.equipped) ? p.equipped : [];
      const unlocked = Array.isArray(p.unlockedItemIds) ? p.unlockedItemIds : [];
      const wardrobeState: EvtWardrobeState = {
        playerId: toStr(p.playerId),
        equipped: eq.map((item) => {
          const rec = item as Record<string, unknown>;
          return {
            slot: toNum(rec.slot, CosmeticSlot.COSMETIC_SLOT_UNSPECIFIED) as CosmeticSlot,
            itemId: toStr(rec.itemId),
          } satisfies EquippedCosmetic;
        }),
        unlockedItemIds: unlocked.map((id) => toStr(id)),
      };
      return { ...base, kind: 'wardrobeState', wardrobeState };
    }
    case 'missionsUpdate': {
      const p = obj.missionsUpdate as Record<string, unknown>;
      const rawMissions = Array.isArray(p.missions) ? p.missions : [];
      const missionsUpdate: EvtMissionsUpdate = {
        playerId: toStr(p.playerId),
        missions: rawMissions.map((m) => {
          const rec = m as Record<string, unknown>;
          return {
            missionId: toStr(rec.missionId),
            title: toStr(rec.title),
            description: toStr(rec.description),
            progress: toNum(rec.progress),
            target: toNum(rec.target),
            rewardChips: toNum(rec.rewardChips),
            rewardPrestigeXp: toNum(rec.rewardPrestigeXp),
            status: toNum(rec.status, MissionStatus.MISSION_STATUS_UNSPECIFIED) as MissionStatus,
          } satisfies MissionProgress;
        }),
      };
      return { ...base, kind: 'missionsUpdate', missionsUpdate };
    }
    case 'tableServiceBroadcast': {
      const p = obj.tableServiceBroadcast as Record<string, unknown>;
      const tableServiceBroadcast: EvtTableServiceBroadcast = {
        tableId: toStr(p.tableId),
        buyerPlayerId: toStr(p.buyerPlayerId),
        buyerDisplayName: toStr(p.buyerDisplayName),
        item: toNum(p.item, TableServiceItem.TABLE_SERVICE_UNSPECIFIED) as TableServiceItem,
        costChips: toNum(p.costChips),
        prestigeXpAwarded: toNum(p.prestigeXpAwarded),
        buffExpiresAtMs: toNum(p.buffExpiresAtMs),
      };
      return { ...base, kind: 'tableServiceBroadcast', tableServiceBroadcast };
    }
    case 'slotSpinResult': {
      const p = obj.slotSpinResult as Record<string, unknown>;
      const reels = Array.isArray(p.reels) ? p.reels.map((r) => toStr(r)) : [];
      const slotSpinResult: EvtSlotSpinResult = {
        machineId: toStr(p.machineId),
        spinId: toStr(p.spinId),
        reels,
        betAmount: toNum(p.betAmount),
        payout: toNum(p.payout),
        isJackpot: toBool(p.isJackpot),
        usedFreeSpin: toBool(p.usedFreeSpin),
        freeSpinsRemaining: toNum(p.freeSpinsRemaining),
        serverSeedHash: toStr(p.serverSeedHash),
        serverSeed: toStr(p.serverSeed),
      };
      return { ...base, kind: 'slotSpinResult', slotSpinResult };
    }
    case 'blackjackSnapshot': {
      const p = obj.blackjackSnapshot as Record<string, unknown>;
      const dealerCards = Array.isArray(p.dealerCards) ? p.dealerCards : [];
      const seats = Array.isArray(p.seats) ? p.seats : [];
      const blackjackSnapshot: EvtBlackjackSnapshot = {
        handId: toStr(p.handId),
        phase: toStr(p.phase),
        activeSeatIndex: toNum(p.activeSeatIndex, -1),
        activeHandIndex: toNum(p.activeHandIndex),
        dealerCards: dealerCards.map((c) => normalizeCard(c as Record<string, unknown>)),
        dealerTotal: toNum(p.dealerTotal),
        insuranceOffered: toBool(p.insuranceOffered),
        shoeCardsRemaining: toNum(p.shoeCardsRemaining),
        serverSeedHash: toStr(p.serverSeedHash),
        seats: seats.map((s) => {
          const sRec = s as Record<string, unknown>;
          const hands = Array.isArray(sRec.hands) ? sRec.hands : [];
          return {
            seatIndex: toNum(sRec.seatIndex),
            playerId: toStr(sRec.playerId),
            displayName: toStr(sRec.displayName),
            chips: toNum(sRec.chips),
            insuranceBet: toNum(sRec.insuranceBet),
            activeHandIndex: toNum(sRec.activeHandIndex),
            hands: hands.map((h) => {
              const hRec = h as Record<string, unknown>;
              const cards = Array.isArray(hRec.cards) ? hRec.cards : [];
              return {
                handIndex: toNum(hRec.handIndex),
                cards: cards.map((c) => normalizeCard(c as Record<string, unknown>)),
                bestTotal: toNum(hRec.bestTotal),
                isSoft: toBool(hRec.isSoft),
                isBlackjack: toBool(hRec.isBlackjack),
                isBusted: toBool(hRec.isBusted),
                isStood: toBool(hRec.isStood),
                isDoubled: toBool(hRec.isDoubled),
                bet: toNum(hRec.bet),
                payout: toNum(hRec.payout),
              } satisfies BlackjackHandSnapshot;
            }),
          } satisfies BlackjackSeatSnapshot;
        }),
      };
      return { ...base, kind: 'blackjackSnapshot', blackjackSnapshot };
    }
    case 'rouletteSnapshot': {
      const p = obj.rouletteSnapshot as Record<string, unknown>;
      const bets = Array.isArray(p.bets) ? p.bets : [];
      const rouletteSnapshot: EvtRouletteSnapshot = {
        roundId: toStr(p.roundId),
        phase: toStr(p.phase),
        bettingExpiresAtMs: toNum(p.bettingExpiresAtMs),
        winningNumber: toNum(p.winningNumber, -1),
        winningColor: toStr(p.winningColor),
        serverSeedHash: toStr(p.serverSeedHash),
        bets: bets.map((b) => {
          const bRec = b as Record<string, unknown>;
          const nums = Array.isArray(bRec.numbers) ? bRec.numbers.map((n) => toNum(n)) : [];
          return {
            playerId: toStr(bRec.playerId),
            betType: toNum(bRec.betType, RouletteBetType.ROULETTE_BET_UNSPECIFIED) as RouletteBetType,
            numbers: nums,
            amount: toNum(bRec.amount),
            payout: toNum(bRec.payout),
          } satisfies RouletteBetEntry;
        }),
      };
      return { ...base, kind: 'rouletteSnapshot', rouletteSnapshot };
    }
    default:
      throw new ProtocolDecodeError(`Unknown ServerPacket payload: ${String(obj.payload)}`);
  }
}

export function encodeClientEnvelope(envelope: ClientEnvelope): Uint8Array {
  return encodeClientPacket(envelope);
}

export function decodeClientEnvelope(bytes: Uint8Array): ClientEnvelope {
  return decodeClientPacket(bytes);
}

export function encodeServerEnvelope(envelope: ServerEnvelope): Uint8Array {
  return encodeServerPacket(envelope);
}

export function decodeServerEnvelope(bytes: Uint8Array): ServerEnvelope {
  return decodeServerPacket(bytes);
}
