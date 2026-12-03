import type {
  AccountLinkedEvent,
  AccountLinkPayload,
  AccountRecoveredEvent,
  AccountRecoverPayload,
  AccountServerToClientEvents,
  ActionAckEvent,
  ActionRejectedEvent,
  ClientToServerEvents,
  ServerToClientEvents,
  StorePurchasedEvent,
  StorePurchasePayload,
} from '@velvet-noir/shared-events';
import { io, type Socket } from 'socket.io-client';

export type CasinoSocket = Socket<
  ServerToClientEvents & AccountServerToClientEvents,
  ClientToServerEvents
>;
export type CasinoSocketFactory = () => CasinoSocket;

export const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? 'http://localhost:4000';

/**
 * False for a deployment that was built without a multiplayer server: there is nothing to
 * knock on, so only the Solo House is offered. Local builds keep the localhost default.
 */
export function multiplayerConfigured(
  url: string | undefined = process.env.NEXT_PUBLIC_SERVER_URL,
  hostname: string = typeof window === 'undefined' ? 'localhost' : window.location.hostname
): boolean {
  return Boolean(url) || ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

export type AckResponse = ActionAckEvent | ActionRejectedEvent;

export function isRejection(res: AckResponse): res is ActionRejectedEvent {
  return 'code' in res;
}

/** Creates an unconnected socket; the store attaches listeners before connecting. */
export function createCasinoSocket(url: string = SERVER_URL): CasinoSocket {
  return io(url, {
    autoConnect: false,
    transports: ['websocket', 'polling'],
    reconnectionDelay: 600,
    reconnectionDelayMax: 4000,
  });
}

export type MovePayload = Parameters<ClientToServerEvents['player_move']>[0];
export type Ack = (res: AckResponse) => void;

/** Typed emitters for the 3D floor, elevator and bar. */
export function emitPlayerMove(socket: CasinoSocket | null, payload: MovePayload): void {
  socket?.emit('player_move', payload);
}

export function emitEnterRoomTier(
  socket: CasinoSocket | null,
  payload: Parameters<ClientToServerEvents['enter_room_tier']>[0],
  ack: Ack
): void {
  socket?.emit('enter_room_tier', payload, ack);
}

export function emitOrderBarDrink(
  socket: CasinoSocket | null,
  payload: Parameters<ClientToServerEvents['order_bar_drink']>[0],
  ack: Ack
): void {
  socket?.emit('order_bar_drink', payload, ack);
}

type ClientEvent = keyof ClientToServerEvents;

/** One typed emitter per event; the ack is only sent when there is one. */
const emitter =
  <E extends ClientEvent>(event: E) =>
  (
    socket: CasinoSocket | null,
    payload: Parameters<ClientToServerEvents[E]>[0],
    ack?: Ack
  ): void => {
    if (!socket) return;
    const emit = socket.emit as unknown as (e: string, ...args: unknown[]) => void;
    emit.call(socket, event, payload, ...(ack ? [ack] : []));
  };

export const emitTableRebuy = emitter('table_rebuy');
export const emitRouletteClearBets = emitter('roulette_clear_bets');
export const emitRouletteUndoBet = emitter('roulette_undo_bet');
export const emitRouletteRebet = emitter('roulette_rebet');
export const emitOrderBarRound = emitter('order_bar_round');
export const emitSipDrink = emitter('sip_drink');
export const emitSitLounge = emitter('sit_lounge');
export const emitLeaveLounge = emitter('leave_lounge');
export const emitStageTip = emitter('stage_tip');
export const emitStageApplaud = emitter('stage_applaud');
export const emitBaccaratPlay = emitter('baccarat_play');
export const emitHiLoPlay = emitter('hilo_play');
export const emitDicePlay = emitter('dice_play');
export const emitDailyWheelSpin = emitter('daily_wheel_spin');
export const emitShopBuyCosmetic = emitter('shop_buy_cosmetic');
export const emitVipUpgrade = emitter('vip_upgrade');
export const emitClaimMission = emitter('claim_mission');

/** True when the house answers its health check in time. */
export async function checkServerHealth(
  url: string = SERVER_URL,
  timeoutMs = 2500
): Promise<boolean> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/health`, {
      cache: 'no-store',
      signal: abort.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export interface WakeOptions {
  attempts?: number;
  /** Per attempt; a sleeping host can take a while to answer the first one. */
  timeoutMs?: number;
  delayMs?: number;
  onAttempt?: (attempt: number, attempts: number) => void;
  /** Stops knocking, e.g. once the player has gone into the solo house. */
  signal?: AbortSignal;
}

/** A house on this machine either answers at once or is not running at all. */
const isLoopback = (url: string): boolean => {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  } catch {
    return false;
  }
};

/**
 * Knocks until a sleeping server wakes. False means the house is unreachable and the
 * caller should offer the solo house.
 */
export async function wakeServer(
  url: string = SERVER_URL,
  { attempts = 4, timeoutMs = 5000, delayMs = 1500, onAttempt, signal }: WakeOptions = {}
): Promise<boolean> {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (signal?.aborted) return false;
    onAttempt?.(attempt, attempts);
    const started = Date.now();
    if (await checkServerHealth(url, timeoutMs)) return true;
    // A refused local connection is not a sleeping host: knocking again only fills the console.
    if (isLoopback(url) && Date.now() - started < 1000) return false;
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return false;
}

/** Round-trip time against the server health check, or null when unreachable. */
export async function measureLatency(url: string = SERVER_URL): Promise<number | null> {
  const started = performance.now();
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/health`, { cache: 'no-store' });
    if (!res.ok) return null;
    return Math.round(performance.now() - started);
  } catch {
    return null;
  }
}

export type ReloadResult =
  | { ok: true; bankroll: number; granted: number }
  | { ok: false; message: string };

export interface ReloadOptions {
  /** The per-player secret from `lobby_state`, proving the wallet is mine. */
  sessionToken?: string;
  /** Header by default; query only for a house that cannot read custom headers. */
  tokenIn?: 'header' | 'query';
}

export const SESSION_TOKEN_HEADER = 'x-session-token';

export async function requestHouseReload(
  playerId: string,
  url: string = SERVER_URL,
  { sessionToken, tokenIn = 'header' }: ReloadOptions = {}
): Promise<ReloadResult> {
  const query =
    sessionToken && tokenIn === 'query' ? `?sessionToken=${encodeURIComponent(sessionToken)}` : '';
  try {
    const res = await fetch(
      `${url.replace(/\/$/, '')}/api/economy/${encodeURIComponent(playerId)}/reload${query}`,
      {
        method: 'POST',
        ...(sessionToken && tokenIn === 'header'
          ? { headers: { [SESSION_TOKEN_HEADER]: sessionToken } }
          : {}),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      bankroll?: number;
      granted?: number;
      message?: string;
    };
    if (!res.ok || typeof data.bankroll !== 'number') {
      return { ok: false, message: data.message ?? 'Not eligible for House Reload right now' };
    }
    return { ok: true, bankroll: data.bankroll, granted: data.granted ?? 0 };
  } catch {
    return { ok: false, message: 'House cashier is unreachable' };
  }
}

/** Random hex used as the player's provably-fair client seed. */
export function randomSeed(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface LeaderboardRow {
  rank: number;
  displayName: string;
  avatarPreset: string;
  xpLevel: number;
  bankroll: number;
}

export type LeaderboardSort = 'xp' | 'bankroll';

/** The public board; null when the house cannot be reached or answers nonsense. */
export async function fetchLeaderboard(
  sortBy: LeaderboardSort,
  url: string = SERVER_URL,
  limit = 20
): Promise<LeaderboardRow[] | null> {
  try {
    const res = await fetch(
      `${url.replace(/\/$/, '')}/api/leaderboard?sortBy=${sortBy}&limit=${limit}`,
      { cache: 'no-store' }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { entries?: LeaderboardRow[] };
    return Array.isArray(data.entries) ? data.entries : null;
  } catch {
    return null;
  }
}

// ---------------- accounts & premium store ----------------

export type HouseResponse<T> = { ok: true; data: T } | { ok: false; error: string };

async function postHouse<T>(
  path: string,
  body: object,
  url: string,
  sessionToken?: string
): Promise<HouseResponse<T>> {
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(sessionToken ? { [SESSION_TOKEN_HEADER]: sessionToken } : {}),
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as
      | (T & { message?: string; error?: string })
      | null;
    if (!res.ok || !data) {
      return { ok: false, error: data?.message ?? data?.error ?? 'The house refused that request' };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'The house is unreachable' };
  }
}

export const requestAccountLink = (
  playerId: string,
  payload: AccountLinkPayload,
  sessionToken?: string,
  url: string = SERVER_URL
) => postHouse<AccountLinkedEvent>('/api/account/link', { playerId, ...payload }, url, sessionToken);

/** Erases the account on the server: profile, wallet, Velvet Cash and every pack unlock. */
export const requestAccountDelete = (playerId: string, sessionToken?: string, url: string = SERVER_URL) =>
  postHouse<{ ok: true }>('/api/account/delete', { playerId, confirm: 'DELETE' }, url, sessionToken);

/** No token: this is how a new device earns one. */
export const requestAccountRecover = (payload: AccountRecoverPayload, url: string = SERVER_URL) =>
  postHouse<AccountRecoveredEvent>('/api/account/recover', payload, url);

/**
 * Cashier: unlocks a Collector Pack with earned Velvet Cash (no real money anywhere). The
 * `requestId` makes retries safe: the house charges and grants each id exactly once.
 */
export const requestStoreCheckout = (
  playerId: string,
  payload: StorePurchasePayload,
  sessionToken?: string,
  url: string = SERVER_URL
) =>
  postHouse<StorePurchasedEvent & { duplicate?: boolean }>(
    '/api/store/checkout',
    { playerId, ...payload, mode: 'cash' },
    url,
    sessionToken
  );
