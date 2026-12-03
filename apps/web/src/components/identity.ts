/**
 * Who I am between visits. The member card lives in `localStorage`, so closing the tab
 * keeps bankroll, XP, standing and wardrobe. "New guest" lays a tab-only card over it
 * (in `sessionStorage`) without touching the member's.
 */
import { SOLO_SAVE_KEY } from '../network/solo/save';
import { randomSeed } from '../network/socketClient';

export type CardStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface CardStores {
  local: CardStorage | null;
  session: CardStorage | null;
}

export interface Identity {
  playerId: string;
  sessionToken: string;
  displayName: string;
  avatarPreset: string;
  /** A second card for this tab only. */
  isGuest: boolean;
}

const KEY = {
  playerId: 'vn.playerId',
  sessionToken: 'vn.sessionToken',
  displayName: 'vn.displayName',
  avatarPreset: 'vn.avatarPreset',
} as const;
type Field = keyof typeof KEY;

const guestKey = (field: Field) => `${KEY[field].replace('vn.', 'vn.guest.')}`;

export function browserStores(): CardStores {
  const grab = (read: () => Storage): CardStorage | null => {
    try {
      return typeof window === 'undefined' ? null : read();
    } catch {
      return null;
    }
  };
  return { local: grab(() => window.localStorage), session: grab(() => window.sessionStorage) };
}

const get = (store: CardStorage | null, key: string): string | null => {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

const put = (store: CardStorage | null, key: string, value: string): void => {
  try {
    store?.setItem(key, value);
  } catch {
    // Private windows may refuse storage; the visit still works without it.
  }
};

const drop = (store: CardStorage | null, key: string): void => {
  try {
    store?.removeItem(key);
  } catch {
    // Nothing to forget.
  }
};

const newPlayerId = () => `vn-${randomSeed(10)}`;

export function loadIdentity(
  stores: CardStores = browserStores(),
  fallback: { displayName: string; avatarPreset: string }
): Identity {
  const { local, session } = stores;
  const guestId = get(session, guestKey('playerId'));
  if (guestId) {
    const sessionToken = get(session, guestKey('sessionToken')) ?? randomSeed(24);
    put(session, guestKey('sessionToken'), sessionToken);
    return {
      playerId: guestId,
      sessionToken,
      displayName: get(session, guestKey('displayName')) || fallback.displayName,
      avatarPreset: get(session, guestKey('avatarPreset')) || fallback.avatarPreset,
      isGuest: true,
    };
  }
  // Earlier builds kept the card per tab: adopt it rather than starting over.
  const saved = get(local, KEY.playerId);
  const legacy = saved ? null : get(session, KEY.playerId);
  const playerId = saved ?? legacy ?? newPlayerId();
  const sessionToken =
    (saved ? get(local, KEY.sessionToken) : legacy ? get(session, KEY.sessionToken) : null) ??
    randomSeed(24);
  put(local, KEY.playerId, playerId);
  put(local, KEY.sessionToken, sessionToken);
  return {
    playerId,
    sessionToken,
    displayName: get(local, KEY.displayName) || fallback.displayName,
    avatarPreset: get(local, KEY.avatarPreset) || fallback.avatarPreset,
    isGuest: false,
  };
}

/** Writes whatever changed on the profile back to the card it came from. */
export function saveProfile(
  profile: { playerId: string; sessionToken?: string; displayName: string; avatarPreset: string },
  stores: CardStores = browserStores()
): void {
  const guest = get(stores.session, guestKey('playerId')) === profile.playerId;
  const target = guest ? stores.session : stores.local;
  const key = (field: Field) => (guest ? guestKey(field) : KEY[field]);
  // A profile for some other id must never overwrite the member's secret.
  if (profile.sessionToken && get(target, key('playerId')) === profile.playerId) {
    put(target, key('sessionToken'), profile.sessionToken);
  }
  if (profile.displayName) put(target, key('displayName'), profile.displayName);
  if (profile.avatarPreset) put(target, key('avatarPreset'), profile.avatarPreset);
}

export function startGuest(
  fallback: { displayName: string; avatarPreset: string },
  stores: CardStores = browserStores()
): Identity {
  const playerId = newPlayerId();
  put(stores.session, guestKey('playerId'), playerId);
  put(stores.session, guestKey('sessionToken'), randomSeed(24));
  put(stores.session, guestKey('displayName'), fallback.displayName);
  put(stores.session, guestKey('avatarPreset'), fallback.avatarPreset);
  return loadIdentity(stores, fallback);
}

export function endGuest(
  fallback: { displayName: string; avatarPreset: string },
  stores: CardStores = browserStores()
): Identity {
  for (const field of Object.keys(KEY) as Field[]) drop(stores.session, guestKey(field));
  return loadIdentity(stores, fallback);
}

/** Account deletion: throws away the card in use (and the Solo House ledger when asked). */
export function forgetCard(
  playerId: string,
  { soloSave = false }: { soloSave?: boolean } = {},
  stores: CardStores = browserStores()
): void {
  if (isGuestCard(playerId, stores)) {
    for (const field of Object.keys(KEY) as Field[]) drop(stores.session, guestKey(field));
  } else {
    for (const field of Object.keys(KEY) as Field[]) {
      drop(stores.local, KEY[field]);
      drop(stores.session, KEY[field]);
    }
  }
  if (soloSave) drop(stores.local, SOLO_SAVE_KEY);
}

export function isGuestCard(playerId: string, stores: CardStores = browserStores()): boolean {
  return playerId !== '' && get(stores.session, guestKey('playerId')) === playerId;
}

const TITLES = ['Velvet', 'Midnight', 'Crimson', 'Onyx', 'Silk', 'Smoke', 'Gilded', 'Neon', 'Lucky', 'Quiet'];
const NAMES = ['Vesper', 'Marlowe', 'Sable', 'Duchess', 'Fox', 'Raven', 'Sinclair', 'Delacroix', 'Monroe', 'Ace', 'Vale', 'Sterling'];

/** A name for the file, within the house's 20-character limit. */
export function randomAlias(rng: () => number = Math.random): string {
  const pick = (list: readonly string[]) => list[Math.floor(rng() * list.length) % list.length]!;
  return `${pick(TITLES)} ${pick(NAMES)}`.slice(0, 20);
}
