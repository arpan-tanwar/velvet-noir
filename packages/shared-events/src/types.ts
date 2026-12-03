/**
 * Games that currently have a floor table/layout in apps/server & apps/web.
 * NOTE: apps declare exhaustive `Record<GameKind, …>` maps (FLOOR_LAYOUT, table shapes,
 * labels), so 'baccarat' | 'dice' live in `CasinoGameKind` until those apps add layouts;
 * then fold them into `GameKind`.
 */
export type GameKind = 'teen-patti' | 'poker' | 'blackjack' | 'slots' | 'roulette';

/** Every game the casino supports, including the Track 1A wallet-direct games. */
export type CasinoGameKind = GameKind | 'baccarat' | 'dice';

export const CASINO_GAME_KINDS: readonly CasinoGameKind[] = [
  'teen-patti',
  'poker',
  'blackjack',
  'slots',
  'roulette',
  'baccarat',
  'dice',
];

export type TeenPattiVariantId = 'CLASSIC' | 'MUFLIS' | 'AK47' | '999' | 'HUKAM';

export type CosmeticSlot = 'suit' | 'cuffs' | 'watch' | 'ring' | 'prop' | 'deck';

export type CosmeticRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface CosmeticCatalogItem {
  id: string;
  name: string;
  slot: CosmeticSlot;
  rarity: CosmeticRarity;
  /** Chip price in the shop (0 = unlock-only / not purchasable). */
  price: number;
  description: string;
  /** Minimum XP level required to purchase or equip. */
  minLevel: number;
}

export type VipTierId = 'bronze' | 'silver' | 'gold' | 'velvet' | 'obsidian' | 'noir-elite';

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
  vipTier?: VipTierId;
  dailyStreak?: number;
  lastWheelSpinAt?: number;
  freeSpinsRemaining?: number;
  heldDrink?: HeldDrinkState;
  /** Purchased / granted VIP pass tier (independent of XP-earned `vipTier`). */
  vipPassTier?: VipTierId;
  /** Epoch ms until which an XP boost is active. */
  xpBoostUntil?: number;
  xpBoostMultiplier?: number;
  /** Public wallet balance, so private rooms still know the persistent bankroll. */
  walletChips?: number;
  /** Earned Velvet Cash (N$) balance — virtual, never real money. */
  cashBalance?: number;
}

export interface HeldDrinkState {
  drinkId: BarDrinkId;
  sipsLeft: number;
  expiresAt: number;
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

export type BarDrinkId =
  | 'velvet-negroni'
  | 'onyx-espresso'
  | 'gold-champagne'
  | 'crimson-old-fashioned'
  | 'midnight-absinthe';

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
  | 'BJ_DECLINE_INSURANCE'
  | 'BJ_SURRENDER';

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
  /** Lounge seating spot the player currently occupies (null/undefined = standing). */
  loungeSpotId?: string | null;
  /** Drink the avatar is visibly holding (null/undefined = empty-handed). */
  heldDrinkId?: BarDrinkId | null;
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
  | 'INVALID_SESSION'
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
  /** Not enough earned Velvet Cash (N$) for a Cashier Collector Pack. */
  | 'INSUFFICIENT_CASH'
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
  vipPassTier?: VipTierId;
  dailyStreak?: number;
  lastWheelSpinAt?: number;
  xpBoostUntil?: number;
  xpBoostMultiplier?: number;
  /** Public wallet balance (private rooms play with separate stacks). */
  walletChips?: number;
  /** Linked account handle, if the player has secured their account. */
  accountHandle?: string;
  /** Earned Velvet Cash (N$) balance — virtual, never real money. */
  yourCash?: number;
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
  /**
   * Card tables: SHA-256 sealing the NEXT round's server seed. It is published as soon as
   * that seed exists, i.e. before any client seed the round will use can be submitted.
   */
  nextServerSeedHash?: string;
  /** Nonce of the round `nextServerSeedHash` seals. */
  nextNonce?: number;
  teenPattiVariant?: TeenPattiVariantId;
  /** Live Hukam wild card for Teen Patti Hukam rounds. */
  hukamWildCard?: CardView;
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
  /** Earned Velvet Cash (N$) balance after this update. */
  cashBalance?: number;
  /** Velvet Cash earned by this update (wins, level-ups, missions). */
  cashEarned?: number;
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
  clientSeed?: string;
  nonce?: number;
}

export interface SeatClientSeedView {
  seatIndex: number;
  playerId: string;
  clientSeed: string;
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
  seatClientSeeds?: SeatClientSeedView[];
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
  nonce?: number;
  seatClientSeeds?: SeatClientSeedView[];
  newBalances: Record<string, number>;
  ts: number;
}

export interface ReportChatMessagePayload {
  messageId: string;
  targetPlayerId?: string;
  reason?: string;
  snippet?: string;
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

/**
 * A seat taken by a House Regular who is still finishing a hand: it is held for the player
 * (`waiting`), then they are seated and the buy-in is taken (`seated`), or the hold ends (`cancelled`).
 */
export interface SeatReservedEvent {
  tableId: string;
  seatIndex: number;
  status: 'waiting' | 'seated' | 'cancelled';
  message?: string;
}

export interface SeatOpenOfferEvent {
  tableId: string;
  seatIndex: number;
  expiresAtMs: number;
}

// ---------------- Track 1A: Social floor, new games, shop & VIP ----------------

// ---- Client -> Server ----

export interface TableRebuyPayload {
  tableId: string;
  amount: number;
}

export interface RouletteClearBetsPayload {
  tableId: string;
}

export interface RouletteUndoBetPayload {
  tableId: string;
}

export interface RouletteRebetPayload {
  tableId: string;
  clientSeed?: string;
}

export interface OrderBarRoundPayload {
  roomCode: string;
  drinkId: BarDrinkId;
  /** Explicit recipients; omit to buy for everyone at `tableId` (or nearby on the floor). */
  recipientPlayerIds?: string[];
  tableId?: string;
}

export interface SipDrinkPayload {
  roomCode: string;
}

export interface SitLoungePayload {
  roomCode: string;
  spotId: string;
}

export interface LeaveLoungePayload {
  roomCode: string;
}

export interface StageTipPayload {
  roomCode: string;
  amount: number;
}

export interface StageApplaudPayload {
  roomCode: string;
}

// ---------------- Hi-Lo Ladder ----------------

export interface HiLoPlayPayload {
  action: 'start' | 'higher' | 'lower' | 'cashout';
  /** `start` only. */
  stake?: number;
  clientSeed?: string;
}

export interface HiLoOfferView {
  ways: number;
  orSame: boolean;
  pot: number;
}

export interface HiLoStateEvent {
  status: 'playing' | 'cashed' | 'lost';
  stake: number;
  pot: number;
  rungs: number;
  cards: Array<{ rank: number; suit: 'spades' | 'hearts' | 'diamonds' | 'clubs' }>;
  offers: { higher: HiLoOfferView; lower: HiLoOfferView } | null;
  serverSeedHash: string;
  /** Revealed once the round is over. */
  serverSeed?: string;
  clientSeed: string;
  nonce: number;
  /** Wallet balance after this step. */
  newBalance: number;
}

export type BaccaratBetKind = 'PLAYER' | 'BANKER' | 'TIE' | 'PLAYER_PAIR' | 'BANKER_PAIR';

export interface BaccaratPlayPayload {
  tableId?: string;
  bets: Array<{ type: BaccaratBetKind; amount: number }>;
  clientSeed?: string;
}

export type DiceBetKind =
  | 'UNDER_7'
  | 'LUCKY_7'
  | 'OVER_7'
  | 'DOUBLES'
  | 'SNAKE_EYES'
  | 'BOXCARS'
  | 'FIELD';

export interface DicePlayPayload {
  tableId?: string;
  bets: Array<{ type: DiceBetKind; amount: number }>;
  clientSeed?: string;
}

export interface DailyWheelSpinPayload {
  clientSeed?: string;
}

export interface ShopBuyCosmeticPayload {
  itemId: string;
  /** Equip immediately after purchase. */
  equip?: boolean;
}

export interface VipUpgradePayload {
  targetTier?: VipTierId;
}

export interface ClaimMissionPayload {
  missionId: string;
}

// ---- Server -> Client ----

export interface BarRoundServedEvent {
  buyerPlayerId: string;
  buyerDisplayName: string;
  drinkId: BarDrinkId;
  drinkName: string;
  recipientPlayerIds: string[];
  totalCost: number;
  newBalance: number;
  toastLine?: string;
  tableId?: string;
  ts: number;
}

export interface DrinkSippedEvent {
  playerId: string;
  displayName: string;
  drinkId: BarDrinkId;
  sipsLeft: number;
  /** True when this sip finished the drink. */
  finished: boolean;
  ts: number;
}

export interface LoungeSpotOccupancy {
  spotId: string;
  playerId: string | null;
  displayName?: string;
  since?: number;
}

export interface LoungeOccupancyEvent {
  roomCode: string;
  spots: LoungeSpotOccupancy[];
}

export type StageShowPhase = 'OPENING' | 'SOLO' | 'ENCORE' | 'INTERMISSION';
export type StageSoloInstrument = 'piano' | 'sax' | 'bass';

export interface StageShowStateEvent {
  roomCode?: string;
  actId: string;
  title: string;
  artist: string;
  genre: string;
  phase: StageShowPhase;
  soloInstrument: StageSoloInstrument;
  bpm: number;
  startedAt: number;
  endsAt: number;
  applauseCount: number;
  totalTips: number;
  topTipperName: string | null;
}

export interface StageTippedEvent {
  playerId: string;
  displayName: string;
  amount: number;
  totalTips: number;
  topTipperName: string | null;
  newBalance: number;
  ts: number;
}

export interface StageApplaudedEvent {
  playerId: string;
  displayName: string;
  applauseCount: number;
  ts: number;
}

export interface BaccaratCardView {
  rank: 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
  suit: 'SPADES' | 'HEARTS' | 'DIAMONDS' | 'CLUBS';
}

export interface BaccaratResultEvent {
  roundId: string;
  tableId?: string;
  playerCards: BaccaratCardView[];
  bankerCards: BaccaratCardView[];
  playerTotal: number;
  bankerTotal: number;
  winner: 'PLAYER' | 'BANKER' | 'TIE';
  isNatural: boolean;
  playerPair: boolean;
  bankerPair: boolean;
  bets: Array<{ type: BaccaratBetKind; amount: number; payout: number; outcome: 'WIN' | 'LOSE' | 'PUSH' }>;
  totalWagered: number;
  totalReturned: number;
  netChipDelta: number;
  newBalance: number;
  serverSeedHash: string;
  serverSeed: string;
  clientSeed: string;
  nonce: number;
  ts: number;
}

export interface DiceResultEvent {
  roundId: string;
  tableId?: string;
  dice: [number, number];
  sum: number;
  isDoubles: boolean;
  bets: Array<{ type: DiceBetKind; amount: number; payout: number; won: boolean }>;
  totalWagered: number;
  totalReturned: number;
  netChipDelta: number;
  newBalance: number;
  serverSeedHash: string;
  serverSeed: string;
  clientSeed: string;
  nonce: number;
  ts: number;
}

export type WheelPrizeKindView = 'CHIPS' | 'FREE_SPINS' | 'XP_BOOST';

export interface DailyWheelResultEvent {
  segmentIndex: number;
  segmentId: string;
  label: string;
  kind: WheelPrizeKindView;
  chips: number;
  freeSpins: number;
  xpMultiplier: number;
  xpBoostDurationMs: number;
  landingAngleDeg: number;
  newBalance: number;
  /** Velvet Cash (N$) bonus that came with this spin. */
  cash?: number;
  /** Velvet Cash balance after the spin. */
  cashBalance?: number;
  freeSpinsRemaining?: number;
  dailyStreak?: number;
  nextSpinAvailableAt: number;
  serverSeedHash: string;
  serverSeed: string;
  clientSeed?: string;
  nonce?: number;
  ts: number;
}

export interface CosmeticPurchasedEvent {
  playerId: string;
  item: CosmeticCatalogItem;
  newBalance: number;
  unlockedCosmetics: string[];
  equippedCosmetics?: EquippedCosmetics;
  ts: number;
}

export interface VipStatusEvent {
  playerId: string;
  vipTier: VipTierId;
  previousTier?: VipTierId;
  ts: number;
}

export interface MissionClaimedEvent {
  playerId: string;
  missionId: string;
  rewardChips: number;
  rewardXp: number;
  rewardUnlock?: string;
  newBalance: number;
  /** Velvet Cash (N$) paid for this claim. */
  rewardCash?: number;
  /** Velvet Cash balance after the claim. */
  cashBalance?: number;
  missions: MissionProgressView[];
  ts: number;
}
