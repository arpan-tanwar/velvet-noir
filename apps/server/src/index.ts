import http from 'node:http';
import { pathToFileURL } from 'node:url';
import {
  buildProgressionSummary,
  createEconomyRepository,
  InMemoryEconomyRepository,
  ROOM_TIER_CATALOG,
  STORE_BUNDLES,
  type EconomyRepository,
} from '@velvet-noir/db';
import { VELVET_CASH_SYMBOL } from '@velvet-noir/shared-events';
import cors from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import type { Rng } from './ai/npcEngine';
import { AccountService } from './state/accountService';
import { HiLoService } from './state/hiLoService';
import { LobbyManager, type LobbyManagerOptions } from './state/lobbyManager';
import { MiniGameService } from './state/miniGames';
import { ProgressionService } from './state/progressionService';
import { RealScheduler, type Scheduler } from './state/runtime';
import { createStateStore, GLOBAL_WALLET_SCOPE, InMemoryStateStore, type StateStore } from './state/stateStore';
import { TableManager, type TableTimings } from './state/tableManager';
import {
  playerRoom,
  SocketGateway,
  SocketIOBroadcaster,
  type RateLimitedAction,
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
  /** Per-player cooldowns for economy actions (slot_spin, tip_dealer, stage_tip, …); 0 disables. */
  actionCooldownsMs?: Partial<Record<RateLimitedAction, number>>;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
  /**
   * House Regular NPCs. Disabled by default for programmatic servers (deterministic
   * tests); the CLI entry point (`pnpm dev:server`) enables them unless VELVET_NOIR_BOTS=off.
   */
  bots?: { enabled?: boolean; perTable?: number; rng?: Rng };
  /** Account recovery brute-force limit per IP and per handle (default 5 per 60s). */
  recoverLimit?: { maxAttempts: number; windowMs: number };
  /** Express `trust proxy` (set behind Render / a load balancer so rate limits see real IPs). */
  trustProxy?: boolean | number;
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
  miniGames: MiniGameService;
  gateway: SocketGateway;
  account: AccountService;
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
  app.disable('x-powered-by');
  if (options.trustProxy !== undefined) app.set('trust proxy', options.trustProxy);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    if (process.env.NODE_ENV === 'production' || req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });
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
    onFloorChanged: (roomCode) => gatewayRef?.scheduleLobbyBroadcast(roomCode),
    progression,
    ...(options.lobby ? { options: options.lobby } : {}),
  });
  const miniGames = new MiniGameService({
    store,
    broadcaster,
    scheduler,
    progression,
    runWallet: (scope, playerId, fn) => tableManager.runWallet(scope, playerId, fn),
  });
  const hiLo = new HiLoService({
    store,
    broadcaster,
    scheduler,
    progression,
    logger,
    runWallet: (scope, playerId, fn) => tableManager.runWallet(scope, playerId, fn),
  });
  tableManager.bindOpenRounds(hiLo);
  type LooseEmitter = { emit(event: string, payload: unknown): boolean };
  const account = new AccountService({
    economy,
    store,
    progression,
    scheduler,
    logger,
    ...(options.recoverLimit ? { recoverLimit: options.recoverLimit } : {}),
    onSessionRotated: (playerId, token) => gatewayRef?.rotateSessionToken(playerId, token),
    onStorePurchased: (playerId, event) => {
      (io.to(playerRoom(playerId)) as unknown as LooseEmitter).emit('store_purchased', event);
      const room = lobbyManager.roomOf(playerId);
      if (room) gatewayRef?.scheduleLobbyBroadcast(room);
    },
  });
  const gateway = new SocketGateway({
    io,
    lobbyManager,
    tableManager,
    broadcaster,
    miniGames,
    hiLo,
    logger,
    economy,
    account,
    store,
    ...(options.trustProxy !== undefined ? { trustProxy: options.trustProxy } : {}),
    ...(options.actionCooldownsMs ? { actionCooldownsMs: options.actionCooldownsMs } : {}),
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
      persistent: economy.isPersistentBackend(),
      uptimeMs: Date.now() - startedAtMs,
      connectedSockets: io.engine?.clientsCount ?? 0,
      timestampMs: Date.now(),
    });
  });

  /** Cashier config: Collector Packs are unlocked with earned Velvet Cash only. */
  app.get('/api/store/config', (_req, res) => {
    res.json({
      currency: 'velvet-cash',
      symbol: VELVET_CASH_SYMBOL,
      realMoney: false,
      bundles: STORE_BUNDLES.map((b) => ({ id: b.id, name: b.name, priceCash: b.priceCash })),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: ROOM_TIER_CATALOG });
  });

  /**
   * Economy endpoints are per-player: the caller must present the player's live session
   * token (issued on join_lobby, delivered privately in lobby_state) via the
   * `x-session-token` header, or `sessionToken` in the query string / JSON body.
   * 401 = no token (or no live session for that player), 403 = wrong token.
   */
  const authorizePlayer = async (req: Request, res: Response, playerId: string): Promise<boolean> => {
    const header = req.get('x-session-token');
    const fromQuery = typeof req.query.sessionToken === 'string' ? req.query.sessionToken : undefined;
    const body = req.body as { sessionToken?: unknown } | undefined;
    const fromBody = body && typeof body.sessionToken === 'string' ? body.sessionToken : undefined;
    const provided = (header ?? fromQuery ?? fromBody)?.trim();
    // Live session, or (after a restart) the token hash persisted with the account.
    const verdict = await gateway.verifySessionToken(playerId, provided || undefined);
    if (verdict === 'ok') return true;
    if (verdict === 'missing') {
      res.status(401).json({ error: 'UNAUTHENTICATED', message: 'A valid x-session-token for this player is required' });
    } else {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Session token does not match this player' });
    }
    return false;
  };

  app.get('/api/economy/:playerId', async (req, res) => {
    const playerId = req.params.playerId?.trim();
    if (!playerId || playerId.length > 64) {
      res.status(400).json({ error: 'INVALID_INPUT', message: 'Invalid playerId' });
      return;
    }
    if (!(await authorizePlayer(req, res, playerId))) return;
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
      missions: progression.missions.views(user.missionProgress, scheduler.now()),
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
    if (!(await authorizePlayer(req, res, playerId))) return;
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

  const bodyOf = (req: Request): Record<string, unknown> =>
    req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? (req.body as Record<string, unknown>) : {};
  const bodyPlayerId = (req: Request, res: Response): string | null => {
    const raw = bodyOf(req).playerId;
    const playerId = typeof raw === 'string' ? raw.trim() : '';
    if (!playerId || playerId.length > 64) {
      res.status(400).json({ error: 'INVALID_INPUT', message: 'playerId is required' });
      return null;
    }
    return playerId;
  };
  const sendFailure = (res: Response, r: { status: number; code: string; message: string; retryAfterMs?: number }) => {
    if (r.retryAfterMs !== undefined) res.setHeader('Retry-After', String(Math.ceil(r.retryAfterMs / 1000)));
    res.status(r.status).json({ ok: false, error: r.code, message: r.message });
  };

  /**
   * Secure the account with a handle + PIN. Requires the player's session token; returns a
   * one-time recovery code (shown once, stored only as a hash).
   */
  app.post('/api/account/link', async (req, res) => {
    const playerId = bodyPlayerId(req, res);
    if (!playerId || !(await authorizePlayer(req, res, playerId))) return;
    try {
      const body = bodyOf(req);
      const r = await account.link(playerId, body.handle, body.pin);
      if (!r.ok) return sendFailure(res, r);
      const room = lobbyManager.roomOf(playerId);
      if (room) gateway.scheduleLobbyBroadcast(room);
      res.json({ ok: true, handle: r.value.handle, recoveryCode: r.value.recoveryCode });
    } catch (err) {
      logger.error('[VelvetNoir] account link failed', err);
      res.status(500).json({ ok: false, error: 'INTERNAL', message: 'Account link failed' });
    }
  });

  /**
   * Erases the account behind the presented session token: profile, wallet, ledger and
   * Collector Pack unlocks (Velvet Cash is virtual, so nothing is kept for accounting).
   * Chat moderation reports are kept for safety.
   */
  app.post('/api/account/delete', async (req, res) => {
    const playerId = bodyPlayerId(req, res);
    if (!playerId || !(await authorizePlayer(req, res, playerId))) return;
    if (bodyOf(req).confirm !== 'DELETE') {
      res.status(400).json({ ok: false, error: 'INVALID_INPUT', message: 'Send confirm: "DELETE" to erase the account' });
      return;
    }
    // Chips still on a felt would be paid back into an account that no longer exists.
    if (
      tableManager.seatsOf(playerId).length > 0 ||
      tableManager.reservationOf(playerId) ||
      tableManager.globalChipsSeated(playerId) > 0
    ) {
      res.status(409).json({ ok: false, error: 'SEATED', message: 'Stand up and let your bets settle, then delete the account' });
      return;
    }
    try {
      const room = lobbyManager.roomOf(playerId);
      if (room) {
        await lobbyManager.leaveLobby(playerId, room);
        gateway.scheduleLobbyBroadcast(room);
      }
      await tableManager.idle();
      await progression.idle();
      await progression.deleteAccount(playerId);
      await miniGames.forget(playerId);
      await hiLo.forget(playerId);
      tableManager.forgetPlayer(playerId);
      await store.deletePlayerData(playerId, [GLOBAL_WALLET_SCOPE]);
      gateway.forgetAccount(playerId);
      res.json({ ok: true });
    } catch (err) {
      logger.error('[VelvetNoir] account deletion failed', err);
      res.status(500).json({ ok: false, error: 'INTERNAL', message: 'Account deletion failed' });
    }
  });

  /**
   * Recover an account on a new device by handle + PIN or a one-time recovery code.
   * Rate limited per IP and per handle; rotates the session token (old devices signed out).
   */
  app.post('/api/account/recover', async (req, res) => {
    try {
      const body = bodyOf(req);
      const r = await account.recover(`ip:${req.ip ?? 'unknown'}`, body.handleOrRecoveryCode, body.pin);
      if (!r.ok) return sendFailure(res, r);
      res.json({ ok: true, playerId: r.value.playerId, handle: r.value.handle, sessionToken: r.value.sessionToken });
    } catch (err) {
      logger.error('[VelvetNoir] account recovery failed', err);
      res.status(500).json({ ok: false, error: 'INTERNAL', message: 'Account recovery failed' });
    }
  });

  /**
   * Cashier: unlocks a Collector Pack with earned Velvet Cash (no real money anywhere).
   * Atomic balance check + debit, idempotent per `requestId` (retries never double-charge).
   */
  app.post('/api/store/checkout', async (req, res) => {
    const playerId = bodyPlayerId(req, res);
    if (!playerId || !(await authorizePlayer(req, res, playerId))) return;
    try {
      const body = bodyOf(req);
      const r = await account.checkout(playerId, { bundleId: body.bundleId, mode: body.mode, requestId: body.requestId });
      if (!r.ok) return sendFailure(res, r);
      res.json(r.value);
    } catch (err) {
      logger.error('[VelvetNoir] Collector Pack unlock failed', err);
      res.status(500).json({ ok: false, error: 'INTERNAL', message: 'Unlock failed' });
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
    // Cash every seated stack, live bet and open roulette stake back to its wallet
    // BEFORE tearing down: a deploy / restart must never eat players' chips.
    try {
      const { refunded } = await tableManager.shutdownAndRefund();
      if (refunded > 0) logger.info?.(`[VelvetNoir] shutdown: returned ${refunded} chips from tables to wallets`);
    } catch (err) {
      logger.error('[VelvetNoir] shutdown refund failed', err);
    }
    await progression.idle();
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

  return { app, httpServer, io, store, economy, tableManager, lobbyManager, progression, miniGames, gateway, account, ready, close };
}

export interface StartOptions extends VelvetNoirServerOptions {
  port?: number;
  host?: string;
  redisUrl?: string;
  databaseUrl?: string;
  /** Refuse to boot unless the economy is durable (PostgreSQL). Defaults to STRICT_PERSISTENCE === '1'. */
  strictPersistence?: boolean;
}

export class PersistenceRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PersistenceRequiredError';
  }
}

/**
 * Production guard. With STRICT_PERSISTENCE=1 a server whose economy fell back to memory
 * (DATABASE_URL unset or PostgreSQL unreachable) must not start: accounts, VIP passes and
 * session bindings would vanish on the next deploy. Without it, production still logs a
 * loud warning.
 */
export function assertPersistence(
  economy: Pick<EconomyRepository, 'isPersistentBackend' | 'kind'>,
  opts: { strict: boolean; production: boolean; databaseUrlSet: boolean; logger: Pick<Console, 'warn' | 'error'> }
): void {
  if (economy.isPersistentBackend()) return;
  if (opts.strict) {
    throw new PersistenceRequiredError(
      `STRICT_PERSISTENCE=1 but the economy store is '${economy.kind}' (${
        opts.databaseUrlSet ? 'PostgreSQL unreachable' : 'DATABASE_URL not set'
      }). Refusing to start without durable persistence.`
    );
  }
  if (opts.production) {
    const bar = '='.repeat(78);
    opts.logger.warn(
      `\n${bar}\n[VelvetNoir] WARNING: NODE_ENV=production without durable persistence (economy: ${economy.kind}).\n` +
        `${opts.databaseUrlSet ? 'DATABASE_URL is set but PostgreSQL is unreachable.' : 'DATABASE_URL is not set.'} ` +
        'Accounts, wallets, VIP passes and session bindings will be LOST on restart.\n' +
        `Set DATABASE_URL (and STRICT_PERSISTENCE=1 to fail fast).\n${bar}`
    );
  }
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
  try {
    assertPersistence(economy, {
      strict: opts.strictPersistence ?? process.env.STRICT_PERSISTENCE === '1',
      production: process.env.NODE_ENV === 'production',
      databaseUrlSet: !!(opts.databaseUrl ?? process.env.DATABASE_URL),
      logger,
    });
  } catch (err) {
    if (!opts.store) await store.close().catch(() => undefined);
    if (!opts.economy) await economy.close().catch(() => undefined);
    throw err;
  }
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

/**
 * `TRUST_PROXY` -> Express `trust proxy` hop count. "0" / "false" mean zero hops (never
 * trust X-Forwarded-For), a non-negative integer is that many hops, "true" is one hop
 * (trusting every hop would let clients spoof their IP). Unset: one hop in production,
 * none otherwise. Anything else is a configuration error.
 */
export function parseTrustProxy(raw: string | undefined, production: boolean): number | undefined {
  const v = raw?.trim().toLowerCase();
  if (v === undefined || v === '') return production ? 1 : undefined;
  if (v === 'false') return 0;
  if (v === 'true') return 1;
  if (/^\d+$/.test(v)) return Number(v);
  throw new Error(`TRUST_PROXY must be a non-negative integer, "true" or "false" (got ${raw})`);
}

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
    // Proxy hops to trust for client IPs (rate limits). TRUST_PROXY=0 means zero hops, even in
    // production; unset defaults to one hop (Render / a single load balancer) in production.
    ...(() => {
      const hops = parseTrustProxy(process.env.TRUST_PROXY, process.env.NODE_ENV === 'production');
      return hops === undefined ? {} : { trustProxy: hops };
    })(),
    ...(process.env.REDIS_URL ? { redisUrl: process.env.REDIS_URL } : {}),
    ...(process.env.DATABASE_URL ? { databaseUrl: process.env.DATABASE_URL } : {}),
  })
    .then(({ port, store, economy, close }) => {
      console.log(
        `[VelvetNoir Server] Express + Socket.io listening on http://${host}:${port} (redis: ${store.kind}, db: ${economy.kind})`
      );
      const shutdown = () => {
        setTimeout(() => {
          console.error('[VelvetNoir Server] forced exit after 8s shutdown timeout');
          process.exit(1);
        }, 8_000).unref();
        void close().then(
          () => process.exit(0),
          (err) => {
            console.error('[VelvetNoir Server] shutdown error', err);
            process.exit(1);
          }
        );
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    })
    .catch((err) => {
      if (err instanceof PersistenceRequiredError) {
        console.error(`[VelvetNoir Server] ${err.message}`);
      } else {
        console.error('[VelvetNoir Server] failed to start', err);
      }
      process.exit(1);
    });
}
