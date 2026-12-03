import {
  JAZZ_SHOW_ACTS,
  type JazzShowAct,
  type StageShowPhase,
  type StageShowStateEvent,
} from '@velvet-noir/shared-events';
import type { Broadcaster, Scheduler, TimerHandle } from './runtime';

/**
 * Live Jazz Stage: every lobby runs its own show that cycles through the house acts.
 * Each act plays OPENING -> SOLO -> ENCORE -> INTERMISSION, then the next act takes the
 * stage. Applause and tips are tallied per act (reset when a new act opens).
 */

/**
 * One house act. The lineup itself is `JAZZ_SHOW_ACTS` from `@velvet-noir/shared-events`,
 * shared with the browser Solo House so online and offline venues play the same 4 acts.
 */
export type StageAct = JazzShowAct;

export const STAGE_ACTS: readonly StageAct[] = JAZZ_SHOW_ACTS;

export const STAGE_PHASES: readonly StageShowPhase[] = ['OPENING', 'SOLO', 'ENCORE', 'INTERMISSION'];

export type StagePhaseDurations = Record<StageShowPhase, number>;

export const DEFAULT_STAGE_PHASE_MS: StagePhaseDurations = {
  OPENING: 90_000,
  SOLO: 120_000,
  ENCORE: 60_000,
  INTERMISSION: 45_000,
};

const PHASE_BPM_DELTA: Record<StageShowPhase, number> = { OPENING: 0, SOLO: 12, ENCORE: 20, INTERMISSION: -30 };

interface RoomShow {
  actIndex: number;
  phaseIndex: number;
  startedAt: number;
  endsAt: number;
  applauseCount: number;
  totalTips: number;
  tipsByName: Map<string, number>;
  timer: TimerHandle | null;
}

export interface ShowManagerDeps {
  scheduler: Scheduler;
  broadcaster: Broadcaster;
  phaseDurations?: Partial<StagePhaseDurations>;
  acts?: readonly StageAct[];
}

export class ShowManager {
  private readonly shows = new Map<string, RoomShow>();
  private readonly durations: StagePhaseDurations;
  private readonly acts: readonly StageAct[];
  private disposed = false;

  constructor(private readonly deps: ShowManagerDeps) {
    this.durations = { ...DEFAULT_STAGE_PHASE_MS, ...(deps.phaseDurations ?? {}) };
    this.acts = deps.acts && deps.acts.length > 0 ? deps.acts : STAGE_ACTS;
  }

  private now(): number {
    return this.deps.scheduler.now();
  }

  /** Starts (or returns) the room's show. New rooms open with act #1's OPENING. */
  private ensure(roomCode: string): RoomShow {
    let show = this.shows.get(roomCode);
    if (!show) {
      const now = this.now();
      show = {
        actIndex: 0,
        phaseIndex: 0,
        startedAt: now,
        endsAt: now + this.durations.OPENING,
        applauseCount: 0,
        totalTips: 0,
        tipsByName: new Map(),
        timer: null,
      };
      this.shows.set(roomCode, show);
      this.arm(roomCode, show);
    }
    return show;
  }

  private arm(roomCode: string, show: RoomShow): void {
    if (this.disposed) return;
    this.deps.scheduler.clearTimeout(show.timer);
    show.timer = this.deps.scheduler.setTimeout(() => {
      show.timer = null;
      if (this.disposed || this.shows.get(roomCode) !== show) return;
      this.advance(roomCode, show);
    }, Math.max(0, show.endsAt - this.now()));
  }

  private advance(roomCode: string, show: RoomShow): void {
    show.phaseIndex += 1;
    if (show.phaseIndex >= STAGE_PHASES.length) {
      // Next act takes the stage: fresh applause / tip tallies.
      show.phaseIndex = 0;
      show.actIndex = (show.actIndex + 1) % this.acts.length;
      show.applauseCount = 0;
      show.totalTips = 0;
      show.tipsByName.clear();
    }
    const phase = STAGE_PHASES[show.phaseIndex];
    show.startedAt = show.endsAt;
    show.endsAt = show.startedAt + this.durations[phase];
    this.deps.broadcaster.toLobby(roomCode, 'stage_show_state', this.view(roomCode, show));
    this.arm(roomCode, show);
  }

  private topTipper(show: RoomShow): string | null {
    let best: string | null = null;
    let bestAmount = 0;
    for (const [name, amount] of show.tipsByName) {
      if (amount > bestAmount) {
        best = name;
        bestAmount = amount;
      }
    }
    return best;
  }

  private view(roomCode: string, show: RoomShow): StageShowStateEvent {
    const act = this.acts[show.actIndex];
    const phase = STAGE_PHASES[show.phaseIndex];
    return {
      roomCode,
      actId: act.actId,
      title: act.title,
      artist: act.artist,
      genre: act.genre,
      phase,
      soloInstrument: act.soloInstrument,
      bpm: Math.max(40, act.bpm + PHASE_BPM_DELTA[phase]),
      startedAt: show.startedAt,
      endsAt: show.endsAt,
      applauseCount: show.applauseCount,
      totalTips: show.totalTips,
      topTipperName: this.topTipper(show),
    };
  }

  state(roomCode: string): StageShowStateEvent {
    return this.view(roomCode, this.ensure(roomCode));
  }

  /** True while the band is on break (tips / applause are refused). */
  isIntermission(roomCode: string): boolean {
    return STAGE_PHASES[this.ensure(roomCode).phaseIndex] === 'INTERMISSION';
  }

  applaud(roomCode: string): StageShowStateEvent {
    const show = this.ensure(roomCode);
    show.applauseCount += 1;
    return this.view(roomCode, show);
  }

  tip(roomCode: string, displayName: string, amount: number): StageShowStateEvent {
    const show = this.ensure(roomCode);
    show.totalTips += amount;
    show.tipsByName.set(displayName, (show.tipsByName.get(displayName) ?? 0) + amount);
    return this.view(roomCode, show);
  }

  removeRoom(roomCode: string): void {
    const show = this.shows.get(roomCode);
    if (!show) return;
    this.deps.scheduler.clearTimeout(show.timer);
    this.shows.delete(roomCode);
  }

  dispose(): void {
    this.disposed = true;
    for (const show of this.shows.values()) this.deps.scheduler.clearTimeout(show.timer);
    this.shows.clear();
  }
}
