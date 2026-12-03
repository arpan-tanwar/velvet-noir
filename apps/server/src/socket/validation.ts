import type {
  BarDrinkId,
  CosmeticSlot,
  CreatePrivateLobbyPayload,
  EquipCosmeticPayload,
  QueueForSeatPayload,
  RouletteBetKind,
  RouletteBetPayload,
  RouletteSpinPayload,
  TableChatPayload,
  TeenPattiVariantId,
  TipDealerPayload,
  ToastGlassPayload,
  ToggleSitOutPayload,
  EnterRoomTierPayload,
  OrderBarDrinkPayload,
  RoomTierId,
  Vector3Pose,
  DealCardsClientPayload,
  Direction8,
  FloorEmotePayload,
  GameKind,
  JoinLobbyPayload,
  LeaveLobbyPayload,
  LeaveSeatPayload,
  PlaceBetPayload,
  PlayerActionPayload,
  PlayerMovePayload,
  SideshowRespondPayload,
  SitAtSeatPayload,
  SlotSpinPayload,
  SpectateTablePayload,
  SyncStatePayload,
  TableActionKind,
  TableRebuyPayload,
  ReportChatMessagePayload,
  RouletteClearBetsPayload,
  RouletteUndoBetPayload,
  RouletteRebetPayload,
  OrderBarRoundPayload,
  SipDrinkPayload,
  SitLoungePayload,
  LeaveLoungePayload,
  StageTipPayload,
  StageApplaudPayload,
  BaccaratBetKind,
  HiLoPlayPayload,
  BaccaratPlayPayload,
  DiceBetKind,
  DicePlayPayload,
  DailyWheelSpinPayload,
  ShopBuyCosmeticPayload,
  VipTierId,
  VipUpgradePayload,
  ClaimMissionPayload,
} from '@velvet-noir/shared-events';

/**
 * Zero-trust runtime validation for every inbound Socket.io payload.
 * TypeScript types are erased at runtime, so nothing from the client is trusted.
 */

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

class ValidationError extends Error {}

type Obj = Record<string, unknown>;

function obj(v: unknown): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new ValidationError('payload must be an object');
  return v as Obj;
}

function str(o: Obj, key: string, opts: { min?: number; max: number; pattern?: RegExp }): string {
  const v = o[key];
  if (typeof v !== 'string') throw new ValidationError(`${key} must be a string`);
  const t = v.trim();
  if (t.length < (opts.min ?? 1) || t.length > opts.max) {
    throw new ValidationError(`${key} must be ${opts.min ?? 1}-${opts.max} characters`);
  }
  if (opts.pattern && !opts.pattern.test(t)) throw new ValidationError(`${key} has invalid characters`);
  return t;
}

function optStr(o: Obj, key: string, opts: { max: number; pattern?: RegExp }): string | undefined {
  if (o[key] === undefined || o[key] === null || o[key] === '') return undefined;
  return str(o, key, { min: 1, ...opts });
}

/** Raw (untrimmed) optional string — used for passwords and seeds. */
function optRaw(o: Obj, key: string, max: number): string | undefined {
  const v = o[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string' || v.length > max) throw new ValidationError(`${key} must be a string of at most ${max} chars`);
  return v;
}

function int(o: Obj, key: string, min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER): number {
  const v = o[key];
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min || v > max) {
    throw new ValidationError(`${key} must be an integer within [${min}, ${max}]`);
  }
  return v;
}

function optInt(o: Obj, key: string, min?: number, max?: number): number | undefined {
  return o[key] === undefined || o[key] === null ? undefined : int(o, key, min, max);
}

function bool(o: Obj, key: string): boolean {
  if (typeof o[key] !== 'boolean') throw new ValidationError(`${key} must be a boolean`);
  return o[key] as boolean;
}

function oneOf<T extends string>(o: Obj, key: string, allowed: readonly T[]): T {
  const v = o[key];
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) {
    throw new ValidationError(`${key} must be one of ${allowed.join(', ')}`);
  }
  return v as T;
}

function parse<T>(fn: () => T): Parsed<T> {
  try {
    return { ok: true, value: fn() };
  } catch (err) {
    if (err instanceof ValidationError) return { ok: false, message: err.message };
    throw err;
  }
}

const ID = /^[A-Za-z0-9_\-:.]+$/;
const CODE = /^[A-Za-z0-9\-]+$/;
const DIRECTIONS: readonly Direction8[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const GAMES: readonly GameKind[] = ['teen-patti', 'poker', 'blackjack', 'slots', 'roulette'];
const TEEN_PATTI_VARIANTS: readonly TeenPattiVariantId[] = ['CLASSIC', 'MUFLIS', 'AK47', '999', 'HUKAM'];
const COSMETIC_SLOTS: readonly CosmeticSlot[] = ['suit', 'cuffs', 'watch', 'ring', 'prop', 'deck'];
const ROULETTE_BET_KINDS: readonly RouletteBetKind[] = [
  'STRAIGHT', 'SPLIT', 'STREET', 'CORNER',
  'DOZEN_1', 'DOZEN_2', 'DOZEN_3', 'COLUMN_1', 'COLUMN_2', 'COLUMN_3',
  'RED', 'BLACK', 'ODD', 'EVEN', 'LOW_1_18', 'HIGH_19_36',
];
/** Inside bets name their numbers; outside bets are defined by the kind alone. */
const ROULETTE_NUMBER_COUNT: Partial<Record<RouletteBetKind, number>> = { STRAIGHT: 1, SPLIT: 2, STREET: 3, CORNER: 4 };
export const CHAT_MAX_LENGTH = 160;
export const TIP_LIMITS = { min: 1, max: 1_000 };
const ROOM_TIERS: readonly RoomTierId[] = ['bronze-floor', 'onyx-lounge', 'apex-penthouse'];
export const BAR_DRINKS: readonly BarDrinkId[] = [
  'velvet-negroni',
  'onyx-espresso',
  'gold-champagne',
  'crimson-old-fashioned',
  'midnight-absinthe',
];
/** Player ids with this prefix are reserved for House Regular NPCs. */
const RESERVED_ID_PREFIX = 'npc:';
const ACTIONS: readonly TableActionKind[] = [
  'PEEK', 'CALL_BLIND', 'RAISE_BLIND', 'CHAAL', 'RAISE_CHAAL', 'REQUEST_SIDESHOW', 'SHOW',
  'CHECK', 'CALL', 'BET', 'RAISE', 'ALL_IN', 'FOLD',
  'BJ_HIT', 'BJ_STAND', 'BJ_DOUBLE', 'BJ_SPLIT', 'BJ_INSURANCE', 'BJ_DECLINE_INSURANCE', 'BJ_SURRENDER',
];

const identity = (o: Obj) => {
  const sessionToken = optStr(o, 'sessionToken', { max: 128, pattern: ID });
  const playerId = str(o, 'playerId', { max: 64, pattern: ID });
  if (playerId.toLowerCase().startsWith(RESERVED_ID_PREFIX)) throw new ValidationError('playerId prefix is reserved');
  return {
    playerId,
    displayName: str(o, 'displayName', { max: 32 }),
    avatarPreset: str(o, 'avatarPreset', { max: 32, pattern: ID }),
    ...(sessionToken ? { sessionToken } : {}),
  };
};

export const parseJoinLobby = (raw: unknown): Parsed<JoinLobbyPayload> =>
  parse(() => {
    const o = obj(raw);
    const roomCode = optStr(o, 'roomCode', { max: 16, pattern: CODE });
    const password = optRaw(o, 'password', 64);
    const roomTier = o.roomTier === undefined || o.roomTier === null ? undefined : oneOf(o, 'roomTier', ROOM_TIERS);
    return {
      ...identity(o),
      lobbyType: oneOf(o, 'lobbyType', ['public', 'private'] as const),
      ...(roomCode ? { roomCode } : {}),
      ...(roomTier ? { roomTier } : {}),
      ...(password !== undefined ? { password } : {}),
    };
  });

export const parseCreatePrivateLobby = (raw: unknown): Parsed<CreatePrivateLobbyPayload> =>
  parse(() => {
    const o = obj(raw);
    if (!Array.isArray(o.allowedGames)) throw new ValidationError('allowedGames must be an array');
    if (o.allowedGames.length > GAMES.length * 2) throw new ValidationError('allowedGames is too long');
    const allowedGames = o.allowedGames.map((g) => oneOf({ g }, 'g', GAMES));
    const password = optRaw(o, 'password', 64);
    const teenPattiVariant =
      o.teenPattiVariant === undefined || o.teenPattiVariant === null
        ? undefined
        : oneOf(o, 'teenPattiVariant', TEEN_PATTI_VARIANTS);
    return {
      ...identity(o),
      lobbyName: str(o, 'lobbyName', { max: 40 }),
      startingStack: int(o, 'startingStack', 1),
      turnTimerSec: int(o, 'turnTimerSec', 1),
      allowedGames,
      ...(password !== undefined ? { password } : {}),
      ...(teenPattiVariant ? { teenPattiVariant } : {}),
    };
  });

export const parseLeaveLobby = (raw: unknown): Parsed<LeaveLobbyPayload> =>
  parse(() => ({ roomCode: str(obj(raw), 'roomCode', { max: 16, pattern: CODE }).toUpperCase() }));

function num(o: Obj, key: string, maxAbs: number): number {
  const v = o[key];
  if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > maxAbs) {
    throw new ValidationError(`${key} must be a finite number within [-${maxAbs}, ${maxAbs}]`);
  }
  return v;
}

function pose(raw: unknown): Vector3Pose {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new ValidationError('pos3d must be an object');
  const p = raw as Obj;
  return { x: num(p, 'x', 500), y: num(p, 'y', 500), z: num(p, 'z', 500), yaw: num(p, 'yaw', 100) };
}

export const parsePlayerMove = (raw: unknown): Parsed<PlayerMovePayload> =>
  parse(() => {
    const o = obj(raw);
    const pos3d = o.pos3d === undefined || o.pos3d === null ? undefined : pose(o.pos3d);
    return {
      roomCode: str(o, 'roomCode', { max: 16, pattern: CODE }).toUpperCase(),
      gridX: int(o, 'gridX', 0, 10_000),
      gridY: int(o, 'gridY', 0, 10_000),
      facing: oneOf(o, 'facing', DIRECTIONS),
      ...(pos3d ? { pos3d } : {}),
    };
  });

export const parseEnterRoomTier = (raw: unknown): Parsed<EnterRoomTierPayload> =>
  parse(() => ({ roomTier: oneOf(obj(raw), 'roomTier', ROOM_TIERS) }));

export const parseOrderBarDrink = (raw: unknown): Parsed<OrderBarDrinkPayload> =>
  parse(() => {
    const o = obj(raw);
    return {
      roomCode: str(o, 'roomCode', { max: 16, pattern: CODE }).toUpperCase(),
      drinkId: oneOf(o, 'drinkId', BAR_DRINKS),
    };
  });

export const parseFloorEmote = (raw: unknown): Parsed<FloorEmotePayload> =>
  parse(() => {
    const o = obj(raw);
    const message = optStr(o, 'message', { max: 140 });
    return {
      roomCode: str(o, 'roomCode', { max: 16, pattern: CODE }).toUpperCase(),
      emoteCode: str(o, 'emoteCode', { max: 24, pattern: /^[A-Za-z0-9_:\-]+$/ }),
      ...(message ? { message } : {}),
    };
  });

const tableId = (o: Obj) => str(o, 'tableId', { max: 64, pattern: ID });
const handId = (o: Obj) => (o.handId === undefined || o.handId === '' ? '' : str(o, 'handId', { max: 96, pattern: ID }));

export const parseSitAtSeat = (raw: unknown): Parsed<SitAtSeatPayload> =>
  parse(() => {
    const o = obj(raw);
    return {
      tableId: tableId(o),
      seatIndex: int(o, 'seatIndex', 0, 15),
      buyInChips: int(o, 'buyInChips', 1),
      clientSeed: optRaw(o, 'clientSeed', 64) ?? '',
    };
  });

export const parseLeaveSeat = (raw: unknown): Parsed<LeaveSeatPayload> => parse(() => ({ tableId: tableId(obj(raw)) }));

export const parseSpectate = (raw: unknown): Parsed<SpectateTablePayload> =>
  parse(() => {
    const o = obj(raw);
    return { tableId: tableId(o), active: bool(o, 'active') };
  });

export const parsePlaceBet = (raw: unknown): Parsed<PlaceBetPayload> =>
  parse(() => {
    const o = obj(raw);
    const seatHandIndex = optInt(o, 'seatHandIndex', 0, 8);
    return {
      tableId: tableId(o),
      handId: handId(o),
      amount: int(o, 'amount', 1),
      ...(seatHandIndex !== undefined ? { seatHandIndex } : {}),
    };
  });

export const parseDealCards = (raw: unknown): Parsed<DealCardsClientPayload> =>
  parse(() => {
    const o = obj(raw);
    const clientSeed = optRaw(o, 'clientSeed', 64);
    return { tableId: tableId(o), ...(clientSeed ? { clientSeed } : {}) };
  });

export const parsePlayerAction = (raw: unknown): Parsed<PlayerActionPayload> =>
  parse(() => {
    const o = obj(raw);
    const amount = optInt(o, 'amount', 0);
    const handIndex = optInt(o, 'handIndex', 0, 8);
    return {
      tableId: tableId(o),
      handId: handId(o),
      action: oneOf(o, 'action', ACTIONS),
      ...(amount !== undefined ? { amount } : {}),
      ...(handIndex !== undefined ? { handIndex } : {}),
    };
  });

export const parseSideshowRespond = (raw: unknown): Parsed<SideshowRespondPayload> =>
  parse(() => {
    const o = obj(raw);
    return { tableId: tableId(o), handId: handId(o), accept: bool(o, 'accept') };
  });

export const parseSlotSpin = (raw: unknown): Parsed<SlotSpinPayload> =>
  parse(() => {
    const o = obj(raw);
    const useFreeSpin = bool(o, 'useFreeSpin');
    return {
      machineId: str(o, 'machineId', { max: 64, pattern: ID }),
      betAmount: useFreeSpin ? (optInt(o, 'betAmount', 0) ?? 0) : int(o, 'betAmount', 1),
      useFreeSpin,
      clientSeed: optRaw(o, 'clientSeed', 64) ?? '',
    };
  });

export const parseSyncState = (raw: unknown): Parsed<SyncStatePayload> =>
  parse(() => {
    const o = obj(raw);
    const t = o.tableId === undefined ? undefined : tableId(o);
    return { roomCode: str(o, 'roomCode', { max: 16, pattern: CODE }).toUpperCase(), ...(t ? { tableId: t } : {}) };
  });

const roomCode = (o: Obj) => str(o, 'roomCode', { max: 16, pattern: CODE }).toUpperCase();
const optTableId = (o: Obj) => (o.tableId === undefined || o.tableId === null || o.tableId === '' ? undefined : tableId(o));

export const parseEquipCosmetic = (raw: unknown): Parsed<EquipCosmeticPayload> =>
  parse(() => {
    const o = obj(raw);
    const slot = oneOf(o, 'slot', COSMETIC_SLOTS);
    if (o.itemId === null) return { slot, itemId: null };
    return { slot, itemId: str(o, 'itemId', { max: 48, pattern: /^[a-z0-9][a-z0-9\-]*$/ }) };
  });

export const parseRouletteBet = (raw: unknown): Parsed<RouletteBetPayload> =>
  parse(() => {
    const o = obj(raw);
    const betType = oneOf(o, 'betType', ROULETTE_BET_KINDS);
    const rawNumbers = o.numbers === undefined || o.numbers === null ? [] : o.numbers;
    if (!Array.isArray(rawNumbers) || rawNumbers.length > 4) throw new ValidationError('numbers must be an array of at most 4 integers');
    const numbers = rawNumbers.map((n) => int({ n }, 'n', 0, 36));
    if (new Set(numbers).size !== numbers.length) throw new ValidationError('numbers must be distinct');
    const expected = ROULETTE_NUMBER_COUNT[betType] ?? 0;
    if (numbers.length !== expected) throw new ValidationError(`${betType} bets take exactly ${expected} number(s)`);
    const clientSeed = optRaw(o, 'clientSeed', 64);
    return {
      tableId: tableId(o),
      betType,
      numbers: [...numbers].sort((a, b) => a - b),
      amount: int(o, 'amount', 1),
      ...(clientSeed ? { clientSeed } : {}),
    };
  });

export const parseRouletteSpin = (raw: unknown): Parsed<RouletteSpinPayload> =>
  parse(() => {
    const o = obj(raw);
    const clientSeed = optRaw(o, 'clientSeed', 64);
    return { tableId: tableId(o), ...(clientSeed ? { clientSeed } : {}) };
  });

/** Strips control / bidi / zero-width characters and collapses whitespace runs. */
export function sanitizeChatMessage(message: string): string {
  return message
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const parseTableChat = (raw: unknown): Parsed<TableChatPayload> =>
  parse(() => {
    const o = obj(raw);
    if (typeof o.message !== 'string') throw new ValidationError('message must be a string');
    if (o.message.length > CHAT_MAX_LENGTH * 4) throw new ValidationError(`message must be 1-${CHAT_MAX_LENGTH} characters`);
    const message = sanitizeChatMessage(o.message);
    if (message.length < 1 || [...message].length > CHAT_MAX_LENGTH) {
      throw new ValidationError(`message must be 1-${CHAT_MAX_LENGTH} characters`);
    }
    const t = optTableId(o);
    return { roomCode: roomCode(o), ...(t ? { tableId: t } : {}), message };
  });

// ---------------------------------------------------------------------------
// Chat moderation (server-side, applied after parseTableChat)
// ---------------------------------------------------------------------------

/**
 * Basic profanity / slur list. Matched as whole words (plus common suffixes and
 * leetspeak / separator obfuscation such as `f.u.c.k` or `sh1t`) and masked, never echoed.
 */
const PROFANITY_ROOTS: readonly string[] = [
  'fuck', 'shit', 'bitch', 'cunt', 'asshole', 'bastard', 'pussy', 'whore', 'slut', 'motherfucker', 'wanker', 'twat',
  // slurs
  'nigger', 'nigga', 'faggot', 'retard', 'tranny', 'wetback',
];
/** Short roots that collide with ordinary words ("spiced", "cocked"): plural only, no suffixes. */
const PROFANITY_STRICT_ROOTS: readonly string[] = ['dick', 'cock', 'fag', 'spic', 'chink', 'kike', 'dyke', 'gook', 'coon'];

const LEET: Readonly<Record<string, string>> = { a: '[a@4]', e: '[e3]', i: '[i1!|]', o: '[o0]', s: '[s$5]', t: '[t7]', g: '[g9]' };

function rootPattern(root: string): string {
  // Each letter may repeat ("fuuuck") and be separated by . _ - * or spaces ("f.u.c.k").
  return [...root].map((ch) => `${LEET[ch] ?? ch}+`).join('[\\s._*\\-]*');
}

const PROFANITY_REGEX = new RegExp(
  '(?<![\\p{L}\\p{N}])(?:' +
    `(?:${PROFANITY_ROOTS.map(rootPattern).join('|')})(?:s|es|ed|er|ers|ing|in|ty)?` +
    `|(?:${PROFANITY_STRICT_ROOTS.map(rootPattern).join('|')})s?` +
    ')(?![\\p{L}\\p{N}])',
  'giu'
);

/** Replaces profanity / slurs with `*` (keeping the first letter so intent stays readable). */
export function maskProfanity(message: string): string {
  return message.replace(PROFANITY_REGEX, (word) => {
    const chars = [...word];
    return chars[0] + '*'.repeat(Math.max(1, chars.length - 1));
  });
}

/** Max identical consecutive characters kept ("noooooooo" -> "nooo"). */
export const CHAT_MAX_CHAR_RUN = 3;

export type ChatModeration = { ok: true; message: string } | { ok: false; reason: string };

/**
 * Cleans an already-sanitised chat line: squeezes character floods, rejects lines that
 * are pure noise (no letters / digits / emoji) or shouted floods, and masks profanity.
 * Per-player repeat / burst limits are enforced by the gateway (`ChatSpamGuard`).
 */
export function moderateChatMessage(message: string): ChatModeration {
  const squeezed = message.replace(/(.)\1{3,}/gsu, (_m, ch: string) => ch.repeat(CHAT_MAX_CHAR_RUN)).trim();
  if (squeezed.length === 0) return { ok: false, reason: 'Message is empty' };
  if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(squeezed)) {
    return { ok: false, reason: 'Message must contain words' };
  }
  const letters = squeezed.replace(/[^\p{L}]/gu, '');
  if (letters.length >= 24 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()) {
    return { ok: false, reason: 'Easy on the caps lock' };
  }
  return { ok: true, message: maskProfanity(squeezed) };
}

/** Normalised fingerprint used to detect the same line being repeated. */
export function chatFingerprint(message: string): string {
  return message.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

export const parseToastGlass = (raw: unknown): Parsed<ToastGlassPayload> =>
  parse(() => {
    const o = obj(raw);
    const t = optTableId(o);
    return { roomCode: roomCode(o), ...(t ? { tableId: t } : {}) };
  });

export const parseTipDealer = (raw: unknown): Parsed<TipDealerPayload> =>
  parse(() => {
    const o = obj(raw);
    return { tableId: tableId(o), amount: int(o, 'amount', TIP_LIMITS.min, TIP_LIMITS.max) };
  });

export const parseToggleSitOut = (raw: unknown): Parsed<ToggleSitOutPayload> =>
  parse(() => {
    const o = obj(raw);
    return { tableId: tableId(o), sitOut: bool(o, 'sitOut') };
  });

export const parseQueueForSeat = (raw: unknown): Parsed<QueueForSeatPayload> =>
  parse(() => {
    const o = obj(raw);
    return { tableId: tableId(o), join: bool(o, 'join') };
  });

// ---------------------------------------------------------------------------
// Wave 2A: rebuy, roulette QoL, bar ritual, lounge, stage, mini-games, wheel, shop, VIP, missions
// ---------------------------------------------------------------------------

export const STAGE_TIP_LIMITS = { min: 5, max: 5_000 };
/** Max explicit recipients of one bar round. */
export const BAR_ROUND_MAX_RECIPIENTS = 12;
/** Max individual bets in one baccarat / dice round. */
export const MINI_GAME_MAX_BETS = 7;
const BACCARAT_BETS: readonly BaccaratBetKind[] = ['PLAYER', 'BANKER', 'TIE', 'PLAYER_PAIR', 'BANKER_PAIR'];
const DICE_BETS: readonly DiceBetKind[] = ['UNDER_7', 'LUCKY_7', 'OVER_7', 'DOUBLES', 'SNAKE_EYES', 'BOXCARS', 'FIELD'];
const VIP_TIER_IDS: readonly VipTierId[] = ['bronze', 'silver', 'gold', 'velvet', 'obsidian', 'noir-elite'];
const SLUG = /^[a-z0-9][a-z0-9\-]*$/;
const SPOT = /^[a-z0-9][a-z0-9\-]*$/;

export const parseTableRebuy = (raw: unknown): Parsed<TableRebuyPayload> =>
  parse(() => {
    const o = obj(raw);
    return { tableId: tableId(o), amount: int(o, 'amount', 1) };
  });

export const parseRouletteClearBets = (raw: unknown): Parsed<RouletteClearBetsPayload> =>
  parse(() => ({ tableId: tableId(obj(raw)) }));

export const parseRouletteUndoBet = (raw: unknown): Parsed<RouletteUndoBetPayload> =>
  parse(() => ({ tableId: tableId(obj(raw)) }));

export const parseRouletteRebet = (raw: unknown): Parsed<RouletteRebetPayload> =>
  parse(() => {
    const o = obj(raw);
    const clientSeed = optRaw(o, 'clientSeed', 64);
    return { tableId: tableId(o), ...(clientSeed ? { clientSeed } : {}) };
  });

export const parseOrderBarRound = (raw: unknown): Parsed<OrderBarRoundPayload> =>
  parse(() => {
    const o = obj(raw);
    let recipientPlayerIds: string[] | undefined;
    if (o.recipientPlayerIds !== undefined && o.recipientPlayerIds !== null) {
      if (!Array.isArray(o.recipientPlayerIds) || o.recipientPlayerIds.length === 0) {
        throw new ValidationError('recipientPlayerIds must be a non-empty array');
      }
      if (o.recipientPlayerIds.length > BAR_ROUND_MAX_RECIPIENTS) {
        throw new ValidationError(`A round serves at most ${BAR_ROUND_MAX_RECIPIENTS} guests`);
      }
      recipientPlayerIds = [...new Set(o.recipientPlayerIds.map((id) => str({ id }, 'id', { max: 64, pattern: ID })))];
    }
    const t = optTableId(o);
    return {
      roomCode: roomCode(o),
      drinkId: oneOf(o, 'drinkId', BAR_DRINKS),
      ...(recipientPlayerIds ? { recipientPlayerIds } : {}),
      ...(t ? { tableId: t } : {}),
    };
  });

export const parseSipDrink = (raw: unknown): Parsed<SipDrinkPayload> => parse(() => ({ roomCode: roomCode(obj(raw)) }));

export const parseSitLounge = (raw: unknown): Parsed<SitLoungePayload> =>
  parse(() => {
    const o = obj(raw);
    return { roomCode: roomCode(o), spotId: str(o, 'spotId', { max: 32, pattern: SPOT }) };
  });

export const parseLeaveLounge = (raw: unknown): Parsed<LeaveLoungePayload> => parse(() => ({ roomCode: roomCode(obj(raw)) }));

export const parseStageTip = (raw: unknown): Parsed<StageTipPayload> =>
  parse(() => {
    const o = obj(raw);
    return { roomCode: roomCode(o), amount: int(o, 'amount', STAGE_TIP_LIMITS.min, STAGE_TIP_LIMITS.max) };
  });

export const parseStageApplaud = (raw: unknown): Parsed<StageApplaudPayload> => parse(() => ({ roomCode: roomCode(obj(raw)) }));

function miniGameBets<T extends string>(o: Obj, allowed: readonly T[]): Array<{ type: T; amount: number }> {
  if (!Array.isArray(o.bets) || o.bets.length === 0 || o.bets.length > MINI_GAME_MAX_BETS) {
    throw new ValidationError(`bets must be an array of 1-${MINI_GAME_MAX_BETS} bets`);
  }
  const bets = o.bets.map((b) => {
    const bo = obj(b);
    return { type: oneOf(bo, 'type', allowed), amount: int(bo, 'amount', 1) };
  });
  if (new Set(bets.map((b) => b.type)).size !== bets.length) throw new ValidationError('Each bet type may appear once');
  return bets;
}

export const parseHiLoPlay = (raw: unknown): Parsed<HiLoPlayPayload> =>
  parse(() => {
    const o = obj(raw);
    const action = oneOf(o, 'action', ['start', 'higher', 'lower', 'cashout'] as const);
    const clientSeed = optRaw(o, 'clientSeed', 64);
    return {
      action,
      ...(action === 'start' ? { stake: int(o, 'stake', 1) } : {}),
      ...(clientSeed ? { clientSeed } : {}),
    };
  });

export const parseBaccaratPlay = (raw: unknown): Parsed<BaccaratPlayPayload> =>
  parse(() => {
    const o = obj(raw);
    const t = optTableId(o);
    const clientSeed = optRaw(o, 'clientSeed', 64);
    return { bets: miniGameBets(o, BACCARAT_BETS), ...(t ? { tableId: t } : {}), ...(clientSeed ? { clientSeed } : {}) };
  });

export const parseDicePlay = (raw: unknown): Parsed<DicePlayPayload> =>
  parse(() => {
    const o = obj(raw);
    const t = optTableId(o);
    const clientSeed = optRaw(o, 'clientSeed', 64);
    return { bets: miniGameBets(o, DICE_BETS), ...(t ? { tableId: t } : {}), ...(clientSeed ? { clientSeed } : {}) };
  });

export const parseDailyWheelSpin = (raw: unknown): Parsed<DailyWheelSpinPayload> =>
  parse(() => {
    const o = raw === undefined || raw === null ? {} : obj(raw);
    const clientSeed = optRaw(o, 'clientSeed', 64);
    return clientSeed ? { clientSeed } : {};
  });

export const parseShopBuyCosmetic = (raw: unknown): Parsed<ShopBuyCosmeticPayload> =>
  parse(() => {
    const o = obj(raw);
    const equip = o.equip === undefined || o.equip === null ? undefined : bool(o, 'equip');
    return { itemId: str(o, 'itemId', { max: 48, pattern: SLUG }), ...(equip !== undefined ? { equip } : {}) };
  });

export const parseVipUpgrade = (raw: unknown): Parsed<VipUpgradePayload> =>
  parse(() => {
    const o = raw === undefined || raw === null ? {} : obj(raw);
    return o.targetTier === undefined || o.targetTier === null ? {} : { targetTier: oneOf(o, 'targetTier', VIP_TIER_IDS) };
  });

export const parseClaimMission = (raw: unknown): Parsed<ClaimMissionPayload> =>
  parse(() => ({ missionId: str(obj(raw), 'missionId', { max: 64, pattern: /^[a-z0-9][a-z0-9\-:]*$/ }) }));

export const parseReportChatMessage = (raw: unknown): Parsed<ReportChatMessagePayload> =>
  parse(() => {
    const o = obj(raw);
    const targetPlayerId = o.targetPlayerId === undefined ? undefined : optStr(o, 'targetPlayerId', { max: 64 });
    const reason = o.reason === undefined ? undefined : optRaw(o, 'reason', 120);
    const snippet = o.snippet === undefined ? undefined : optRaw(o, 'snippet', 160);
    return {
      messageId: str(o, 'messageId', { max: 64 }),
      ...(targetPlayerId ? { targetPlayerId } : {}),
      ...(reason ? { reason } : {}),
      ...(snippet ? { snippet } : {}),
    };
  });
