/** What clicking (or pressing E on) a thing in the 3D hall does. */
import { uiStore } from '../store/uiStore';
import { casinoStore } from '../store/useCasinoStore';
import { firstOpenSeat, InteractionTarget } from './world/layout';

export function interact(target: InteractionTarget, store = casinoStore): void {
  const state = store.getState();
  if (!state.lobby || state.table || state.pendingSit || state.seatIntent) return;
  const ui = uiStore.getState();

  switch (target.kind) {
    case 'bar':
    case 'elevator':
    case 'leaderboard':
    case 'baccarat':
    case 'dice':
    case 'hilo':
    case 'wheel':
      ui.openPanel(target.kind);
      return;
    case 'stage':
      // The show panel: who is playing, tips and applause. Never the music toggle.
      ui.openPanel('show');
      return;
    case 'lounge': {
      if (!target.spotId) return;
      if (state.myLoungeSpotId === target.spotId) return;
      if (state.myLoungeSpotId) state.leaveLounge();
      ui.setHovered(null);
      state.sitLounge(target.spotId);
      if (target.spotId.startsWith('show-seat')) ui.setWatchingShow(true);
      return;
    }
    default:
      break;
  }

  const table = state.lobby.tables.find((t) => t.tableId === target.tableId);
  if (!table) return;
  if (target.kind === 'slot') {
    uiStore.setState({ slotIndex: target.machineIndex ?? 0, hovered: null });
    state.openSlot(table.tableId);
    return;
  }
  ui.setHovered(null);
  if (table.gameType === 'roulette') {
    state.openRoulette(table.tableId);
    return;
  }
  const seat = firstOpenSeat(table, state.lobby.players);
  if (seat === null) state.spectate(table.tableId);
  else state.requestSeat(table.tableId, seat);
}
