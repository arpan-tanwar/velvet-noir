/** The solo house's ledger, kept in this browser. Play money only. */
import type {
  BarDrinkId,
  EquippedCosmetics,
  HeldDrinkState,
  VipTierId,
} from '@velvet-noir/shared-events';
import type { HiLoRound } from '@velvet-noir/game-engines/web';
import { DEFAULT_STARTING_CASH } from '@velvet-noir/shared-events';
import { STARTING_BANKROLL } from '../../lib/progression';

export const SOLO_SAVE_KEY = 'vn.solo.save.v1';

export type SaveStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface SoloMissionProgress {
  current: number;
  completed: boolean;
  claimed: boolean;
}

export interface SoloSave {
  v: 1;
  /** The open house that may write this save: the newest one to load it. */
  owner?: string;
  bankroll: number;
  /** Earned Velvet Cash (N$): virtual, spent only on Cashier Collector Packs. */
  cashBalance: number;
  /** My chips on the felt when last written; returned to the wallet on the next load. */
  escrow: number;
  xp: number;
  unlockedCosmetics: string[];
  equipped: EquippedCosmetics;
  missions: Record<string, SoloMissionProgress>;
  freeSpins: number;
  freeSpinsDay: string;
  lastWheelSpinAt: number | null;
  dailyStreak: number;
  xpBoost: { multiplier: number; until: number } | null;
  drink: (HeldDrinkState & { drinkId: BarDrinkId }) | null;
  nonce: number;
  /** The best club pass bought; XP may rank me higher. */
  vipPass: VipTierId;
  /** Rounds played per fair-play game (`slots-1`…, `baccarat`, `dice`). */
  nonces: Record<string, number>;
  account: SoloAccount | null;
  /** The Hi-Lo ladder, kept so a reload never loses a stake. */
  hilo?: HiLoRound | null;
}

/** A handle for this browser's save. The PIN and recovery code are kept only as hashes. */
export interface SoloAccount {
  handle: string;
  playerId: string;
  pinHash: string;
  /** Null once the code has been used. */
  recoveryHash: string | null;
}

export const freshSave = (): SoloSave => ({
  v: 1,
  bankroll: STARTING_BANKROLL,
  cashBalance: DEFAULT_STARTING_CASH,
  escrow: 0,
  xp: 0,
  unlockedCosmetics: [],
  equipped: {},
  missions: {},
  freeSpins: 0,
  freeSpinsDay: '',
  lastWheelSpinAt: null,
  dailyStreak: 0,
  xpBoost: null,
  drink: null,
  nonce: 0,
  vipPass: 'bronze',
  nonces: {},
  account: null,
});

export function browserStorage(): SaveStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

const count = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;

const record = (value: unknown): Record<string, never> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, never>)
    : {};

/** A damaged or foreign save starts over rather than breaking the house. */
export function loadSave(storage: SaveStorage | null): SoloSave {
  const base = freshSave();
  try {
    const raw = storage?.getItem(SOLO_SAVE_KEY);
    if (!raw) return base;
    const data = JSON.parse(raw) as Partial<SoloSave>;
    if (data.v !== 1) return base;
    return {
      ...base,
      bankroll: count(data.bankroll, base.bankroll) + count(data.escrow, 0),
      // Saves from before Velvet Cash existed start with the N$25 starter balance.
      cashBalance: count(data.cashBalance, DEFAULT_STARTING_CASH),
      escrow: 0,
      xp: count(data.xp, 0),
      unlockedCosmetics: Array.isArray(data.unlockedCosmetics)
        ? data.unlockedCosmetics.filter((id): id is string => typeof id === 'string')
        : [],
      equipped: record(data.equipped),
      missions: record(data.missions),
      freeSpins: count(data.freeSpins, 0),
      freeSpinsDay: typeof data.freeSpinsDay === 'string' ? data.freeSpinsDay : '',
      lastWheelSpinAt: typeof data.lastWheelSpinAt === 'number' ? data.lastWheelSpinAt : null,
      dailyStreak: count(data.dailyStreak, 0),
      xpBoost: data.xpBoost ?? null,
      drink: data.drink ?? null,
      nonce: count(data.nonce, 0),
      vipPass: data.vipPass ?? 'bronze',
      nonces: Object.fromEntries(
        Object.entries(record(data.nonces)).map(([key, value]) => [key, count(value, 0)])
      ),
      account: typeof data.account?.handle === 'string' ? data.account : null,
      hilo: data.hilo?.status === 'playing' && Array.isArray(data.hilo.cards) ? data.hilo : null,
    };
  } catch {
    return base;
  }
}

export function saveOwner(storage: SaveStorage | null): string | null {
  try {
    const owner: unknown = JSON.parse(storage?.getItem(SOLO_SAVE_KEY) ?? 'null')?.owner;
    return typeof owner === 'string' ? owner : null;
  } catch {
    return null;
  }
}

export function writeSave(storage: SaveStorage | null, save: SoloSave): void {
  try {
    storage?.setItem(SOLO_SAVE_KEY, JSON.stringify(save));
  } catch {
    // Storage full or refused: the night lasts as long as this tab.
  }
}
