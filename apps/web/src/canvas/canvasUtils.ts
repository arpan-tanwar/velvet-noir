import { MONO_FONT, NOIR } from './theme';

export interface CanvasMetrics {
  /** CSS pixel size of the canvas. */
  width: number;
  height: number;
  dpr: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function rectContains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

/**
 * Keeps the backing store matched to the CSS size and device pixel ratio and
 * leaves the context scaled so all drawing happens in CSS pixels.
 */
export function syncCanvasToDisplay(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): CanvasMetrics {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const backingW = Math.round(width * dpr);
  const backingH = Math.round(height * dpr);
  if (canvas.width !== backingW || canvas.height !== backingH) {
    canvas.width = backingW;
    canvas.height = backingH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { width, height, dpr };
}

export interface TextStyle {
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  weight?: number;
  family?: string;
  tracking?: number;
  maxWidth?: number;
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  style: TextStyle = {}
): void {
  ctx.save();
  ctx.font = `${style.weight ?? 500} ${style.size ?? 11}px ${style.family ?? MONO_FONT}`;
  ctx.fillStyle = style.color ?? NOIR.ink;
  ctx.textAlign = style.align ?? 'center';
  ctx.textBaseline = style.baseline ?? 'middle';
  if (style.tracking && 'letterSpacing' in ctx) {
    ctx.letterSpacing = `${style.tracking}px`;
  }
  ctx.fillText(text, x, y, style.maxWidth);
  ctx.restore();
}

/** A hairline-bordered evidence tag with centred text. */
export function drawTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  options: { accent?: boolean; size?: number } = {}
): Rect {
  const size = options.size ?? 10;
  ctx.save();
  ctx.font = `600 ${size}px ${MONO_FONT}`;
  const w = Math.ceil(ctx.measureText(text).width) + 14;
  const h = size + 9;
  const rect = { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h };
  ctx.fillStyle = 'rgba(7, 7, 9, 0.9)';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.strokeStyle = options.accent ? NOIR.crimson : NOIR.hairlineStrong;
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
  ctx.restore();
  drawText(ctx, text, cx, cy + 0.5, { size, weight: 600 });
  return rect;
}
