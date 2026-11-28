import type { BotRiskProfile, CardView, TableActionKind } from '@velvet-noir/shared-events';

/**
 * Velvet Noir NPC opponent engine.
 *
 * Pure, deterministic-given-an-RNG decision functions for the House Regulars. Every
 * function only sees what a real player in that seat could see (its own revealed
 * cards, the public board, the pot and the legal actions from `turn_prompt`), so the
 * bots never cheat by peeking at the deck or other seats.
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
}

export const HOUSE_REGULARS: readonly HouseRegular[] = [
  {
    slug: 'dex-romano',
    displayName: "Dex 'The Hammer' Romano",
    avatarPreset: 'pinstripe',
    profile: 'AGGRESSIVE',
    xpLevel: 18,
    tagline: 'Never met a pot he would not push.',
  },
  {
    slug: 'silas-crane',
    displayName: 'Silas Crane',
    avatarPreset: 'trenchcoat',
    profile: 'CONSERVATIVE',
    xpLevel: 11,
    tagline: 'Folds nine hands, wins the tenth.',
  },
  {
    slug: 'vivienne-marlowe',
    displayName: "Vivienne 'Velvet' Marlowe",
    avatarPreset: 'cocktail-dress',
    profile: 'BLUFFER',
    xpLevel: 14,
    tagline: 'Her smile is the only tell, and it lies.',
  },
  {
    slug: 'nico-vane',
    displayName: 'Nico Vane',
    avatarPreset: 'fedora',
    profile: 'AGGRESSIVE',
    xpLevel: 7,
    tagline: 'Young money, louder chips.',
  },
  {
    slug: 'judge-pryce',
    displayName: 'Judge Harlan Pryce',
    avatarPreset: 'tuxedo',
    profile: 'CONSERVATIVE',
    xpLevel: 22,
    tagline: 'Weighs every bet like a verdict.',
  },
  {
    slug: 'ruby-okafor',
    displayName: 'Madame Ruby Okafor',
    avatarPreset: 'feather-boa',
    profile: 'BLUFFER',
    xpLevel: 16,
    tagline: 'Plays the player, never the cards.',
  },
];

// ---------------------------------------------------------------------------
// Risk profile matrix
// ---------------------------------------------------------------------------

export interface RiskParams {
  /** Multiplies hand equity before comparing to thresholds (>1 overrates hands). */
  confidence: number;
  /** Below this adjusted equity the bot gives up (absent a bluff). */
  foldThreshold: number;
  /** Above this adjusted equity the bot raises. */
  raiseThreshold: number;
  /** Probability of betting / raising with a weak hand. */
  bluffFrequency: number;
  /** Probability of slow-playing a monster by just calling. */
  slowPlayFrequency: number;
  /** Fraction of the pot used for value bets. */
  betSizing: number;
  /** Teen Patti: blind turns the bot is happy to play before peeking. */
  blindTurnsBeforePeek: number;
  /** Teen Patti: per-turn chance of raising while still blind. */
  blindRaiseFrequency: number;
  /** Blackjack: base bet as a multiple of the table minimum [min, max]. */
  bjBetMultiplier: readonly [number, number];
  /** Blackjack: base chance of taking insurance. */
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
  /** Human-readable rationale (handy for logs and tests). */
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

// ---------------------------------------------------------------------------
// Teen Patti
// ---------------------------------------------------------------------------

export type TeenPattiCategory = 'TRAIL' | 'PURE_SEQUENCE' | 'SEQUENCE' | 'COLOR' | 'PAIR' | 'HIGH_CARD';

/** Probability a hand of this category beats ONE random opponent hand (3-card frequencies). */
export const TEEN_PATTI_WIN_MATRIX: Readonly<Record<TeenPattiCategory, readonly [number, number]>> = {
  // [win prob with the weakest hand of the category, with the strongest]
  TRAIL: [0.9976, 1.0],
  PURE_SEQUENCE: [0.995, 0.9976],
  SEQUENCE: [0.962, 0.995],
  COLOR: [0.91, 0.962],
  PAIR: [0.74, 0.91],
  HIGH_CARD: [0.0, 0.74],
};

export interface TeenPattiHandStrength {
  category: TeenPattiCategory;
  /** 0..1 position inside its category. */
  intraCategory: number;
  /** Win probability heads-up vs one random hand. */
  headsUpWin: number;
}

export function evaluateTeenPattiStrength(cards: readonly CardView[]): TeenPattiHandStrength | null {
  const visible = faceUpCards(cards);
  if (visible.length !== 3) return null;
  const ranks = visible.map((c) => c.rank as number).sort((a, b) => b - a);
  const suited = visible.every((c) => c.suit === visible[0].suit);
  const [a, b, c] = ranks;
  const isA23 = a === 14 && b === 3 && c === 2;
  const isRun = (a - b === 1 && b - c === 1) || isA23;
  const runHigh = isA23 ? 15 : a; // A-2-3 is the second-best run in most parlours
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
    // 5-3-2 is the weakest high card, A-K-J the strongest (A-K-Q is a sequence).
    intra = (a * 196 + b * 14 + c - (5 * 196 + 3 * 14 + 2)) / (14 * 196 + 13 * 14 + 11 - (5 * 196 + 3 * 14 + 2));
  }
  intra = clamp(intra, 0, 1);
  const [lo, hi] = TEEN_PATTI_WIN_MATRIX[category];
  // High-card equity is very convex: most high-card hands lose to anything paired.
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
  /** Chips required for the cheapest staying action (blind stake or 2x for seen). */
  minBet: number;
  pot: number;
  /** Live opponents still in the hand. */
  opponents: number;
  /** Current blind stake on the table. */
  currentStake: number;
}

/** Equity vs N opponents ~ heads-up equity ^ N (independent-ish 3-card hands). */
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
      // Big stakes relative to stack make even blind gamblers curious.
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

  const strength = evaluateTeenPattiStrength(ctx.cards);
  const headsUp = strength?.headsUpWin ?? 0.3;
  const equity = clamp(teenPattiEquity(headsUp, ctx.opponents) * risk.confidence, 0, 1);
  const label = strength?.category ?? 'UNKNOWN';

  if (!canAfford) {
    if (v.includes('SHOW')) return { action: 'SHOW', reason: `short-stacked show with ${label}` };
    return fold(`cannot afford ${ctx.minBet}`);
  }

  // Heads-up: decide between showing down and pressing.
  if (v.includes('SHOW') && ctx.opponents === 1) {
    if (equity >= risk.raiseThreshold && v.includes('RAISE_CHAAL') && rng() > risk.slowPlayFrequency + 0.35) {
      return { action: 'RAISE_CHAAL', reason: `heads-up value raise with ${label}` };
    }
    if (equity >= risk.foldThreshold + 0.12) return { action: 'SHOW', reason: `call for show with ${label}` };
    if (rng() < risk.bluffFrequency && v.includes('CHAAL')) return { action: 'CHAAL', reason: 'heads-up bluff chaal' };
    if (equity >= risk.foldThreshold) return { action: 'SHOW', reason: `marginal show with ${label}` };
    return fold(`weak ${label} heads-up`);
  }

  if (equity >= risk.raiseThreshold) {
    if (v.includes('RAISE_CHAAL') && rng() > risk.slowPlayFrequency) {
      return { action: 'RAISE_CHAAL', reason: `value raise with ${label}` };
    }
    if (v.includes('CHAAL')) return { action: 'CHAAL', reason: `slow-play ${label}` };
  }
  if (equity >= risk.foldThreshold) {
    // Middling hands like to narrow the field via sideshow.
    if (v.includes('REQUEST_SIDESHOW') && equity < risk.raiseThreshold && rng() < 0.35) {
      return { action: 'REQUEST_SIDESHOW', reason: `sideshow with medium ${label}` };
    }
    if (v.includes('CHAAL')) return { action: 'CHAAL', reason: `chaal with ${label}` };
  }
  if (rng() < risk.bluffFrequency) {
    if (v.includes('RAISE_CHAAL') && rng() < 0.4) return { action: 'RAISE_CHAAL', reason: 'bluff raise' };
    if (v.includes('CHAAL')) return { action: 'CHAAL', reason: 'bluff chaal' };
  }
  return fold(`fold weak ${label}`);
}

/** Sideshow response: accept when our seen hand is likely to beat the requester's. */
export function decideTeenPattiSideshow(
  ctx: { cards: readonly CardView[]; isSeen: boolean },
  profile: BotRiskProfile,
  rng: Rng
): boolean {
  const risk = RISK_MATRIX[profile];
  const strength = evaluateTeenPattiStrength(ctx.cards);
  if (!strength) return rng() < 0.3;
  // Requesters tend to hold medium hands, so demand a bit more than coin-flip.
  const threshold = profile === 'CONSERVATIVE' ? 0.82 : profile === 'AGGRESSIVE' ? 0.6 : 0.7;
  if (strength.headsUpWin * risk.confidence >= threshold) return true;
  return rng() < risk.bluffFrequency * 0.5;
}

// ---------------------------------------------------------------------------
// Texas Hold'em
// ---------------------------------------------------------------------------

/**
 * Preflop hole strength (0..1) blending pair / suited / broadway / connectedness —
 * a normalised Chen-formula style matrix.
 */
export function holdemPreflopStrength(hole: readonly CardView[]): number {
  if (hole.length !== 2) return 0.3;
  const [hi, lo] = [...hole].sort((a, b) => b.rank - a.rank);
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
    if (gap <= 1 && hi.rank < 12) score += 1; // connected, straight potential
  }
  const broadway = hi.rank >= 10 && lo.rank >= 10;
  if (broadway && !pair) score += 0.5;
  // Chen scores span roughly [-1, 20].
  return clamp((score + 1) / 21, 0, 1);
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

/** Approximate equity of each made-hand category on the flop..river vs one opponent. */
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

/** Equity estimate for hole + board (made hand, kicker / overpair nuance, draws). */
export function holdemEquity(hole: readonly CardView[], board: readonly CardView[], opponents: number): number {
  const opp = Math.max(1, opponents);
  if (board.length === 0) {
    const pre = holdemPreflopStrength(hole);
    // Multiway pots dilute preflop equity less steeply than postflop.
    return clamp(pre ** (1 + (opp - 1) * 0.35), 0, 1);
  }
  const all = [...hole, ...board];
  const made = classifyHoldemHand(all);
  const boardMade = classifyHoldemHand(board);
  let eq = HOLDEM_POSTFLOP_EQUITY[made];
  // Playing the board does not count.
  if (made === boardMade && board.length >= 5) eq = Math.min(eq, 0.35);
  if (made === 'ONE_PAIR') {
    const boardTop = Math.max(...board.map((c) => c.rank));
    const holePairs = hole[0]?.rank === hole[1]?.rank;
    const pairedRank = [...all].find((c, i, arr) => arr.findIndex((x) => x.rank === c.rank) !== i)?.rank ?? 0;
    if (holePairs && (hole[0]?.rank ?? 0) > boardTop) eq += 0.15; // overpair
    else if (pairedRank === boardTop && hole.some((c) => c.rank === boardTop)) eq += 0.08; // top pair
    else if (!hole.some((c) => c.rank === pairedRank)) eq -= 0.2; // board pair only
  }
  if (made === 'HIGH_CARD' && board.length < 5) {
    const suits = new Map<string, number>();
    for (const c of all) suits.set(c.suit, (suits.get(c.suit) ?? 0) + 1);
    if ([...suits.values()].some((n) => n === 4)) eq += 0.15; // flush draw
    const ranks = new Set<number>(all.map((c) => c.rank));
    for (let hi = 14; hi >= 5; hi--) {
      let have = 0;
      for (let k = 0; k < 5; k++) if (ranks.has(hi - k) || (hi - k === 1 && ranks.has(14))) have++;
      if (have === 4) {
        eq += 0.1; // straight draw
        break;
      }
    }
  }
  return clamp(eq ** (1 + (opp - 1) * 0.5), 0, 1);
}

export interface HoldemContext {
  validActions: readonly TableActionKind[];
  hole: readonly CardView[];
  board: readonly CardView[];
  pot: number;
  /** Chips needed to call. */
  toCall: number;
  chips: number;
  /** Seat's chips already in this street. */
  roundBet: number;
  /** Minimum legal BET / RAISE target (total street bet). */
  minBet: number;
  /** Maximum legal BET / RAISE target (all-in level). */
  maxBet: number;
  bigBlind: number;
  opponents: number;
}

export function decideHoldem(ctx: HoldemContext, profile: BotRiskProfile, rng: Rng): BotDecision {
  const risk = RISK_MATRIX[profile];
  const v = ctx.validActions;
  const equity = clamp(holdemEquity(ctx.hole, ctx.board, ctx.opponents) * risk.confidence, 0, 1);
  const potOdds = ctx.toCall > 0 ? ctx.toCall / (ctx.pot + ctx.toCall) : 0;
  const street = ctx.board.length === 0 ? 'preflop' : ctx.board.length === 3 ? 'flop' : ctx.board.length === 4 ? 'turn' : 'river';

  const sizeTarget = (fraction: number): number => {
    const base = Math.max(ctx.minBet, ctx.roundBet + ctx.toCall + Math.round((ctx.pot + ctx.toCall) * fraction));
    // Round to big blinds for natural-looking bets.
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

  // Monsters: shove sometimes when aggressive, otherwise build the pot.
  if (equity >= 0.92 && v.includes('ALL_IN') && (profile === 'AGGRESSIVE' || ctx.chips <= ctx.pot)) {
    if (rng() < (profile === 'AGGRESSIVE' ? 0.45 : 0.2)) return { action: 'ALL_IN', reason: `${street} monster shove` };
  }
  if (equity >= risk.raiseThreshold) {
    if (rng() < risk.slowPlayFrequency) return passive(`${street} slow-play`);
    const d = aggressive(risk.betSizing, `${street} value bet`);
    if (d) return d;
    return passive(`${street} value call`);
  }
  // Pot-odds call / free check.
  if (ctx.toCall === 0) {
    if (rng() < risk.bluffFrequency) {
      const d = aggressive(risk.betSizing * 0.6, `${street} bluff stab`);
      if (d) return d;
    }
    return passive(`${street} check`);
  }
  const callMargin = profile === 'CONSERVATIVE' ? 0.08 : profile === 'AGGRESSIVE' ? -0.03 : 0.02;
  if (equity >= potOdds + callMargin && equity >= risk.foldThreshold * 0.7) {
    return passive(`${street} call (equity ${equity.toFixed(2)} vs odds ${potOdds.toFixed(2)})`);
  }
  if (rng() < risk.bluffFrequency * 0.6) {
    const d = aggressive(risk.betSizing, `${street} bluff raise`);
    if (d) return d;
  }
  // Cheap calls versus big pots stay in even with thin equity.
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

/** Hard totals (rows 5..17+) vs dealer up-card 2..A. */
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

/** Soft totals A+2 (13) .. A+9 (20). */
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

/** Pairs by card value (2..11 where 11 = aces). 'P' = split, else fall back to totals. */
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
  /** INSURANCE phase prompt. */
  insurancePhase: boolean;
}

/** Pure basic-strategy lookup (no risk adjustment). */
export function basicStrategyMove(hand: readonly CardView[], dealerUp: CardView): BjMove {
  const up = bjCardValue(dealerUp.rank);
  const col = DEALER_COLS.indexOf(up as (typeof DEALER_COLS)[number]);
  const { total, soft } = bjHandTotal(hand);
  if (hand.length === 2 && bjCardValue(hand[0].rank) === bjCardValue(hand[1].rank)) {
    const m = BJ_PAIR_MATRIX[bjCardValue(hand[0].rank)]?.[col];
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
    // Hits borderline stiffs and doubles wider.
    if (!soft && total >= 12 && total <= 16 && (up >= 7 || (total <= 13 && rng() < 0.5))) move = 'H';
    if (!soft && total >= 8 && total <= 11 && ctx.hand.length === 2 && (total >= 9 || up === 5 || up === 6)) move = 'D';
    if (soft && total >= 13 && total <= 18 && up >= 3 && up <= 6 && ctx.hand.length === 2) move = 'D';
  } else if (profile === 'CONSERVATIVE') {
    // Stands early on stiff hands and only doubles the best spots.
    if (!soft && total >= 12 && total <= 16 && (up <= 6 || total >= 15)) move = 'S';
    if ((move === 'D' || move === 'Ds') && !(total === 10 || total === 11) && !soft) move = 'H';
    if (move === 'Ds') move = 'S';
    if (move === 'D' && soft) move = 'H';
    if (move === 'P') {
      const pairVal = bjCardValue(ctx.hand[0].rank);
      if (pairVal !== 11 && pairVal !== 8) move = total >= 12 ? 'S' : 'H';
    }
  } else if (profile === 'BLUFFER') {
    // Mostly by the book, with an occasional flashy double.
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

/** Wager size for the next blackjack round, by risk profile. */
export function decideBlackjackBet(
  ctx: { chips: number; minBet: number; maxBet: number },
  profile: BotRiskProfile,
  rng: Rng
): number {
  if (ctx.chips < ctx.minBet) return 0;
  const [lo, hi] = RISK_MATRIX[profile].bjBetMultiplier;
  let mult = lo + (hi - lo) * rng();
  // Bluffers occasionally fire a huge "statement" bet.
  if (profile === 'BLUFFER' && rng() < 0.1) mult *= 2;
  const raw = Math.round((ctx.minBet * mult) / ctx.minBet) * ctx.minBet;
  // Never risk more than a quarter of the stack on one hand.
  const cap = Math.max(ctx.minBet, Math.floor(ctx.chips / 4));
  return clamp(raw, ctx.minBet, Math.min(ctx.maxBet, cap, ctx.chips));
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

/** Mulberry32 seeded RNG for reproducible bot behaviour in tests. */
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

/** Realistic think time: harder decisions (more chips at stake) take longer. */
export function thinkDelayMs(minMs: number, maxMs: number, rng: Rng, weight = 0.5): number {
  const lo = Math.max(0, Math.min(minMs, maxMs));
  const hi = Math.max(lo, maxMs);
  const r = clamp(rng() * 0.7 + clamp(weight, 0, 1) * 0.3, 0, 1);
  return Math.round(lo + (hi - lo) * r);
}
