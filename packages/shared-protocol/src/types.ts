export enum ClientIntentType {
  CLIENT_INTENT_UNSPECIFIED = 0,
  REQ_SIT_AT_SEAT = 1,
  REQ_TABLE_ACTION = 2,
  REQ_LEAVE_SEAT = 3,
  REQ_SPECTATE_TABLE = 4,
  REQ_SYNC_TABLE = 5,
  REQ_QUEUE_TABLE = 6,
  REQ_LEAVE_QUEUE = 7,
  REQ_SYNC_FLOOR = 8,
  REQ_FLOOR_EMOTE = 9,
  REQ_SHARD_HOP = 10,
  REQ_CREATE_PRIVATE_LOBBY = 11,
  REQ_JOIN_PRIVATE_LOBBY = 12,
  REQ_UPDATE_LOBBY_CONFIG = 13,
  REQ_SPECTATOR_REACTION = 14,
  REQ_EQUIP_COSMETIC = 15,
  REQ_CLAIM_MISSION = 16,
  REQ_ORDER_TABLE_SERVICE = 17,
  REQ_CHANGE_FLOOR = 18,
  REQ_SLOT_SPIN = 19,
}

export enum GameType {
  GAME_TYPE_UNSPECIFIED = 0,
  TEEN_PATTI = 1,
  TEXAS_HOLDEM = 2,
  BLACKJACK = 3,
  ROULETTE = 4,
  SLOTS = 5,
}

export enum TeenPattiVariant {
  TEEN_PATTI_VARIANT_UNSPECIFIED = 0,
  CLASSIC = 1,
  MUFLIS = 2,
  AK47 = 3,
  NINE_NINE_NINE = 4,
  HUKAM = 5,
}

export enum CasinoFloor {
  FLOOR_UNSPECIFIED = 0,
  VELVET_PARLOR = 1,
  NEON_PIT = 2,
  CRIMSON_PENTHOUSE = 3,
}

export enum HoldemStreet {
  STREET_UNSPECIFIED = 0,
  PREFLOP = 1,
  FLOP = 2,
  TURN = 3,
  RIVER = 4,
}

export enum TableActionType {
  TABLE_ACTION_UNSPECIFIED = 0,
  PEEK_CARDS = 1,
  CALL_BLIND = 2,
  RAISE_BLIND = 3,
  CHAAL = 4,
  RAISE_CHAAL = 5,
  PACK_FOLD = 6,
  REQUEST_SIDESHOW = 7,
  RESPOND_SIDESHOW = 8,
  SHOW = 9,
  SET_CLIENT_SEED = 10,
  CHECK = 11,
  CALL = 12,
  BET = 13,
  RAISE = 14,
  ALL_IN = 15,
  BJ_HIT = 16,
  BJ_STAND = 17,
  BJ_DOUBLE_DOWN = 18,
  BJ_SPLIT = 19,
  BJ_INSURANCE = 20,
  BJ_DECLINE_INSURANCE = 21,
  BJ_PLACE_BET = 22,
  ROULETTE_PLACE_BET = 23,
  ROULETTE_CLEAR_BETS = 24,
  ROULETTE_SPIN = 25,
  BJ_SURRENDER = 26,
}

export enum RouletteBetType {
  ROULETTE_BET_UNSPECIFIED = 0,
  STRAIGHT = 1,
  SPLIT = 2,
  STREET = 3,
  CORNER = 4,
  RED = 5,
  BLACK = 6,
  ODD = 7,
  EVEN = 8,
  DOZEN_1 = 9,
  DOZEN_2 = 10,
  DOZEN_3 = 11,
  COLUMN_1 = 12,
  COLUMN_2 = 13,
  COLUMN_3 = 14,
  LOW_1_18 = 15,
  HIGH_19_36 = 16,
}

export enum CosmeticSlot {
  COSMETIC_SLOT_UNSPECIFIED = 0,
  SUIT_JACKET = 1,
  WRISTWEAR = 2,
  JEWELRY_RING = 3,
  TABLE_PROP = 4,
  CARD_BACK = 5,
}

export enum TableServiceItem {
  TABLE_SERVICE_UNSPECIFIED = 0,
  VINTAGE_CHAMPAGNE = 1,
  ESPRESSO_CUP = 2,
  HAVANA_CIGAR = 3,
}

export enum MissionStatus {
  MISSION_STATUS_UNSPECIFIED = 0,
  MISSION_IN_PROGRESS = 1,
  MISSION_COMPLETED = 2,
  MISSION_CLAIMED = 3,
}

export enum TeenPattiState {
  STATE_UNSPECIFIED = 0,
  IDLE = 1,
  BOOT_COLLECTION = 2,
  DEAL_3_CARDS = 3,
  BETTING_LOOP = 4,
  SIDESHOW_PENDING = 5,
  SHOWDOWN = 6,
  POT_SETTLEMENT = 7,
}

export enum CardSuit {
  SUIT_UNSPECIFIED = 0,
  SPADES = 1,
  HEARTS = 2,
  DIAMONDS = 3,
  CLUBS = 4,
}

export enum CardRank {
  RANK_UNSPECIFIED = 0,
  RANK_2 = 2,
  RANK_3 = 3,
  RANK_4 = 4,
  RANK_5 = 5,
  RANK_6 = 6,
  RANK_7 = 7,
  RANK_8 = 8,
  RANK_9 = 9,
  RANK_10 = 10,
  RANK_J = 11,
  RANK_Q = 12,
  RANK_K = 13,
  RANK_A = 14,
}

export enum SeatStatus {
  SEAT_EMPTY = 0,
  SEAT_WAITING = 1,
  SEAT_ACTIVE = 2,
  SEAT_FOLDED = 3,
  SEAT_ALL_IN = 4,
}

export enum RejectionCode {
  REJECTION_UNSPECIFIED = 0,
  MALFORMED_PACKET = 1,
  UNAUTHENTICATED = 2,
  TABLE_NOT_FOUND = 3,
  SEAT_OCCUPIED = 4,
  SEAT_OUT_OF_RANGE = 5,
  ALREADY_SEATED = 6,
  NOT_SEATED = 7,
  NOT_YOUR_TURN = 8,
  INVALID_STATE = 9,
  INVALID_ACTION = 10,
  INSUFFICIENT_CHIPS = 11,
  BLIND_LIMIT_REACHED = 12,
  SIDESHOW_NOT_ALLOWED = 13,
  SHOW_NOT_ALLOWED = 14,
  RATE_LIMITED = 15,
  STALE_HAND = 16,
  INVALID_INPUT = 17,
  ALREADY_QUEUED = 18,
  NOT_QUEUED = 19,
  INSUFFICIENT_REPUTATION = 20,
  LOBBY_PASS_EXHAUSTED = 21,
  ROOM_NOT_FOUND = 22,
  NOT_LOBBY_HOST = 23,
  SPLIT_LIMIT_REACHED = 24,
  INSURANCE_NOT_AVAILABLE = 25,
  NO_SHARD_AVAILABLE = 26,
}

export interface ReqSitAtSeat {
  tableId: string;
  seatIndex: number;
  buyInChips: number;
  clientSeed: string;
}

export interface ReqTableAction {
  tableId: string;
  handId: string;
  action: TableActionType;
  amount: number;
  acceptSideshow: boolean;
  clientSeed: string;
  handIndex?: number;
  rouletteBetType?: RouletteBetType;
  rouletteNumbers?: number[];
}

export interface ReqLeaveSeat {
  tableId: string;
}

export interface ReqSpectateTable {
  tableId: string;
}

export interface ReqSyncTable {
  tableId: string;
}

export interface ReqQueueTable {
  tableId: string;
  preferredSeatIndex: number;
  hasPreferredSeat: boolean;
}

export interface ReqLeaveQueue {
  tableId: string;
}

export interface ReqSyncFloor {
  roomCode: string;
  avatarPreset: string;
}

export interface ReqFloorEmote {
  emoteCode: string;
  tableId: string;
  message: string;
}

export interface ReqShardHop {
  preferredGameType: GameType;
  targetFloor: CasinoFloor;
}

export interface ReqCreatePrivateLobby {
  lobbyName: string;
  defaultTeenPattiVariant: TeenPattiVariant;
  startingStack: number;
  turnTimerSeconds: number;
  botsEnabled: boolean;
  useVipHostPass: boolean;
}

export interface ReqJoinPrivateLobby {
  roomCode: string;
}

export interface ReqUpdateLobbyConfig {
  roomCode: string;
  teenPattiVariant: TeenPattiVariant;
  startingStack: number;
  turnTimerSeconds: number;
  botsEnabled: boolean;
  tableId: string;
}

export interface ReqSpectatorReaction {
  tableId: string;
  reactionCode: string;
}

export interface ReqEquipCosmetic {
  slot: CosmeticSlot;
  itemId: string;
}

export interface ReqClaimMission {
  missionId: string;
}

export interface ReqOrderTableService {
  tableId: string;
  item: TableServiceItem;
}

export interface ReqChangeFloor {
  targetFloor: CasinoFloor;
}

export interface ReqSlotSpin {
  machineId: string;
  betAmount: number;
  useFreeSpin: boolean;
  clientSeed: string;
}

export type ClientPacket =
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_SIT_AT_SEAT;
      clientTimestampMs: number;
      reqSitAtSeat: ReqSitAtSeat;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_TABLE_ACTION;
      clientTimestampMs: number;
      reqTableAction: ReqTableAction;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_LEAVE_SEAT;
      clientTimestampMs: number;
      reqLeaveSeat: ReqLeaveSeat;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_SPECTATE_TABLE;
      clientTimestampMs: number;
      reqSpectateTable: ReqSpectateTable;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_SYNC_TABLE;
      clientTimestampMs: number;
      reqSyncTable: ReqSyncTable;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_QUEUE_TABLE;
      clientTimestampMs: number;
      reqQueueTable: ReqQueueTable;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_LEAVE_QUEUE;
      clientTimestampMs: number;
      reqLeaveQueue: ReqLeaveQueue;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_SYNC_FLOOR;
      clientTimestampMs: number;
      reqSyncFloor: ReqSyncFloor;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_FLOOR_EMOTE;
      clientTimestampMs: number;
      reqFloorEmote: ReqFloorEmote;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_SHARD_HOP;
      clientTimestampMs: number;
      reqShardHop: ReqShardHop;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_CREATE_PRIVATE_LOBBY;
      clientTimestampMs: number;
      reqCreatePrivateLobby: ReqCreatePrivateLobby;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_JOIN_PRIVATE_LOBBY;
      clientTimestampMs: number;
      reqJoinPrivateLobby: ReqJoinPrivateLobby;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_UPDATE_LOBBY_CONFIG;
      clientTimestampMs: number;
      reqUpdateLobbyConfig: ReqUpdateLobbyConfig;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_SPECTATOR_REACTION;
      clientTimestampMs: number;
      reqSpectatorReaction: ReqSpectatorReaction;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_EQUIP_COSMETIC;
      clientTimestampMs: number;
      reqEquipCosmetic: ReqEquipCosmetic;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_CLAIM_MISSION;
      clientTimestampMs: number;
      reqClaimMission: ReqClaimMission;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_ORDER_TABLE_SERVICE;
      clientTimestampMs: number;
      reqOrderTableService: ReqOrderTableService;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_CHANGE_FLOOR;
      clientTimestampMs: number;
      reqChangeFloor: ReqChangeFloor;
    }
  | {
      packetId: string;
      intentType: ClientIntentType.REQ_SLOT_SPIN;
      clientTimestampMs: number;
      reqSlotSpin: ReqSlotSpin;
    };

export type ClientEnvelope = ClientPacket;

export interface ProtoCard {
  rank: CardRank;
  suit: CardSuit;
  faceUp: boolean;
}

export interface SeatSeed {
  seatIndex: number;
  playerId: string;
  clientSeed: string;
}

export interface SeatSnapshot {
  seatIndex: number;
  playerId: string;
  displayName: string;
  status: SeatStatus;
  chips: number;
  totalBet: number;
  isSeen: boolean;
  blindTurnsUsed: number;
  clientSeed: string;
  cards: ProtoCard[];
  handCategory: string;
  roundBet?: number;
  isBot?: boolean;
  avatarPreset?: string;
  lastAction?: string;
}

export interface SideshowSnapshot {
  requesterSeatIndex: number;
  targetSeatIndex: number;
  expiresAtMs: number;
}

export interface ResActionAck {
  packetId: string;
  handId: string;
  state: TeenPattiState;
}

export interface ErrActionRejected {
  packetId: string;
  code: RejectionCode;
  message: string;
}

export interface EvtSeedCommitment {
  handId: string;
  nonce: number;
  serverSeedHash: string;
  seatedClientSeeds: SeatSeed[];
}

export interface EvtSeedReveal {
  handId: string;
  nonce: number;
  serverSeed: string;
  serverSeedHash: string;
  concatenatedClientSeeds: string;
  deckOrder: ProtoCard[];
}

export interface EvtTableSnapshot {
  state: TeenPattiState;
  handId: string;
  nonce: number;
  bootAmount: number;
  pot: number;
  currentBlindStake: number;
  dealerSeatIndex: number;
  activeSeatIndex: number;
  turnExpiresAtMs: number;
  turnRemainingMs: number;
  serverSeedHash: string;
  seats: SeatSnapshot[];
  sideshow?: SideshowSnapshot;
  spectatorCount: number;
  maxSeats: number;
  maxBlindTurns: number;
  maxBlindStake: number;
  gameType?: GameType;
  street?: HoldemStreet;
  communityCards?: ProtoCard[];
  smallBlind?: number;
  bigBlind?: number;
  currentStreetBet?: number;
  minRaise?: number;
  smallBlindSeatIndex?: number;
  bigBlindSeatIndex?: number;
  roomCode?: string;
  dealerStatus?: string;
  teenPattiVariant?: TeenPattiVariant;
  hukamWildCard?: ProtoCard;
  floor?: CasinoFloor;
  isSpectatorFogOfWar?: boolean;
  dealerCards?: ProtoCard[];
  winningRouletteNumber?: number;
}

export interface EvtSideshowPrompt {
  handId: string;
  requesterSeatIndex: number;
  targetSeatIndex: number;
  expiresAtMs: number;
}

export interface EvtSideshowResolved {
  handId: string;
  requesterSeatIndex: number;
  targetSeatIndex: number;
  accepted: boolean;
  winnerSeatIndex: number;
  loserSeatIndex: number;
  requesterCards: ProtoCard[];
  targetCards: ProtoCard[];
}

export interface PotAward {
  potIndex: number;
  amount: number;
  winnerSeatIndices: number[];
}

export interface ShowdownHand {
  seatIndex: number;
  playerId: string;
  cards: ProtoCard[];
  handCategory: string;
  handScore: number;
}

export interface EvtPotSettlement {
  handId: string;
  awards: PotAward[];
  showdownHands: ShowdownHand[];
  wonByFold: boolean;
}

export interface EvtEmoteBroadcast {
  handId: string;
  seatIndex: number;
  playerId: string;
  displayName: string;
  emoteCode: string;
  message: string;
  isBot: boolean;
}

export interface EvtQueueUpdate {
  tableId: string;
  queuedPlayerIds: string[];
  availableSeatIndex: number;
  nextPlayerId: string;
  pagerExpiresAtMs?: number;
  recommendedShardId?: string;
}

export interface FloorPlayerMeta {
  playerId: string;
  numericId: number;
  displayName: string;
  avatarPreset: string;
  isBot: boolean;
  badge: string;
}

export interface FloorSeatOccupant {
  seatIndex: number;
  playerId: string;
  displayName: string;
  avatarPreset: string;
  isBot: boolean;
  numericId: number;
}

export interface FloorTableSummary {
  tableId: string;
  gameType: GameType;
  state: TeenPattiState;
  street: HoldemStreet;
  pot: number;
  occupiedSeats: number;
  maxSeats: number;
  dealerStatus: string;
  occupants: FloorSeatOccupant[];
}

export interface EvtFloorState {
  roomCode: string;
  assignedNumericId: number;
  botsEnabled: boolean;
  players: FloorPlayerMeta[];
  tables: FloorTableSummary[];
  floor?: CasinoFloor;
  shardId?: string;
  isPrivateLobby?: boolean;
  freeWeeklyPassesRemaining?: number;
  hasVipHostPass?: boolean;
}

export interface EvtPrivateLobbyState {
  roomCode: string;
  hostPlayerId: string;
  lobbyName: string;
  defaultTeenPattiVariant: TeenPattiVariant;
  startingStack: number;
  turnTimerSeconds: number;
  botsEnabled: boolean;
  isVipUnlimited: boolean;
  expiresAtMs: number;
  freeWeeklyPassesRemaining: number;
}

export interface EvtSpectatorReaction {
  tableId: string;
  playerId: string;
  displayName: string;
  reactionCode: string;
}

export interface EvtShardHopReady {
  targetShardId: string;
  targetTableId: string;
  gameType: GameType;
  floor: CasinoFloor;
}

export interface EquippedCosmetic {
  slot: CosmeticSlot;
  itemId: string;
}

export interface EvtWardrobeState {
  playerId: string;
  equipped: EquippedCosmetic[];
  unlockedItemIds: string[];
}

export interface MissionProgress {
  missionId: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardChips: number;
  rewardPrestigeXp: number;
  status: MissionStatus;
}

export interface EvtMissionsUpdate {
  playerId: string;
  missions: MissionProgress[];
}

export interface EvtTableServiceBroadcast {
  tableId: string;
  buyerPlayerId: string;
  buyerDisplayName: string;
  item: TableServiceItem;
  costChips: number;
  prestigeXpAwarded: number;
  buffExpiresAtMs: number;
}

export interface EvtSlotSpinResult {
  machineId: string;
  spinId: string;
  reels: string[];
  betAmount: number;
  payout: number;
  isJackpot: boolean;
  usedFreeSpin: boolean;
  freeSpinsRemaining: number;
  serverSeedHash: string;
  serverSeed: string;
}

export interface BlackjackHandSnapshot {
  handIndex: number;
  cards: ProtoCard[];
  bestTotal: number;
  isSoft: boolean;
  isBlackjack: boolean;
  isBusted: boolean;
  isStood: boolean;
  isDoubled: boolean;
  bet: number;
  payout: number;
}

export interface BlackjackSeatSnapshot {
  seatIndex: number;
  playerId: string;
  displayName: string;
  chips: number;
  insuranceBet: number;
  activeHandIndex: number;
  hands: BlackjackHandSnapshot[];
}

export interface EvtBlackjackSnapshot {
  handId: string;
  phase: string;
  activeSeatIndex: number;
  activeHandIndex: number;
  dealerCards: ProtoCard[];
  dealerTotal: number;
  insuranceOffered: boolean;
  shoeCardsRemaining: number;
  serverSeedHash: string;
  seats: BlackjackSeatSnapshot[];
}

export interface RouletteBetEntry {
  playerId: string;
  betType: RouletteBetType;
  numbers: number[];
  amount: number;
  payout: number;
}

export interface EvtRouletteSnapshot {
  roundId: string;
  phase: string;
  bettingExpiresAtMs: number;
  winningNumber: number;
  winningColor: string;
  serverSeedHash: string;
  bets: RouletteBetEntry[];
}

export type ServerPacketPayload =
  | { kind: 'actionAck'; actionAck: ResActionAck }
  | { kind: 'actionRejected'; actionRejected: ErrActionRejected }
  | { kind: 'seedCommitment'; seedCommitment: EvtSeedCommitment }
  | { kind: 'seedReveal'; seedReveal: EvtSeedReveal }
  | { kind: 'tableSnapshot'; tableSnapshot: EvtTableSnapshot }
  | { kind: 'sideshowPrompt'; sideshowPrompt: EvtSideshowPrompt }
  | { kind: 'sideshowResolved'; sideshowResolved: EvtSideshowResolved }
  | { kind: 'potSettlement'; potSettlement: EvtPotSettlement }
  | { kind: 'emoteBroadcast'; emoteBroadcast: EvtEmoteBroadcast }
  | { kind: 'queueUpdate'; queueUpdate: EvtQueueUpdate }
  | { kind: 'floorState'; floorState: EvtFloorState }
  | { kind: 'privateLobbyState'; privateLobbyState: EvtPrivateLobbyState }
  | { kind: 'spectatorReaction'; spectatorReaction: EvtSpectatorReaction }
  | { kind: 'shardHopReady'; shardHopReady: EvtShardHopReady }
  | { kind: 'wardrobeState'; wardrobeState: EvtWardrobeState }
  | { kind: 'missionsUpdate'; missionsUpdate: EvtMissionsUpdate }
  | { kind: 'tableServiceBroadcast'; tableServiceBroadcast: EvtTableServiceBroadcast }
  | { kind: 'slotSpinResult'; slotSpinResult: EvtSlotSpinResult }
  | { kind: 'blackjackSnapshot'; blackjackSnapshot: EvtBlackjackSnapshot }
  | { kind: 'rouletteSnapshot'; rouletteSnapshot: EvtRouletteSnapshot };

export type ServerPacket = {
  sequence: number;
  serverTimestampMs: number;
  tableId: string;
} & ServerPacketPayload;

export type ServerEnvelope = ServerPacket;
