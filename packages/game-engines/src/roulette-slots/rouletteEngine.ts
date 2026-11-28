import {
  EvtRouletteSnapshot,
  RejectionCode,
  RouletteBetEntry,
  RouletteBetType,
} from '@velvet-noir/shared-protocol';
import {
  HmacSha512DigestStream,
  SeatClientSeedInput,
  concatenateClientSeeds,
  generateServerSeed,
  sanitizeClientSeed,
} from '../crypto/provablyFairShuffle';

export interface RouletteTableConfig {
  tableId: string;
  maxPlayers: number;
  minBet: number;
  maxBet: number;
  bettingWindowMs: number;
}

export const DEFAULT_ROULETTE_CONFIG: RouletteTableConfig = {
  tableId: 'roulette-1',
  maxPlayers: 8,
  minBet: 10,
  maxBet: 5000,
  bettingWindowMs: 20_000,
};

export type RoulettePhase = 'BETTING' | 'SPINNING' | 'SETTLEMENT';

export interface InternalRouletteBet {
  playerId: string;
  betType: RouletteBetType;
  numbers: number[];
  amount: number;
  payout: number;
}

export interface RouletteTableState {
  config: RouletteTableConfig;
  phase: RoulettePhase;
  roundId: string;
  nonce: number;
  bettingExpiresAtMs: number;
  serverSeedHex: string;
  serverSeedHash: string;
  clientSeeds: SeatClientSeedInput[];
  bets: InternalRouletteBet[];
  winningNumber: number;
  winningColor: 'RED' | 'BLACK' | 'GREEN' | '';
  houseNetChips: number;
  updatedAtMs: number;
}

export type RouletteResult<T = void> =
  | { ok: true; state: RouletteTableState; value: T }
  | { ok: false; code: RejectionCode; message: string };

export const ROULETTE_RED_NUMBERS = new Set<number>([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export function getRouletteColor(num: number): 'RED' | 'BLACK' | 'GREEN' {
  if (num === 0) return 'GREEN';
  return ROULETTE_RED_NUMBERS.has(num) ? 'RED' : 'BLACK';
}

function isValidRouletteNumber(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n <= 36;
}

function areAdjacentOnLayout(a: number, b: number): boolean {
  if (a === b) return false;
  if (a === 0 || b === 0) {
    const other = a === 0 ? b : a;
    return other === 1 || other === 2 || other === 3;
  }
  const colA = (a - 1) % 3;
  const rowA = Math.floor((a - 1) / 3);
  const colB = (b - 1) % 3;
  const rowB = Math.floor((b - 1) / 3);
  return Math.abs(colA - colB) + Math.abs(rowA - rowB) === 1;
}

export function validateRouletteBet(
  betType: RouletteBetType,
  numbers: readonly number[]
): { valid: boolean; normalizedNumbers: number[]; multiplier: number; reason?: string } {
  const unique = Array.from(new Set(numbers)).sort((a, b) => a - b);
  if (unique.some((n) => !isValidRouletteNumber(n))) {
    return { valid: false, normalizedNumbers: [], multiplier: 0, reason: 'Number out of 0..36 range' };
  }

  switch (betType) {
    case RouletteBetType.STRAIGHT:
      if (unique.length !== 1) {
        return { valid: false, normalizedNumbers: [], multiplier: 0, reason: 'Straight bet requires 1 number' };
      }
      return { valid: true, normalizedNumbers: unique, multiplier: 35 };

    case RouletteBetType.SPLIT:
      if (unique.length !== 2 || !areAdjacentOnLayout(unique[0], unique[1])) {
        return { valid: false, normalizedNumbers: [], multiplier: 0, reason: 'Split bet requires 2 adjacent numbers' };
      }
      return { valid: true, normalizedNumbers: unique, multiplier: 17 };

    case RouletteBetType.STREET: {
      if (unique.length !== 3) {
        return { valid: false, normalizedNumbers: [], multiplier: 0, reason: 'Street bet requires 3 numbers' };
      }
      const [n1, n2, n3] = unique;
      const isZeroStreet =
        (n1 === 0 && n2 === 1 && n3 === 2) || (n1 === 0 && n2 === 2 && n3 === 3);
      const isRowStreet = n1 >= 1 && n1 % 3 === 1 && n2 === n1 + 1 && n3 === n1 + 2;
      if (!isZeroStreet && !isRowStreet) {
        return { valid: false, normalizedNumbers: [], multiplier: 0, reason: 'Invalid street numbers' };
      }
      return { valid: true, normalizedNumbers: unique, multiplier: 11 };
    }

    case RouletteBetType.CORNER: {
      if (unique.length !== 4) {
        return { valid: false, normalizedNumbers: [], multiplier: 0, reason: 'Corner bet requires 4 numbers' };
      }
      const [a, b, c, d] = unique;
      const isFirstFour = a === 0 && b === 1 && c === 2 && d === 3;
      const isSquare =
        a >= 1 &&
        a % 3 !== 0 &&
        b === a + 1 &&
        c === a + 3 &&
        d === a + 4;
      if (!isFirstFour && !isSquare) {
        return { valid: false, normalizedNumbers: [], multiplier: 0, reason: 'Invalid corner numbers' };
      }
      return { valid: true, normalizedNumbers: unique, multiplier: 8 };
    }

    case RouletteBetType.DOZEN_1:
    case RouletteBetType.DOZEN_2:
    case RouletteBetType.DOZEN_3:
    case RouletteBetType.COLUMN_1:
    case RouletteBetType.COLUMN_2:
    case RouletteBetType.COLUMN_3:
      return { valid: true, normalizedNumbers: [], multiplier: 2 };

    case RouletteBetType.RED:
    case RouletteBetType.BLACK:
    case RouletteBetType.ODD:
    case RouletteBetType.EVEN:
    case RouletteBetType.LOW_1_18:
    case RouletteBetType.HIGH_19_36:
      return { valid: true, normalizedNumbers: [], multiplier: 1 };

    default:
      return { valid: false, normalizedNumbers: [], multiplier: 0, reason: 'Unsupported roulette bet type' };
  }
}

export function isRouletteBetWinner(
  betType: RouletteBetType,
  numbers: readonly number[],
  winningNumber: number
): boolean {
  switch (betType) {
    case RouletteBetType.STRAIGHT:
    case RouletteBetType.SPLIT:
    case RouletteBetType.STREET:
    case RouletteBetType.CORNER:
      return numbers.includes(winningNumber);
    case RouletteBetType.RED:
      return winningNumber > 0 && ROULETTE_RED_NUMBERS.has(winningNumber);
    case RouletteBetType.BLACK:
      return winningNumber > 0 && !ROULETTE_RED_NUMBERS.has(winningNumber);
    case RouletteBetType.ODD:
      return winningNumber > 0 && winningNumber % 2 === 1;
    case RouletteBetType.EVEN:
      return winningNumber > 0 && winningNumber % 2 === 0;
    case RouletteBetType.LOW_1_18:
      return winningNumber >= 1 && winningNumber <= 18;
    case RouletteBetType.HIGH_19_36:
      return winningNumber >= 19 && winningNumber <= 36;
    case RouletteBetType.DOZEN_1:
      return winningNumber >= 1 && winningNumber <= 12;
    case RouletteBetType.DOZEN_2:
      return winningNumber >= 13 && winningNumber <= 24;
    case RouletteBetType.DOZEN_3:
      return winningNumber >= 25 && winningNumber <= 36;
    case RouletteBetType.COLUMN_1:
      return winningNumber > 0 && winningNumber % 3 === 1;
    case RouletteBetType.COLUMN_2:
      return winningNumber > 0 && winningNumber % 3 === 2;
    case RouletteBetType.COLUMN_3:
      return winningNumber > 0 && winningNumber % 3 === 0;
    default:
      return false;
  }
}

export function createInitialRouletteTable(
  partialConfig: Partial<RouletteTableConfig> = {},
  nowMs = Date.now()
): RouletteTableState {
  const config: RouletteTableConfig = {
    ...DEFAULT_ROULETTE_CONFIG,
    ...partialConfig,
  };
  const seed = generateServerSeed();
  return {
    config,
    phase: 'BETTING',
    roundId: `${config.tableId}-rl-1`,
    nonce: 1,
    bettingExpiresAtMs: nowMs + config.bettingWindowMs,
    serverSeedHex: seed.serverSeedHex,
    serverSeedHash: seed.serverSeedHash,
    clientSeeds: [],
    bets: [],
    winningNumber: -1,
    winningColor: '',
    houseNetChips: 0,
    updatedAtMs: nowMs,
  };
}

export function startNewRouletteRound(
  current: RouletteTableState,
  nowMs = Date.now()
): RouletteTableState {
  const seed = generateServerSeed();
  const nextNonce = current.nonce + 1;
  return {
    ...structuredClone(current),
    phase: 'BETTING',
    roundId: `${current.config.tableId}-rl-${nextNonce}`,
    nonce: nextNonce,
    bettingExpiresAtMs: nowMs + current.config.bettingWindowMs,
    serverSeedHex: seed.serverSeedHex,
    serverSeedHash: seed.serverSeedHash,
    clientSeeds: [],
    bets: [],
    winningNumber: -1,
    winningColor: '',
    updatedAtMs: nowMs,
  };
}

export function placeRouletteBet(
  current: RouletteTableState,
  playerId: string,
  betType: RouletteBetType,
  numbers: readonly number[],
  amount: number,
  clientSeed = '',
  nowMs = Date.now()
): RouletteResult {
  if (current.phase !== 'BETTING') {
    return { ok: false, code: RejectionCode.INVALID_STATE, message: 'Roulette betting is closed' };
  }
  if (
    !Number.isInteger(amount) ||
    amount < current.config.minBet ||
    amount > current.config.maxBet
  ) {
    return { ok: false, code: RejectionCode.INVALID_INPUT, message: 'Bet out of table limits' };
  }

  const distinctPlayers = new Set(current.bets.map((b) => b.playerId));
  if (!distinctPlayers.has(playerId) && distinctPlayers.size >= current.config.maxPlayers) {
    return { ok: false, code: RejectionCode.SEAT_OCCUPIED, message: 'Roulette table bettor cap reached' };
  }

  const validation = validateRouletteBet(betType, numbers);
  if (!validation.valid) {
    return {
      ok: false,
      code: RejectionCode.INVALID_INPUT,
      message: validation.reason ?? 'Invalid roulette bet',
    };
  }

  const next = structuredClone(current);
  next.bets.push({
    playerId,
    betType,
    numbers: validation.normalizedNumbers,
    amount,
    payout: 0,
  });

  if (!next.clientSeeds.some((s) => s.playerId === playerId)) {
    next.clientSeeds.push({
      seatIndex: next.clientSeeds.length,
      playerId,
      clientSeed: sanitizeClientSeed(clientSeed, `rl-${playerId}`),
    });
  }

  next.updatedAtMs = nowMs;
  return { ok: true, state: next, value: undefined };
}

export function clearRouletteBets(
  current: RouletteTableState,
  playerId: string,
  nowMs = Date.now()
): RouletteResult<number> {
  if (current.phase !== 'BETTING') {
    return { ok: false, code: RejectionCode.INVALID_STATE, message: 'Cannot clear bets after spin' };
  }
  const next = structuredClone(current);
  let refunded = 0;
  next.bets = next.bets.filter((b) => {
    if (b.playerId === playerId) {
      refunded += b.amount;
      return false;
    }
    return true;
  });
  next.updatedAtMs = nowMs;
  return { ok: true, state: next, value: refunded };
}

export interface RouletteSpinOutcome {
  winningNumber: number;
  winningColor: 'RED' | 'BLACK' | 'GREEN';
  serverSeedHex: string;
  serverSeedHash: string;
  payoutsByPlayer: Record<string, number>;
}

export function spinRouletteWheel(
  current: RouletteTableState,
  nowMs = Date.now()
): RouletteResult<RouletteSpinOutcome> {
  if (current.phase !== 'BETTING') {
    return { ok: false, code: RejectionCode.INVALID_STATE, message: 'Wheel already spun' };
  }

  const next = structuredClone(current);
  const concatSeeds = concatenateClientSeeds(next.clientSeeds);
  const stream = new HmacSha512DigestStream(next.serverSeedHex, concatSeeds, next.nonce);

  // Unbiased rejection sampling for 37 pockets (0..36): 256 - (256 % 37) = 222
  const limit = 256 - (256 % 37);
  let byte = stream.nextByte();
  while (byte >= limit) {
    byte = stream.nextByte();
  }
  const winningNumber = byte % 37;
  const winningColor = getRouletteColor(winningNumber);

  const payoutsByPlayer: Record<string, number> = {};
  for (const bet of next.bets) {
    const won = isRouletteBetWinner(bet.betType, bet.numbers, winningNumber);
    if (won) {
      const { multiplier } = validateRouletteBet(bet.betType, bet.numbers);
      bet.payout = bet.amount * (multiplier + 1);
      payoutsByPlayer[bet.playerId] = (payoutsByPlayer[bet.playerId] ?? 0) + bet.payout;
    } else {
      bet.payout = 0;
    }
    next.houseNetChips += bet.amount - bet.payout;
  }

  next.phase = 'SETTLEMENT';
  next.winningNumber = winningNumber;
  next.winningColor = winningColor;
  next.updatedAtMs = nowMs;

  return {
    ok: true,
    state: next,
    value: {
      winningNumber,
      winningColor,
      serverSeedHex: next.serverSeedHex,
      serverSeedHash: next.serverSeedHash,
      payoutsByPlayer,
    },
  };
}

export function projectRouletteSnapshot(state: RouletteTableState): EvtRouletteSnapshot {
  const bets: RouletteBetEntry[] = state.bets.map((b) => ({
    playerId: b.playerId,
    betType: b.betType,
    numbers: [...b.numbers],
    amount: b.amount,
    payout: b.payout,
  }));

  return {
    roundId: state.roundId,
    phase: state.phase,
    bettingExpiresAtMs: state.bettingExpiresAtMs,
    winningNumber: state.winningNumber,
    winningColor: state.winningColor,
    serverSeedHash: state.serverSeedHash,
    bets,
  };
}

/** String bet-kind names (Socket.io wire format) accepted by `rouletteBetTypeFromName`. */
export const ROULETTE_BET_KIND_NAMES = [
  'STRAIGHT',
  'SPLIT',
  'STREET',
  'CORNER',
  'DOZEN_1',
  'DOZEN_2',
  'DOZEN_3',
  'COLUMN_1',
  'COLUMN_2',
  'COLUMN_3',
  'RED',
  'BLACK',
  'ODD',
  'EVEN',
  'LOW_1_18',
  'HIGH_19_36',
] as const;

export type RouletteBetKindName = (typeof ROULETTE_BET_KIND_NAMES)[number];

/** Maps a wire bet-kind name onto the protocol enum (null for anything unknown). */
export function rouletteBetTypeFromName(name: string): RouletteBetType | null {
  if (!(ROULETTE_BET_KIND_NAMES as readonly string[]).includes(name)) return null;
  return RouletteBetType[name as RouletteBetKindName];
}

/** Inverse of `rouletteBetTypeFromName`. */
export function rouletteBetTypeName(type: RouletteBetType): RouletteBetKindName {
  return RouletteBetType[type] as RouletteBetKindName;
}

/** Total chips a player has riding on the current round. */
export function rouletteStakeOf(state: RouletteTableState, playerId: string): number {
  return state.bets.reduce((sum, b) => (b.playerId === playerId ? sum + b.amount : sum), 0);
}
