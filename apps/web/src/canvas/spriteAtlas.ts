import type { CardRankValue, CardSuitName, CardView, GameKind } from '@velvet-noir/shared-events';
import { NOIR } from './theme';

export interface SpriteDef {
  /** Public URL, served from apps/web/public. */
  src: string;
  width: number;
  height: number;
  /** Point inside the sprite that sits on the world coordinate. */
  anchorX: number;
  anchorY: number;
}

export const CARD_SUITS: readonly CardSuitName[] = ['spades', 'hearts', 'diamonds', 'clubs'];
export const CARD_RANKS: readonly CardRankValue[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
export const CHIP_VALUES = [10, 25, 100, 500, 1000] as const;
export type ChipValue = (typeof CHIP_VALUES)[number];
export const AVATAR_PRESETS = ['inspector', 'widow', 'broker', 'drifter'] as const;
export type AvatarPreset = (typeof AVATAR_PRESETS)[number] | 'regular';
export const SLOT_SYMBOLS = [
  'VELVET_7',
  'WILD_NOIR',
  'DIAMOND',
  'CHAMPAGNE',
  'CIGAR',
  'CHERRY',
] as const;
export type SlotSymbolName = (typeof SLOT_SYMBOLS)[number];

export function rankLabel(rank: number): string {
  switch (rank) {
    case 11:
      return 'J';
    case 12:
      return 'Q';
    case 13:
      return 'K';
    case 14:
      return 'A';
    default:
      return String(rank);
  }
}

export function isRedSuit(suit: CardSuitName): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

function def(
  src: string,
  width: number,
  height: number,
  anchorX = width / 2,
  anchorY = height / 2
): SpriteDef {
  return { src: `/sprites/${src}`, width, height, anchorX, anchorY };
}

function buildManifest(): Record<string, SpriteDef> {
  const manifest: Record<string, SpriteDef> = {
    'card:back': def('cards/back.svg', 100, 140),
    'card:face': def('cards/face.svg', 100, 140),
    'table:teen-patti': def('tables/table-teen-patti.svg', 192, 128, 96, 78),
    'table:poker': def('tables/table-poker.svg', 192, 128, 96, 78),
    'table:blackjack': def('tables/table-blackjack.svg', 192, 128, 96, 78),
    'table:slots': def('tables/slot-machine.svg', 64, 112, 32, 96),
    'prop:stool': def('tables/stool.svg', 32, 32, 16, 23),
    'prop:rope-post': def('tables/rope-post.svg', 16, 40, 8, 36),
  };
  for (const suit of CARD_SUITS) {
    manifest[`suit:${suit}`] = def(`cards/suit-${suit}.svg`, 32, 32);
  }
  for (const rank of CARD_RANKS) {
    for (const tone of ['ink', 'red'] as const) {
      manifest[`rank:${rank}:${tone}`] = def(
        `cards/rank-${rankLabel(rank)}-${tone}.svg`,
        48,
        32
      );
    }
  }
  for (const value of CHIP_VALUES) {
    manifest[`chip:${value}`] = def(`chips/chip-${value}.svg`, 64, 64);
  }
  for (const preset of [...AVATAR_PRESETS, 'regular'] as const) {
    manifest[`avatar:${preset}`] = def(`avatars/avatar-${preset}.svg`, 64, 96, 32, 90);
    manifest[`token:${preset}`] = def(`avatars/token-${preset}.svg`, 64, 64);
  }
  for (const symbol of SLOT_SYMBOLS) {
    manifest[`slot:${symbol}`] = def(
      `slots/${symbol.toLowerCase().replace('_', '-')}.svg`,
      64,
      64
    );
  }
  return manifest;
}

export const SPRITE_MANIFEST: Readonly<Record<string, SpriteDef>> = buildManifest();

export function tableSpriteKey(game: GameKind): string {
  return `table:${game}`;
}

export function chipSpriteKey(value: number): string {
  let best: ChipValue = CHIP_VALUES[0];
  for (const v of CHIP_VALUES) {
    if (value >= v) best = v;
  }
  return `chip:${best}`;
}

/** Deterministic preset lookup: unknown presets hash onto a stable known one. */
export function resolveAvatarPreset(preset: string, isBot = false): AvatarPreset {
  if (preset === 'regular') return 'regular';
  if ((AVATAR_PRESETS as readonly string[]).includes(preset)) return preset as AvatarPreset;
  if (isBot) return 'regular';
  let hash = 0;
  for (let i = 0; i < preset.length; i++) hash = (hash * 31 + preset.charCodeAt(i)) >>> 0;
  return AVATAR_PRESETS[hash % AVATAR_PRESETS.length];
}

const images = new Map<string, HTMLImageElement>();
let preloadPromise: Promise<void> | null = null;

/**
 * Loads every sprite once. Failures resolve too, so a missing asset can never
 * stall the floor; drawSprite renders a hairline placeholder instead.
 */
export function preloadSprites(): Promise<void> {
  if (typeof Image === 'undefined') return Promise.resolve();
  preloadPromise ??= Promise.all(
    Object.entries(SPRITE_MANIFEST).map(
      ([key, sprite]) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = sprite.src;
          images.set(key, img);
        })
    )
  ).then(() => undefined);
  return preloadPromise;
}

export function getSpriteImage(key: string): HTMLImageElement | null {
  const img = images.get(key);
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

export interface DrawSpriteOptions {
  scale?: number;
  flipX?: boolean;
  alpha?: number;
  rotation?: number;
}

/** Draws a sprite with its anchor placed at (x, y). */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  key: string,
  x: number,
  y: number,
  options: DrawSpriteOptions = {}
): void {
  const sprite = SPRITE_MANIFEST[key];
  if (!sprite) return;
  const scale = options.scale ?? 1;
  ctx.save();
  ctx.translate(x, y);
  if (options.rotation) ctx.rotate(options.rotation);
  ctx.scale(options.flipX ? -scale : scale, scale);
  if (options.alpha !== undefined) ctx.globalAlpha *= options.alpha;
  const img = getSpriteImage(key);
  if (img) {
    ctx.drawImage(img, -sprite.anchorX, -sprite.anchorY, sprite.width, sprite.height);
  } else {
    ctx.strokeStyle = NOIR.hairline;
    ctx.strokeRect(-sprite.anchorX, -sprite.anchorY, sprite.width, sprite.height);
  }
  ctx.restore();
}

export interface DrawCardOptions {
  rotation?: number;
  alpha?: number;
  /** Horizontal squash used by the peek flip, 1 = flat, 0 = edge-on. */
  squashX?: number;
  highlight?: boolean;
}

/**
 * Draws a playing card centred on (x, y). Passing null or a face-down card
 * draws the card back, so hidden cards can never leak a face.
 */
export function drawCard(
  ctx: CanvasRenderingContext2D,
  card: CardView | null,
  x: number,
  y: number,
  width: number,
  options: DrawCardOptions = {}
): void {
  const scale = width / 100;
  ctx.save();
  ctx.translate(x, y);
  if (options.rotation) ctx.rotate(options.rotation);
  ctx.scale(Math.max(0.02, options.squashX ?? 1), 1);
  if (options.alpha !== undefined) ctx.globalAlpha *= options.alpha;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 12 * scale;
  ctx.shadowOffsetY = 4 * scale;
  ctx.fillStyle = NOIR.void;
  ctx.fillRect(-50 * scale + 2, -70 * scale + 2, 100 * scale - 4, 140 * scale - 4);
  ctx.shadowColor = 'transparent';

  if (!card || !card.faceUp) {
    drawSprite(ctx, 'card:back', 0, 0, { scale });
    // Keeps hidden cards legible against the felt at opponent sizes.
    ctx.strokeStyle = 'rgba(244, 240, 234, 0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-50 * scale, -70 * scale, 100 * scale, 140 * scale);
  } else {
    const tone = isRedSuit(card.suit) ? 'red' : 'ink';
    drawSprite(ctx, 'card:face', 0, 0, { scale });
    drawSprite(ctx, `rank:${card.rank}:${tone}`, -28 * scale, -48 * scale, {
      scale: scale * 0.8,
    });
    drawSprite(ctx, `suit:${card.suit}`, -28 * scale, -24 * scale, { scale: scale * 0.6 });
    drawSprite(ctx, `suit:${card.suit}`, 8 * scale, 24 * scale, { scale: scale * 1.7 });
  }

  if (options.highlight) {
    ctx.strokeStyle = NOIR.crimson;
    ctx.lineWidth = 2;
    ctx.strokeRect(-50 * scale - 2, -70 * scale - 2, 100 * scale + 4, 140 * scale + 4);
  }
  ctx.restore();
}
