import type { Direction8 } from '@velvet-noir/shared-events';

export const TILE_W = 64;
export const TILE_H = 32;

export interface GridPoint {
  gridX: number;
  gridY: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

/** World-space camera: (x, y) is the iso point shown at the viewport centre. */
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Viewport {
  width: number;
  height: number;
}

/** Centre of the diamond tile at (gridX, gridY), in iso world pixels. */
export function isoToScreen(gridX: number, gridY: number): ScreenPoint {
  return {
    x: (gridX - gridY) * (TILE_W / 2),
    y: (gridX + gridY) * (TILE_H / 2),
  };
}

/** Exact inverse of isoToScreen; returns fractional grid coordinates. */
export function screenToIso(x: number, y: number): GridPoint {
  const a = x / (TILE_W / 2);
  const b = y / (TILE_H / 2);
  return { gridX: (a + b) / 2, gridY: (b - a) / 2 };
}

/** Integer tile under an iso world point. */
export function pickTile(x: number, y: number): GridPoint {
  const g = screenToIso(x, y);
  // `+ 0` normalises -0 so tile keys and equality checks stay stable.
  return { gridX: Math.round(g.gridX) + 0, gridY: Math.round(g.gridY) + 0 };
}

export function worldToViewport(
  point: ScreenPoint,
  camera: Camera,
  viewport: Viewport
): ScreenPoint {
  return {
    x: (point.x - camera.x) * camera.zoom + viewport.width / 2,
    y: (point.y - camera.y) * camera.zoom + viewport.height / 2,
  };
}

export function viewportToWorld(
  point: ScreenPoint,
  camera: Camera,
  viewport: Viewport
): ScreenPoint {
  return {
    x: (point.x - viewport.width / 2) / camera.zoom + camera.x,
    y: (point.y - viewport.height / 2) / camera.zoom + camera.y,
  };
}

/** Y-axis painter's order: z = y_foot + x_offset * 1e-4. */
export function depthKey(gridX: number, gridY: number): number {
  return isoToScreen(gridX, gridY).y + gridX * 1e-4;
}

/**
 * Compass facing for a grid step, in screen terms: north is up the screen,
 * which is the (-1, -1) grid direction.
 */
export function directionFromDelta(
  dx: number,
  dy: number,
  fallback: Direction8 = 'S'
): Direction8 {
  if (dx === 0 && dy === 0) return fallback;
  const screen = isoToScreen(dx, dy);
  // Undo the 2:1 squash so each compass sector covers an equal 45 degrees.
  const angle = Math.atan2(screen.y * 2, screen.x);
  const sectors: Direction8[] = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  const index = Math.round(angle / (Math.PI / 4));
  return sectors[(index + 8) % 8];
}

/** Camera that fits a cols x rows diamond floor into the viewport. */
export function fitCamera(
  cols: number,
  rows: number,
  viewport: Viewport,
  minZoom = 0.55,
  maxZoom = 1.6
): Camera {
  const worldW = ((cols + rows) / 2) * TILE_W;
  const worldH = ((cols + rows) / 2) * TILE_H + 96;
  const zoom = Math.min(viewport.width / worldW, viewport.height / worldH);
  const center = isoToScreen((cols - 1) / 2, (rows - 1) / 2);
  return {
    x: center.x,
    y: center.y - 16,
    zoom: Math.min(maxZoom, Math.max(minZoom, zoom)),
  };
}
