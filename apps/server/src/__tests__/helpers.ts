import { InMemoryEconomyRepository } from '@velvet-noir/db';
import { CardRank, CardSuit, type ProtoCard } from '@velvet-noir/shared-protocol';
import { seededRng } from '../ai/npcEngine';
import { ProgressionService } from '../state/progressionService';
import type { GameKind, LobbyType, RoomTierId } from '@velvet-noir/shared-events';
import { LobbyManager, type LobbyManagerOptions } from '../state/lobbyManager';
import { ManualScheduler, RecordingBroadcaster } from '../state/runtime';
import { GLOBAL_WALLET_SCOPE, InMemoryStateStore } from '../state/stateStore';
import { TableManager, tableIdFor, type TableTimings } from '../state/tableManager';
import type { BaseTableController } from '../state/tables/baseTable';

export const silentLogger = { info: () => {}, warn: () => {}, error: () => {} };

export const TEST_TIMINGS: TableTimings = {
  turnTimeoutMs: 20_000,
  autoStartDelayMs: null,
  settlementDelayMs: 1_000,
  bettingWindowMs: null,
  autopilotActDelayMs: 0,
};

export interface HarnessOptions {
  graceMs?: number;
  timings?: Partial<TableTimings>;
  lobby?: Partial<LobbyManagerOptions>;
  /** Wire a ProgressionService (XP, missions, tiers, bar) backed by InMemoryEconomyRepository. */
  progression?: boolean;
  /** Seat House Regular NPCs (seeded RNG for determinism). */
  bots?: { enabled: boolean; perTable?: number; seed?: number };
  /** House Regular banter tuning (defaults: live chance, seeded stream when bots are seeded). */
  banter?: { chance?: number; cooldownMs?: number };
  /** Extra TableManager options (e.g. seatOfferTtlMs). */
  tableOptions?: { seatOfferTtlMs?: number };
}

export async function createHarness(opts: HarnessOptions = {}) {
  const scheduler = new ManualScheduler();
  const store = new InMemoryStateStore();
  const broadcaster = new RecordingBroadcaster();
  const graceExpired: string[] = [];
  const economy = new InMemoryEconomyRepository();
  const progression = opts.progression
    ? new ProgressionService({ economy, store, broadcaster, scheduler, logger: silentLogger, defaultStartingChips: 10_000 })
    : undefined;
  let lobbyManager: LobbyManager | null = null;
  const tableManager = new TableManager({
    store,
    broadcaster,
    scheduler,
    logger: silentLogger,
    ...(progression ? { progression } : {}),
    ...(opts.bots?.enabled ? { botRng: seededRng(opts.bots.seed ?? 7) } : {}),
    ...(opts.banter ? { botBanter: opts.banter } : {}),
    options: {
      ...(opts.tableOptions ?? {}),
      graceMs: opts.graceMs ?? 10_000,
      timings: { ...TEST_TIMINGS, ...(opts.timings ?? {}) },
      enableBots: opts.bots?.enabled ?? false,
      ...(opts.bots?.perTable !== undefined ? { botsPerTable: opts.bots.perTable } : {}),
    },
    onGraceExpired: (id) => {
      graceExpired.push(id);
      void lobbyManager?.onGraceExpired(id);
    },
  });
  lobbyManager = new LobbyManager({
    store,
    tableManager,
    scheduler,
    broadcaster,
    options: { defaultStartingChips: 10_000, ...(opts.lobby ?? {}) },
  });
  await lobbyManager.init();
  const lm = lobbyManager;

  const join = async (playerId: string, lobbyType: LobbyType = 'public', extra: { roomCode?: string; password?: string; roomTier?: RoomTierId } = {}) => {
    const r = await lm.joinLobby({
      playerId,
      displayName: `Name-${playerId}`,
      avatarPreset: 'fedora',
      lobbyType,
      ...extra,
    });
    if (!r.ok) throw new Error(`join failed: ${r.code} ${r.message}`);
    return r.value;
  };

  const sit = async (playerId: string, game: GameKind, seatIndex: number, buyInChips: number, roomCode = 'PUBLIC-1') => {
    const r = await tableManager.sit(
      playerId,
      { displayName: `Name-${playerId}`, avatarPreset: 'fedora' },
      { tableId: tableIdFor(roomCode, game), seatIndex, buyInChips, clientSeed: `seed-${playerId}` },
      roomCode
    );
    if (!r.ok) throw new Error(`sit failed: ${r.code} ${r.message}`);
    return r;
  };

  const table = <T extends BaseTableController = BaseTableController>(game: GameKind, roomCode = 'PUBLIC-1'): T => {
    const t = tableManager.getTable(tableIdFor(roomCode, game));
    if (!t) throw new Error(`no table ${game} in ${roomCode}`);
    return t as T;
  };

  const wallet = async (playerId: string, scope = GLOBAL_WALLET_SCOPE) => (await store.getBalance(scope, playerId)) ?? 0;

  /** Sum of the given players' wallets + everything on the table — must stay constant. */
  const totalChips = async (players: string[], t: BaseTableController, scope = GLOBAL_WALLET_SCOPE) => {
    await tableManager.idle();
    let sum = t.chipsOnTable();
    for (const p of players) sum += await wallet(p, scope);
    return sum;
  };

  /** Settles every async wallet / progression write. */
  const settle = async () => {
    await tableManager.idle();
    await progression?.idle();
    await tableManager.idle();
  };

  return {
    scheduler,
    store,
    broadcaster,
    economy,
    progression,
    settle,
    tableManager,
    lobbyManager: lm,
    graceExpired,
    join,
    sit,
    table,
    wallet,
    totalChips,
  };
}

export type Harness = Awaited<ReturnType<typeof createHarness>>;

export const card = (rank: CardRank, suit: CardSuit, faceUp = false): ProtoCard => ({ rank, suit, faceUp });
export { CardRank, CardSuit };
