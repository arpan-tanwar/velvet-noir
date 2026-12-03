import type {
  BaccaratBetKind,
  HiLoPlayPayload,
  HiLoStateEvent,
  BaccaratResultEvent,
  BarDrinkId,
  BarDrinkServedEvent,
  CardView,
  ChatMessageEvent,
  DailyWheelResultEvent,
  DiceBetKind,
  DiceResultEvent,
  EquippedCosmetics,
  LoungeSpotOccupancy,
  StageShowStateEvent,
  VipTierId,
  RouletteResultEvent,
  SeatClientSeedView,
  SeatOpenOfferEvent,
  GameKind,
  LobbyStateEvent,
  RouletteBetKind,
  TeenPattiVariantId,
  MissionProgressView,
  PotSettlementEvent,
  RoomTierId,
  SeedCommitmentEvent,
  SeedRevealEvent,
  SideshowPromptEvent,
  SideshowResolvedEvent,
  SlotSpinResultEvent,
  StoreBundleId,
  TableChipEvent,
  TableSnapshotEvent,
  TurnPromptEvent,
} from '@velvet-noir/shared-events';

export type ConnectionStatus = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'offline';

export interface Profile {
  playerId: string;
  sessionToken?: string;
  displayName: string;
  avatarPreset: string;
}

export type TableMode = 'seated' | 'spectating' | 'slot' | 'roulette';

export interface ActiveTable {
  tableId: string;
  mode: TableMode;
  seatIndex: number | null;
}

export interface SeatIntent {
  tableId: string;
  seatIndex: number;
}

export interface PendingSit extends SeatIntent {
  buyInChips: number;
  stage: 'walking' | 'requested';
}

export interface Notice {
  id: number;
  tone: 'info' | 'alert';
  text: string;
}

export interface DisconnectGrace {
  playerId: string;
  tableId?: string;
  seatIndex?: number;
  graceExpiresAtMs: number;
}

export interface DealtCards {
  tableId: string;
  handId: string;
  cards: CardView[];
}

export interface SlotState {
  spinning: boolean;
  spinSerial: number;
  result: SlotSpinResultEvent | null;
  /** Set once the reels have visibly stopped, so the HUD never spoils them. */
  revealed: boolean;
  /** The cabinet (table id) this spin belongs to. */
  machineId?: string;
}

/** A settled round's seeds, ready for the fair-play verifier. */
export interface FairProof {
  game: 'baccarat' | 'dice' | 'wheel' | 'slots' | 'roulette';
  roundId: string;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  /** Null where the house does not report one. */
  nonce: number | null;
  /** All seated bettors' client seeds when applicable (e.g. Roulette). */
  seatClientSeeds?: SeatClientSeedView[];
  /** The hash published before the round; null when none was. Should equal `serverSeedHash`. */
  committedHash: string | null;
  ts: number;
}

export interface LinkAccountResult {
  ok: boolean;
  /** Shown once; the house keeps only its hash. */
  recoveryCode?: string;
  error?: string;
}

export interface RecoverAccountResult {
  ok: boolean;
  error?: string;
}

export interface PurchaseResult {
  ok: boolean;
  /** Velvet Cash spent (0 when the house replayed an unlock it already charged). */
  cashSpent?: number;
  error?: string;
}

export interface RouletteRound {
  /** A spin was requested and no result has arrived yet. */
  spinning: boolean;
  spinSerial: number;
  result: RouletteResultEvent | null;
  /** Set once the ball has visibly landed, so the HUD never spoils it. */
  revealed: boolean;
}

/** Newest first. */
export type RouletteHistory = Array<{ number: number; color: 'RED' | 'BLACK' | 'GREEN' }>;

export interface SpeechBubble {
  id: string;
  text: string;
}

export interface ToastMoment {
  seq: number;
  playerId: string;
  tableId?: string;
}

/** A finished hand with its commitment and reveal paired, ready to check. */
export interface ProvenHand {
  tableId: string;
  handId: string;
  nonce: number;
  serverSeed: string;
  serverSeedHash: string;
  deckOrder: CardView[];
  seatClientSeeds?: SeatClientSeedView[];
  /**
   * True when `serverSeedHash` is the hash this browser received BEFORE the round (the
   * `-next` commitment, published before any client seed for it was accepted). False when
   * only the commitment sent at the deal was seen (e.g. I arrived mid-round).
   */
  sealedBeforeSeeds: boolean;
}

/** A glass in my hand. */
export interface MyDrink {
  drinkId: BarDrinkId;
  sipsLeft: number;
  /** Epoch ms after which the glass is finished for me. */
  expiresAt: number;
}

export type BalanceDeltaKind = 'win' | 'jackpot' | 'loss' | 'level' | 'drink';

/** The latest change to MY chips, for floating numbers. Never an opponent's. */
export interface BalanceDelta {
  amount: number;
  label: string;
  kind: BalanceDeltaKind;
  ts: number;
}

export type CelebrationTier = 'win' | 'big' | 'jackpot' | 'level';

export interface Celebration {
  title: string;
  subtitle: string;
  amount?: number;
  tier: CelebrationTier;
  ts: number;
}

export interface StageEffect {
  id: string;
  kind: 'tip' | 'applause';
  displayName: string;
  amount?: number;
  ts: number;
}

export interface RouletteBetMemo {
  betType: RouletteBetKind;
  numbers: number[];
  amount: number;
}

export interface BaccaratRound {
  playing: boolean;
  result: BaccaratResultEvent | null;
  /** Newest first. */
  history: BaccaratResultEvent[];
}

export interface DiceRound {
  rolling: boolean;
  result: DiceResultEvent | null;
  /** Newest first. */
  history: DiceResultEvent[];
}

export interface DailyWheelState {
  spinning: boolean;
  result: DailyWheelResultEvent | null;
  /** Epoch ms; 0 when nothing says I have to wait. */
  nextSpinAvailableAt: number;
}

export interface HouseData {
  /** Playing the in-browser house, with no live server. */
  isSoloMode: boolean;
  lastBalanceDelta: BalanceDelta | null;
  celebration: Celebration | null;
  lastRouletteBets: RouletteBetMemo[];
  stageShow: StageShowStateEvent | null;
  recentStageEffects: StageEffect[];
  /** Keyed by lounge spot id. */
  loungeOccupancy: Record<string, LoungeSpotOccupancy>;
  myLoungeSpotId: string | null;
  baccarat: BaccaratRound;
  dice: DiceRound;
  dailyWheel: DailyWheelState;
  dailyStreak: number;
  vipTier: VipTierId;
  /** The best club pass bought; `vipTier` also counts what XP earned. */
  vipPassTier: VipTierId;
  /** My public-floor wallet, even while `chips` shows a private room's money. */
  walletChips: number;
  /** Earned Velvet Cash (N$): virtual, spent only on Cashier Collector Packs. No real money. */
  cashBalance: number;
  accountHandle: string | null;
  storePending: StoreBundleId | null;
  /** Latest sealed seed hash published for each table, cabinet or mini-game id. */
  fairCommitments: Record<string, SeedCommitmentEvent>;
  /** Card-table hashes announced for an upcoming round, keyed `${tableId}#${nonce}`. */
  preCommitments: Record<string, SeedCommitmentEvent>;
  lastBaccaratProof: FairProof | null;
  lastDiceProof: FairProof | null;
  lastWheelProof: FairProof | null;
  lastSlotProof: FairProof | null;
  lastRouletteProof: FairProof | null;
  /** The last revealed spin of each cabinet, keyed by its table id. */
  slotResultsByMachine: Record<string, SlotSpinResultEvent>;
  mutedPlayerIds: string[];
  mutedPlayerNames: Record<string, string>;
  reportedMessageIds: string[];
}

export interface SocialData {
  provenHand: ProvenHand | null;
  equippedCosmetics: EquippedCosmetics;
  myDrink: MyDrink | null;
  roulette: RouletteRound;
  rouletteHistory: Record<string, RouletteHistory>;
  chatLog: ChatMessageEvent[];
  /** Floating speech above avatars, keyed by player id (or `dealer:<tableId>`). */
  bubbles: Record<string, SpeechBubble>;
  lastToast: ToastMoment | null;
  /** The last client seed I gave each table, for the fair-play verifier. */
  clientSeeds: Record<string, string>;
  /** Tables whose FIFO waitlist I have joined. */
  waitlist: Record<string, boolean>;
  seatOffer: SeatOpenOfferEvent | null;
  /** A chair held for me until the House Regular in it finishes the hand. */
  reservedSeat: { tableId: string; seatIndex: number } | null;
  hilo: { round: HiLoStateEvent | null; pending: boolean };
}

export interface FocusRequest {
  tableId: string | null;
  nonce: number;
}

/** A chip movement with a client sequence number, so animations play exactly once. */
export type StoredChipEvent = TableChipEvent & { seq: number };

export interface ProgressionData {
  roomTier: RoomTierId;
  /** Set while the elevator is moving. */
  tierPending: RoomTierId | null;
  xp: number;
  xpLevel: number;
  xpToNextLevel: number;
  unlockedRooms: RoomTierId[];
  unlockedCosmetics: string[];
  missions: MissionProgressView[];
  recentChipEvents: StoredChipEvent[];
  barDrinks: BarDrinkServedEvent[];
  drinkPending: BarDrinkId | null;
}

export interface CasinoData extends ProgressionData, SocialData, HouseData {
  connection: ConnectionStatus;
  latencyMs: number | null;
  joining: boolean;
  joinError: string | null;
  profile: Profile;
  lobby: LobbyStateEvent | null;
  chips: number;
  freeSpinsRemaining: number;
  focus: FocusRequest;

  table: ActiveTable | null;
  snapshots: Record<string, TableSnapshotEvent>;
  dealt: DealtCards | null;
  turnPrompt: TurnPromptEvent | null;
  actionPending: boolean;
  stagedBet: number;
  seatIntent: SeatIntent | null;
  pendingSit: PendingSit | null;

  sideshowPrompt: SideshowPromptEvent | null;
  sideshowResult: SideshowResolvedEvent | null;
  settlement: PotSettlementEvent | null;
  seedCommitment: SeedCommitmentEvent | null;
  seedReveal: SeedRevealEvent | null;
  slot: SlotState;

  disconnected: Record<string, DisconnectGrace>;
  emotes: Record<string, string>;
  notices: Notice[];
}

export interface JoinPublicParams {
  lobbyType: 'public';
  roomTier?: RoomTierId;
}

export interface JoinPrivateParams {
  lobbyType: 'private';
  roomCode: string;
  password?: string;
}

export interface CreatePrivateParams {
  lobbyName: string;
  password?: string;
  startingStack: number;
  turnTimerSec: number;
  allowedGames: GameKind[];
  teenPattiVariant?: TeenPattiVariantId;
}

export interface CasinoActions {
  setProfile: (patch: Partial<Profile>) => void;
  joinLobby: (params: JoinPublicParams | JoinPrivateParams) => void;
  createPrivateLobby: (params: CreatePrivateParams) => void;
  leaveLobby: () => void;
  setLatency: (latencyMs: number | null) => void;

  walkStep: (
    gridX: number,
    gridY: number,
    facing: import('@velvet-noir/shared-events').Direction8,
    pos3d?: import('@velvet-noir/shared-events').Vector3Pose
  ) => void;
  enterRoomTier: (roomTier: RoomTierId) => void;
  orderDrink: (drinkId: BarDrinkId) => void;
  reloadChips: () => Promise<void>;
  sendEmote: (emoteCode: string) => void;
  focusTable: (tableId: string | null) => void;

  requestSeat: (tableId: string, seatIndex: number) => void;
  cancelSeatRequest: () => void;
  confirmSit: (buyInChips: number) => void;
  /** Called by the floor once the avatar reaches the chair. */
  arriveAtSeat: () => void;
  spectate: (tableId: string) => void;
  openSlot: (machineId: string) => void;
  /** Stands up, stops spectating or walks away from the slot machine. */
  leaveTable: () => void;

  addChip: (value: number) => void;
  /** Sizes the wager outright, as the quick bet presets do. */
  setStake: (amount: number) => void;
  clearStake: () => void;
  placeBet: (amount: number, seatHandIndex?: number) => void;
  dealCards: () => void;
  playerAction: (action: import('@velvet-noir/shared-events').TableActionKind) => void;
  respondSideshow: (accept: boolean) => void;
  spinSlot: (useFreeSpin?: boolean) => void;
  revealSpin: (spinId: string) => void;

  equipCosmetic: (slot: import('@velvet-noir/shared-events').CosmeticSlot, itemId: string | null) => void;

  openRoulette: (tableId: string) => void;
  placeRouletteBet: (betType: RouletteBetKind, numbers: number[]) => void;
  spinRoulette: () => void;
  revealRoulette: (roundId: string) => void;

  sendChat: (message: string) => void;
  toastGlass: () => void;
  tipDealer: (amount: number) => void;
  toggleSitOut: (sitOut: boolean) => void;
  queueForSeat: (tableId: string, join: boolean) => void;
  acceptSeatOffer: () => void;
  declineSeatOffer: () => void;

  /** Leaves any live line and walks into the in-browser house. */
  enterSoloHouse: (profile?: Partial<Profile>) => void;
  tableRebuy: (amount: number) => void;
  rouletteClearBets: () => void;
  rouletteUndoBet: () => void;
  rouletteRebet: () => void;
  sipDrink: () => void;
  orderBarRound: (drinkId: BarDrinkId) => void;
  tipStage: (amount: number) => void;
  applaudStage: () => void;
  sitLounge: (spotId: string) => void;
  leaveLounge: () => void;
  playBaccarat: (bets: Array<{ type: BaccaratBetKind; amount: number }>) => void;
  playHiLo: (action: HiLoPlayPayload['action'], stake?: number) => void;
  playDice: (bets: Array<{ type: DiceBetKind; amount: number }>) => void;
  spinDailyWheel: () => void;
  buyCosmetic: (itemId: string, equip?: boolean) => void;
  upgradeVip: (targetTier?: VipTierId) => void;
  claimMission: (missionId: string) => void;
  dismissCelebration: () => void;

  linkAccount: (handle: string, pin: string) => Promise<LinkAccountResult>;
  /** Takes over the recovered card and rejoins the floor if I was on it. */
  recoverAccount: (handleOrRecoveryCode: string, pin?: string) => Promise<RecoverAccountResult>;
  /** Unlocks a Collector Pack with Velvet Cash (idempotent per request; never double-charges). */
  purchaseStoreBundle: (bundleId: StoreBundleId) => Promise<PurchaseResult>;
  /** Hides a player's chat, bubbles and emotes, now and from here on. */
  mutePlayer: (playerId: string, displayName?: string) => void;
  unmutePlayer: (playerId: string) => void;
  reportChatMessage: (id: string) => void;

  pushNotice: (text: string, tone?: Notice['tone']) => void;
  dismissNotice: (id: number) => void;
  dismissSettlement: () => void;
  dismissSideshowResult: () => void;
}

export type CasinoState = CasinoData & CasinoActions;
