/** What clicking (or pressing E on) a thing in the 3D hall does. */
import { noirAudio } from '../audio/noirAudio';
import { uiStore } from '../store/uiStore';
import { casinoStore } from '../store/useCasinoStore';
import { firstOpenSeat, InteractionTarget } from './world/layout';

export function interact(target: InteractionTarget, store = casinoStore): void {
  const state = store.getState();
  if (!state.lobby || state.table || state.pendingSit || state.seatIntent) return;

  if (target.kind === 'bar' || target.kind === 'elevator' || target.kind === 'leaderboard') {
    uiStore.getState().openPanel(target.kind);
    return;
  }
  if (target.kind === 'stage') {
    noirAudio.toggle();
    return;
  }
  const table = state.lobby.tables.find((t) => t.tableId === target.tableId);
  if (!table) return;
  if (target.kind === 'slot') {
    uiStore.setState({ slotIndex: target.machineIndex ?? 0, hovered: null });
    state.openSlot(table.tableId);
    return;
  }
  uiStore.getState().setHovered(null);
  if (table.gameType === 'roulette') {
    state.openRoulette(table.tableId);
    return;
  }
  const seat = firstOpenSeat(table, state.lobby.players);
  if (seat === null) state.spectate(table.tableId);
  else state.requestSeat(table.tableId, seat);
}
