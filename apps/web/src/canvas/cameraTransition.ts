import type { Camera } from './isoMath';

export const TRANSITION_MS = 550;

export type CameraMode = 'ISOMETRIC_FLOOR' | 'FIRST_PERSON_TABLE';

export type Easing = (t: number) => number;

/** CSS-compatible cubic-bezier(x1, y1, x2, y2) easing. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): Easing {
  const coord = (s: number, p1: number, p2: number) => {
    const inv = 1 - s;
    return 3 * inv * inv * s * p1 + 3 * inv * s * s * p2 + s * s * s;
  };
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    // x(s) is monotonic for x1, x2 in [0, 1], so bisection always converges.
    let lo = 0;
    let hi = 1;
    let s = t;
    for (let i = 0; i < 32; i++) {
      const x = coord(s, x1, x2);
      if (Math.abs(x - t) < 1e-6) break;
      if (x < t) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
    return coord(s, y1, y2);
  };
}

export const easeNoir: Easing = cubicBezier(0.65, 0, 0.35, 1);

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Pans linearly and zooms geometrically, so the zoom rate feels constant. */
export function lerpCamera(from: Camera, to: Camera, t: number): Camera {
  return {
    x: lerp(from.x, to.x, t),
    y: lerp(from.y, to.y, t),
    zoom: from.zoom * Math.pow(to.zoom / from.zoom, t),
  };
}

export interface TransitionFrame {
  /** 0 = on the isometric floor, 1 = seated in first person. */
  depth: number;
  /** Which canvas is on screen for this frame. */
  layer: 'floor' | 'stage';
  /** How far the floor camera has pushed into the target table, 0..1. */
  floorZoomMix: number;
  /** Vignette iris aperture, 1 = fully open, 0 = closed. */
  iris: number;
  /** Scale applied to the first-person stage as it settles. */
  stageScale: number;
  settled: boolean;
}

export function frameAtDepth(depth: number, settled = false): TransitionFrame {
  const d = Math.min(1, Math.max(0, depth));
  const layer = d < 0.5 ? 'floor' : 'stage';
  return {
    depth: d,
    layer,
    floorZoomMix: Math.min(1, d * 2),
    iris: layer === 'floor' ? 1 - d * 2 : d * 2 - 1,
    stageScale: 1 + 0.14 * (1 - Math.max(0, d * 2 - 1)),
    settled,
  };
}

/** Time-based state machine between the floor and the first-person table. */
export class ViewTransition {
  private from = 0;
  private to = 0;
  private startedAt = 0;
  private duration = 0;

  constructor(private readonly fullDurationMs: number = TRANSITION_MS) {}

  get target(): CameraMode {
    return this.to === 1 ? 'FIRST_PERSON_TABLE' : 'ISOMETRIC_FLOOR';
  }

  /** Begins (or reverses mid-flight) a move towards `mode`. */
  moveTo(mode: CameraMode, nowMs: number): void {
    const to = mode === 'FIRST_PERSON_TABLE' ? 1 : 0;
    if (to === this.to) return;
    const current = this.sample(nowMs).depth;
    this.from = current;
    this.to = to;
    this.startedAt = nowMs;
    this.duration = this.fullDurationMs * Math.abs(to - current);
  }

  sample(nowMs: number): TransitionFrame {
    const t =
      this.duration <= 0 ? 1 : Math.min(1, Math.max(0, (nowMs - this.startedAt) / this.duration));
    return frameAtDepth(lerp(this.from, this.to, easeNoir(t)), t >= 1);
  }
}

/** Paints the closing/opening vignette iris over a canvas. */
export function drawIris(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  aperture: number
): void {
  if (aperture >= 1) return;
  const cx = width / 2;
  const cy = height / 2;
  const maxRadius = Math.hypot(cx, cy) * 1.05;
  const radius = Math.max(0, aperture) * maxRadius;
  ctx.save();
  if (radius < 1) {
    ctx.fillStyle = '#070709';
    ctx.fillRect(0, 0, width, height);
  } else {
    const gradient = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius);
    gradient.addColorStop(0, 'rgba(7, 7, 9, 0)');
    gradient.addColorStop(1, 'rgba(7, 7, 9, 1)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(230, 46, 37, 0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
