export type GameKind = 'teen-patti' | 'poker' | 'blackjack' | 'slots' | 'roulette';

export type TeenPattiVariantId = 'CLASSIC' | 'MUFLIS' | 'AK47' | '999' | 'HUKAM';

export type CosmeticSlot = 'suit' | 'cuffs' | 'watch' | 'ring' | 'prop' | 'deck';

export interface EquippedCosmetics {
  suit?: string;
  cuffs?: string;
  watch?: string;
  ring?: string;
  prop?: string;
  deck?: string;
}

export type RouletteBetKind =
  | 'STRAIGHT'
  | 'SPLIT'
  | 'STREET'
  | 'CORNER'
  | 'DOZEN_1'
  | 'DOZEN_2'
  | 'DOZEN_3'
  | 'COLUMN_1'
  | 'COLUMN_2'
  | 'COLUMN_3'
  | 'RED'
  | 'BLACK'
  | 'ODD'
  | 'EVEN'
  | 'LOW_1_18'
  | 'HIGH_19_36';

export type LobbyType = 'public' | 'private';

export type RoomTierId = 'bronze-floor' | 'onyx-lounge' | 'apex-penthouse';

export type BotRiskProfile = 'AGGRESSIVE' | 'CONSERVATIVE' | 'BLUFFER';

export type Direction8 = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export interface Vector3Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface ProgressionSummary {
  xp: number;
  xpLevel: number;
  xpToNextLevel: number;
  unlockedRooms: RoomTierId[];
  unlockedCosmetics?: string[];
}

export type MissionMetric =
  | 'CHIPS_WON_TOTAL'
  | 'HANDS_WON_TOTAL'
  | 'SLOT_SPINS_TOTAL'
  | 'BAR_DRINKS_ORDERED'
  | 'REACH_LEVEL';

export interface MissionProgressView {
  id: string;
  title: string;
  description: string;
  metric: MissionMetric;
  current: number;
  target: number;
  rewardChips: number;
  rewardXp: number;
  rewardUnlock?: string;
  completed: boolean;
  claimed: boolean;
}

export type BarDrinkId = 'velvet-negroni' | 'onyx-espresso' | 'gold-champagne' | 'crimson-old-fashioned';

export interface OrderBarDrinkPayload {
  roomCode: string;
  drinkId: BarDrinkId;
}

export interface BarDrinkServedEvent {
  playerId: string;
  displayName: string;
  drinkId: BarDrinkId;
  drinkName: string;
  cost: number;
  newBalance: number;
  ts: number;
}

export interface MissionUpdatedEvent {
  playerId: string;
  missions: MissionProgressView[];
  newlyCompletedIds: string[];
}

export type TablePhase =
  | 'IDLE'
  | 'BETTING'
  | 'BOOT_COLLECTION'
  | 'DEAL_CARDS'
  | 'BETTING_LOOP'
  | 'INSURANCE'
  | 'SIDESHOW_PENDING'
  | 'DEALER_TURN'
  | 'SHOWDOWN'
  | 'POT_SETTLEMENT';

export type SeatStatusView =
  | 'EMPTY'
  | 'WAITING'
  | 'ACTIVE'
  | 'FOLDED'
  | 'ALL_IN'
  | 'DISCONNECTED';

export type TableActionKind =
  | 'PEEK'
  | 'CALL_BLIND'
  | 'RAISE_BLIND'
  | 'CHAAL'
  | 'RAISE_CHAAL'
  | 'REQUEST_SIDESHOW'
  | 'SHOW'
  | 'CHECK'
  | 'CALL'
  | 'BET'
  | 'RAISE'
  | 'ALL_IN'
  | 'FOLD'
  | 'BJ_HIT'
  | 'BJ_STAND'
  | 'BJ_DOUBLE'
  | 'BJ_SPLIT'
  | 'BJ_INSURANCE'
  | 'BJ_DECLINE_INSURANCE';

export type CardSuitName = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type CardRankValue = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface CardView {
  suit: CardSuitName;
  rank: CardRankValue;
  faceUp: boolean;
}

export interface BlackjackHandView {
  handIndex: number;
  cards: CardView[];
  bestTotal: number;
  isSoft: boolean;
  isBlackjack: boolean;
  isBusted: boolean;
  isStood: boolean;
  isDoubled: boolean;
  bet: number;
  payout: number;
}

export interface SeatState {
  seatIndex: number;
  playerId: string | null;
  displayName: string;
  avatarPreset: string;
  status: SeatStatusView;
  chips: number;
  roundBet: number;
  totalBet: number;
  isSeen: boolean;
  blindTurnsUsed: number;
  cards: CardView[];
  handCategory?: string;
  lastAction?: string;
  isBot?: boolean;
  botProfile?: BotRiskProfile;
  xpLevel?: number;
  equippedCosmetics?: EquippedCosmetics;
  activeDrink?: BarDrinkId;
  isSittingOut?: boolean;
  disconnectedAtMs?: number;
  blackjackHands?: BlackjackHandView[];
  activeBlackjackHandIndex?: number;
  insuranceBet?: number;
}

export interface SidePot {
  potIndex: number;
  amount: number;
  eligibleSeatIndices: number[];
}

export interface FloorPlayer {
  playerId: string;
  displayName: string;
  avatarPreset: string;
  gridX: number;
  gridY: number;
  facing: Direction8;
  pos3d?: Vector3Pose;
  xpLevel?: number;
  equippedCosmetics?: EquippedCosmetics;
  seatedTableId: string | null;
  seatIndex: number | null;
  isBot?: boolean;
}

export interface TableSummary {
  tableId: string;
  label: string;
  gameType: GameKind;
  phase: TablePhase;
  pot: number;
  occupiedSeats: number;
  maxSeats: number;
  minBet: number;
  maxBet: number;
  gridX: number;
  gridY: number;
  teenPattiVariant?: TeenPattiVariantId;
}

export type RejectionCode =
  | 'UNAUTHENTICATED'
  | 'ROOM_NOT_FOUND'
  | 'INVALID_PASSWORD'
  | 'TABLE_NOT_FOUND'
  | 'SEAT_OCCUPIED'
  | 'ALREADY_SEATED'
  | 'NOT_SEATED'
  | 'NOT_YOUR_TURN'
  | 'INVALID_STATE'
  | 'INVALID_ACTION'
  | 'INSUFFICIENT_CHIPS'
  | 'STALE_HAND'
  | 'RATE_LIMITED'
  | 'INVALID_INPUT'
  | 'LEVEL_TOO_LOW'
  | 'BANKROLL_TOO_LOW';

// ---------------- Client -> Server Payloads ----------------

export interface JoinLobbyPayload {
  playerId: string;
  sessionToken?: string;
  displayName: string;
  avatarPreset: string;
  lobbyType: LobbyType;
  roomCode?: string;
  roomTier?: RoomTierId;
  password?: string;
}

export interface EnterRoomTierPayload {
  roomTier: RoomTierId;
}

export interface CreatePrivateLobbyPayload {
  playerId: string;
  sessionToken?: string;
  displayName: string;
  avatarPreset: string;
  lobbyName: string;
  password?: string;
  startingStack: number;
  turnTimerSec: number;
  allowedGames: GameKind[];
  teenPattiVariant?: TeenPattiVariantId;
}

export interface LeaveLobbyPayload {
  roomCode: string;
}

export interface PlayerMovePayload {
  roomCode: string;
  gridX: number;
  gridY: number;
  facing: Direction8;
  pos3d?: Vector3Pose;
}

export interface FloorEmotePayload {
  roomCode: string;
  emoteCode: string;
  message?: string;
}

export interface SitAtSeatPayload {
  tableId: string;
  seatIndex: number;
  buyInChips: number;
  clientSeed: string;
}

export interface LeaveSeatPayload {
  tableId: string;
}

export interface SpectateTablePayload {
  tableId: string;
  active: boolean;
}

export interface PlaceBetPayload {
  tableId: string;
  handId: string;
  amount: number;
  seatHandIndex?: number;
}

export interface DealCardsClientPayload {
  tableId: string;
  clientSeed?: string;
}

export interface PlayerActionPayload {
  tableId: string;
  handId: string;
  action: TableActionKind;
  amount?: number;
  handIndex?: number;
}

export interface SideshowRespondPayload {
  tableId: string;
  handId: string;
  accept: boolean;
}

export interface SlotSpinPayload {
  machineId: string;
  betAmount: number;
  useFreeSpin: boolean;
  clientSeed: string;
}

export interface SyncStatePayload {
  roomCode: string;
  tableId?: string;
}

export interface EquipCosmeticPayload {
  slot: CosmeticSlot;
  itemId: string | null;
}

export interface RouletteBetPayload {
  tableId: string;
  betType: RouletteBetKind;
  numbers: number[];
  amount: number;
  clientSeed?: string;
}

export interface RouletteSpinPayload {
  tableId: string;
  clientSeed?: string;
}

export interface TableChatPayload {
  roomCode: string;
  tableId?: string;
  message: string;
}

export interface ToastGlassPayload {
  roomCode: string;
  tableId?: string;
}

export interface TipDealerPayload {
  tableId: string;
  amount: number;
}

export interface ToggleSitOutPayload {
  tableId: string;
  sitOut: boolean;
}

export interface QueueForSeatPayload {
  tableId: string;
  join: boolean;
}

// ---------------- Server -> Client Payloads ----------------

export interface LobbyStateEvent {
  roomCode: string;
  lobbyName: string;
  lobbyType: LobbyType;
  roomTier?: RoomTierId;
  isHost: boolean;
  hostPlayerId: string | null;
  players: FloorPlayer[];
  tables: TableSummary[];
  yourPlayerId: string;
  /** Per-player secret token for authenticated reconnects; never broadcast to others. */
  sessionToken?: string;
  yourChips: number;
  yourXp?: number;
  yourXpLevel?: number;
  xpToNextLevel?: number;
  unlockedRooms?: RoomTierId[];
  unlockedCosmetics?: string[];
  equippedCosmetics?: EquippedCosmetics;
  missions?: MissionProgressView[];
  freeSpinsRemaining: number;
}

export interface PlayerMovedEvent {
  playerId: string;
  gridX: number;
  gridY: number;
  facing: Direction8;
  pos3d?: Vector3Pose;
}

export interface FloorEmoteEvent {
  playerId: string;
  displayName: string;
  emoteCode: string;
  message?: string;
  ts: number;
}

export interface TableSnapshotEvent {
  tableId: string;
  gameType: GameKind;
  handId: string;
  phase: TablePhase;
  pot: number;
  sidePots: SidePot[];
  dealerSeatIndex: number;
  activeSeatIndex: number;
  turnExpiresAtMs: number;
  communityCards: CardView[];
  dealerCards?: CardView[];
  dealerTotal?: number;
  insuranceOffered?: boolean;
  seats: SeatState[];
  spectatorCount: number;
  isSpectator: boolean;
  minBet: number;
  maxBet: number;
  currentStake: number;
  street?: 'PREFLOP' | 'FLOP' | 'TURN' | 'RIVER';
  serverSeedHash?: string;
  teenPattiVariant?: TeenPattiVariantId;
  rouletteBets?: Array<{
    playerId: string;
    displayName: string;
    betType: RouletteBetKind;
    numbers: number[];
    amount: number;
  }>;
  rouletteHistory?: Array<{
    number: number;
    color: 'RED' | 'BLACK' | 'GREEN';
  }>;
  waitlistCount?: number;
}

export interface DealCardsServerEvent {
  tableId: string;
  handId: string;
  seatsDealt: Array<{ seatIndex: number; cardCount: number }>;
  yourCards?: CardView[];
  dealerUpCard?: CardView;
}

export interface TurnPromptEvent {
  tableId: string;
  handId: string;
  seatIndex: number;
  validActions: TableActionKind[];
  minBet: number;
  maxBet: number;
  expiresAtMs: number;
}

export interface SideshowPromptEvent {
  tableId: string;
  handId: string;
  requesterSeat: number;
  targetSeat: number;
  expiresAtMs: number;
}

export interface SideshowResolvedEvent {
  tableId: string;
  handId: string;
  accepted: boolean;
  winnerSeat?: number;
  loserSeat?: number;
  revealedCards?: Record<number, CardView[]>;
}

export interface PotAwardView {
  potIndex: number;
  amount: number;
  winnerSeats: number[];
  winningRankName: string;
}

export interface ShowdownHandView {
  seatIndex: number;
  playerId: string;
  cards: CardView[];
  category: string;
  score: number;
}

export interface PotSettlementEvent {
  tableId: string;
  handId: string;
  wonByFold: boolean;
  awards: PotAwardView[];
  showdownHands: ShowdownHandView[];
  updatedBalances: Record<string, number>;
  xpAwarded?: Record<string, number>;
  progressionUpdates?: Record<string, ProgressionSummary>;
}

export interface TableChipEvent {
  tableId: string;
  handId: string;
  seatIndex: number;
  playerId: string;
  isBot: boolean;
  action: TableActionKind | 'ANTE' | 'BLIND';
  amount: number;
  potAfter: number;
  ts: number;
}

export interface ProgressionUpdatedEvent {
  playerId: string;
  bankroll: number;
  xp: number;
  xpLevel: number;
  xpToNextLevel: number;
  unlockedRooms: RoomTierId[];
  newlyUnlockedRooms: RoomTierId[];
  unlockedCosmetics?: string[];
  newlyUnlockedCosmetics?: string[];
  reason: string;
}

export interface SlotSpinResultEvent {
  machineId: string;
  spinId: string;
  reels: string[];
  betAmount: number;
  payout: number;
  isJackpot: boolean;
  usedFreeSpin: boolean;
  freeSpinsRemaining: number;
  newBalance: number;
  serverSeedHash: string;
  serverSeed: string;
}

export interface SeedCommitmentEvent {
  tableId: string;
  handId: string;
  nonce: number;
  serverSeedHash: string;
}

export interface SeedRevealEvent {
  tableId: string;
  handId: string;
  nonce: number;
  serverSeed: string;
  deckOrder: CardView[];
}

export interface PlayerDisconnectedEvent {
  tableId?: string;
  seatIndex?: number;
  playerId: string;
  graceExpiresAtMs: number;
}

export interface PlayerReconnectedEvent {
  tableId?: string;
  seatIndex?: number;
  playerId: string;
}

export interface ActionAckEvent {
  event: string;
  handId?: string;
  seq: number;
  serverTs: number;
}

export interface ActionRejectedEvent {
  event: string;
  code: RejectionCode;
  message: string;
}

export interface CosmeticsEquippedEvent {
  playerId: string;
  equippedCosmetics: EquippedCosmetics;
}

export interface RouletteResultEvent {
  tableId: string;
  roundId: string;
  winningNumber: number;
  winningColor: 'RED' | 'BLACK' | 'GREEN';
  totalPayouts: Record<string, number>;
  bets: Array<{
    playerId: string;
    displayName: string;
    betType: RouletteBetKind;
    numbers: number[];
    amount: number;
    payout: number;
  }>;
  serverSeedHash: string;
  serverSeed: string;
  newBalances: Record<string, number>;
  ts: number;
}

export interface ChatMessageEvent {
  id: string;
  roomCode: string;
  tableId?: string;
  playerId: string;
  displayName: string;
  isBot?: boolean;
  message: string;
  ts: number;
}

export interface GlassToastedEvent {
  playerId: string;
  displayName: string;
  drinkName?: string;
  tableId?: string;
  ts: number;
}

export interface DealerTippedEvent {
  tableId: string;
  playerId: string;
  displayName: string;
  amount: number;
  newBalance: number;
  ts: number;
}

export interface SeatOpenOfferEvent {
  tableId: string;
  seatIndex: number;
  expiresAtMs: number;
}
