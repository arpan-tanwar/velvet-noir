import type { ServerToClientEvents } from '@velvet-noir/shared-events';

// ---------------------------------------------------------------------------
// Scheduler: injectable clock + timers so table state machines are testable
// deterministically (ManualScheduler) and run on real timers in production.
// ---------------------------------------------------------------------------

export type TimerHandle = number;

export interface Scheduler {
  now(): number;
  setTimeout(fn: () => void, delayMs: number): TimerHandle;
  clearTimeout(handle: TimerHandle | null | undefined): void;
}

export class RealScheduler implements Scheduler {
  private nextId = 1;
  private readonly timers = new Map<TimerHandle, NodeJS.Timeout>();

  now(): number {
    return Date.now();
  }

  setTimeout(fn: () => void, delayMs: number): TimerHandle {
    const id = this.nextId++;
    const t = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, Math.max(0, delayMs));
    t.unref?.();
    this.timers.set(id, t);
    return id;
  }

  clearTimeout(handle: TimerHandle | null | undefined): void {
    if (handle == null) return;
    const t = this.timers.get(handle);
    if (t) {
      clearTimeout(t);
      this.timers.delete(handle);
    }
  }

  clearAll(): void {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }
}

/** Deterministic virtual-time scheduler for unit tests. */
export class ManualScheduler implements Scheduler {
  private current: number;
  private nextId = 1;
  private readonly timers = new Map<TimerHandle, { at: number; fn: () => void; seq: number }>();
  private seq = 0;

  constructor(startMs = 1_700_000_000_000) {
    this.current = startMs;
  }

  now(): number {
    return this.current;
  }

  setTimeout(fn: () => void, delayMs: number): TimerHandle {
    const id = this.nextId++;
    this.timers.set(id, { at: this.current + Math.max(0, delayMs), fn, seq: this.seq++ });
    return id;
  }

  clearTimeout(handle: TimerHandle | null | undefined): void {
    if (handle != null) this.timers.delete(handle);
  }

  pendingCount(): number {
    return this.timers.size;
  }

  /** Advances virtual time, firing every due timer (including ones scheduled while advancing). */
  advance(ms: number): void {
    const target = this.current + ms;
    for (;;) {
      let nextId: TimerHandle | null = null;
      let next: { at: number; fn: () => void; seq: number } | null = null;
      for (const [id, t] of this.timers) {
        if (t.at <= target && (!next || t.at < next.at || (t.at === next.at && t.seq < next.seq))) {
          next = t;
          nextId = id;
        }
      }
      if (!next || nextId === null) break;
      this.timers.delete(nextId);
      this.current = Math.max(this.current, next.at);
      next.fn();
    }
    this.current = target;
  }

  /** Fires timers that are already due (delay 0) without moving the clock. */
  flush(): void {
    this.advance(0);
  }
}

// ---------------------------------------------------------------------------
// Keyed async mutex: serialises wallet operations per player so concurrent
// sit / slot-spin / cash-out requests can never double-spend.
// ---------------------------------------------------------------------------

export class KeyedMutex {
  private readonly tails = new Map<string, Promise<unknown>>();

  run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.tails.get(key) ?? Promise.resolve();
    const result = prev.then(fn, fn);
    const tail = result.catch(() => undefined);
    this.tails.set(key, tail);
    void tail.then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    });
    return result;
  }
}

// ---------------------------------------------------------------------------
// Broadcaster: transport-agnostic outbound event sink. The Socket.io gateway
// implements it with per-player rooms; tests use RecordingBroadcaster.
// ---------------------------------------------------------------------------

export type ServerEventName = keyof ServerToClientEvents;
export type ServerEventPayload<E extends ServerEventName> = Parameters<ServerToClientEvents[E]>[0];

export interface Broadcaster {
  toPlayer<E extends ServerEventName>(playerId: string, event: E, payload: ServerEventPayload<E>): void;
  toLobby<E extends ServerEventName>(roomCode: string, event: E, payload: ServerEventPayload<E>): void;
}

export interface RecordedEvent {
  target: { kind: 'player'; playerId: string } | { kind: 'lobby'; roomCode: string };
  event: ServerEventName;
  payload: unknown;
}

export class RecordingBroadcaster implements Broadcaster {
  public readonly events: RecordedEvent[] = [];

  toPlayer<E extends ServerEventName>(playerId: string, event: E, payload: ServerEventPayload<E>): void {
    this.events.push({ target: { kind: 'player', playerId }, event, payload: structuredClone(payload) });
  }

  toLobby<E extends ServerEventName>(roomCode: string, event: E, payload: ServerEventPayload<E>): void {
    this.events.push({ target: { kind: 'lobby', roomCode }, event, payload: structuredClone(payload) });
  }

  forPlayer<E extends ServerEventName>(playerId: string, event: E): ServerEventPayload<E>[] {
    return this.events
      .filter((e) => e.event === event && e.target.kind === 'player' && e.target.playerId === playerId)
      .map((e) => e.payload as ServerEventPayload<E>);
  }

  lastForPlayer<E extends ServerEventName>(playerId: string, event: E): ServerEventPayload<E> | undefined {
    const all = this.forPlayer(playerId, event);
    return all[all.length - 1];
  }

  ofEvent<E extends ServerEventName>(event: E): ServerEventPayload<E>[] {
    return this.events.filter((e) => e.event === event).map((e) => e.payload as ServerEventPayload<E>);
  }

  clear(): void {
    this.events.length = 0;
  }
}

export class NullBroadcaster implements Broadcaster {
  toPlayer(): void {}
  toLobby(): void {}
}
