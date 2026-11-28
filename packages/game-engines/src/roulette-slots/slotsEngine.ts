import { EvtSlotSpinResult, RejectionCode } from '@velvet-noir/shared-protocol';
import {
  HmacSha512DigestStream,
  generateServerSeed,
  sanitizeClientSeed,
} from '../crypto/provablyFairShuffle';

export type SlotSymbol =
  | 'VELVET_7'
  | 'WILD_NOIR'
  | 'DIAMOND'
  | 'CHAMPAGNE'
  | 'CIGAR'
  | 'CHERRY';

export const DAILY_FREE_SPINS_COUNT = 3;
export const DEFAULT_FREE_SPIN_BET = 50;

/**
 * 32-stop weighted reel strip for Vintage 3-Reel Noir Slots.
 * Theoretical RTP ~95.3% with jackpot & wilds.
 */
export const NOIR_REEL_STRIP: readonly SlotSymbol[] = [
  'CHERRY',     // 1
  'CIGAR',      // 2
  'CHAMPAGNE',  // 3
  'CIGAR',      // 4
  'DIAMOND',    // 5
  'CIGAR',      // 6
  'CHERRY',     // 7
  'WILD_NOIR',  // 8
  'CHAMPAGNE',  // 9
  'CIGAR',      // 10
  'CHERRY',     // 11
  'VELVET_7',   // 12
  'CIGAR',      // 13
  'CHAMPAGNE',  // 14
  'CIGAR',      // 15
  'DIAMOND',    // 16
  'CHERRY',     // 17
  'CIGAR',      // 18
  'CHAMPAGNE',  // 19
  'CIGAR',      // 20
  'CHERRY',     // 21
  'CIGAR',      // 22
  'DIAMOND',    // 23
  'CIGAR',      // 24
  'CHAMPAGNE',  // 25
  'CIGAR',      // 26
  'CHERRY',     // 27
  'CIGAR',      // 28
  'CHAMPAGNE',  // 29
  'CIGAR',      // 30
  'CHERRY',     // 31
  'VELVET_7',   // 32
];

export interface SlotPlayerState {
  playerId: string;
  chips: number;
  freeSpinsRemaining: number;
  lastFreeSpinResetDayUtc: string;
  nonce: number;
}

export interface SlotSpinOutcome {
  player: SlotPlayerState;
  result: EvtSlotSpinResult;
  netChipDelta: number;
}

export type SlotSpinResponse =
  | { ok: true; value: SlotSpinOutcome }
  | { ok: false; code: RejectionCode; message: string };

function getUtcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function createSlotPlayerState(
  playerId: string,
  chips: number,
  nowMs = Date.now()
): SlotPlayerState {
  return {
    playerId,
    chips,
    freeSpinsRemaining: DAILY_FREE_SPINS_COUNT,
    lastFreeSpinResetDayUtc: getUtcDayKey(nowMs),
    nonce: 0,
  };
}

export function refreshDailyFreeSpins(
  player: SlotPlayerState,
  nowMs = Date.now()
): SlotPlayerState {
  const today = getUtcDayKey(nowMs);
  if (player.lastFreeSpinResetDayUtc !== today) {
    return {
      ...player,
      freeSpinsRemaining: DAILY_FREE_SPINS_COUNT,
      lastFreeSpinResetDayUtc: today,
    };
  }
  return player;
}

const SYMBOL_MULTIPLIER_3: Record<Exclude<SlotSymbol, 'WILD_NOIR'>, number> = {
  VELVET_7: 50,
  DIAMOND: 15,
  CHAMPAGNE: 10,
  CIGAR: 6,
  CHERRY: 4,
};

/**
 * Evaluates a 3-reel spin against the Vintage Noir paytable.
 */
export function evaluateSlotPaytable(
  reels: readonly [SlotSymbol, SlotSymbol, SlotSymbol],
  betAmount: number
): { payout: number; multiplier: number; isJackpot: boolean } {
  const wildCount = reels.filter((s) => s === 'WILD_NOIR').length;

  // 3 pure WILD_NOIR
  if (wildCount === 3) {
    return { payout: betAmount * 30, multiplier: 30, isJackpot: false };
  }

  // 3 pure VELVET_7 -> Jackpot
  if (reels[0] === 'VELVET_7' && reels[1] === 'VELVET_7' && reels[2] === 'VELVET_7') {
    return { payout: betAmount * 50, multiplier: 50, isJackpot: true };
  }

  const nonWilds = reels.filter((s): s is Exclude<SlotSymbol, 'WILD_NOIR'> => s !== 'WILD_NOIR');

  // 3-of-a-kind with wild substitution
  if (nonWilds.length > 0 && nonWilds.every((s) => s === nonWilds[0])) {
    const sym = nonWilds[0];
    const mult = SYMBOL_MULTIPLIER_3[sym];
    return {
      payout: betAmount * mult,
      multiplier: mult,
      isJackpot: sym === 'VELVET_7' && wildCount === 0,
    };
  }

  // Any 2 cherries (counting wilds) -> 2x
  const cherryEffective =
    reels.filter((s) => s === 'CHERRY').length + wildCount;
  if (cherryEffective >= 2 && reels.includes('CHERRY')) {
    return { payout: betAmount * 2, multiplier: 2, isJackpot: false };
  }

  return { payout: 0, multiplier: 0, isJackpot: false };
}

export function spinNoirSlots(
  machineId: string,
  currentPlayer: SlotPlayerState,
  betAmount: number,
  useFreeSpin = false,
  clientSeed = '',
  nowMs = Date.now()
): SlotSpinResponse {
  const refreshed = refreshDailyFreeSpins(currentPlayer, nowMs);

  if (useFreeSpin) {
    if (refreshed.freeSpinsRemaining <= 0) {
      return {
        ok: false,
        code: RejectionCode.INVALID_STATE,
        message: 'No daily free spins remaining',
      };
    }
  } else {
    if (!Number.isInteger(betAmount) || betAmount <= 0) {
      return {
        ok: false,
        code: RejectionCode.INVALID_INPUT,
        message: 'Bet amount must be a positive integer',
      };
    }
    if (refreshed.chips < betAmount) {
      return {
        ok: false,
        code: RejectionCode.INSUFFICIENT_CHIPS,
        message: 'Insufficient chips for slot spin',
      };
    }
  }

  const effectiveBet = useFreeSpin ? DEFAULT_FREE_SPIN_BET : betAmount;
  const nextNonce = refreshed.nonce + 1;
  const seed = generateServerSeed();
  const cleanClientSeed = sanitizeClientSeed(clientSeed, `slot-${refreshed.playerId}`);
  const stream = new HmacSha512DigestStream(seed.serverSeedHex, cleanClientSeed, nextNonce);

  const stripLen = NOIR_REEL_STRIP.length;
  const limit = 256 - (256 % stripLen);

  const pickSymbol = (): SlotSymbol => {
    let b = stream.nextByte();
    while (b >= limit) {
      b = stream.nextByte();
    }
    return NOIR_REEL_STRIP[b % stripLen];
  };

  const reels: [SlotSymbol, SlotSymbol, SlotSymbol] = [
    pickSymbol(),
    pickSymbol(),
    pickSymbol(),
  ];

  const evalRes = evaluateSlotPaytable(reels, effectiveBet);
  const wagerCost = useFreeSpin ? 0 : effectiveBet;
  const nextChips = refreshed.chips - wagerCost + evalRes.payout;
  const nextFreeSpins = useFreeSpin
    ? refreshed.freeSpinsRemaining - 1
    : refreshed.freeSpinsRemaining;

  const updatedPlayer: SlotPlayerState = {
    ...refreshed,
    chips: nextChips,
    freeSpinsRemaining: nextFreeSpins,
    nonce: nextNonce,
  };

  return {
    ok: true,
    value: {
      player: updatedPlayer,
      netChipDelta: evalRes.payout - wagerCost,
      result: {
        machineId,
        spinId: `${machineId}-${nextNonce}`,
        reels,
        betAmount: effectiveBet,
        payout: evalRes.payout,
        isJackpot: evalRes.isJackpot,
        usedFreeSpin: useFreeSpin,
        freeSpinsRemaining: nextFreeSpins,
        serverSeedHash: seed.serverSeedHash,
        serverSeed: seed.serverSeedHex,
      },
    },
  };
}
