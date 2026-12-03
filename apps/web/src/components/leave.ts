/** Standing up and walking out, with a pause for thought when chips are on the line. */
import { createStore } from 'zustand/vanilla';
import { activeSnapshot, activeTableSummary, mySeat } from '../store/selectors';
import type { CasinoData } from '../store/types';
import { uiStore } from '../store/uiStore';
import { casinoStore } from '../store/useCasinoStore';

export type LeaveIntent = 'table' | 'casino';

/** Which question `uiStore.confirmLeaveOpen` is currently asking. */
export const leaveStore = createStore<{ intent: LeaveIntent }>(() => ({ intent: 'casino' }));

/** True while I hold a live hand that walking away would abandon. */
export function isMidHand(state: CasinoData): boolean {
  if (state.table?.mode !== 'seated') return false;
  const seat = mySeat(state);
  if (!seat || seat.status === 'WAITING' || seat.status === 'FOLDED' || seat.status === 'EMPTY') {
    return false;
  }
  const phase = activeSnapshot(state)?.phase ?? activeTableSummary(state)?.phase ?? 'IDLE';
  if (phase === 'IDLE' || phase === 'BETTING' || phase === 'POT_SETTLEMENT') return false;
  return seat.cards.length > 0 || seat.totalBet > 0 || (seat.blackjackHands?.length ?? 0) > 0;
}

const ask = (intent: LeaveIntent): void => {
  leaveStore.setState({ intent });
  uiStore.getState().setConfirmLeaveOpen(true);
};

export function requestStandUp(): void {
  if (isMidHand(casinoStore.getState())) ask('table');
  else casinoStore.getState().leaveTable();
}

/** Leaving the casino always asks first. */
export function requestExit(): void {
  uiStore.getState().closePanel();
  ask('casino');
}

export function cancelLeave(): void {
  uiStore.getState().setConfirmLeaveOpen(false);
}

export function confirmLeave(): void {
  const { intent } = leaveStore.getState();
  uiStore.getState().setConfirmLeaveOpen(false);
  if (intent === 'table') {
    casinoStore.getState().leaveTable();
    return;
  }
  uiStore.getState().closePanel();
  uiStore.getState().setWatchingShow(false);
  casinoStore.getState().leaveLobby();
}
