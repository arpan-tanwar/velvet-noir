/**
 * "The Velvet Ledger — By Dawn": the midnight-to-dawn narrative spine connecting
 * the opening alley ultimatum to every room, dealer, regular and milestone on the floor.
 */
import type { CasinoGameKind } from '@velvet-noir/shared-events';

export const LEDGER_MARKER_GOAL = 12_000;
export const STARTING_LEDGER_STAKE = 10_000;

export interface LedgerChapter {
  id: 'midnight' | 'second-hour' | 'onyx-hour' | 'dawn-settled';
  clock: string;
  title: string;
  minRecovered: number;
  dispatch: string;
}

export const LEDGER_CHAPTERS: readonly LedgerChapter[] = [
  {
    id: 'midnight',
    clock: '00:15',
    title: 'Bronze Circuit',
    minRecovered: 0,
    dispatch:
      'Twelve grand sits open on the Collector’s ledger. Work the Bronze felt, sip slow at the bar, and build your edge.',
  },
  {
    id: 'second-hour',
    clock: '02:00',
    title: 'Collector Check-In',
    minRecovered: 3_000,
    dispatch:
      'A quarter of the debt squared. The Collector was spotted watching from the Mezzanine rail—Onyx Lounge wakes at level 3.',
  },
  {
    id: 'onyx-hour',
    clock: '04:00',
    title: 'Onyx Hour',
    minRecovered: 7_000,
    dispatch:
      'Past the halfway mark. Vivienne says the Apex safe already knows your alias—one strong session settles the night.',
  },
  {
    id: 'dawn-settled',
    clock: '05:45',
    title: 'Dawn Reckoning',
    minRecovered: LEDGER_MARKER_GOAL,
    dispatch:
      'The marker is within reach. Hold 22,000 chips and pay the Collector before first light.',
  },
];

export const LEDGER_PAID_DISPATCH =
  'PAID IN FULL before first light. The Velvet Ledger is closed—every chip from here builds your legend across all three floors.';

export interface LedgerStanding {
  recovered: number;
  peakRecovered: number;
  goal: number;
  percent: number;
  settled: boolean;
  /** Current stack covers stake + marker right now and the debt hasn't been paid yet. */
  canSettle: boolean;
  /** The player has formally paid the Velvet Ledger in full. */
  paidInFull: boolean;
  chapter: LedgerChapter;
}

/** Total chips needed on hand to pay the marker outright. */
export const LEDGER_SETTLE_TOTAL = STARTING_LEDGER_STAKE + LEDGER_MARKER_GOAL;

const playerScope = (playerId: string | undefined): string => playerId || 'guest';
const peakKey = (playerId: string | undefined) => `vn.ledgerPeak:${playerScope(playerId)}`;
const paidKey = (playerId: string | undefined) => `vn.ledgerPaid:${playerScope(playerId)}`;

function readStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage unavailable (private mode, blocked site data); standing falls back to live chips.
  }
}

const surplusOf = (totalChips: number): number =>
  Math.max(0, Math.floor((Number.isFinite(totalChips) ? totalChips : 0) - STARTING_LEDGER_STAKE));

function chapterFor(recovered: number): LedgerChapter {
  let chapter = LEDGER_CHAPTERS[0]!;
  for (const ch of LEDGER_CHAPTERS) {
    if (recovered >= ch.minRecovered) chapter = ch;
  }
  return chapter;
}

/** Stored high-water mark of chips recovered against the marker (0..goal). Read-only. */
export function readLedgerPeak(playerId?: string): number {
  const raw = Number(readStorage(peakKey(playerId)));
  return Number.isFinite(raw) && raw > 0 ? Math.min(LEDGER_MARKER_GOAL, Math.floor(raw)) : 0;
}

/** Whether this player has formally paid the ledger. Read-only. */
export function readLedgerPaid(playerId?: string): boolean {
  return readStorage(paidKey(playerId)) === '1';
}

/**
 * Pure standing for render: reads per-player storage and NEVER writes, so it is safe to call
 * from React render. Persist progress through {@link recordLedgerPeak} from store actions/effects.
 */
export function getLedgerStanding(playerId: string | undefined, totalChips: number): LedgerStanding {
  const currentSurplus = surplusOf(totalChips);
  const storedPeak = readLedgerPeak(playerId);
  const paidInFull = readLedgerPaid(playerId);
  const peak = Math.max(storedPeak, Math.min(LEDGER_MARKER_GOAL, currentSurplus));
  const effective = paidInFull ? LEDGER_MARKER_GOAL : Math.max(currentSurplus, peak);
  return {
    recovered: Math.min(LEDGER_MARKER_GOAL, effective),
    peakRecovered: peak,
    goal: LEDGER_MARKER_GOAL,
    percent: Math.round(Math.min(1, effective / LEDGER_MARKER_GOAL) * 100),
    settled: paidInFull || effective >= LEDGER_MARKER_GOAL,
    canSettle: !paidInFull && currentSurplus >= LEDGER_MARKER_GOAL,
    paidInFull,
    chapter: paidInFull
      ? { ...chapterFor(effective), title: 'Dawn Settled', dispatch: LEDGER_PAID_DISPATCH }
      : chapterFor(effective),
  };
}

/**
 * Raises the stored high-water mark (call from store actions / effects, never render).
 * Returns the chapter newly crossed by this update, or null when no milestone was passed.
 */
export function recordLedgerPeak(playerId: string | undefined, totalChips: number): LedgerChapter | null {
  const before = readLedgerPeak(playerId);
  const next = Math.min(LEDGER_MARKER_GOAL, surplusOf(totalChips));
  if (next <= before) return null;
  writeStorage(peakKey(playerId), String(next));
  const prevChapter = chapterFor(before);
  const nextChapter = chapterFor(next);
  return nextChapter.id !== prevChapter.id ? nextChapter : null;
}

/**
 * Marks the Velvet Ledger paid in full. When `totalChips` is supplied it only takes effect if the
 * stack covers {@link LEDGER_SETTLE_TOTAL}; callers that already verified the payment may omit it.
 */
export function markLedgerPaid(playerId: string | undefined, totalChips?: number): void {
  if (totalChips !== undefined && !(totalChips >= LEDGER_SETTLE_TOTAL)) return;
  writeStorage(peakKey(playerId), String(LEDGER_MARKER_GOAL));
  writeStorage(paidKey(playerId), '1');
}

/** @deprecated Use {@link getLedgerStanding} with the player's id. Pure; never writes storage. */
export function computeLedgerStanding(totalChips: number, _persist?: boolean): LedgerStanding {
  return getLedgerStanding(undefined, totalChips);
}

export interface DealerPersona {
  name: string;
  role: string;
  note: string;
}

export const ROOM_DEALERS: Readonly<Record<CasinoGameKind | 'hilo' | 'wheel', DealerPersona>> = {
  'teen-patti': {
    name: 'Mireille Laurent',
    role: 'Three-Card Croupier',
    note: 'Calmest wrists on the Bronze floor; spots a Hukam flip before the card stops.',
  },
  poker: {
    name: 'Vance Holloway',
    role: 'Hold’em Pit Boss',
    note: 'Riffles eight decks like clockwork and never flinches on a river jam.',
  },
  blackjack: {
    name: 'Sloane Mercer',
    role: 'Shoe Specialist',
    note: 'Deals six decks out of solid walnut and remembers every insurance bet.',
  },
  roulette: {
    name: 'Lorenzo Bellini',
    role: 'Wheel Turner',
    note: 'Drops the ivory ball against the brass spin with a crisp Venetian flick.',
  },
  slots: {
    name: 'House Attendant',
    role: 'Brass Row Host',
    note: 'Keeps the four Noirs oiled, lit and weighted honest until closing bell.',
  },
  baccarat: {
    name: 'Camille Dupris',
    role: 'Banco Dealer',
    note: 'Whispers natural totals the instant the corner-peel clears the felt.',
  },
  dice: {
    name: 'Little Sal',
    role: 'Boxman',
    note: 'Calls the seven-outs crisp while his uncle tends the Velvet Bar.',
  },
  hilo: {
    name: 'Nadia Vance',
    role: 'Ladder Keeper',
    note: 'Guards the Crimson Ladder—cash out clean or let the high card sweep the tray.',
  },
  wheel: {
    name: 'The Usher',
    role: 'Foyer Bellhop',
    note: 'Unlocks the brass wheel once a day for members in good standing.',
  },
};

export const BARKEEP_SAL_GOSSIP: readonly string[] = [
  "Sal polishes a rocks glass: 'Collector asked after you at midnight. Keep your stack green past two and he eases off.'",
  "Sal leans over the mahogany: 'Dex Romano pushes hard on weak turns—wait him out with real top pair.'",
  "Sal pours bitters: 'Vivienne Marlowe hasn't folded a blind hand since last Tuesday. Make her show it.'",
  "Sal nods toward the Onyx stairs: 'Onyx Lounge opens at level 3—they run Hukam wild-card Teen Patti upstairs.'",
  "Sal slides a coaster: 'Judge Pryce never bluffs the river in Apex. If he bets twice, bring two pair.'",
  "Sal checks the clock: 'First light hits the skylight at 05:45. Clear twelve grand on the ledger and you walk out free.'",
];
