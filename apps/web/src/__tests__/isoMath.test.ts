import { describe, expect, it } from 'vitest';
import { PREVIEW_TABLES, buildBlockedSet, computeFloorSize, findPath, footprintTiles, seatTiles, tileKey } from '../canvas/floorLayout';
import {
  TILE_H,
  TILE_W,
  depthKey,
  directionFromDelta,
  isoToScreen,
  pickTile,
  screenToIso,
  viewportToWorld,
  worldToViewport,
} from '../canvas/isoMath';

describe('isoMath', () => {
  it('uses 64x32 diamond tiles', () => {
    expect([TILE_W, TILE_H]).toEqual([64, 32]);
    expect(isoToScreen(0, 0)).toEqual({ x: 0, y: 0 });
    expect(isoToScreen(1, 0)).toEqual({ x: 32, y: 16 });
    expect(isoToScreen(0, 1)).toEqual({ x: -32, y: 16 });
  });

  it('round-trips integer and fractional coordinates precisely', () => {
    for (let gridX = -8; gridX <= 40; gridX += 0.37) {
      for (let gridY = -8; gridY <= 40; gridY += 1.13) {
        const s = isoToScreen(gridX, gridY);
        const g = screenToIso(s.x, s.y);
        expect(g.gridX).toBeCloseTo(gridX, 9);
        expect(g.gridY).toBeCloseTo(gridY, 9);
      }
    }
  });

  it('picks the tile for any point inside its diamond', () => {
    const c = isoToScreen(7, 3);
    const insideOffsets = [
      [0, 0],
      [30, 0],
      [-30, 0],
      [0, 15],
      [0, -15],
      [15, 7],
    ];
    for (const [dx, dy] of insideOffsets) {
      expect(pickTile(c.x + dx, c.y + dy)).toEqual({ gridX: 7, gridY: 3 });
    }
    expect(pickTile(c.x + 40, c.y)).not.toEqual({ gridX: 7, gridY: 3 });
    expect(pickTile(0, -1)).toEqual({ gridX: 0, gridY: 0 });
  });

  it('inverts the camera transform', () => {
    const camera = { x: 120, y: 260, zoom: 1.75 };
    const viewport = { width: 1280, height: 720 };
    const point = { x: -33.5, y: 412.25 };
    const back = viewportToWorld(worldToViewport(point, camera, viewport), camera, viewport);
    expect(back.x).toBeCloseTo(point.x, 9);
    expect(back.y).toBeCloseTo(point.y, 9);
  });

  it('sorts by foot Y, breaking ties on X', () => {
    expect(depthKey(2, 2)).toBeGreaterThan(depthKey(1, 1));
    expect(depthKey(3, 1)).toBeGreaterThan(depthKey(1, 3));
  });

  it('maps grid steps to screen compass directions', () => {
    expect(directionFromDelta(-1, -1)).toBe('N');
    expect(directionFromDelta(1, 1)).toBe('S');
    expect(directionFromDelta(1, -1)).toBe('E');
    expect(directionFromDelta(-1, 1)).toBe('W');
    expect(directionFromDelta(1, 0)).toBe('SE');
    expect(directionFromDelta(0, 1)).toBe('SW');
    expect(directionFromDelta(-1, 0)).toBe('NW');
    expect(directionFromDelta(0, -1)).toBe('NE');
    expect(directionFromDelta(0, 0, 'W')).toBe('W');
  });
});

describe('floor layout', () => {
  const size = computeFloorSize(PREVIEW_TABLES);
  const blocked = buildBlockedSet(PREVIEW_TABLES);

  it('keeps the server layout inside the server movement bounds', () => {
    expect(size).toEqual({ cols: 24, rows: 16 });
  });

  it('gives every table distinct seats outside its own footprint', () => {
    for (const gameType of ['teen-patti', 'poker', 'blackjack'] as const) {
      for (let maxSeats = 2; maxSeats <= 9; maxSeats++) {
        const table = { ...PREVIEW_TABLES[0], gameType, maxSeats };
        const seats = seatTiles(table).map((t) => tileKey(t.gridX, t.gridY));
        const body = new Set(footprintTiles(table).map((t) => tileKey(t.gridX, t.gridY)));
        expect(new Set(seats).size).toBe(maxSeats);
        expect(seats.some((s) => body.has(s))).toBe(false);
      }
    }
  });

  it('paths around furniture one adjacent tile at a time', () => {
    const from = { gridX: 1, gridY: 4 };
    const to = { gridX: 7, gridY: 4 };
    const path = findPath(from, to, size, blocked);
    expect(path.at(-1)).toEqual(to);
    let previous = from;
    for (const step of path) {
      expect(blocked.has(tileKey(step.gridX, step.gridY))).toBe(false);
      expect(Math.abs(step.gridX - previous.gridX)).toBeLessThanOrEqual(1);
      expect(Math.abs(step.gridY - previous.gridY)).toBeLessThanOrEqual(1);
      previous = step;
    }
  });

  it('refuses to path onto a table or off the floor', () => {
    expect(findPath({ gridX: 0, gridY: 0 }, { gridX: 4, gridY: 4 }, size, blocked)).toEqual([]);
    expect(findPath({ gridX: 0, gridY: 0 }, { gridX: -1, gridY: 0 }, size, blocked)).toEqual([]);
  });
});
