import { CardRank, CardSuit, ProtoCard, TeenPattiVariant } from '@velvet-noir/shared-protocol';
import { evaluateTeenPattiVariantHand } from '../teen-patti/handEvaluator';
import { evaluateHoldem7Cards } from '../holdem/holdemEvaluator';

type BotRiskProfile = 'AGGRESSIVE' | 'CONSERVATIVE' | 'BLUFFER';
type CardSuitName = 'spades' | 'hearts' | 'diamonds' | 'clubs';
type CardRankValue = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
interface CardView {
  suit: CardSuitName;
  rank: CardRankValue;
  faceUp: boolean;
}
type TeenPattiVariantId = 'CLASSIC' | 'MUFLIS' | 'AK47' | '999' | 'HUKAM';
type TableActionKind =
  | 'PEEK'
  | 'CALL_BLIND'
  | 'RAISE_BLIND'
  | 'CHAAL'
  | 'RAISE_CHAAL'
  | 'REQUEST_SIDESHOW'
  | 'SHOW'
  | 'CHECK'
  | 'CALL'
  | 'BET'
  | 'RAISE'
  | 'ALL_IN'
  | 'FOLD'
  | 'BJ_HIT'
  | 'BJ_STAND'
  | 'BJ_DOUBLE'
  | 'BJ_SPLIT'
  | 'BJ_INSURANCE'
  | 'BJ_DECLINE_INSURANCE'
  | 'BJ_SURRENDER';

/**
 * Velvet Noir NPC opponent engine (shared between authoritative server & Solo House).
 *
 * Pure, deterministic-given-an-RNG decision functions for the House Regulars. Every
 * function sees only what a real seated player sees (own revealed hole cards, public board,
 * pot, and legal actions), so bots never peek at hidden cards or future deck draws.
 */

export type Rng = () => number;

// ---------------------------------------------------------------------------
// House Regulars
// ---------------------------------------------------------------------------

export interface HouseRegular {
  slug: string;
  displayName: string;
  avatarPreset: string;
  profile: BotRiskProfile;
  xpLevel: number;
  tagline: string;
  specialty: string;
}

export const HOUSE_REGULARS: readonly HouseRegular[] = [
  {
    slug: 'dex-romano',
    displayName: "Dex 'The Hammer' Romano",
    avatarPreset: 'pinstripe',
    profile: 'AGGRESSIVE',
    xpLevel: 18,
    tagline: "Never met a pot he wouldn't push.",
    specialty: 'Three-bets wide on the Onyx felt and pressures checked turns.',
  },
  {
    slug: 'silas-crane',
    displayName: 'Silas Crane',
    avatarPreset: 'trenchcoat',
    profile: 'CONSERVATIVE',
    xpLevel: 11,
    tagline: 'Folds nine hands, collects on the tenth.',
    specialty: 'Patient bankroll grinder who respects pot odds and waits for value.',
  },
  {
    slug: 'vivienne-marlowe',
    displayName: "Vivienne 'Velvet' Marlowe",
    avatarPreset: 'cocktail-dress',
    profile: 'BLUFFER',
    xpLevel: 14,
    tagline: 'Her smile is the only tell, and it lies.',
    specialty: 'Represents missed draws and plays long blind streaks in Teen Patti.',
  },
  {
    slug: 'nico-vane',
    displayName: 'Nico Vane',
    avatarPreset: 'fedora',
    profile: 'AGGRESSIVE',
    xpLevel: 7,
    tagline: 'Young money, louder chips.',
    specialty: 'Fires fast continuation bets and attacks short-handed tables.',
  },
  {
    slug: 'judge-pryce',
    displayName: 'Judge Harlan Pryce',
    avatarPreset: 'tuxedo',
    profile: 'CONSERVATIVE',
    xpLevel: 22,
    tagline: 'Weighs every wager like a final verdict.',
    specialty: 'By-the-book Blackjack strategist and ruthless Apex high-stakes closer.',
  },
  {
    slug: 'ruby-okafor',
    displayName: 'Madame Ruby Okafor',
    avatarPreset: 'feather-boa',
    profile: 'BLUFFER',
    xpLevel: 16,
    tagline: 'Plays the player, never the felt.',
    specialty: 'Reads sideshow timing and traps aggressive regulars after midnight.',
  },
];

export function findHouseRegular(playerIdOrSlug: string): HouseRegular | undefined {
  const clean = playerIdOrSlug.replace(/^npc:/, '').split(':')[0] ?? playerIdOrSlug;
  return HOUSE_REGULARS.find((r) => r.slug === clean);
}

// ---------------------------------------------------------------------------
// Risk profile matrix
// ---------------------------------------------------------------------------

export interface RiskParams {
  confidence: number;
  foldThreshold: number;
  raiseThreshold: number;
  bluffFrequency: number;
  slowPlayFrequency: number;
  betSizing: number;
  blindTurnsBeforePeek: number;
  blindRaiseFrequency: number;
  bjBetMultiplier: readonly [number, number];
  insuranceFrequency: number;
}

export const RISK_MATRIX: Readonly<Record<BotRiskProfile, RiskParams>> = {
  AGGRESSIVE: {
    confidence: 1.18,
    foldThreshold: 0.28,
    raiseThreshold: 0.58,
    bluffFrequency: 0.18,
    slowPlayFrequency: 0.05,
    betSizing: 0.85,
    blindTurnsBeforePeek: 3,
    blindRaiseFrequency: 0.35,
    bjBetMultiplier: [3, 6],
    insuranceFrequency: 0.3,
  },
  CONSERVATIVE: {
    confidence: 0.9,
    foldThreshold: 0.45,
    raiseThreshold: 0.78,
    bluffFrequency: 0.02,
    slowPlayFrequency: 0.1,
    betSizing: 0.5,
    blindTurnsBeforePeek: 1,
    blindRaiseFrequency: 0.03,
    bjBetMultiplier: [1, 2],
    insuranceFrequency: 0.03,
  },
  BLUFFER: {
    confidence: 1.05,
    foldThreshold: 0.36,
    raiseThreshold: 0.66,
    bluffFrequency: 0.38,
    slowPlayFrequency: 0.25,
    betSizing: 0.7,
    blindTurnsBeforePeek: 4,
    blindRaiseFrequency: 0.45,
    bjBetMultiplier: [1, 10],
    insuranceFrequency: 0.15,
  },
};

export interface BotDecision {
  action: TableActionKind;
  amount?: number;
  reason: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function pick(valid: readonly TableActionKind[], ...prefs: TableActionKind[]): TableActionKind | null {
  for (const p of prefs) if (valid.includes(p)) return p;
  return null;
}

function faceUpCards(cards: readonly CardView[]): CardView[] {
  return cards.filter((c) => c.faceUp);
}

const PROTO_SUIT: Record<CardSuitName, CardSuit> = {
  spades: CardSuit.SPADES,
  hearts: CardSuit.HEARTS,
  diamonds: CardSuit.DIAMONDS,
  clubs: CardSuit.CLUBS,
};

const TP_VARIANT_MAP: Record<TeenPattiVariantId, TeenPattiVariant> = {
  CLASSIC: TeenPattiVariant.CLASSIC,
  MUFLIS: TeenPattiVariant.MUFLIS,
  AK47: TeenPattiVariant.AK47,
  '999': TeenPattiVariant.NINE_NINE_NINE,
  HUKAM: TeenPattiVariant.HUKAM,
};

const toProto = (c: CardView): ProtoCard => ({
  suit: PROTO_SUIT[c.suit],
  rank: c.rank as number as CardRank,
  faceUp: c.faceUp,
});

// ---------------------------------------------------------------------------
// Teen Patti (classic + all 4 house variants)
// ---------------------------------------------------------------------------

export type TeenPattiCategory = 'TRAIL' | 'PURE_SEQUENCE' | 'SEQUENCE' | 'COLOR' | 'PAIR' | 'HIGH_CARD';

export const TEEN_PATTI_WIN_MATRIX: Readonly<Record<TeenPattiCategory, readonly [number, number]>> = {
  TRAIL: [0.9976, 1.0],
  PURE_SEQUENCE: [0.995, 0.9976],
  SEQUENCE: [0.962, 0.995],
  COLOR: [0.91, 0.962],
  PAIR: [0.74, 0.91],
  HIGH_CARD: [0.0, 0.74],
};

export interface TeenPattiHandStrength {
  category: TeenPattiCategory;
  intraCategory: number;
  headsUpWin: number;
}

const CATEGORY_ORDER: readonly TeenPattiCategory[] = [
  'HIGH_CARD',
  'PAIR',
  'COLOR',
  'SEQUENCE',
  'PURE_SEQUENCE',
  'TRAIL',
];

export function evaluateTeenPattiStrength(
  cards: readonly CardView[],
  variant: TeenPattiVariantId = 'CLASSIC',
  hukamWildCard?: CardView | null
): TeenPattiHandStrength | null {
  const visible = faceUpCards(cards);
  if (visible.length !== 3) return null;

  if (variant !== 'CLASSIC') {
    const res = evaluateTeenPattiVariantHand(visible.map(toProto), {
      variant: TP_VARIANT_MAP[variant],
      hukamRank: hukamWildCard ? (hukamWildCard.rank as number as CardRank) : undefined,
    });
    const catIdx = clamp((res.score >> 12) - 1, 0, CATEGORY_ORDER.length - 1);
    const category = CATEGORY_ORDER[catIdx]!;
    const sub = clamp((res.score & 0xfff) / 0xfff, 0, 1);
    const [lo, hi] = TEEN_PATTI_WIN_MATRIX[category];
    const curve = category === 'HIGH_CARD' ? sub ** 1.4 : sub;
    return { category, intraCategory: sub, headsUpWin: lo + (hi - lo) * curve };
  }

  const ranks = visible.map((c) => c.rank as number).sort((a, b) => b - a);
  const suited = visible.every((c) => c.suit === visible[0]!.suit);
  const [a, b, c] = ranks as [number, number, number];
  const isA23 = a === 14 && b === 3 && c === 2;
  const isRun = (a - b === 1 && b - c === 1) || isA23;
  const runHigh = isA23 ? 15 : a;
  let category: TeenPattiCategory;
  let intra: number;
  if (a === b && b === c) {
    category = 'TRAIL';
    intra = (a - 2) / 12;
  } else if (isRun && suited) {
    category = 'PURE_SEQUENCE';
    intra = (runHigh - 4) / 11;
  } else if (isRun) {
    category = 'SEQUENCE';
    intra = (runHigh - 4) / 11;
  } else if (suited) {
    category = 'COLOR';
    intra = (a * 196 + b * 14 + c - (5 * 196 + 3 * 14 + 2)) / (14 * 196 + 13 * 14 + 11 - (5 * 196 + 3 * 14 + 2));
  } else if (a === b || b === c) {
    category = 'PAIR';
    const pairRank = b;
    const kicker = a === b ? c : a;
    intra = ((pairRank - 2) * 13 + (kicker - 2)) / (12 * 13 + 12);
  } else {
    category = 'HIGH_CARD';
    intra = (a * 196 + b * 14 + c - (5 * 196 + 3 * 14 + 2)) / (14 * 196 + 13 * 14 + 11 - (5 * 196 + 3 * 14 + 2));
  }
  intra = clamp(intra, 0, 1);
  const [lo, hi] = TEEN_PATTI_WIN_MATRIX[category];
  const curve = category === 'HIGH_CARD' ? intra ** 1.6 : intra;
  return { category, intraCategory: intra, headsUpWin: lo + (hi - lo) * curve };
}

export interface TeenPattiContext {
  validActions: readonly TableActionKind[];
  isSeen: boolean;
  cards: readonly CardView[];
  blindTurnsUsed: number;
  maxBlindTurns: number;
  chips: number;
  minBet: number;
  pot: number;
  opponents: number;
  currentStake: number;
  variant?: TeenPattiVariantId;
  hukamWildCard?: CardView | null;
}

export function teenPattiEquity(headsUpWin: number, opponents: number): number {
  return headsUpWin ** Math.max(1, opponents);
}

export function decideTeenPatti(ctx: TeenPattiContext, profile: BotRiskProfile, rng: Rng): BotDecision {
  const risk = RISK_MATRIX[profile];
  const v = ctx.validActions;
  const fold = (reason: string): BotDecision => ({ action: pick(v, 'FOLD') ?? v[0] ?? 'FOLD', reason });
  const canAfford = ctx.chips >= ctx.minBet;

  if (!ctx.isSeen) {
    const blindAvailable = v.includes('CALL_BLIND') && canAfford;
    const wantsPeek =
      !blindAvailable ||
      ctx.blindTurnsUsed >= Math.min(risk.blindTurnsBeforePeek, ctx.maxBlindTurns) ||
      ctx.minBet * 6 > ctx.chips ||
      rng() < (profile === 'CONSERVATIVE' ? 0.6 : 0.12);
    if (wantsPeek && v.includes('PEEK')) return { action: 'PEEK', reason: 'peek before committing more chips' };
    if (blindAvailable) {
      if (v.includes('RAISE_BLIND') && rng() < risk.blindRaiseFrequency) {
        return { action: 'RAISE_BLIND', reason: 'blind pressure raise' };
      }
      return { action: 'CALL_BLIND', reason: 'keep playing blind' };
    }
    if (v.includes('SHOW') && canAfford) return { action: 'SHOW', reason: 'heads-up showdown' };
    return fold('cannot continue blind');
  }

  const strength = evaluateTeenPattiStrength(ctx.cards, ctx.variant, ctx.hukamWildCard);
  const headsUp = strength?.headsUpWin ?? 0.3;
  const equity = clamp(teenPattiEquity(headsUp, ctx.opponents) * risk.confidence, 0, 1);
  const label = strength?.category ?? 'UNKNOWN';
  // Seen bots weigh the price of the next chaal against the pot they're chasing.
  const callPrice = ctx.minBet / Math.max(1, ctx.pot + ctx.minBet);
  const continueBar = Math.max(risk.foldThreshold, callPrice * 0.85);

  if (!canAfford) {
    if (v.includes('SHOW')) return { action: 'SHOW', reason: `short-stacked show with ${label}` };
    return fold(`cannot afford ${ctx.minBet}`);
  }

  if (v.includes('SHOW') && ctx.opponents === 1) {
    if (equity >= risk.raiseThreshold && v.includes('RAISE_CHAAL') && rng() > risk.slowPlayFrequency + 0.35) {
      return { action: 'RAISE_CHAAL', reason: `heads-up value raise with ${label}` };
    }
    if (equity >= continueBar + 0.12) return { action: 'SHOW', reason: `call for show with ${label}` };
    if (rng() < risk.bluffFrequency && v.includes('CHAAL')) return { action: 'CHAAL', reason: 'heads-up bluff chaal' };
    if (equity >= continueBar) return { action: 'SHOW', reason: `marginal show with ${label}` };
    return fold(`weak ${label} heads-up`);
  }

  if (equity >= risk.raiseThreshold) {
    if (v.includes('RAISE_CHAAL') && rng() > risk.slowPlayFrequency) {
      return { action: 'RAISE_CHAAL', reason: `value raise with ${label}` };
    }
    if (v.includes('CHAAL')) return { action: 'CHAAL', reason: `slow-play ${label}` };
  }
  if (equity >= continueBar) {
    if (v.includes('REQUEST_SIDESHOW') && equity < risk.raiseThreshold && rng() < 0.35) {
      return { action: 'REQUEST_SIDESHOW', reason: `sideshow with medium ${label}` };
    }
    if (v.includes('CHAAL')) return { action: 'CHAAL', reason: `chaal with ${label}` };
  }
  if (rng() < risk.bluffFrequency) {
    if (v.includes('RAISE_CHAAL') && rng() < 0.4) return { action: 'RAISE_CHAAL', reason: 'bluff raise' };
    if (v.includes('CHAAL')) return { action: 'CHAAL', reason: 'bluff chaal' };
  }
  return fold(
    callPrice * 0.85 > risk.foldThreshold
      ? `fold ${label} to steep price (${callPrice.toFixed(2)})`
      : `fold weak ${label}`
  );
}

export function decideTeenPattiSideshow(
  ctx: {
    cards: readonly CardView[];
    isSeen: boolean;
    variant?: TeenPattiVariantId;
    hukamWildCard?: CardView | null;
  },
  profile: BotRiskProfile,
  rng: Rng
): boolean {
  const risk = RISK_MATRIX[profile];
  const strength = evaluateTeenPattiStrength(ctx.cards, ctx.variant, ctx.hukamWildCard);
  if (!strength) return rng() < 0.3;
  const threshold = profile === 'CONSERVATIVE' ? 0.82 : profile === 'AGGRESSIVE' ? 0.6 : 0.7;
  if (strength.headsUpWin * risk.confidence >= threshold) return true;
  return rng() < risk.bluffFrequency * 0.5;
}

// ---------------------------------------------------------------------------
// Texas Hold'em (calibrated preflop tiering + position + shove discipline)
// ---------------------------------------------------------------------------

/**
 * Calibrated preflop hole strength (0..1) combining Chen structure with top-end
 * non-linear elevation so AA..QQ, AKs/AKo, AQs and JJ/TT clear opening-raise
 * thresholds across all profiles while preserving strict AA > AKs > JTo > 72o ordering.
 */
export function holdemPreflopStrength(hole: readonly CardView[]): number {
  if (hole.length !== 2) return 0.3;
  const [hi, lo] = [...hole].sort((a, b) => b.rank - a.rank) as [CardView, CardView];
  const chenHigh: Record<number, number> = { 14: 10, 13: 8, 12: 7, 11: 6 };
  let score = chenHigh[hi.rank] ?? hi.rank / 2;
  const pair = hi.rank === lo.rank;
  if (pair) score = Math.max(5, score * 2);
  if (hi.suit === lo.suit) score += 2;
  const gap = hi.rank - lo.rank - 1;
  if (!pair) {
    if (gap === 1) score -= 1;
    else if (gap === 2) score -= 2;
    else if (gap === 3) score -= 4;
    else if (gap >= 4) score -= 5;
    if (gap <= 1 && hi.rank < 12) score += 1;
  }
  const broadway = hi.rank >= 10 && lo.rank >= 10;
  if (broadway && !pair) score += 0.5;

  // Map Chen [-1.5 .. 20] monotonically onto [0.02 .. 0.99] so AA..JJ & AKs/AKo open-raise across profiles.
  if (score >= 16) return clamp(0.95 + ((score - 16) / 4) * 0.04, 0.95, 0.99);
  if (score >= 12) return clamp(0.90 + ((score - 12) / 4) * 0.05, 0.90, 0.95);
  if (score >= 10) return clamp(0.87 + ((score - 10) / 2) * 0.03, 0.87, 0.90);
  if (score >= 7.5) return clamp(0.62 + ((score - 7.5) / 2.5) * 0.25, 0.62, 0.87);
  return clamp(((score + 2) / 9.5) * 0.62, 0.02, 0.62);
}

export type HoldemMadeHand =
  | 'HIGH_CARD'
  | 'ONE_PAIR'
  | 'TWO_PAIR'
  | 'THREE_OF_A_KIND'
  | 'STRAIGHT'
  | 'FLUSH'
  | 'FULL_HOUSE'
  | 'FOUR_OF_A_KIND'
  | 'STRAIGHT_FLUSH';

export const HOLDEM_POSTFLOP_EQUITY: Readonly<Record<HoldemMadeHand, number>> = {
  HIGH_CARD: 0.22,
  ONE_PAIR: 0.55,
  TWO_PAIR: 0.75,
  THREE_OF_A_KIND: 0.84,
  STRAIGHT: 0.9,
  FLUSH: 0.93,
  FULL_HOUSE: 0.97,
  FOUR_OF_A_KIND: 0.995,
  STRAIGHT_FLUSH: 1.0,
};

function hasStraight(ranks: Set<number>): boolean {
  const r = new Set(ranks);
  if (r.has(14)) r.add(1);
  for (let hi = 14; hi >= 5; hi--) {
    let ok = true;
    for (let k = 0; k < 5; k++) if (!r.has(hi - k)) ok = false;
    if (ok) return true;
  }
  return false;
}

export function classifyHoldemHand(cards: readonly CardView[]): HoldemMadeHand {
  const counts = new Map<number, number>();
  const bySuit = new Map<string, number[]>();
  for (const c of cards) {
    counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
    const list = bySuit.get(c.suit) ?? [];
    list.push(c.rank);
    bySuit.set(c.suit, list);
  }
  const flushRanks = [...bySuit.values()].find((l) => l.length >= 5);
  if (flushRanks && hasStraight(new Set(flushRanks))) return 'STRAIGHT_FLUSH';
  const groups = [...counts.values()].sort((a, b) => b - a);
  if (groups[0] === 4) return 'FOUR_OF_A_KIND';
  if (groups[0] === 3 && (groups[1] ?? 0) >= 2) return 'FULL_HOUSE';
  if (flushRanks) return 'FLUSH';
  if (hasStraight(new Set(counts.keys()))) return 'STRAIGHT';
  if (groups[0] === 3) return 'THREE_OF_A_KIND';
  if (groups[0] === 2 && groups[1] === 2) return 'TWO_PAIR';
  if (groups[0] === 2) return 'ONE_PAIR';
  return 'HIGH_CARD';
}

function suitCounts(cards: readonly CardView[]): Map<CardSuitName, number> {
  const m = new Map<CardSuitName, number>();
  for (const c of cards) m.set(c.suit, (m.get(c.suit) ?? 0) + 1);
  return m;
}

function rankSetWithWheel(cards: readonly CardView[]): Set<number> {
  const r = new Set<number>(cards.map((c) => c.rank));
  if (r.has(14)) r.add(1);
  return r;
}

/** True when any 5-rank window holds 4 of its ranks (open-ended or gutshot). */
function hasFourToStraight(cards: readonly CardView[]): boolean {
  const ranks = rankSetWithWheel(cards);
  for (let hi = 14; hi >= 5; hi--) {
    let have = 0;
    for (let k = 0; k < 5; k++) if (ranks.has(hi - k)) have++;
    if (have >= 4) return true;
  }
  return false;
}

/** True for 4 consecutive ranks that can complete at either end (excludes A-2-3-4 and J-Q-K-A). */
function hasOpenEndedDraw(cards: readonly CardView[]): boolean {
  const ranks = rankSetWithWheel(cards);
  for (let lo = 2; lo <= 10; lo++) {
    if (ranks.has(lo) && ranks.has(lo + 1) && ranks.has(lo + 2) && ranks.has(lo + 3)) return true;
  }
  return false;
}

/**
 * Postflop / preflop equity estimate from the seat's own hole cards + public board.
 *
 * Postflop it layers board texture realism on top of the made-hand table:
 *  - Board-playing guard: if hole cards don't change the made-hand category the board already
 *    shows (e.g. 2-3o on 9-9-9 or Q-Q-7-7), equity is capped by hole kicker strength alone unless
 *    the seat holds an overpair, a live flush / straight draw, or genuinely out-ranks a 5-card board.
 *  - Flush / straight danger on pairs & sets, kicker edge on pairs, and combo-draw boosts.
 */
export function holdemEquity(hole: readonly CardView[], board: readonly CardView[], opponents: number): number {
  const opp = Math.max(1, opponents);
  if (board.length === 0) {
    const pre = holdemPreflopStrength(hole);
    return clamp(pre ** (1 + (opp - 1) * 0.35), 0, 1);
  }
  const all = [...hole, ...board];
  const made = classifyHoldemHand(all);
  const boardMade = classifyHoldemHand(board);
  let eq = HOLDEM_POSTFLOP_EQUITY[made];

  const hi = hole.reduce((m, c) => Math.max(m, c.rank), 0);
  const boardTop = Math.max(...board.map((c) => c.rank));
  const holePairs = hole.length === 2 && hole[0]!.rank === hole[1]!.rank;
  const overpair = holePairs && hole[0]!.rank > boardTop;
  const holeSuits = new Set(hole.map((c) => c.suit));
  const drawStreet = board.length < 5;

  // Live draws must actually use a hole card.
  const allSuits = suitCounts(all);
  const boardSuits = suitCounts(board);
  const flushDraw =
    drawStreet && [...allSuits.entries()].some(([suit, n]) => n === 4 && holeSuits.has(suit) && (boardSuits.get(suit) ?? 0) < 4);
  const openEnded = drawStreet && hasOpenEndedDraw(all) && !hasOpenEndedDraw(board);
  const anyStraightDraw = drawStreet && hasFourToStraight(all) && !hasFourToStraight(board);

  if (made === 'ONE_PAIR') {
    const pairedRank = [...all].find((c, i, arr) => arr.findIndex((x) => x.rank === c.rank) !== i)?.rank ?? 0;
    if (holePairs && (hole[0]?.rank ?? 0) > boardTop) eq += 0.15;
    else if (pairedRank === boardTop && hole.some((c) => c.rank === boardTop)) eq += 0.08;
    else if (!hole.some((c) => c.rank === pairedRank)) eq -= 0.2;
  }

  // Board texture danger for pair / two pair / set holdings.
  if (made === 'ONE_PAIR' || made === 'TWO_PAIR' || made === 'THREE_OF_A_KIND') {
    let topSuit: CardSuitName | null = null;
    let topSuitCount = 0;
    for (const [suit, n] of boardSuits) {
      if (n > topSuitCount) {
        topSuit = suit;
        topSuitCount = n;
      }
    }
    const holdsSuit = topSuit !== null && holeSuits.has(topSuit);
    if (topSuitCount >= 4 && !holdsSuit) eq -= 0.14;
    else if (topSuitCount === 3 && !holdsSuit) eq -= 0.05;
  }
  if ((made === 'ONE_PAIR' || made === 'TWO_PAIR') && hasFourToStraight(board)) eq -= 0.12;

  // Kicker edge on pairs.
  if (made === 'ONE_PAIR' || made === 'TWO_PAIR') {
    eq += hi >= 13 ? 0.04 : hi <= 8 ? -0.05 : 0;
  }

  // Draw equity.
  if (made === 'HIGH_CARD' && drawStreet) {
    if (flushDraw) eq += 0.15;
    if (anyStraightDraw) eq += 0.1;
  } else if (made === 'ONE_PAIR' && (flushDraw || openEnded)) {
    eq += 0.12;
  }

  // Board-playing guard: hole cards didn't improve the board's own made hand.
  if (made === boardMade) {
    let improvesFiveCardBoard = false;
    if (board.length >= 5 && HOLDEM_POSTFLOP_EQUITY[made] >= HOLDEM_POSTFLOP_EQUITY.STRAIGHT) {
      // A higher flush card, straight extension or bigger boat genuinely beats the board.
      improvesFiveCardBoard = evaluateHoldem7Cards(all.map(toProto)).score > evaluateHoldem7Cards(board.map(toProto)).score;
    }
    if (!overpair && !flushDraw && !anyStraightDraw && !improvesFiveCardBoard) {
      const kickerCap = hi >= 14 ? 0.3 : hi >= 12 ? 0.25 : 0.2;
      eq = Math.min(eq, kickerCap);
    }
  }

  return clamp(eq ** (1 + (opp - 1) * 0.5), 0, 1);
}

export interface HoldemContext {
  validActions: readonly TableActionKind[];
  hole: readonly CardView[];
  board: readonly CardView[];
  pot: number;
  toCall: number;
  chips: number;
  roundBet: number;
  minBet: number;
  maxBet: number;
  bigBlind: number;
  opponents: number;
  /** Optional late-position indicator (cutoff / button): opens slightly wider & c-bets more. */
  inPosition?: boolean;
}

export function decideHoldem(ctx: HoldemContext, profile: BotRiskProfile, rng: Rng): BotDecision {
  const risk = RISK_MATRIX[profile];
  const v = ctx.validActions;
  const posEdge = ctx.inPosition === true ? 0.05 : ctx.inPosition === false ? -0.03 : 0;
  const rawEquity = holdemEquity(ctx.hole, ctx.board, ctx.opponents);
  const equity = clamp(rawEquity * risk.confidence + posEdge, 0, 1);
  const potOdds = ctx.toCall > 0 ? ctx.toCall / (ctx.pot + ctx.toCall) : 0;
  const street =
    ctx.board.length === 0 ? 'preflop' : ctx.board.length === 3 ? 'flop' : ctx.board.length === 4 ? 'turn' : 'river';

  const sizeTarget = (fraction: number): number => {
    const openOrIso = street === 'preflop' && ctx.toCall <= ctx.bigBlind
      ? ctx.bigBlind * (2.5 + Math.min(2, ctx.opponents * 0.5))
      : ctx.roundBet + ctx.toCall + Math.round((ctx.pot + ctx.toCall) * fraction);
    const base = Math.max(ctx.minBet, Math.round(openOrIso));
    const bb = Math.max(1, ctx.bigBlind);
    const rounded = Math.ceil(base / bb) * bb;
    return clamp(rounded, ctx.minBet, ctx.maxBet);
  };
  const aggressive = (fraction: number, reason: string): BotDecision | null => {
    const kind = pick(v, ctx.toCall === 0 ? 'BET' : 'RAISE', 'RAISE', 'BET');
    if (!kind) return null;
    const target = sizeTarget(fraction);
    if (target >= ctx.maxBet && v.includes('ALL_IN')) return { action: 'ALL_IN', reason: `${reason} (all-in)` };
    return { action: kind, amount: target, reason };
  };
  const passive = (reason: string): BotDecision => {
    if (ctx.toCall === 0) return { action: pick(v, 'CHECK') ?? 'CHECK', reason };
    if (v.includes('CALL')) return { action: 'CALL', reason };
    if (v.includes('ALL_IN')) return { action: 'ALL_IN', reason: `${reason} (call all-in)` };
    return { action: 'FOLD', reason };
  };

  // Shove / overbet discipline: prevent stations from paying off massive jams with junk or thin draws.
  const facingLargeJam =
    ctx.toCall > ctx.bigBlind * 6 &&
    (ctx.toCall >= ctx.chips * 0.6 || ctx.toCall >= Math.max(ctx.pot * 1.4, ctx.bigBlind * 15));
  if (facingLargeJam) {
    if (street === 'preflop' && rawEquity < (profile === 'CONSERVATIVE' ? 0.78 : 0.72)) {
      return { action: pick(v, 'FOLD') ?? 'FOLD', reason: `preflop fold vs jam (equity ${rawEquity.toFixed(2)})` };
    }
    if (street !== 'preflop') {
      const made = classifyHoldemHand([...ctx.hole, ...ctx.board]);
      if (made === 'HIGH_CARD' && rawEquity < 0.45) {
        return { action: pick(v, 'FOLD') ?? 'FOLD', reason: `${street} fold high card vs jam` };
      }
      if (made === 'ONE_PAIR' && ctx.toCall > ctx.pot * 1.6 && rawEquity < 0.68) {
        return { action: pick(v, 'FOLD') ?? 'FOLD', reason: `${street} fold one pair vs overbet jam` };
      }
    }
  }

  // Monsters: shove sometimes when aggressive or low SPR, otherwise extract value.
  if (equity >= 0.92 && v.includes('ALL_IN') && (profile === 'AGGRESSIVE' || ctx.chips <= ctx.pot)) {
    if (rng() < (profile === 'AGGRESSIVE' ? 0.45 : 0.2)) return { action: 'ALL_IN', reason: `${street} monster shove` };
  }
  if (equity >= risk.raiseThreshold) {
    if (rng() < risk.slowPlayFrequency) return passive(`${street} slow-play`);
    const d = aggressive(risk.betSizing, `${street} value bet`);
    if (d) return d;
    return passive(`${street} value call`);
  }
  // Checked to us: fire positional continuation stabs cleanly.
  if (ctx.toCall === 0) {
    const stabFreq = risk.bluffFrequency + (ctx.inPosition ? 0.14 : 0);
    if (rng() < stabFreq) {
      const d = aggressive(risk.betSizing * 0.6, `${street} bluff stab`);
      if (d) return d;
    }
    return passive(`${street} check`);
  }
  const callMargin = profile === 'CONSERVATIVE' ? 0.08 : profile === 'AGGRESSIVE' ? -0.03 : 0.02;
  if (equity >= potOdds + callMargin && equity >= risk.foldThreshold * 0.7) {
    return passive(`${street} call (equity ${equity.toFixed(2)} vs odds ${potOdds.toFixed(2)})`);
  }
  if (!facingLargeJam && rng() < risk.bluffFrequency * 0.6) {
    const d = aggressive(risk.betSizing, `${street} bluff raise`);
    if (d) return d;
  }
  if (potOdds < 0.12 && equity > 0.2 && v.includes('CALL')) return { action: 'CALL', reason: `${street} cheap call` };
  return { action: pick(v, 'FOLD') ?? 'FOLD', reason: `${street} fold (equity ${equity.toFixed(2)})` };
}

// ---------------------------------------------------------------------------
// Blackjack
// ---------------------------------------------------------------------------

type BjMove = 'H' | 'S' | 'D' | 'Ds' | 'P';

const DEALER_COLS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

function row(spec: string): BjMove[] {
  return spec.split(' ') as BjMove[];
}

export const BJ_HARD_MATRIX: Readonly<Record<number, readonly BjMove[]>> = {
  8: row('H H H H H H H H H H'),
  9: row('H D D D D H H H H H'),
  10: row('D D D D D D D D H H'),
  11: row('D D D D D D D D D D'),
  12: row('H H S S S H H H H H'),
  13: row('S S S S S H H H H H'),
  14: row('S S S S S H H H H H'),
  15: row('S S S S S H H H H H'),
  16: row('S S S S S H H H H H'),
  17: row('S S S S S S S S S S'),
};

export const BJ_SOFT_MATRIX: Readonly<Record<number, readonly BjMove[]>> = {
  13: row('H H H D D H H H H H'),
  14: row('H H H D D H H H H H'),
  15: row('H H D D D H H H H H'),
  16: row('H H D D D H H H H H'),
  17: row('H D D D D H H H H H'),
  18: row('Ds Ds Ds Ds Ds S S H H H'),
  19: row('S S S S S S S S S S'),
  20: row('S S S S S S S S S S'),
};

export const BJ_PAIR_MATRIX: Readonly<Record<number, readonly BjMove[]>> = {
  2: row('P P P P P P H H H H'),
  3: row('P P P P P P H H H H'),
  4: row('H H H P P H H H H H'),
  5: row('D D D D D D D D H H'),
  6: row('P P P P P H H H H H'),
  7: row('P P P P P P H H H H'),
  8: row('P P P P P P P P P P'),
  9: row('P P P P P S P P S S'),
  10: row('S S S S S S S S S S'),
  11: row('P P P P P P P P P P'),
};

export function bjCardValue(rank: number): number {
  if (rank === 14) return 11;
  if (rank >= 10) return 10;
  return rank;
}

export function bjHandTotal(cards: readonly CardView[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    const v = bjCardValue(c.rank);
    total += v;
    if (v === 11) aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

export interface BlackjackContext {
  validActions: readonly TableActionKind[];
  hand: readonly CardView[];
  dealerUp: CardView | null;
  chips: number;
  bet: number;
  insurancePhase: boolean;
}

export function basicStrategyMove(hand: readonly CardView[], dealerUp: CardView): BjMove {
  const up = bjCardValue(dealerUp.rank);
  const col = DEALER_COLS.indexOf(up as (typeof DEALER_COLS)[number]);
  const { total, soft } = bjHandTotal(hand);
  if (hand.length === 2 && bjCardValue(hand[0]!.rank) === bjCardValue(hand[1]!.rank)) {
    const m = BJ_PAIR_MATRIX[bjCardValue(hand[0]!.rank)]?.[col];
    if (m === 'P') return 'P';
    if (m === 'D' || m === 'S') return m;
  }
  if (soft && total >= 13 && total <= 20) return BJ_SOFT_MATRIX[total]![col]!;
  if (soft && total >= 21) return 'S';
  if (total <= 8) return 'H';
  if (total >= 17) return 'S';
  return BJ_HARD_MATRIX[total]![col]!;
}

export function decideBlackjack(ctx: BlackjackContext, profile: BotRiskProfile, rng: Rng): BotDecision {
  const v = ctx.validActions;
  const risk = RISK_MATRIX[profile];
  if (ctx.insurancePhase) {
    const { total } = bjHandTotal(ctx.hand);
    const strongHand = total >= 20;
    const p = risk.insuranceFrequency * (strongHand ? 2 : 1);
    if (v.includes('BJ_INSURANCE') && rng() < p) return { action: 'BJ_INSURANCE', reason: 'insure against dealer blackjack' };
    return { action: 'BJ_DECLINE_INSURANCE', reason: 'decline insurance' };
  }
  if (!ctx.dealerUp) return { action: pick(v, 'BJ_STAND') ?? 'BJ_STAND', reason: 'no dealer card visible' };

  const up = bjCardValue(ctx.dealerUp.rank);
  const { total, soft } = bjHandTotal(ctx.hand);
  let move = basicStrategyMove(ctx.hand, ctx.dealerUp);
  const canDouble = v.includes('BJ_DOUBLE');
  const canSplit = v.includes('BJ_SPLIT');

  if (profile === 'AGGRESSIVE') {
    if (move !== 'P' && !soft && total >= 12 && total <= 16 && (up >= 7 || (total <= 13 && rng() < 0.5))) move = 'H';
    if (move !== 'P' && !soft && total >= 8 && total <= 11 && ctx.hand.length === 2 && (total >= 9 || up === 5 || up === 6)) move = 'D';
    if (soft && total >= 13 && total <= 18 && up >= 3 && up <= 6 && ctx.hand.length === 2) move = 'D';
  } else if (profile === 'CONSERVATIVE') {
    if (!soft && total >= 12 && total <= 16 && (up <= 6 || total >= 15)) move = 'S';
    if ((move === 'D' || move === 'Ds') && !(total === 10 || total === 11) && !soft) move = 'H';
    if (move === 'Ds') move = 'S';
    if (move === 'D' && soft) move = 'H';
    if (move === 'P') {
      const pairVal = bjCardValue(ctx.hand[0]!.rank);
      if (pairVal !== 11 && pairVal !== 8) move = total >= 12 ? 'S' : 'H';
    }
  } else if (profile === 'BLUFFER') {
    if (move === 'H' && ctx.hand.length === 2 && total >= 8 && total <= 12 && rng() < 0.15) move = 'D';
  }

  if (move === 'P') {
    if (canSplit) return { action: 'BJ_SPLIT', reason: `split pair vs ${up}` };
    move = total >= 17 || (total >= 12 && up <= 6) ? 'S' : 'H';
  }
  if (move === 'D' || move === 'Ds') {
    if (canDouble) return { action: 'BJ_DOUBLE', reason: `double ${soft ? 'soft' : 'hard'} ${total} vs ${up}` };
    move = move === 'Ds' ? 'S' : 'H';
  }
  if (total >= 21) move = 'S';
  if (move === 'H' && v.includes('BJ_HIT')) return { action: 'BJ_HIT', reason: `hit ${soft ? 'soft' : 'hard'} ${total} vs ${up}` };
  return { action: pick(v, 'BJ_STAND') ?? 'BJ_STAND', reason: `stand ${soft ? 'soft' : 'hard'} ${total} vs ${up}` };
}

export function decideBlackjackBet(
  ctx: { chips: number; minBet: number; maxBet: number },
  profile: BotRiskProfile,
  rng: Rng
): number {
  if (ctx.chips < ctx.minBet) return 0;
  const [lo, hi] = RISK_MATRIX[profile].bjBetMultiplier;
  let mult = lo + (hi - lo) * rng();
  if (profile === 'BLUFFER' && rng() < 0.1) mult *= 2;
  const raw = Math.round((ctx.minBet * mult) / ctx.minBet) * ctx.minBet;
  const cap = Math.max(ctx.minBet, Math.floor(ctx.chips / 4));
  return clamp(raw, ctx.minBet, Math.min(ctx.maxBet, cap, ctx.chips));
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function thinkDelayMs(minMs: number, maxMs: number, rng: Rng, weight = 0.5): number {
  const lo = Math.max(0, Math.min(minMs, maxMs));
  const hi = Math.max(lo, maxMs);
  const r = clamp(rng() * 0.7 + clamp(weight, 0, 1) * 0.3, 0, 1);
  return Math.round(lo + (hi - lo) * r);
}
