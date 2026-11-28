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
} from './types';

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
  SLOT_SPIN_RESULT: 'slot_spin_result',
  SEED_COMMITMENT: 'seed_commitment',
  SEED_REVEAL: 'seed_reveal',
  PLAYER_DISCONNECTED: 'player_disconnected',
  PLAYER_RECONNECTED: 'player_reconnected',
  ACTION_ACK: 'action_ack',
  ACTION_REJECTED: 'action_rejected',
} as const;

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
  slot_spin_result: (payload: SlotSpinResultEvent) => void;
  seed_commitment: (payload: SeedCommitmentEvent) => void;
  seed_reveal: (payload: SeedRevealEvent) => void;
  player_disconnected: (payload: PlayerDisconnectedEvent) => void;
  player_reconnected: (payload: PlayerReconnectedEvent) => void;
  action_ack: (payload: ActionAckEvent) => void;
  action_rejected: (payload: ActionRejectedEvent) => void;
}
