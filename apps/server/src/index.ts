import http from 'node:http';
import { pathToFileURL } from 'node:url';
import {
  buildProgressionSummary,
  createEconomyRepository,
  InMemoryEconomyRepository,
  ROOM_TIER_CATALOG,
  type EconomyRepository,
} from '@velvet-noir/db';
import cors from 'cors';
import express, { type Express } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import type { Rng } from './ai/npcEngine';
import { LobbyManager, type LobbyManagerOptions } from './state/lobbyManager';
import { ProgressionService } from './state/progressionService';
import { RealScheduler, type Scheduler } from './state/runtime';
import { createStateStore, InMemoryStateStore, type StateStore } from './state/stateStore';
import { TableManager, type TableTimings } from './state/tableManager';
import {
  SocketGateway,
  SocketIOBroadcaster,
  type VelvetNoirIO,
} from './socket/socketGateway';

export interface VelvetNoirServerOptions {
  corsOrigin?: string | string[];
  store?: StateStore;
  economy?: EconomyRepository;
  scheduler?: Scheduler;
  graceMs?: number;
  timings?: Partial<TableTimings>;
  lobby?: Partial<LobbyManagerOptions>;
  emoteCooldownMs?: number;
  /** Per-player chat / toast rate limits (ms between messages). */
  chatCooldownMs?: number;
  toastCooldownMs?: number;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
  /**
   * House Regular NPCs. Disabled by default for programmatic servers (deterministic
   * tests); the CLI entry point (`pnpm dev:server`) enables them unless VELVET_NOIR_BOTS=off.
   */
  bots?: { enabled?: boolean; perTable?: number; rng?: Rng };
}

export interface ServerBundle {
  app: Express;
  httpServer: http.Server;
  io: VelvetNoirIO;
  store: StateStore;
  economy: EconomyRepository;
  tableManager: TableManager;
  lobbyManager: LobbyManager;
  progression: ProgressionService;
  gateway: SocketGateway;
  /** Resolves once the default public shard (PUBLIC-1) and its floor tables exist. */
  ready: Promise<void>;
  close(): Promise<void>;
}

export function createVelvetNoirServer(
  optionsOrCors: string | string[] | VelvetNoirServerOptions = '*'
): ServerBundle {
  const options: VelvetNoirServerOptions =
    typeof optionsOrCors === 'string' || Array.isArray(optionsOrCors)
      ? { corsOrigin: optionsOrCors }
      : optionsOrCors;
  const corsOrigin = options.corsOrigin ?? '*';
  const store = options.store ?? new InMemoryStateStore();
  const economy = options.economy ?? new InMemoryEconomyRepository();
  const scheduler = options.scheduler ?? new RealScheduler();
  const logger = options.logger ?? console;

  const app = express();
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: '16kb' }));

  const httpServer = http.createServer(app);
  const io: VelvetNoirIO = new SocketIOServer(httpServer, {
    cors: { origin: corsOrigin, methods: ['GET', 'POST'] },
    maxHttpBufferSize: 64 * 1024,
  });

  const broadcaster = new SocketIOBroadcaster(io);
  const progression = new ProgressionService({
    economy,
    store,
    broadcaster,
    scheduler,
    logger,
    defaultStartingChips: options.lobby?.defaultStartingChips ?? 10_000,
  });
  // Hooks are late-bound: the gateway is constructed after the managers it serves.
  let gatewayRef: SocketGateway | null = null;
  const tableManager = new TableManager({
    store,
    broadcaster,
    scheduler,
    logger,
    progression,
    ...(options.bots?.rng ? { botRng: options.bots.rng } : {}),
    options: {
      ...(options.graceMs !== undefined ? { graceMs: options.graceMs } : {}),
      ...(options.timings ? { timings: options.timings } : {}),
      enableBots: options.bots?.enabled ?? false,
      ...(options.bots?.perTable !== undefined ? { botsPerTable: options.bots.perTable } : {}),
    },
    onSeatingChanged: (roomCode) => gatewayRef?.onSeatingChanged(roomCode),
    onGraceExpired: (playerId) => gatewayRef?.onGraceExpired(playerId),
  });
  const lobbyManager = new LobbyManager({
    store,
    tableManager,
    scheduler,
    broadcaster,
    tokenFor: (playerId) => gatewayRef?.tokenFor(playerId),
    progression,
    ...(options.lobby ? { options: options.lobby } : {}),
  });
  const gateway = new SocketGateway({
    io,
    lobbyManager,
    tableManager,
    broadcaster,
    logger,
    ...(options.emoteCooldownMs !== undefined ? { emoteCooldownMs: options.emoteCooldownMs } : {}),
    ...(options.chatCooldownMs !== undefined ? { chatCooldownMs: options.chatCooldownMs } : {}),
    ...(options.toastCooldownMs !== undefined ? { toastCooldownMs: options.toastCooldownMs } : {}),
  });
  gatewayRef = gateway;
  gateway.attach();

  const startedAtMs = Date.now();
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'velvet-noir-server',
      store: store.kind,
      economyStore: economy.kind,
      uptimeMs: Date.now() - startedAtMs,
      connectedSockets: io.engine?.clientsCount ?? 0,
      timestampMs: Date.now(),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: ROOM_TIER_CATALOG });
  });

  app.get('/api/economy/:playerId', async (req, res) => {
    const playerId = req.params.playerId?.trim();
    if (!playerId || playerId.length > 64) {
      res.status(400).json({ error: 'INVALID_INPUT', message: 'Invalid playerId' });
      return;
    }
    const user = await economy.getUser(playerId);
    if (!user) {
      res.status(404).json({ error: 'NOT_FOUND', message: `No economy profile for ${playerId}` });
      return;
    }
    res.json({
      playerId: user.id,
      displayName: user.displayName,
      avatarPreset: user.avatarPreset,
      bankroll: user.bankroll,
      ...buildProgressionSummary(user.xp),
      unlockedCosmetics: user.unlockedCosmetics,
      missions: progression.missions.views(user.missionProgress),
    });
  });

  /**
   * House Reload / daily stipend: closed-loop virtual play-money top-up for a busted
   * player (wallet + seated chips below the threshold). Never purchasable, never cashable.
   */
  app.post('/api/economy/:playerId/reload', async (req, res) => {
    const playerId = req.params.playerId?.trim();
    if (!playerId || playerId.length > 64) {
      res.status(400).json({ error: 'INVALID_INPUT', message: 'Invalid playerId' });
      return;
    }
    try {
      const r = await progression.houseReload(playerId, { seatedChips: tableManager.globalChipsSeated(playerId) });
      if (!r.ok) {
        res.status(r.code === 'NOT_FOUND' ? 404 : 409).json({
          error: r.code,
          message: r.message,
          bankroll: r.bankroll,
          seatedChips: r.seatedChips,
          threshold: r.threshold,
          target: r.target,
        });
        return;
      }
      const room = lobbyManager.roomOf(playerId);
      if (room) gateway.scheduleLobbyBroadcast(room);
      res.json({ playerId, granted: r.granted, bankroll: r.bankroll, threshold: r.threshold, target: r.target });
    } catch (err) {
      logger.error('[VelvetNoir] house reload failed', err);
      res.status(500).json({ error: 'INTERNAL', message: 'House Reload failed' });
    }
  });

  /** Public leaderboard: safe fields only (displayName, avatarPreset, xpLevel, bankroll). */
  app.get('/api/leaderboard', async (req, res) => {
    const sortBy = req.query.sortBy === 'bankroll' ? 'bankroll' : 'xp';
    const rawLimit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : undefined;
    try {
      const entries = await economy.listLeaderboard({
        sortBy,
        ...(rawLimit !== undefined && Number.isFinite(rawLimit) ? { limit: rawLimit } : {}),
      });
      res.json({ sortBy, entries });
    } catch (err) {
      logger.error('[VelvetNoir] leaderboard query failed', err);
      res.status(500).json({ error: 'INTERNAL', message: 'Leaderboard unavailable' });
    }
  });

  app.get('/api/lobbies', (req, res) => {
    const code = typeof req.query.roomCode === 'string' ? req.query.roomCode : undefined;
    if (code) {
      // Private lobbies are only discoverable by invite code (never enumerated).
      const lobby = lobbyManager.lookupPrivateLobby(code);
      const pub = lobbyManager.listPublicLobbies().find((l) => l.roomCode === code.trim().toUpperCase());
      if (!lobby && !pub) {
        res.status(404).json({ error: 'ROOM_NOT_FOUND', message: `No lobby with code ${code}` });
        return;
      }
      res.json({ lobby: lobby ?? pub });
      return;
    }
    res.json({
      lobbies: lobbyManager.listPublicLobbies(),
      privateLobbyCount: lobbyManager.privateLobbyCount(),
    });
  });

  const ready = lobbyManager.init();

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    lobbyManager.dispose();
    tableManager.dispose();
    if (scheduler instanceof RealScheduler) scheduler.clearAll();
    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
    await tableManager.idle();
    await gateway.lobbyBroadcastIdle();
    await progression.idle();
    await store.close();
    await economy.close();
  };

  return { app, httpServer, io, store, economy, tableManager, lobbyManager, progression, gateway, ready, close };
}

export interface StartOptions extends VelvetNoirServerOptions {
  port?: number;
  host?: string;
  redisUrl?: string;
  databaseUrl?: string;
}

/** Boots the server with Redis + PostgreSQL persistence (falling back to memory if unreachable). */
export async function startVelvetNoirServer(opts: StartOptions = {}): Promise<ServerBundle & { port: number }> {
  const logger = opts.logger ?? console;
  const store =
    opts.store ??
    (await createStateStore({ ...(opts.redisUrl ? { redisUrl: opts.redisUrl } : {}), logger })).store;
  const economy =
    opts.economy ??
    (await createEconomyRepository({ ...(opts.databaseUrl ? { databaseUrl: opts.databaseUrl } : {}), logger }));
  const bundle = createVelvetNoirServer({ ...opts, store, economy });
  await bundle.ready;
  const port = await new Promise<number>((resolve, reject) => {
    bundle.httpServer.once('error', reject);
    bundle.httpServer.listen(opts.port ?? 4000, opts.host ?? '0.0.0.0', () => {
      const addr = bundle.httpServer.address();
      resolve(typeof addr === 'object' && addr ? addr.port : (opts.port ?? 4000));
    });
  });
  return { ...bundle, port };
}

const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

function parseCorsOrigin(raw: string | undefined): string | string[] {
  if (!raw || raw.trim() === '*') return raw?.trim() || 'http://localhost:3000';
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
  return parts.length <= 1 ? (parts[0] ?? 'http://localhost:3000') : parts;
}

if (isMain) {
  const host = process.env.HOST ?? '0.0.0.0';
  startVelvetNoirServer({
    port: Number(process.env.PORT ?? 4000),
    host,
    corsOrigin: parseCorsOrigin(process.env.CORS_ORIGIN),
    bots: { enabled: process.env.VELVET_NOIR_BOTS !== 'off' },
    ...(process.env.REDIS_URL ? { redisUrl: process.env.REDIS_URL } : {}),
    ...(process.env.DATABASE_URL ? { databaseUrl: process.env.DATABASE_URL } : {}),
  })
    .then(({ port, store, economy, close }) => {
      console.log(
        `[VelvetNoir Server] Express + Socket.io listening on http://${host}:${port} (redis: ${store.kind}, db: ${economy.kind})`
      );
      const shutdown = () => {
        void close().then(() => process.exit(0));
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error('[VelvetNoir Server] failed to start', err);
      process.exit(1);
    });
}
