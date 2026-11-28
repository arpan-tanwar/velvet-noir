import type {
  ActionAckEvent,
  ActionRejectedEvent,
  ClientToServerEvents,
  ServerToClientEvents,
} from '@velvet-noir/shared-events';
import { io, type Socket } from 'socket.io-client';

export type CasinoSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
export type CasinoSocketFactory = () => CasinoSocket;

export const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? 'http://localhost:4000';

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

export async function requestHouseReload(
  playerId: string,
  url: string = SERVER_URL
): Promise<{ ok: true; bankroll: number; granted: number } | { ok: false; message: string }> {
  try {
    const res = await fetch(
      `${url.replace(/\/$/, '')}/api/economy/${encodeURIComponent(playerId)}/reload`,
      { method: 'POST' }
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
