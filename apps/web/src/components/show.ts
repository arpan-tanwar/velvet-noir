/** Taking a chair for the jazz show, and getting up again. */
import { uiStore } from '../store/uiStore';
import { casinoStore } from '../store/useCasinoStore';
import { LOUNGE_SPOT_IDS } from '../lib/progression';

export const isShowSeat = (spotId: string | null): boolean => spotId?.startsWith('show-seat') === true;

export function spotLabel(spotId: string): string {
  if (spotId.startsWith('bar-stool')) return 'Bar stool';
  if (spotId.startsWith('show-seat')) return 'Show seat';
  if (spotId.startsWith('lounge-booth')) return 'Lounge booth';
  return 'Bistro table';
}

/** The first chair of a kind nobody else holds. */
export function freeSpot(prefix: string): string | null {
  const { loungeOccupancy, lobby } = casinoStore.getState();
  return (
    LOUNGE_SPOT_IDS.find((id) => {
      const holder = loungeOccupancy[id]?.playerId;
      return id.startsWith(prefix) && (!holder || holder === lobby?.yourPlayerId);
    }) ?? null
  );
}

export function startWatching(): void {
  uiStore.getState().setWatchingShow(true);
  const state = casinoStore.getState();
  // From a table the show is watched from where I sit.
  if (state.table || state.pendingSit || isShowSeat(state.myLoungeSpotId)) return;
  const seat = freeSpot('show-seat');
  state.focusTable('zone:stage');
  if (seat) state.sitLounge(seat);
}

export function stopWatching(): void {
  uiStore.getState().setWatchingShow(false);
  const state = casinoStore.getState();
  if (isShowSeat(state.myLoungeSpotId)) state.leaveLounge();
}

export function standUpFromLounge(): void {
  uiStore.getState().setWatchingShow(false);
  casinoStore.getState().leaveLounge();
}

/** "Artist · Title", without saying the band's name twice when the billing already does. */
export function actBilling(act: { artist: string; title: string }, separator = ' · '): string {
  const artist = act.artist.trim();
  const title = act.title.trim();
  if (!title || artist.toLowerCase().includes(title.toLowerCase())) return artist;
  if (!artist || title.toLowerCase().includes(artist.toLowerCase())) return title;
  return `${artist}${separator}${title}`;
}
