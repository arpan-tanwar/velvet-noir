import type {
  ActionAckEvent,
  ActionRejectedEvent,
  BarDrinkServedEvent,
  ChatMessageEvent,
  CosmeticsEquippedEvent,
  CreatePrivateLobbyPayload,
  DealCardsClientPayload,
  DealCardsServerEvent,
  DealerTippedEvent,
  EnterRoomTierPayload,
  EquipCosmeticPayload,
  FloorEmoteEvent,
  FloorEmotePayload,
  GlassToastedEvent,
  JoinLobbyPayload,
  LeaveLobbyPayload,
  LeaveSeatPayload,
  LobbyStateEvent,
  MissionUpdatedEvent,
  OrderBarDrinkPayload,
  PlaceBetPayload,
  PlayerActionPayload,
  PlayerDisconnectedEvent,
  PlayerMovedEvent,
  PlayerMovePayload,
  PlayerReconnectedEvent,
  PotSettlementEvent,
  ProgressionUpdatedEvent,
  QueueForSeatPayload,
  RouletteBetPayload,
  RouletteResultEvent,
  RouletteSpinPayload,
  SeatOpenOfferEvent,
  SeatReservedEvent,
  HiLoStateEvent,
  HiLoPlayPayload,
  SeedCommitmentEvent,
  SeedRevealEvent,
  SideshowPromptEvent,
  SideshowResolvedEvent,
  SideshowRespondPayload,
  SitAtSeatPayload,
  SlotSpinPayload,
  SlotSpinResultEvent,
  SpectateTablePayload,
  SyncStatePayload,
  TableChatPayload,
  TableChipEvent,
  TableSnapshotEvent,
  TipDealerPayload,
  ToastGlassPayload,
  ToggleSitOutPayload,
  TurnPromptEvent,
  TableRebuyPayload,
  ReportChatMessagePayload,
  RouletteClearBetsPayload,
  RouletteUndoBetPayload,
  RouletteRebetPayload,
  OrderBarRoundPayload,
  BarRoundServedEvent,
  SipDrinkPayload,
  DrinkSippedEvent,
  SitLoungePayload,
  LeaveLoungePayload,
  LoungeOccupancyEvent,
  StageShowStateEvent,
  StageTipPayload,
  StageTippedEvent,
  StageApplaudPayload,
  StageApplaudedEvent,
  BaccaratPlayPayload,
  BaccaratResultEvent,
  DicePlayPayload,
  DiceResultEvent,
  DailyWheelSpinPayload,
  DailyWheelResultEvent,
  ShopBuyCosmeticPayload,
  CosmeticPurchasedEvent,
  VipUpgradePayload,
  VipStatusEvent,
  ClaimMissionPayload,
  MissionClaimedEvent,
} from './types';
import type {
  AccountLinkPayload,
  AccountLinkedEvent,
  AccountRecoverPayload,
  AccountRecoveredEvent,
  StorePurchasePayload,
  StorePurchasedEvent,
} from './account';

export const SOCKET_EVENTS = {
  // Client -> Server
  JOIN_LOBBY: 'join_lobby',
  ENTER_ROOM_TIER: 'enter_room_tier',
  CREATE_PRIVATE_LOBBY: 'create_private_lobby',
  LEAVE_LOBBY: 'leave_lobby',
  PLAYER_MOVE: 'player_move',
  FLOOR_EMOTE: 'floor_emote',
  SIT_AT_SEAT: 'sit_at_seat',
  LEAVE_SEAT: 'leave_seat',
  SPECTATE_TABLE: 'spectate_table',
  PLACE_BET: 'place_bet',
  DEAL_CARDS: 'deal_cards',
  PLAYER_ACTION: 'player_action',
  SIDESHOW_RESPOND: 'sideshow_respond',
  SLOT_SPIN: 'slot_spin',
  ORDER_BAR_DRINK: 'order_bar_drink',
  EQUIP_COSMETIC: 'equip_cosmetic',
  ROULETTE_BET: 'roulette_bet',
  ROULETTE_SPIN: 'roulette_spin',
  TABLE_CHAT: 'table_chat',
  TOAST_GLASS: 'toast_glass',
  TIP_DEALER: 'tip_dealer',
  TOGGLE_SIT_OUT: 'toggle_sit_out',
  QUEUE_FOR_SEAT: 'queue_for_seat',
  SYNC_STATE: 'sync_state',
  TABLE_REBUY: 'table_rebuy',
  ROULETTE_CLEAR_BETS: 'roulette_clear_bets',
  ROULETTE_UNDO_BET: 'roulette_undo_bet',
  ROULETTE_REBET: 'roulette_rebet',
  ORDER_BAR_ROUND: 'order_bar_round',
  SIP_DRINK: 'sip_drink',
  SIT_LOUNGE: 'sit_lounge',
  LEAVE_LOUNGE: 'leave_lounge',
  STAGE_TIP: 'stage_tip',
  STAGE_APPLAUD: 'stage_applaud',
  BACCARAT_PLAY: 'baccarat_play',
  HILO_PLAY: 'hilo_play',
  DICE_PLAY: 'dice_play',
  DAILY_WHEEL_SPIN: 'daily_wheel_spin',
  SHOP_BUY_COSMETIC: 'shop_buy_cosmetic',
  VIP_UPGRADE: 'vip_upgrade',
  CLAIM_MISSION: 'claim_mission',
  REPORT_CHAT_MESSAGE: 'report_chat_message',

  // Server -> Client
  LOBBY_STATE: 'lobby_state',
  PLAYER_MOVED: 'player_moved',
  TABLE_SNAPSHOT: 'table_snapshot',
  TURN_PROMPT: 'turn_prompt',
  SIDESHOW_PROMPT: 'sideshow_prompt',
  SIDESHOW_RESOLVED: 'sideshow_resolved',
  TABLE_CHIP_EVENT: 'table_chip_event',
  POT_SETTLEMENT: 'pot_settlement',
  PROGRESSION_UPDATED: 'progression_updated',
  MISSION_UPDATED: 'mission_updated',
  BAR_DRINK_SERVED: 'bar_drink_served',
  COSMETICS_EQUIPPED: 'cosmetics_equipped',
  ROULETTE_RESULT: 'roulette_result',
  CHAT_MESSAGE: 'chat_message',
  GLASS_TOASTED: 'glass_toasted',
  DEALER_TIPPED: 'dealer_tipped',
  SEAT_OPEN_OFFER: 'seat_open_offer',
  SEAT_RESERVED: 'seat_reserved',
  HILO_STATE: 'hilo_state',
  SLOT_SPIN_RESULT: 'slot_spin_result',
  SEED_COMMITMENT: 'seed_commitment',
  SEED_REVEAL: 'seed_reveal',
  PLAYER_DISCONNECTED: 'player_disconnected',
  PLAYER_RECONNECTED: 'player_reconnected',
  ACTION_ACK: 'action_ack',
  ACTION_REJECTED: 'action_rejected',
  BAR_ROUND_SERVED: 'bar_round_served',
  DRINK_SIPPED: 'drink_sipped',
  LOUNGE_OCCUPANCY: 'lounge_occupancy',
  STAGE_SHOW_STATE: 'stage_show_state',
  STAGE_TIPPED: 'stage_tipped',
  STAGE_APPLAUDED: 'stage_applauded',
  BACCARAT_RESULT: 'baccarat_result',
  DICE_RESULT: 'dice_result',
  DAILY_WHEEL_RESULT: 'daily_wheel_result',
  COSMETIC_PURCHASED: 'cosmetic_purchased',
  VIP_STATUS: 'vip_status',
  MISSION_CLAIMED: 'mission_claimed',

  // Wave 4A — premium store & account link/recovery
  STORE_PURCHASE: 'store_purchase',
  STORE_PURCHASED: 'store_purchased',
  ACCOUNT_LINK: 'account_link',
  ACCOUNT_LINKED: 'account_linked',
  ACCOUNT_RECOVER: 'account_recover',
  ACCOUNT_RECOVERED: 'account_recovered',
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

export interface ClientToServerEvents {
  join_lobby: (
    payload: JoinLobbyPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  enter_room_tier: (
    payload: EnterRoomTierPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  create_private_lobby: (
    payload: CreatePrivateLobbyPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  leave_lobby: (payload: LeaveLobbyPayload) => void;
  player_move: (payload: PlayerMovePayload) => void;
  floor_emote: (payload: FloorEmotePayload) => void;
  sit_at_seat: (
    payload: SitAtSeatPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  leave_seat: (payload: LeaveSeatPayload) => void;
  spectate_table: (payload: SpectateTablePayload) => void;
  place_bet: (
    payload: PlaceBetPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  deal_cards: (
    payload: DealCardsClientPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  player_action: (
    payload: PlayerActionPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  sideshow_respond: (
    payload: SideshowRespondPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  slot_spin: (
    payload: SlotSpinPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  order_bar_drink: (
    payload: OrderBarDrinkPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  equip_cosmetic: (
    payload: EquipCosmeticPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  roulette_bet: (
    payload: RouletteBetPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  roulette_spin: (
    payload: RouletteSpinPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  table_chat: (
    payload: TableChatPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  toast_glass: (
    payload: ToastGlassPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  tip_dealer: (
    payload: TipDealerPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  toggle_sit_out: (
    payload: ToggleSitOutPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  queue_for_seat: (
    payload: QueueForSeatPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  sync_state: (payload: SyncStatePayload) => void;
  table_rebuy: (
    payload: TableRebuyPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  roulette_clear_bets: (
    payload: RouletteClearBetsPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  roulette_undo_bet: (
    payload: RouletteUndoBetPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  roulette_rebet: (
    payload: RouletteRebetPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  order_bar_round: (
    payload: OrderBarRoundPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  sip_drink: (
    payload: SipDrinkPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  sit_lounge: (
    payload: SitLoungePayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  leave_lounge: (
    payload: LeaveLoungePayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  stage_tip: (
    payload: StageTipPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  stage_applaud: (
    payload: StageApplaudPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  hilo_play: (payload: HiLoPlayPayload, ack?: (res: ActionAckEvent | ActionRejectedEvent) => void) => void;
  baccarat_play: (
    payload: BaccaratPlayPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  dice_play: (
    payload: DicePlayPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  daily_wheel_spin: (
    payload: DailyWheelSpinPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  shop_buy_cosmetic: (
    payload: ShopBuyCosmeticPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  vip_upgrade: (
    payload: VipUpgradePayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  claim_mission: (
    payload: ClaimMissionPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  report_chat_message: (
    payload: ReportChatMessagePayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
}

export interface ServerToClientEvents {
  lobby_state: (payload: LobbyStateEvent) => void;
  player_moved: (payload: PlayerMovedEvent) => void;
  floor_emote: (payload: FloorEmoteEvent) => void;
  table_snapshot: (payload: TableSnapshotEvent) => void;
  deal_cards: (payload: DealCardsServerEvent) => void;
  turn_prompt: (payload: TurnPromptEvent) => void;
  sideshow_prompt: (payload: SideshowPromptEvent) => void;
  sideshow_resolved: (payload: SideshowResolvedEvent) => void;
  table_chip_event: (payload: TableChipEvent) => void;
  pot_settlement: (payload: PotSettlementEvent) => void;
  progression_updated: (payload: ProgressionUpdatedEvent) => void;
  mission_updated: (payload: MissionUpdatedEvent) => void;
  bar_drink_served: (payload: BarDrinkServedEvent) => void;
  cosmetics_equipped: (payload: CosmeticsEquippedEvent) => void;
  roulette_result: (payload: RouletteResultEvent) => void;
  chat_message: (payload: ChatMessageEvent) => void;
  glass_toasted: (payload: GlassToastedEvent) => void;
  dealer_tipped: (payload: DealerTippedEvent) => void;
  seat_open_offer: (payload: SeatOpenOfferEvent) => void;
  seat_reserved: (payload: SeatReservedEvent) => void;
  hilo_state: (payload: HiLoStateEvent) => void;
  slot_spin_result: (payload: SlotSpinResultEvent) => void;
  seed_commitment: (payload: SeedCommitmentEvent) => void;
  seed_reveal: (payload: SeedRevealEvent) => void;
  player_disconnected: (payload: PlayerDisconnectedEvent) => void;
  player_reconnected: (payload: PlayerReconnectedEvent) => void;
  action_ack: (payload: ActionAckEvent) => void;
  action_rejected: (payload: ActionRejectedEvent) => void;
  bar_round_served: (payload: BarRoundServedEvent) => void;
  drink_sipped: (payload: DrinkSippedEvent) => void;
  lounge_occupancy: (payload: LoungeOccupancyEvent) => void;
  stage_show_state: (payload: StageShowStateEvent) => void;
  stage_tipped: (payload: StageTippedEvent) => void;
  stage_applauded: (payload: StageApplaudedEvent) => void;
  baccarat_result: (payload: BaccaratResultEvent) => void;
  dice_result: (payload: DiceResultEvent) => void;
  daily_wheel_result: (payload: DailyWheelResultEvent) => void;
  cosmetic_purchased: (payload: CosmeticPurchasedEvent) => void;
  vip_status: (payload: VipStatusEvent) => void;
  mission_claimed: (payload: MissionClaimedEvent) => void;
}

/**
 * Wave 4A client -> server intents for the premium store and account link/recovery.
 * Kept separate from `ClientToServerEvents` so existing exhaustive intent maps keep
 * compiling; merge into `ClientToServerEvents` once server + web handlers land.
 */
export interface AccountClientToServerEvents {
  store_purchase: (
    payload: StorePurchasePayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  account_link: (
    payload: AccountLinkPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
  account_recover: (
    payload: AccountRecoverPayload,
    ack?: (res: ActionAckEvent | ActionRejectedEvent) => void
  ) => void;
}

/** Wave 4A server -> client events for the premium store and account link/recovery. */
export interface AccountServerToClientEvents {
  store_purchased: (payload: StorePurchasedEvent) => void;
  account_linked: (payload: AccountLinkedEvent) => void;
  account_recovered: (payload: AccountRecoveredEvent) => void;
}
