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
  constructor(public readonly catalog: readonly MissionDefinition[] = MISSION_CATALOG) {}

  get(id: string): MissionDefinition | undefined {
    return this.catalog.find((m) => m.id === id);
  }

  private entry(progress: MissionProgressMap, id: string): StoredMissionProgress {
    return progress[id] ?? { current: 0, completed: false, claimed: false };
  }

  /** Applies metric updates; returns a new progress map and missions that just completed. */
  apply(progress: MissionProgressMap, updates: readonly MissionMetricUpdate[], nowMs: number): MissionApplyResult {
    const next: MissionProgressMap = structuredClone(progress);
    const newlyCompleted: MissionDefinition[] = [];
    let changed = false;
    for (const mission of this.catalog) {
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

  /** Completed missions whose reward has not been paid yet (e.g. after a crash). */
  unclaimed(progress: MissionProgressMap): MissionDefinition[] {
    return this.catalog.filter((m) => {
      const e = progress[m.id];
      return e?.completed === true && !e.claimed;
    });
  }

  views(progress: MissionProgressMap): MissionProgressView[] {
    return this.catalog.map((m) => {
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
