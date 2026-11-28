/** Procedural canvas textures: cards, signage, name plates and reel strips. */
import type { CardView } from '@velvet-noir/shared-events';
import * as THREE from 'three';
import { isRedSuit, rankLabel } from '../canvas/spriteAtlas';
import { colorOf, hotAndCold, POCKET_ARC, RouletteNumber, WHEEL_ORDER } from '../lib/roulette';
import { FELT_GRID } from './rouletteMotion';
import { REEL_SYMBOLS } from './reels';

const SERIF = "'Bodoni 72', Didot, 'Playfair Display', 'Times New Roman', serif";
const SANS = "'Avenir Next', 'Century Gothic', 'Segoe UI', system-ui, sans-serif";
const GOLD = '#d4af37';

export const SUIT_GLYPH: Record<CardView['suit'], string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

function draw(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const cardCache = new Map<string, THREE.CanvasTexture>();

export type CardBackSkin = 'house' | 'apex-crown';

export const cardBackSkin = (deck: string | undefined): CardBackSkin =>
  deck === 'apex-crown-deck' ? 'apex-crown' : 'house';

/** The Crown Noir back: gold filigree on crimson, a crown over the monogram. */
function paintCrownBack(ctx: CanvasRenderingContext2D): void {
  const field = ctx.createLinearGradient(0, 0, 180, 260);
  field.addColorStop(0, '#6d0a17');
  field.addColorStop(0.5, '#a01527');
  field.addColorStop(1, '#4a0610');
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, 180, 260);
  const gilt = '#f1d98a';
  ctx.strokeStyle = gilt;
  ctx.fillStyle = gilt;
  ctx.lineWidth = 7;
  ctx.strokeRect(7, 7, 166, 246);
  ctx.lineWidth = 2;
  ctx.strokeRect(17, 17, 146, 226);
  // Sunburst behind the crown.
  ctx.lineWidth = 1;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(90 + Math.cos(a) * 44, 130 + Math.sin(a) * 44);
    ctx.lineTo(90 + Math.cos(a) * 68, 130 + Math.sin(a) * 68);
    ctx.stroke();
  }
  // Crown: three peaks with jewels.
  ctx.beginPath();
  ctx.moveTo(56, 140);
  ctx.lineTo(50, 100);
  ctx.lineTo(72, 118);
  ctx.lineTo(90, 88);
  ctx.lineTo(108, 118);
  ctx.lineTo(130, 100);
  ctx.lineTo(124, 140);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(56, 145, 68, 9);
  for (const [x, y] of [[50, 96], [90, 83], [130, 96]]) {
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = `24px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CROWN NOIR', 90, 180, 130);
  for (const [x, y] of [[32, 34], [148, 34], [32, 226], [148, 226]]) {
    ctx.font = '22px serif';
    ctx.fillText('♛', x, y);
  }
}

export function cardTexture(card: CardView, skin: CardBackSkin = 'house'): THREE.CanvasTexture {
  const key = card.faceUp ? `${card.rank}:${card.suit}` : `back:${skin}`;
  let texture = cardCache.get(key);
  if (texture) return texture;
  texture = draw(180, 260, (ctx) => {
    if (!card.faceUp && skin === 'apex-crown') {
      paintCrownBack(ctx);
      return;
    }
    if (!card.faceUp) {
      ctx.fillStyle = '#12131a';
      ctx.fillRect(0, 0, 180, 260);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, 160, 240);
      ctx.lineWidth = 2;
      for (let i = -260; i < 260; i += 26) {
        ctx.beginPath();
        ctx.moveTo(18 + i, 18);
        ctx.lineTo(18 + i + 224, 242);
        ctx.moveTo(162 - i, 18);
        ctx.lineTo(162 - i - 224, 242);
        ctx.stroke();
      }
      ctx.fillStyle = '#12131a';
      ctx.fillRect(0, 0, 14, 260);
      ctx.fillRect(166, 0, 14, 260);
      ctx.fillStyle = '#b3201a';
      ctx.beginPath();
      ctx.arc(90, 130, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = GOLD;
      ctx.font = `36px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VN', 90, 132);
      return;
    }
    ctx.fillStyle = '#f6f2e8';
    ctx.fillRect(0, 0, 180, 260);
    ctx.strokeStyle = '#b9a45c';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 172, 252);
    ctx.fillStyle = isRedSuit(card.suit) ? '#c2201b' : '#101014';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Oversized indices so a rank reads from the chair.
    ctx.font = `bold 76px ${SERIF}`;
    ctx.fillText(rankLabel(card.rank), 54, 52);
    ctx.font = '56px serif';
    ctx.fillText(SUIT_GLYPH[card.suit], 54, 112);
    ctx.font = '124px serif';
    ctx.fillText(SUIT_GLYPH[card.suit], 106, 190);
  });
  cardCache.set(key, texture);
  return texture;
}

export interface LabelLine {
  text: string;
  color?: string;
  size?: number;
  serif?: boolean;
}

export interface Label {
  texture: THREE.CanvasTexture;
  /** Width over height, for sizing the sprite. */
  aspect: number;
  lines: number;
}

export function labelTexture(
  lines: readonly LabelLine[],
  options: { background?: string; border?: string } = {}
): Label {
  const width = 384;
  const heights = lines.map((l) => (l.size ?? 32) * 1.3);
  const height = Math.ceil(heights.reduce((a, b) => a + b, 0)) + 20;
  const texture = draw(width, height, (ctx) => {
    // Obsidian glass with a gold hairline, matching the HUD.
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(2, 2, width - 4, height - 4, 16);
    else ctx.rect(2, 2, width - 4, height - 4);
    ctx.fillStyle = options.background ?? 'rgba(10,10,15,0.8)';
    ctx.fill();
    ctx.strokeStyle = options.border ?? 'rgba(212,175,55,0.55)';
    ctx.lineWidth = options.border ? 6 : 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let y = 10;
    lines.forEach((line, i) => {
      ctx.font = `${line.size ?? 32}px ${line.serif ? SERIF : SANS}`;
      ctx.fillStyle = line.color ?? '#f4f0ea';
      ctx.fillText(line.text, width / 2, y + heights[i] / 2, width - 18);
      y += heights[i];
    });
  });
  return { texture, aspect: width / height, lines: lines.length };
}

export function signTexture(text: string, color: string): THREE.CanvasTexture {
  return draw(1024, 160, (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `84px ${SERIF}`;
    ctx.shadowColor = color;
    ctx.shadowBlur = 28;
    ctx.fillStyle = color;
    ctx.fillText(text, 512, 82, 990);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,250,235,0.85)';
    ctx.fillText(text, 512, 82, 990);
  });
}

const SYMBOL_ART: Record<(typeof REEL_SYMBOLS)[number], [string, string]> = {
  VELVET_7: ['7', '#c2201b'],
  WILD_NOIR: ['WILD', '#101014'],
  DIAMOND: ['♦', '#1f6fd1'],
  CHAMPAGNE: ['♛', '#a5801c'],
  CIGAR: ['BAR', '#5a321a'],
  CHERRY: ['♥', '#d1274a'],
};

/** Vertical strip wrapped around a drum; symbol 0 occupies the bottom of the canvas. */
export function reelStripTexture(): THREE.CanvasTexture {
  const cell = 128;
  const count = REEL_SYMBOLS.length;
  return draw(cell, cell * count, (ctx) => {
    REEL_SYMBOLS.forEach((symbol, i) => {
      const top = (count - 1 - i) * cell;
      const [glyph, color] = SYMBOL_ART[symbol];
      ctx.fillStyle = '#f6f2e8';
      ctx.fillRect(0, top, cell, cell);
      ctx.fillStyle = '#cbb877';
      ctx.fillRect(0, top, cell, 3);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${glyph.length > 1 ? 44 : 92}px ${SERIF}`;
      ctx.fillText(glyph, cell / 2, top + cell / 2, cell - 10);
    });
  });
}

// ---------------- surfaces ----------------
// Built on first use (they need a DOM), then cached for the life of the page.

function once<T>(build: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= build());
}

/** Small seeded generator, so the stone looks the same on every visit. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tiling = (texture: THREE.CanvasTexture): THREE.CanvasTexture => {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

const MARBLE_SIZE = 512;

function veins(random: () => number): Array<{ points: Array<[number, number]>; width: number; gold: boolean }> {
  return Array.from({ length: 16 }, (_, i) => {
    let x = random() * MARBLE_SIZE;
    let y = random() * MARBLE_SIZE;
    let angle = random() * Math.PI * 2;
    const points: Array<[number, number]> = [[x, y]];
    for (let step = 0; step < 26; step++) {
      angle += (random() - 0.5) * 0.9;
      x += Math.cos(angle) * 11;
      y += Math.sin(angle) * 11;
      points.push([x, y]);
    }
    return { points, width: 0.5 + random() * (i % 5 === 0 ? 2.4 : 1.1), gold: i % 3 === 0 };
  });
}

/** Strokes every vein nine times over, offset by a tile, so the seams disappear. */
function strokeWrapped(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<[number, number]>
): void {
  for (const dx of [-MARBLE_SIZE, 0, MARBLE_SIZE]) {
    for (const dy of [-MARBLE_SIZE, 0, MARBLE_SIZE]) {
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
      ctx.stroke();
    }
  }
}

/** Veined midnight onyx: colour with gold and smoke veining, plus a matching roughness map. */
export const onyxMarble = once(() => {
  const random = seeded(1927);
  const lines = veins(random);
  const clouds = Array.from({ length: 46 }, () => ({
    x: random() * MARBLE_SIZE,
    y: random() * MARBLE_SIZE,
    r: 40 + random() * 110,
    light: random() > 0.5,
  }));

  const map = tiling(
    draw(MARBLE_SIZE, MARBLE_SIZE, (ctx) => {
      ctx.fillStyle = '#272a36';
      ctx.fillRect(0, 0, MARBLE_SIZE, MARBLE_SIZE);
      for (const cloud of clouds) {
        const gradient = ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.r);
        gradient.addColorStop(0, cloud.light ? 'rgba(86,90,112,0.2)' : 'rgba(6,6,11,0.34)');
        gradient.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, MARBLE_SIZE, MARBLE_SIZE);
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const vein of lines) {
        ctx.strokeStyle = vein.gold ? 'rgba(206,168,72,0.52)' : 'rgba(176,182,204,0.17)';
        ctx.lineWidth = vein.width;
        strokeWrapped(ctx, vein.points);
      }
    })
  );

  const roughnessMap = tiling(
    draw(MARBLE_SIZE, MARBLE_SIZE, (ctx) => {
      ctx.fillStyle = 'rgb(100,100,100)';
      ctx.fillRect(0, 0, MARBLE_SIZE, MARBLE_SIZE);
      for (const vein of lines) {
        ctx.strokeStyle = vein.gold ? 'rgb(170,170,170)' : 'rgb(225,225,225)';
        ctx.lineWidth = vein.width * 2.5;
        strokeWrapped(ctx, vein.points);
      }
    })
  );
  roughnessMap.colorSpace = THREE.NoColorSpace;

  return { map, roughnessMap };
});

/** Art-Deco inlay strip: twin rails framing a run of fans and keystones. */
export const decoTrimTexture = once(() =>
  tiling(
    draw(256, 64, (ctx) => {
      ctx.strokeStyle = '#d8b75a';
      ctx.fillStyle = '#d8b75a';
      ctx.fillRect(0, 2, 256, 4);
      ctx.fillRect(0, 58, 256, 4);
      ctx.fillRect(0, 11, 256, 1.5);
      ctx.fillRect(0, 52, 256, 1.5);
      ctx.lineWidth = 2;
      for (const centre of [64, 192]) {
        for (const radius of [12, 22, 32]) {
          ctx.beginPath();
          ctx.arc(centre, 50, radius, Math.PI, Math.PI * 2);
          ctx.stroke();
        }
        for (let ray = 1; ray < 6; ray++) {
          const angle = Math.PI + (ray / 6) * Math.PI;
          ctx.beginPath();
          ctx.moveTo(centre, 50);
          ctx.lineTo(centre + Math.cos(angle) * 32, 50 + Math.sin(angle) * 32);
          ctx.stroke();
        }
      }
      for (const centre of [0, 128, 256]) {
        ctx.beginPath();
        ctx.moveTo(centre, 18);
        ctx.lineTo(centre + 12, 32);
        ctx.lineTo(centre, 46);
        ctx.lineTo(centre - 12, 32);
        ctx.closePath();
        ctx.fill();
      }
    })
  )
);

/** Sunburst floor medallion, transparent around the inlay. */
export const medallionTexture = once(() =>
  draw(512, 512, (ctx) => {
    ctx.translate(256, 256);
    ctx.strokeStyle = '#d8b75a';
    ctx.fillStyle = 'rgba(216,183,90,0.55)';
    for (const [radius, width] of [[250, 5], [236, 2], [168, 3], [60, 3], [44, 1.5]]) {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 32; i++) {
      ctx.save();
      ctx.rotate((i / 32) * Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(-5, -64);
      ctx.lineTo(0, i % 2 ? -150 : -232);
      ctx.lineTo(5, -64);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  })
);

export type FeltGame = 'teen-patti' | 'poker' | 'blackjack';

const FELT_NAME: Record<FeltGame, string> = {
  'teen-patti': 'Teen Patti',
  poker: "Texas Hold'em",
  blackjack: 'Blackjack',
};

const feltCache = new Map<string, THREE.CanvasTexture>();

/** Printed felt: betting line, dealer arc and the house crest. `aspect` is depth over width. */
export function feltTexture(game: FeltGame, aspect: number): THREE.CanvasTexture {
  let texture = feltCache.get(game);
  if (texture) return texture;
  const width = 1024;
  const height = Math.round(width * aspect);
  texture = draw(width, height, (ctx) => {
    const cx = width / 2;
    const cy = height / 2;
    const ink = 'rgba(240,214,140,0.7)';
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    const ring = (scale: number, line: number, from = 0, to = Math.PI * 2) => {
      ctx.lineWidth = line;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cx * scale, cy * scale, 0, from, to);
      ctx.stroke();
    };
    ring(0.95, 3);
    // The betting line.
    ring(0.7, 5);
    ring(0.675, 1.5);
    // The dealer's arc, across the far side.
    ring(0.46, 2.5, Math.PI * 1.2, Math.PI * 1.8);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const crest = cy + cy * 0.26;
    ctx.font = `66px ${SERIF}`;
    ctx.fillText('Velvet Noir', cx, crest, width * 0.5);
    ctx.font = `28px ${SANS}`;
    ctx.fillText(FELT_NAME[game], cx, crest + 52, width * 0.4);
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 190, crest);
      ctx.lineTo(cx + side * 270, crest);
      ctx.stroke();
      ctx.save();
      ctx.translate(cx + side * 285, crest);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }
  });
  feltCache.set(game, texture);
  return texture;
}

export type ArtworkVariant = 'skyline' | 'fan' | 'mirror';

const artCache = new Map<ArtworkVariant, THREE.CanvasTexture>();

/** Art-Deco wall pieces. The mirror variant is a faint etched overlay for reflective glass. */
export function artworkTexture(variant: ArtworkVariant): THREE.CanvasTexture {
  let texture = artCache.get(variant);
  if (texture) return texture;
  texture = draw(256, 384, (ctx) => {
    const goldInk = '#d8b75a';
    if (variant === 'mirror') {
      const sheen = ctx.createLinearGradient(0, 0, 256, 384);
      sheen.addColorStop(0, '#9aa0b4');
      sheen.addColorStop(0.45, '#4d5266');
      sheen.addColorStop(0.55, '#aeb4c6');
      sheen.addColorStop(1, '#3c4052');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, 256, 384);
      ctx.strokeStyle = 'rgba(247,230,180,0.75)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 8; i++) {
        const angle = Math.PI + (i / 8) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(128, 384);
        ctx.lineTo(128 + Math.cos(angle) * 90, 384 + Math.sin(angle) * 90);
        ctx.stroke();
      }
      ctx.strokeRect(14, 14, 228, 356);
      return;
    }
    const sky = ctx.createLinearGradient(0, 0, 0, 384);
    sky.addColorStop(0, variant === 'fan' ? '#0b2b27' : '#120f22');
    sky.addColorStop(1, variant === 'fan' ? '#06100f' : '#4a0d16');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 256, 384);
    ctx.strokeStyle = goldInk;
    ctx.fillStyle = goldInk;
    if (variant === 'skyline') {
      ctx.lineWidth = 2;
      for (let i = 0; i <= 14; i++) {
        const angle = Math.PI + (i / 14) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(128, 214);
        ctx.lineTo(128 + Math.cos(angle) * 170, 214 + Math.sin(angle) * 170);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(128, 214, 52, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#07070b';
      [[20, 90], [48, 140], [82, 110], [112, 196], [146, 124], [180, 166], [212, 100]].forEach(
        ([x, tall]) => {
          ctx.fillRect(x, 384 - tall - 26, 28, tall);
          ctx.fillRect(x + 8, 384 - tall - 44, 12, 18);
        }
      );
    } else {
      for (let tier = 0; tier < 4; tier++) {
        const y = 330 - tier * 66;
        for (const radius of [86, 66, 46]) {
          ctx.lineWidth = radius === 86 ? 4 : 1.5;
          ctx.beginPath();
          ctx.arc(128, y, radius, Math.PI, Math.PI * 2);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(128, y, 14, Math.PI, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = goldInk;
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 236, 364);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(18, 18, 220, 348);
  });
  artCache.set(variant, texture);
  return texture;
}

/** Warm light climbing the back bar from under the shelves. */
export const amberGlowTexture = once(() =>
  draw(64, 256, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    for (let band = 0; band < 3; band++) {
      const top = band / 3;
      gradient.addColorStop(top, '#2a0d04');
      gradient.addColorStop(top + 0.29, '#ffab48');
      gradient.addColorStop(top + 0.32, '#6a2a08');
    }
    gradient.addColorStop(1, '#2a0d04');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 256);
  })
);

/** The bar's neon sign. */
export const marqueeTexture = once(() =>
  draw(1024, 224, (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `96px ${SERIF}`;
    ctx.shadowColor = '#ff9d2e';
    ctx.shadowBlur = 34;
    ctx.fillStyle = '#ffc861';
    ctx.fillText('THE VELVET BAR', 512, 104, 920);
    ctx.fillText('THE VELVET BAR', 512, 104, 920);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff6dc';
    ctx.fillText('THE VELVET BAR', 512, 104, 920);
    ctx.shadowColor = '#ff2a4a';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ff5068';
    ctx.fillRect(160, 178, 704, 6);
    ctx.fillRect(264, 30, 496, 4);
  })
);

// ---------------- speech ----------------

/** Greedy word wrap by character count; over-long words are split. */
export function wrapText(text: string, perLine = 24, maxLines = 4): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    let rest = word;
    while (rest.length > perLine) {
      if (line) lines.push(line);
      line = '';
      lines.push(rest.slice(0, perLine));
      rest = rest.slice(perLine);
    }
    if (!rest) continue;
    if (line && line.length + 1 + rest.length > perLine) {
      lines.push(line);
      line = rest;
    } else {
      line = line ? `${line} ${rest}` : rest;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1].slice(0, perLine - 1)}…`;
  return kept;
}

export function bubbleTexture(text: string): Label {
  const width = 448;
  const lines = wrapText(text);
  const height = lines.length * 40 + 52;
  const texture = draw(width, height, (ctx) => {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(4, 4, width - 8, height - 26, 24);
    else ctx.rect(4, 4, width - 8, height - 26);
    ctx.fillStyle = 'rgba(244,240,234,0.95)';
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 4;
    ctx.stroke();
    // The tail points down at the speaker.
    ctx.beginPath();
    ctx.moveTo(width / 2 - 16, height - 23);
    ctx.lineTo(width / 2, height - 4);
    ctx.lineTo(width / 2 + 16, height - 23);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#17141c';
    ctx.font = `30px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => ctx.fillText(line, width / 2, 36 + i * 40, width - 30));
  });
  return { texture, aspect: width / height, lines: lines.length };
}

// ---------------- roulette ----------------

const POCKET_FILL = { RED: '#b3141f', BLACK: '#101014', GREEN: '#0b6b45' } as const;

/** The pocket ring, drawn with pocket 0 centred at the top and running clockwise. */
export const wheelTexture = once(() =>
  draw(1024, 1024, (ctx) => {
    ctx.translate(512, 512);
    ctx.fillStyle = '#2a160c';
    ctx.beginPath();
    ctx.arc(0, 0, 512, 0, Math.PI * 2);
    ctx.fill();
    WHEEL_ORDER.forEach((n, i) => {
      const mid = i * POCKET_ARC - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(0, 0, 500, mid - POCKET_ARC / 2, mid + POCKET_ARC / 2);
      ctx.arc(0, 0, 300, mid + POCKET_ARC / 2, mid - POCKET_ARC / 2, true);
      ctx.closePath();
      ctx.fillStyle = POCKET_FILL[colorOf(n)];
      ctx.fill();
      ctx.save();
      ctx.rotate(i * POCKET_ARC);
      ctx.fillStyle = '#f6f2e8';
      ctx.font = `bold 50px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(n), 0, -448);
      ctx.restore();
    });
    ctx.strokeStyle = '#d8b75a';
    ctx.lineWidth = 6;
    for (const r of [500, 396, 300]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const dish = ctx.createRadialGradient(0, 0, 40, 0, 0, 296);
    dish.addColorStop(0, '#6a4a1c');
    dish.addColorStop(1, '#2a160c');
    ctx.fillStyle = dish;
    ctx.beginPath();
    ctx.arc(0, 0, 296, 0, Math.PI * 2);
    ctx.fill();
  })
);

/** The printed layout: zero, the 12 x 3 grid, columns, dozens and even-money boxes. */
export const rouletteFeltTexture = once(() =>
  draw(FELT_GRID.width, FELT_GRID.height, (ctx) => {
    ctx.strokeStyle = 'rgba(240,214,140,0.85)';
    ctx.lineWidth = 3;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const box = (x: number, y: number, w: number, h: number, label: string, fill?: string) => {
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
      }
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = '#f6f2e8';
      ctx.font = `${label.length > 3 ? 28 : 34}px ${SANS}`;
      ctx.fillText(label, x + w / 2, y + h / 2, w - 6);
    };
    const { left, top, cellW, cellH, outsideH } = FELT_GRID;
    box(0, top, left, cellH * 3, '0', POCKET_FILL.GREEN);
    for (let n = 1; n <= 36; n++) {
      const col = Math.floor((n - 1) / 3);
      const row = 2 - ((n - 1) % 3);
      box(left + col * cellW, top + row * cellH, cellW, cellH, String(n), POCKET_FILL[colorOf(n)]);
    }
    [0, 1, 2].forEach((row) => box(left + 12 * cellW, top + row * cellH, left, cellH, '2:1'));
    ['1st 12', '2nd 12', '3rd 12'].forEach((label, i) =>
      box(left + i * 4 * cellW, top + 3 * cellH, 4 * cellW, outsideH, label)
    );
    ['1-18', 'EVEN', 'RED', 'BLACK', 'ODD', '19-36'].forEach((label, i) =>
      box(
        left + i * 2 * cellW,
        top + 3 * cellH + outsideH,
        2 * cellW,
        outsideH,
        label,
        label === 'RED' ? POCKET_FILL.RED : label === 'BLACK' ? POCKET_FILL.BLACK : undefined
      )
    );
  })
);

/** Recent numbers, newest first, with the hot and cold runs beneath. */
export function marqueeBoardTexture(
  history: readonly RouletteNumber[]
): THREE.CanvasTexture {
  const { hot, cold } = hotAndCold(history);
  return draw(1024, 320, (ctx) => {
    ctx.fillStyle = '#0b0a10';
    ctx.fillRect(0, 0, 1024, 320);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 1012, 308);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = GOLD;
    ctx.font = `44px ${SERIF}`;
    ctx.fillText('EUROPEAN ROULETTE', 512, 48);
    if (history.length === 0) {
      ctx.fillStyle = '#a49e94';
      ctx.font = `36px ${SANS}`;
      ctx.fillText('Awaiting the first spin', 512, 170);
      return;
    }
    history.slice(0, 12).forEach((entry, i) => {
      const x = 62 + i * 82;
      ctx.beginPath();
      ctx.arc(x, 134, i === 0 ? 40 : 34, 0, Math.PI * 2);
      ctx.fillStyle = POCKET_FILL[entry.color];
      ctx.fill();
      ctx.lineWidth = i === 0 ? 6 : 2;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `bold 34px ${SANS}`;
      ctx.fillText(String(entry.number), x, 136);
    });
    ctx.font = `38px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ff6a4e';
    ctx.fillText(`HOT  ${hot.join(' · ')}`, 40, 250, 450);
    ctx.fillStyle = '#6fc3ff';
    ctx.fillText(`COLD  ${cold.join(' · ')}`, 540, 250, 450);
  });
}

// ---------------- leaderboard board ----------------

export const leaderboardTexture = once(() =>
  draw(512, 640, (ctx) => {
    ctx.fillStyle = '#0c0b12';
    ctx.fillRect(0, 0, 512, 640);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 620);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f3dfa2';
    ctx.font = `68px ${SERIF}`;
    ctx.fillText('HIGH ROLLERS', 256, 84, 460);
    ctx.font = '60px serif';
    ctx.fillText('♛', 256, 164);
    for (let i = 0; i < 5; i++) {
      const y = 250 + i * 68;
      ctx.fillStyle = i === 0 ? '#f3dfa2' : 'rgba(244,240,234,0.7)';
      ctx.font = `40px ${SERIF}`;
      ctx.fillText(String(i + 1), 74, y);
      ctx.fillRect(120, y - 6, 220 - i * 18, 12);
      ctx.fillRect(390, y - 6, 60, 12);
    }
    ctx.fillStyle = '#a49e94';
    ctx.font = `30px ${SANS}`;
    ctx.fillText('Press E to read', 256, 594);
  })
);

// ---------------- penthouse ----------------

/** A night city seen from high up: layered towers with lit windows. Seamless sideways. */
export const citySkylineTexture = once(() => {
  const random = seeded(4747);
  const texture = draw(1024, 512, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#05060f');
    sky.addColorStop(0.6, '#15112e');
    sky.addColorStop(1, '#3a1d46');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1024, 512);
    const layers = [
      { body: '#141530', base: 150, tall: 190, lit: 0.12 },
      { body: '#0c0d1c', base: 90, tall: 210, lit: 0.2 },
      { body: '#05050c', base: 40, tall: 160, lit: 0.26 },
    ];
    for (const layer of layers) {
      let x = 0;
      while (x < 1024) {
        const w = Math.min(1024 - x, 34 + Math.floor(random() * 58));
        const h = layer.base + Math.floor(random() * layer.tall);
        ctx.fillStyle = layer.body;
        ctx.fillRect(x, 512 - h, w - 3, h);
        if (random() > 0.7) ctx.fillRect(x + w / 2 - 2, 512 - h - 28, 3, 28);
        for (let wy = 512 - h + 8; wy < 504; wy += 12) {
          for (let wx = x + 5; wx < x + w - 9; wx += 10) {
            if (random() > layer.lit) continue;
            ctx.fillStyle = random() > 0.8 ? '#8fd4ff' : '#ffd488';
            ctx.fillRect(wx, wy, 4, 6);
          }
        }
        x += w;
      }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
});

/** Thin slanted streaks on transparency, tiled and scrolled downward as rain. */
export const rainTexture = once(() => {
  const random = seeded(8086);
  return tiling(
    draw(256, 512, (ctx) => {
      ctx.lineCap = 'round';
      for (let i = 0; i < 150; i++) {
        const x = random() * 256;
        const y = random() * 512;
        const length = 14 + random() * 46;
        ctx.strokeStyle = `rgba(190,215,255,${0.18 + random() * 0.45})`;
        ctx.lineWidth = 0.6 + random() * 1.2;
        // Drawn twice so a streak crossing the bottom edge reappears at the top.
        for (const dy of [0, -512]) {
          ctx.beginPath();
          ctx.moveTo(x, y + dy);
          ctx.lineTo(x - length * 0.12, y + length + dy);
          ctx.stroke();
        }
      }
    })
  );
});
