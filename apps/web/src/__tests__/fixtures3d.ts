import type { GameKind, LobbyStateEvent, TableSummary } from '@velvet-noir/shared-events';
import type { CasinoSocket } from '../network/socketClient';

type Handler = (...args: unknown[]) => void;

export function fakeSocket() {
  const handlers = new Map<string, Handler>();
  const sent: Array<{ event: string; payload: Record<string, unknown>; ack?: Handler }> = [];
  const socket = {
    connected: false,
    on: (event: string, handler: Handler) => handlers.set(event, handler),
    emit: (event: string, payload: Record<string, unknown>, ack?: Handler) =>
      sent.push({ event, payload, ack }),
    connect: () => {
      socket.connected = true;
      handlers.get('connect')?.();
    },
    disconnect: () => (socket.connected = false),
    removeAllListeners: () => handlers.clear(),
  };
  return {
    socket: socket as unknown as CasinoSocket,
    sent,
    receive: (event: string, payload: unknown) => handlers.get(event)?.(payload),
    last: (event: string) => [...sent].reverse().find((s) => s.event === event)!,
  };
}

export const summary = (tableId: string, gameType: GameKind, maxSeats = 5): TableSummary => ({
  tableId,
  label: tableId,
  gameType,
  phase: 'IDLE',
  pot: 0,
  occupiedSeats: 0,
  maxSeats: gameType === 'slots' ? 0 : maxSeats,
  minBet: 20,
  maxBet: 500,
  gridX: 5,
  gridY: 5,
});

export const TABLES = [
  summary('tp', 'teen-patti'),
  summary('pk', 'poker', 6),
  summary('bj', 'blackjack'),
  summary('sl', 'slots'),
];

export const lobbyState = (patch: Partial<LobbyStateEvent> = {}): LobbyStateEvent => ({
  roomCode: 'PUBLIC-1',
  lobbyName: 'Floor',
  lobbyType: 'public',
  isHost: false,
  hostPlayerId: null,
  players: [
    {
      playerId: 'me',
      displayName: 'Me',
      avatarPreset: 'inspector',
      gridX: 12,
      gridY: 15,
      facing: 'N',
      seatedTableId: null,
      seatIndex: null,
    },
  ],
  tables: TABLES,
  yourPlayerId: 'me',
  yourChips: 10_000,
  freeSpinsRemaining: 3,
  ...patch,
});
