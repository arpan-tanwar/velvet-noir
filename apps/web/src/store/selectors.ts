import type {
  CardView,
  FloorPlayer,
  PotSettlementEvent,
  SeatState,
  TableActionKind,
  TablePhase,
  TableSnapshotEvent,
  TableSummary,
  TurnPromptEvent,
} from '@velvet-noir/shared-events';
import type { FirstPersonModel } from '../canvas/FirstPersonView';
import type { CasinoData } from './types';

const HIDDEN_CARD: CardView = { suit: 'spades', rank: 2, faceUp: false };

const BETTING_WINDOW: readonly TablePhase[] = ['IDLE', 'BETTING', 'POT_SETTLEMENT'];

export function activeTableSummary(state: CasinoData): TableSummary | null {
  if (!state.table) return null;
  return state.lobby?.tables.find((t) => t.tableId === state.table!.tableId) ?? null;
}

export function activeSnapshot(state: CasinoData): TableSnapshotEvent | null {
  return state.table ? (state.snapshots[state.table.tableId] ?? null) : null;
}

function emptySeat(seatIndex: number): SeatState {
  return {
    seatIndex,
    playerId: null,
    displayName: '',
    avatarPreset: '',
    status: 'EMPTY',
    chips: 0,
    roundBet: 0,
    totalBet: 0,
    isSeen: false,
    blindTurnsUsed: 0,
    cards: [],
  };
}

/** One entry per chair, even when the server omits empty seats. */
export function padSeats(
  snapshot: TableSnapshotEvent | null,
  maxSeats: number,
  players: readonly FloorPlayer[],
  tableId: string,
  disconnected: CasinoData['disconnected'] = {}
): SeatState[] {
  return Array.from({ length: maxSeats }, (_, seatIndex) => {
    const fromSnapshot = snapshot?.seats.find((s) => s.seatIndex === seatIndex);
    if (fromSnapshot) {
      return fromSnapshot.playerId && disconnected[fromSnapshot.playerId]
        ? { ...fromSnapshot, status: 'DISCONNECTED' as const }
        : fromSnapshot;
    }
    const player = players.find((p) => p.seatedTableId === tableId && p.seatIndex === seatIndex);
    if (!player || snapshot) return emptySeat(seatIndex);
    return {
      ...emptySeat(seatIndex),
      playerId: player.playerId,
      displayName: player.displayName,
      avatarPreset: player.avatarPreset,
      isBot: player.isBot,
      status: 'WAITING' as const,
    };
  });
}

export function mySeat(state: CasinoData): SeatState | null {
  const seatIndex = state.table?.seatIndex;
  if (seatIndex === null || seatIndex === undefined) return null;
  return activeSnapshot(state)?.seats.find((s) => s.seatIndex === seatIndex) ?? null;
}

/** Hole cards for the local player, masked unless the server has revealed them. */
export function myHoleCards(state: CasinoData): CardView[] {
  const seat = mySeat(state);
  const snapshot = activeSnapshot(state);
  const game = activeTableSummary(state)?.gameType;
  if (!state.table || state.table.mode !== 'seated') return [];
  if (seat?.cards.some((c) => c.faceUp)) return seat.cards;

  if (seat && seat.cards.length === 0) return [];

  const dealt =
    state.dealt &&
    state.dealt.tableId === state.table.tableId &&
    (!snapshot || state.dealt.handId === snapshot.handId)
      ? state.dealt.cards
      : null;
  // A blind Teen Patti player never sees faces before going SEEN.
  // Server-masked cards stay face down; never promote a placeholder to a face.
  if (dealt && (game !== 'teen-patti' || seat?.isSeen)) return dealt;
  const count = seat?.cards.length || dealt?.length || 0;
  return Array.from({ length: count }, () => HIDDEN_CARD);
}

export function canPeek(state: CasinoData): boolean {
  const seat = mySeat(state);
  return (
    activeTableSummary(state)?.gameType === 'teen-patti' &&
    activeSnapshot(state)?.phase === 'BETTING_LOOP' &&
    seat !== null &&
    !seat.isSeen &&
    seat.status === 'ACTIVE'
  );
}

export function canDeal(state: CasinoData): boolean {
  if (state.table?.mode !== 'seated') return false;
  const phase = activeSnapshot(state)?.phase ?? 'IDLE';
  // Blackjack deals once a wager is down; the card games only from idle.
  if (activeTableSummary(state)?.gameType === 'blackjack') {
    return phase === 'BETTING' && (mySeat(state)?.roundBet ?? 0) > 0;
  }
  return phase === 'IDLE';
}

export function currentPrompt(state: CasinoData): TurnPromptEvent | null {
  const prompt = state.turnPrompt;
  const table = state.table;
  if (!prompt || !table || prompt.tableId !== table.tableId) return null;
  if (prompt.seatIndex !== table.seatIndex) return null;
  const snapshot = activeSnapshot(state);
  if (snapshot && snapshot.handId !== prompt.handId) return null;
  return prompt;
}

export interface TableControl {
  action: TableActionKind;
  label: string;
  enabled: boolean;
  tone: 'primary' | 'neutral' | 'danger';
}

const control = (
  action: TableActionKind,
  label: string,
  tone: TableControl['tone'] = 'neutral'
): TableControl => ({ action, label, tone, enabled: false });

/** Action buttons for the current game, enabled strictly by the server's prompt. */
export function tableControls(state: CasinoData): TableControl[] {
  const summary = activeTableSummary(state);
  if (!summary || state.table?.mode !== 'seated') return [];
  const seat = mySeat(state);
  const snapshot = activeSnapshot(state);
  const prompt = currentPrompt(state);

  let controls: TableControl[] = [];
  if (summary.gameType === 'teen-patti') {
    controls = seat?.isSeen
      ? [
          control('CHAAL', 'Chaal', 'primary'),
          control('RAISE_CHAAL', 'Raise chaal'),
          control('REQUEST_SIDESHOW', 'Sideshow'),
        ]
      : [
          control('PEEK', 'Peek'),
          control('CALL_BLIND', 'Blind call', 'primary'),
          control('RAISE_BLIND', 'Blind raise'),
        ];
    controls.push(control('SHOW', 'Show'), control('FOLD', 'Pack', 'danger'));
  } else if (summary.gameType === 'poker') {
    controls = [
      control('CHECK', 'Check'),
      control('CALL', 'Call', 'primary'),
      control('BET', 'Bet'),
      control('RAISE', 'Raise'),
      control('ALL_IN', 'All in'),
      control('FOLD', 'Fold', 'danger'),
    ];
  } else if (summary.gameType === 'blackjack') {
    controls = [
      control('BJ_HIT', 'Hit', 'primary'),
      control('BJ_STAND', 'Stand'),
      control('BJ_DOUBLE', 'Double'),
      control('BJ_SPLIT', 'Split'),
    ];
    if (snapshot?.insuranceOffered) {
      controls.push(
        control('BJ_INSURANCE', 'Insurance'),
        control('BJ_DECLINE_INSURANCE', 'No insurance')
      );
    }
  }

  // Surrender is offered only where the house offers it.
  if (summary.gameType === 'blackjack' && prompt?.validActions.includes('BJ_SURRENDER')) {
    controls.push(control('BJ_SURRENDER', 'Surrender', 'danger'));
  }

  return controls.map((c) => ({
    ...c,
    enabled:
      !state.actionPending &&
      (c.action === 'PEEK' ? canPeek(state) : Boolean(prompt?.validActions.includes(c.action))),
  }));
}

export interface Wagering {
  /** Whether staging chips can do anything right now. */
  open: boolean;
  /** Largest total the chips may stage. */
  budget: number;
}

export function wagering(state: CasinoData): Wagering {
  const summary = activeTableSummary(state);
  if (!summary) return { open: false, budget: 0 };
  if (summary.gameType === 'slots') {
    const cap = summary.maxBet > 0 ? Math.min(state.chips, summary.maxBet) : state.chips;
    return { open: !state.slot.spinning, budget: cap };
  }
  if (summary.gameType === 'roulette') {
    const cap = summary.maxBet > 0 ? Math.min(state.chips, summary.maxBet) : state.chips;
    const moving = state.roulette.spinning || (state.roulette.result !== null && !state.roulette.revealed);
    return { open: state.table?.mode === 'roulette' && !moving, budget: cap };
  }
  if (state.table?.mode !== 'seated') return { open: false, budget: 0 };
  const seat = mySeat(state);
  // Before the first snapshot the stack is unknown; the server still validates.
  const chips = seat?.chips ?? Number.MAX_SAFE_INTEGER;
  const phase = activeSnapshot(state)?.phase ?? summary.phase;

  if (summary.gameType === 'blackjack') {
    // The pending wager is replaced, so it counts toward the budget again.
    const pending = phase === 'BETTING' ? (seat?.roundBet ?? 0) : 0;
    return { open: BETTING_WINDOW.includes(phase), budget: chips + pending };
  }
  if (summary.gameType === 'poker') {
    const actions = currentPrompt(state)?.validActions ?? [];
    return {
      open: actions.includes('BET') || actions.includes('RAISE'),
      budget: chips + (seat?.roundBet ?? 0),
    };
  }
  // Teen Patti stakes are fixed by the house.
  return { open: false, budget: 0 };
}

/** Raise-to total for BET / RAISE: the staged chips clamped to the prompt. */
export function wagerAmount(stagedBet: number, prompt: TurnPromptEvent): number {
  return Math.min(prompt.maxBet, Math.max(prompt.minBet, stagedBet));
}

export function defaultBuyIn(table: TableSummary, bankroll: number): number {
  const wanted = Math.max(1000, table.minBet * 50);
  return Math.max(0, Math.min(bankroll, wanted));
}

export function buildStageModel(state: CasinoData): FirstPersonModel | null {
  const table = state.table;
  const summary = activeTableSummary(state);
  if (!table || !summary) return null;
  const snapshot = activeSnapshot(state);
  const seat = mySeat(state);
  const phase = snapshot?.phase ?? summary.phase;
  const isSlot = summary.gameType === 'slots';
  const seatChips = seat?.chips ?? 0;
  const wager = wagering(state);
  const settlement =
    state.settlement?.tableId === table.tableId ? state.settlement : null;

  return {
    game: summary.gameType,
    tableLabel: summary.label,
    phase,
    handId: snapshot?.handId ?? '',
    maxSeats: summary.maxSeats,
    seats: isSlot
      ? []
      : padSeats(
          snapshot,
          summary.maxSeats,
          state.lobby?.players ?? [],
          table.tableId,
          state.disconnected
        ),
    mySeatIndex: table.mode === 'seated' ? table.seatIndex : null,
    myCards: myHoleCards(state),
    myBlackjackHands: seat?.blackjackHands ?? [],
    activeBlackjackHandIndex: seat?.activeBlackjackHandIndex ?? 0,
    canPeek: canPeek(state),
    communityCards: snapshot?.communityCards ?? [],
    dealerCards: snapshot?.dealerCards ?? [],
    dealerTotal: snapshot?.dealerTotal ?? null,
    dealerSeatIndex: snapshot?.dealerSeatIndex ?? -1,
    activeSeatIndex: snapshot?.activeSeatIndex ?? -1,
    pot: snapshot?.pot ?? summary.pot,
    currentStake: snapshot?.currentStake ?? 0,
    myStack: isSlot ? state.chips : seatChips,
    betBudget: wager.budget,
    stagedBet: state.stagedBet,
    chipsEnabled: wager.open,
    winnerSeats: settlement ? settlement.awards.flatMap((a) => a.winnerSeats) : [],
    slot: {
      spinning: state.slot.spinning,
      spinSerial: state.slot.spinSerial,
      reels: state.slot.result?.reels ?? null,
      spinId: state.slot.result?.spinId ?? null,
      revealed: state.slot.revealed,
      payout: state.slot.result?.payout ?? 0,
      isJackpot: state.slot.result?.isJackpot ?? false,
    },
  };
}

export interface SettlementOutcome {
  /** I had a seat and chips in this hand. */
  played: boolean;
  /** I came out ahead. Never true for someone else's pot. */
  won: boolean;
  /** My chips back minus my chips in. */
  net: number;
}

/** What a finished hand meant for MY seat; spectators and bystanders get nothing. */
export function settlementOutcome(
  state: CasinoData,
  settlement: PotSettlementEvent
): SettlementOutcome {
  const none = { played: false, won: false, net: 0 };
  const table = state.table;
  if (!table || table.mode !== 'seated' || table.tableId !== settlement.tableId) return none;
  const seatIndex = table.seatIndex;
  if (seatIndex === null) return none;
  const returned = settlement.awards
    .filter((award) => award.winnerSeats.includes(seatIndex))
    .reduce((sum, award) => sum + Math.floor(award.amount / award.winnerSeats.length), 0);
  const stake =
    state.snapshots[settlement.tableId]?.seats.find((s) => s.seatIndex === seatIndex)?.totalBet ?? 0;
  const net = returned - stake;
  return { played: stake > 0 || returned > 0, won: returned > 0 && net > 0, net };
}

/** False while a hand I did not win is paying out, so its chips land in silence. */
export function allowsWinJingle(state: CasinoData): boolean {
  const { settlement, table } = state;
  if (!settlement || !table || settlement.tableId !== table.tableId) return true;
  return settlementOutcome(state, settlement).won;
}

/** The most I may add to my stack right now; 0 when a rebuy makes no sense. */
export function rebuyCapacity(state: CasinoData): number {
  const seat = mySeat(state);
  const summary = activeTableSummary(state);
  if (!seat || !summary || state.table?.mode !== 'seated') return 0;
  const phase = activeSnapshot(state)?.phase ?? summary.phase;
  const inHand = !BETTING_WINDOW.includes(phase) && seat.status !== 'WAITING';
  return inHand ? 0 : state.chips;
}

export const rouletteRebetTotal = (state: CasinoData): number =>
  state.lastRouletteBets.reduce((sum, bet) => sum + bet.amount, 0);

export const dailyWheelReady = (state: CasinoData, now: number = Date.now()): boolean =>
  !state.dailyWheel.spinning && now >= state.dailyWheel.nextSpinAvailableAt;

export const claimableMissions = (state: CasinoData) =>
  state.missions.filter((m) => m.completed && !m.claimed);
