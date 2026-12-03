import {
  AccountHandleTakenError,
  generateRecoveryCode,
  generateSessionToken,
  hashAccountPin,
  hashRecoveryCode,
  hashSessionToken,
  isStoreBundleId,
  isValidAccountHandle,
  normalizeAccountHandle,
  type EconomyRepository,
} from '@velvet-noir/db';
import type {
  AccountLinkedEvent,
  AccountRecoveredEvent,
  StoreBundleId,
  StorePurchaseMode,
  StorePurchasedEvent,
} from '@velvet-noir/shared-events';
import type { ProgressionService, StoreBundlePurchaseMeta } from './progressionService';
import type { Scheduler } from './runtime';
import type { StateStore } from './stateStore';

/** Handle as typed by the player: 3–24 chars of letters, digits, `_` or `-`. */
export const ACCOUNT_LINK_HANDLE_REGEX = /^[a-zA-Z0-9_-]{3,24}$/;
export const ACCOUNT_LINK_PIN_REGEX = /^\d{4,8}$/;
const REQUEST_ID_REGEX = /^[A-Za-z0-9_.:-]{8,128}$/;

export type AccountResult<T> =
  | { ok: true; value: T }
  | { ok: false; status: number; code: string; message: string; retryAfterMs?: number };

const fail = (status: number, code: string, message: string, extra: { retryAfterMs?: number } = {}) =>
  ({ ok: false as const, status, code, message, ...extra });

/**
 * Fixed-window attempt limiter (per IP / per handle) for PIN brute-force protection.
 * In-process: behind several instances, put a shared limiter (or Redis) in front.
 */
export class AttemptLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly lockouts = new Map<string, { failures: number; lockedUntil: number }>();

  constructor(
    private readonly maxAttempts = 5,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now
  ) {}

  /** Records an attempt for every key; returns ms until retry when any key is over the limit or locked out. */
  consume(keys: readonly string[]): { allowed: true } | { allowed: false; retryAfterMs: number } {
    const now = this.now();
    let retryAfterMs = 0;
    const live = keys.map((key) => {
      const lock = this.lockouts.get(key);
      if (lock && lock.lockedUntil > now) {
        retryAfterMs = Math.max(retryAfterMs, lock.lockedUntil - now);
      }
      const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
      if (recent.length >= this.maxAttempts) retryAfterMs = Math.max(retryAfterMs, this.windowMs - (now - recent[0]!));
      return [key, recent] as const;
    });
    if (retryAfterMs > 0) return { allowed: false, retryAfterMs };
    for (const [key, recent] of live) this.hits.set(key, [...recent, now]);
    if (this.hits.size > 10_000) this.prune(now);
    return { allowed: true };
  }

  /** Escalates exponential lockout cooldowns on repeated failed recovery checks. */
  recordFailure(keys: readonly string[]): void {
    const now = this.now();
    for (const key of keys) {
      const prev = this.lockouts.get(key) ?? { failures: 0, lockedUntil: 0 };
      const failures = prev.failures + 1;
      const lockedUntil =
        failures >= this.maxAttempts
          ? now + Math.min(15 * 60_000, this.windowMs * 2 ** (failures - this.maxAttempts))
          : prev.lockedUntil;
      this.lockouts.set(key, { failures, lockedUntil });
    }
  }

  /** Clears failure counters upon successful recovery. */
  clearFailures(keys: readonly string[]): void {
    for (const key of keys) this.lockouts.delete(key);
  }

  private prune(now: number): void {
    for (const [key, times] of this.hits) {
      if (times.every((t) => now - t >= this.windowMs)) this.hits.delete(key);
    }
    for (const [key, lock] of this.lockouts) {
      if (lock.lockedUntil <= now) this.lockouts.delete(key);
    }
  }
}

export interface AccountServiceDeps {
  economy: EconomyRepository;
  store: StateStore;
  progression: ProgressionService;
  scheduler: Scheduler;
  logger?: Pick<Console, 'info' | 'warn' | 'error'>;
  /** Recovery attempts allowed per IP and per handle per window. */
  recoverLimit?: { maxAttempts: number; windowMs: number };
  /** Called after a recovery rotated the session token (gateway updates live sessions). */
  onSessionRotated?: (playerId: string, sessionToken: string) => void;
  /** Called after an unlock so the player's sockets get `store_purchased` + fresh lobby_state. */
  onStorePurchased?: (playerId: string, event: StorePurchasedEvent) => void;
  onAccountLinked?: (playerId: string, event: AccountLinkedEvent) => void;
}

export interface CheckoutInput {
  bundleId?: unknown;
  /** Optional; when present it must be 'cash' (the only way to unlock a pack). */
  mode?: unknown;
  requestId?: unknown;
}

export type CheckoutResponse = StorePurchasedEvent & { ok: true; duplicate?: boolean };

/**
 * Account link / recovery and the Cashier (Collector Packs unlocked with earned Velvet
 * Cash). There is no real money anywhere: no card payments, no payment processor, no
 * webhooks. Secrets (PINs, recovery codes, session tokens) are only ever stored hashed
 * (`@velvet-noir/db` accountSecurity).
 */
export class AccountService {
  public readonly recoverLimiter: AttemptLimiter;

  constructor(private readonly deps: AccountServiceDeps) {
    const lim = deps.recoverLimit ?? { maxAttempts: 5, windowMs: 60_000 };
    this.recoverLimiter = new AttemptLimiter(lim.maxAttempts, lim.windowMs, () => deps.scheduler.now());
  }

  private get logger(): Pick<Console, 'info' | 'warn' | 'error'> {
    return this.deps.logger ?? console;
  }

  // ---------------------------------------------------------------------------
  // Link & recover
  // ---------------------------------------------------------------------------

  /** Caller must already have authenticated `playerId` (session token). */
  async link(playerId: string, rawHandle: unknown, rawPin: unknown): Promise<AccountResult<AccountLinkedEvent & { recoveryCode: string }>> {
    const handle = typeof rawHandle === 'string' ? rawHandle.trim() : '';
    const pin = typeof rawPin === 'string' ? rawPin.trim() : typeof rawPin === 'number' ? String(rawPin) : '';
    if (!ACCOUNT_LINK_HANDLE_REGEX.test(handle)) {
      return fail(400, 'INVALID_INPUT', 'Handle must be 3-24 characters: letters, digits, _ or -');
    }
    if (!ACCOUNT_LINK_PIN_REGEX.test(pin)) return fail(400, 'INVALID_INPUT', 'PIN must be 4-8 digits');
    const user = await this.deps.economy.getUser(playerId);
    if (!user) return fail(404, 'NOT_FOUND', `No account for ${playerId}`);
    const recoveryCode = generateRecoveryCode();
    try {
      const linked = await this.deps.economy.linkAccount(
        playerId,
        handle,
        hashAccountPin(handle, pin),
        hashRecoveryCode(recoveryCode)
      );
      this.deps.progression.onAccountLinked(playerId, linked.handle);
      const event: AccountLinkedEvent = { playerId, handle: linked.handle, ts: this.deps.scheduler.now() };
      this.deps.onAccountLinked?.(playerId, event);
      return { ok: true, value: { ...event, recoveryCode } };
    } catch (err) {
      if (err instanceof AccountHandleTakenError) return fail(409, 'HANDLE_TAKEN', `Handle ${err.handle} is already taken`);
      throw err;
    }
  }

  /**
   * Recovers by handle + PIN or by one-time recovery code; rotates the session token
   * (old devices are signed out). Rate limited per `clientKey` (IP / socket) and handle.
   */
  async recover(
    clientKey: string,
    rawHandleOrCode: unknown,
    rawPin: unknown
  ): Promise<AccountResult<AccountRecoveredEvent>> {
    const input = typeof rawHandleOrCode === 'string' ? rawHandleOrCode.trim() : '';
    if (input.length < 3 || input.length > 64) {
      return fail(400, 'INVALID_INPUT', 'handleOrRecoveryCode must be 3-64 characters');
    }
    const pin = rawPin === undefined || rawPin === null || rawPin === '' ? undefined : String(rawPin).trim();
    if (pin !== undefined && !ACCOUNT_LINK_PIN_REGEX.test(pin)) return fail(400, 'INVALID_INPUT', 'PIN must be 4-8 digits');
    const normalized = normalizeAccountHandle(input);
    const limitKeys = [`client:${clientKey}`, `target:${normalized}`];
    const limit = this.recoverLimiter.consume(limitKeys);
    if (!limit.allowed) {
      return fail(429, 'RATE_LIMITED', 'Too many recovery attempts; try again shortly', { retryAfterMs: limit.retryAfterMs });
    }
    const byPin = pin !== undefined && isValidAccountHandle(normalized);
    const proof = byPin ? hashAccountPin(normalized, pin) : hashRecoveryCode(input);
    const sessionToken = generateSessionToken();
    const res = await this.deps.economy.recoverAccount(input, proof, hashSessionToken(sessionToken));
    if (!res) {
      this.recoverLimiter.recordFailure(limitKeys);
      return fail(401, 'INVALID_CREDENTIALS', 'Handle / PIN or recovery code not recognised');
    }
    this.recoverLimiter.clearFailures(limitKeys);
    this.deps.onSessionRotated?.(res.playerId, sessionToken);
    return {
      ok: true,
      value: { playerId: res.playerId, handle: res.handle ?? '', sessionToken, ts: this.deps.scheduler.now() },
    };
  }

  // ---------------------------------------------------------------------------
  // Cashier: Collector Packs unlocked with earned Velvet Cash (zero real money)
  // ---------------------------------------------------------------------------

  /**
   * Unlocks a Collector Pack with Velvet Cash. Caller must already have authenticated
   * `playerId` (session token). Idempotent per `requestId`: a retry, a double-click or a
   * replay over REST and the socket is charged and granted exactly once; while the first
   * request is still running, a concurrent duplicate gets `IN_PROGRESS`. The balance check
   * and the debit are atomic in the economy repository, so concurrent unlocks with
   * DIFFERENT request ids can never overdraw the Velvet Cash balance either.
   */
  async checkout(playerId: string, input: CheckoutInput): Promise<AccountResult<CheckoutResponse>> {
    if (!isStoreBundleId(input.bundleId)) return fail(400, 'INVALID_INPUT', 'Unknown bundleId');
    const bundleId = input.bundleId;
    if (input.mode !== undefined && input.mode !== 'cash') {
      return fail(400, 'INVALID_INPUT', "Collector Packs are unlocked with Velvet Cash only (mode must be 'cash')");
    }
    const requestId = typeof input.requestId === 'string' ? input.requestId.trim() : '';
    if (!REQUEST_ID_REGEX.test(requestId)) {
      return fail(400, 'INVALID_INPUT', 'requestId must be 8-128 characters of [A-Za-z0-9_.:-]');
    }
    if (!(await this.deps.economy.getUser(playerId))) return fail(404, 'NOT_FOUND', `No account for ${playerId}`);

    const key = `store:${playerId}:${requestId}`;
    const prior = await this.deps.store.claimIdempotencyKey(key, 'pending');
    if (prior !== null) return this.replay(prior, bundleId);
    try {
      const res = await this.grant(playerId, bundleId, { externalKey: key });
      if (!res.ok) {
        // Nothing was charged (e.g. not enough Velvet Cash yet): the same requestId may retry.
        await this.deps.store.releaseIdempotencyKey(key);
        return res;
      }
      const { duplicate, ...event } = res.value;
      await this.deps.store.setIdempotencyValue(key, JSON.stringify(event));
      return { ok: true, value: { ok: true, ...event, ...(duplicate ? { cashSpent: 0, duplicate: true } : {}) } };
    } catch (err) {
      await this.deps.store.releaseIdempotencyKey(key).catch(() => undefined);
      throw err;
    }
  }

  private replay(prior: string, bundleId: StoreBundleId): AccountResult<CheckoutResponse> {
    if (prior === 'pending') return fail(409, 'IN_PROGRESS', 'This unlock is already being processed');
    try {
      const event = JSON.parse(prior) as StorePurchasedEvent;
      if (event.bundleId !== bundleId) return fail(409, 'REQUEST_ID_REUSED', 'requestId was already used for another pack');
      // A replay never charges again: it reports the original unlock with nothing spent now.
      return { ok: true, value: { ok: true, ...event, cashSpent: 0, duplicate: true } };
    } catch {
      return fail(409, 'IN_PROGRESS', 'This unlock is already being processed');
    }
  }

  /** Unlocks a pack atomically and notifies the player (never double-charges on key replay). */
  private async grant(
    playerId: string,
    bundleId: StoreBundleId,
    purchaseMeta: StoreBundlePurchaseMeta
  ): Promise<AccountResult<StorePurchasedEvent & { duplicate?: boolean }>> {
    const r = await this.deps.progression.grantStoreBundle(playerId, bundleId, purchaseMeta);
    if (!r.ok) {
      const status = r.code === 'UNAUTHENTICATED' ? 404 : r.code === 'INSUFFICIENT_CASH' ? 409 : 400;
      return fail(status, r.code, r.message);
    }
    const mode: StorePurchaseMode = 'cash';
    const event: StorePurchasedEvent = {
      playerId,
      bundleId,
      mode,
      granted: true,
      chipsGranted: r.value.chipsGranted,
      vipPassTier: r.value.vipPassTier,
      newlyUnlockedCosmetics: r.value.newlyUnlockedCosmetics,
      newBalance: r.value.newBalance,
      cashSpent: r.value.cashSpent,
      cashBalance: r.value.cashBalance,
      ts: this.deps.scheduler.now(),
    };
    if (!r.value.duplicate) {
      this.logger.info?.(
        `[VelvetNoir] Collector Pack ${bundleId} unlocked by ${playerId} for N$${r.value.cashSpent} Velvet Cash`
      );
      this.deps.onStorePurchased?.(playerId, event);
    }
    return { ok: true, value: { ...event, ...(r.value.duplicate ? { duplicate: true } : {}) } };
  }
}
