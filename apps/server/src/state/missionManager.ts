import type { MissionProgressMap, StoredMissionProgress } from '@velvet-noir/db';
import type { MissionMetric, MissionProgressView } from '@velvet-noir/shared-events';

/**
 * Singular (one-time) Velvet Noir missions. Every mission tracks one metric; when the
 * target is reached the mission completes and its reward (chips + XP + cosmetic) is
 * claimed exactly once by the ProgressionService.
 */

export interface MissionDefinition {
  id: string;
  title: string;
  description: string;
  metric: MissionMetric;
  target: number;
  rewardChips: number;
  rewardXp: number;
  rewardUnlock?: string;
  /**
   * Rotating daily mission: progress resets every UTC day and the reward is paid only
   * when the player explicitly claims it (`claim_mission`). One-time catalog missions
   * keep paying out automatically the moment they complete.
   */
  daily?: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Prefix of the per-day progress keys of rotating daily missions: `daily:<YYYY-MM-DD>:<poolId>`. */
export const DAILY_MISSION_PREFIX = 'daily:';
/** How many daily missions are live each UTC day. */
export const DAILY_MISSIONS_PER_DAY = 3;

/** Pool the daily rotation draws from (only metrics that exist on the wire). */
export const DAILY_MISSION_POOL: readonly MissionDefinition[] = [
  {
    id: 'hands-3',
    title: 'Nightly Grind',
    description: 'Win 3 hands at any table today.',
    metric: 'HANDS_WON_TOTAL',
    target: 3,
    rewardChips: 750,
    rewardXp: 150,
    daily: true,
  },
  {
    id: 'reels-10',
    title: 'Reel Regular',
    description: 'Spin the Vintage Noir Slots 10 times today.',
    metric: 'SLOT_SPINS_TOTAL',
    target: 10,
    rewardChips: 500,
    rewardXp: 120,
    daily: true,
  },
  {
    id: 'nightcap',
    title: 'Nightcap',
    description: 'Order a drink at the Velvet Bar today.',
    metric: 'BAR_DRINKS_ORDERED',
    target: 1,
    rewardChips: 300,
    rewardXp: 80,
    daily: true,
  },
  {
    id: 'chips-2500',
    title: 'Paper Profit',
    description: 'Win 2,500 chips on public floors today.',
    metric: 'CHIPS_WON_TOTAL',
    target: 2_500,
    rewardChips: 1_000,
    rewardXp: 200,
    daily: true,
  },
  {
    id: 'hands-8',
    title: 'Closing Time',
    description: 'Win 8 hands at any table today.',
    metric: 'HANDS_WON_TOTAL',
    target: 8,
    rewardChips: 1_500,
    rewardXp: 300,
    daily: true,
  },
  {
    id: 'rounds-2',
    title: 'House Round',
    description: 'Order 2 drinks (or rounds) at the Velvet Bar today.',
    metric: 'BAR_DRINKS_ORDERED',
    target: 2,
    rewardChips: 600,
    rewardXp: 120,
    daily: true,
  },
];

export function utcDayKeyOf(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function isDailyMissionId(id: string): boolean {
  return id.startsWith(DAILY_MISSION_PREFIX);
}

export const MISSION_CATALOG: readonly MissionDefinition[] = [
  {
    id: 'first-blood',
    title: 'First Blood at the Felt',
    description: 'Win your first hand at any table.',
    metric: 'HANDS_WON_TOTAL',
    target: 1,
    rewardChips: 2_500,
    rewardXp: 250,
    rewardUnlock: 'crimson-cuffs',
  },
  {
    id: 'high-roller-appetite',
    title: 'High-Roller Appetite',
    description: 'Win 15,000 chips in total across the floor.',
    metric: 'CHIPS_WON_TOTAL',
    target: 15_000,
    rewardChips: 5_000,
    rewardXp: 1_200,
    rewardUnlock: 'gold-chronograph',
  },
  {
    id: 'velvet-regular',
    title: 'Velvet Regular',
    description: 'Order 2 signature drinks at the Velvet Bar.',
    metric: 'BAR_DRINKS_ORDERED',
    target: 2,
    rewardChips: 1_500,
    rewardXp: 300,
    rewardUnlock: 'champagne-flute',
  },
  {
    id: 'midnight-reels',
    title: 'Spin the Midnight Reels',
    description: 'Spin the Vintage Noir Slots 5 times.',
    metric: 'SLOT_SPINS_TOTAL',
    target: 5,
    rewardChips: 2_000,
    rewardXp: 400,
    rewardUnlock: 'emerald-signet',
  },
  {
    id: 'onyx-ascendant',
    title: 'Onyx Ascendant',
    description: 'Reach XP Level 5 to unlock The Onyx Lounge.',
    metric: 'REACH_LEVEL',
    target: 5,
    rewardChips: 10_000,
    rewardXp: 1_500,
    rewardUnlock: 'onyx-tuxedo',
  },
  {
    id: 'apex-syndicate',
    title: 'Apex Syndicate',
    description: 'Reach XP Level 15 to unlock The Apex Penthouse.',
    metric: 'REACH_LEVEL',
    target: 15,
    rewardChips: 50_000,
    rewardXp: 0,
    rewardUnlock: 'apex-crown-deck',
  },
];

export interface MissionMetricUpdate {
  metric: MissionMetric;
  /** Increment for cumulative metrics; absolute value for REACH_LEVEL. */
  value: number;
}

export interface MissionApplyResult {
  progress: MissionProgressMap;
  changed: boolean;
  newlyCompleted: MissionDefinition[];
}

export class MissionManager {
  constructor(
    public readonly catalog: readonly MissionDefinition[] = MISSION_CATALOG,
    public readonly dailyPool: readonly MissionDefinition[] = DAILY_MISSION_POOL
  ) {}

  /** Today's rotating daily missions (ids are the per-day progress keys). */
  dailyMissions(nowMs: number): MissionDefinition[] {
    const n = this.dailyPool.length;
    if (n === 0) return [];
    const day = Math.floor(nowMs / DAY_MS);
    const dayKey = utcDayKeyOf(nowMs);
    const count = Math.min(DAILY_MISSIONS_PER_DAY, n);
    const picked: MissionDefinition[] = [];
    // Deterministic per-day rotation: walk the pool from a day-dependent offset.
    for (let i = 0; picked.length < count && i < n * 2; i++) {
      const def = this.dailyPool[(day + i * 2 + Math.floor(i / n)) % n];
      if (!picked.includes(def)) picked.push(def);
    }
    return picked.map((d) => ({ ...d, id: `${DAILY_MISSION_PREFIX}${dayKey}:${d.id}`, daily: true }));
  }

  /** One-time catalog + today's daily missions. */
  active(nowMs: number): MissionDefinition[] {
    return [...this.catalog, ...this.dailyMissions(nowMs)];
  }

  get(id: string, nowMs: number = Date.now()): MissionDefinition | undefined {
    return this.active(nowMs).find((m) => m.id === id);
  }

  private entry(progress: MissionProgressMap, id: string): StoredMissionProgress {
    return progress[id] ?? { current: 0, completed: false, claimed: false };
  }

  /** Applies metric updates; returns a new progress map and missions that just completed. */
  apply(progress: MissionProgressMap, updates: readonly MissionMetricUpdate[], nowMs: number): MissionApplyResult {
    const next: MissionProgressMap = structuredClone(progress);
    const newlyCompleted: MissionDefinition[] = [];
    let changed = false;
    const active = this.active(nowMs);
    // Drop yesterday's daily entries (only completed-and-claimed / stale progress lives there).
    const live = new Set(active.map((m) => m.id));
    for (const key of Object.keys(next)) {
      if (isDailyMissionId(key) && !live.has(key)) {
        delete next[key];
        changed = true;
      }
    }
    for (const mission of active) {
      const relevant = updates.filter((u) => u.metric === mission.metric);
      if (relevant.length === 0) continue;
      const prev = this.entry(next, mission.id);
      if (prev.completed) continue;
      let current = prev.current;
      for (const u of relevant) {
        if (!Number.isFinite(u.value)) continue;
        current = mission.metric === 'REACH_LEVEL' ? Math.max(current, Math.floor(u.value)) : current + Math.max(0, Math.floor(u.value));
      }
      current = Math.min(current, mission.target);
      if (current === prev.current) continue;
      const completed = current >= mission.target;
      next[mission.id] = {
        current,
        completed,
        claimed: prev.claimed,
        ...(completed ? { completedAtMs: nowMs } : {}),
      };
      changed = true;
      if (completed) newlyCompleted.push(mission);
    }
    return { progress: next, changed, newlyCompleted };
  }

  markClaimed(progress: MissionProgressMap, id: string): MissionProgressMap {
    const next = structuredClone(progress);
    const prev = this.entry(next, id);
    next[id] = { ...prev, claimed: true };
    return next;
  }

  /**
   * Completed one-time missions whose reward has not been paid yet (auto-claimed by the
   * ProgressionService, including after a crash). Daily missions wait for `claim_mission`.
   */
  unclaimed(progress: MissionProgressMap): MissionDefinition[] {
    return this.catalog.filter((m) => {
      const e = progress[m.id];
      return !m.daily && e?.completed === true && !e.claimed;
    });
  }

  /** Completed missions (daily or one-time) the player may still claim explicitly. */
  claimable(progress: MissionProgressMap, nowMs: number): MissionDefinition[] {
    return this.active(nowMs).filter((m) => {
      const e = progress[m.id];
      return e?.completed === true && !e.claimed;
    });
  }

  views(progress: MissionProgressMap, nowMs: number = Date.now()): MissionProgressView[] {
    return this.active(nowMs).map((m) => {
      const e = this.entry(progress, m.id);
      const view: MissionProgressView = {
        id: m.id,
        title: m.title,
        description: m.description,
        metric: m.metric,
        current: e.current,
        target: m.target,
        rewardChips: m.rewardChips,
        rewardXp: m.rewardXp,
        completed: e.completed,
        claimed: e.claimed,
      };
      if (m.rewardUnlock) view.rewardUnlock = m.rewardUnlock;
      return view;
    });
  }
}
