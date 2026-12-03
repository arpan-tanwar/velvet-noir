import type { CasinoGameKind, GameKind, TableSummary } from '@velvet-noir/shared-events';
import { GridPoint, isoToScreen } from './isoMath';

export interface FloorSize {
  cols: number;
  rows: number;
}

// Mirrors the server's movement bounds; walking past them is rejected.
const MIN_COLS = 24;
const MIN_ROWS = 16;
const EDGE_MARGIN = 3;

export function tileKey(gridX: number, gridY: number): string {
  return `${gridX},${gridY}`;
}

/** The server owns table positions; the floor grows to contain them. */
export function computeFloorSize(tables: readonly TableSummary[]): FloorSize {
  let cols = MIN_COLS;
  let rows = MIN_ROWS;
  for (const t of tables) {
    cols = Math.max(cols, Math.ceil(t.gridX) + EDGE_MARGIN);
    rows = Math.max(rows, Math.ceil(t.gridY) + EDGE_MARGIN);
  }
  return { cols, rows };
}

/** Tiles physically occupied by a table or machine. */
export function footprintTiles(table: TableSummary): GridPoint[] {
  if (table.gameType === 'slots') {
    return [{ gridX: table.gridX, gridY: table.gridY }];
  }
  const tiles: GridPoint[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      tiles.push({ gridX: table.gridX + dx, gridY: table.gridY + dy });
    }
  }
  return tiles;
}

// Offsets listed clockwise on screen, starting at the seat nearest the camera.
const SEAT_RINGS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  2: [[2, 2], [-2, -2]],
  3: [[2, 2], [-2, 0], [0, -2]],
  4: [[2, 1], [-1, 2], [-2, -1], [1, -2]],
  5: [[2, 2], [0, 2], [-2, 0], [0, -2], [2, 0]],
  6: [[2, 1], [0, 2], [-2, 1], [-2, -1], [0, -2], [2, -1]],
  7: [[2, 2], [0, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, 0]],
  8: [[2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]],
  9: [[2, 2], [0, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [0, -2], [2, -1], [2, 0]],
};

// Blackjack players sit around the curved edge; the dealer owns the back.
const BLACKJACK_ARC: ReadonlyArray<readonly [number, number]> = [
  [2, -1],
  [2, 1],
  [2, 2],
  [1, 2],
  [-1, 2],
  [2, 0],
  [0, 2],
];

export function seatTiles(table: TableSummary): GridPoint[] {
  const count = Math.max(1, table.maxSeats);
  let offsets: ReadonlyArray<readonly [number, number]>;
  if (table.gameType === 'slots') {
    offsets = [[0, 1]];
  } else if (table.gameType === 'blackjack' && count <= 5) {
    offsets = BLACKJACK_ARC.slice(0, count);
  } else {
    offsets = SEAT_RINGS[Math.min(9, Math.max(2, count))].slice(0, count);
  }
  return offsets.map(([dx, dy]) => ({ gridX: table.gridX + dx, gridY: table.gridY + dy }));
}

export function buildBlockedSet(tables: readonly TableSummary[]): Set<string> {
  const blocked = new Set<string>();
  for (const table of tables) {
    for (const t of footprintTiles(table)) blocked.add(tileKey(t.gridX, t.gridY));
  }
  return blocked;
}

export function isWalkable(
  gridX: number,
  gridY: number,
  size: FloorSize,
  blocked: ReadonlySet<string>
): boolean {
  return (
    gridX >= 0 &&
    gridY >= 0 &&
    gridX < size.cols &&
    gridY < size.rows &&
    !blocked.has(tileKey(gridX, gridY))
  );
}

const STEPS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
];

/**
 * Breadth-first 8-way path from `from` (exclusive) to `to` (inclusive).
 * Returns an empty array when the target is unreachable.
 */
export function findPath(
  from: GridPoint,
  to: GridPoint,
  size: FloorSize,
  blocked: ReadonlySet<string>
): GridPoint[] {
  if (!isWalkable(to.gridX, to.gridY, size, blocked)) return [];
  const startKey = tileKey(from.gridX, from.gridY);
  const goalKey = tileKey(to.gridX, to.gridY);
  const parents = new Map<string, GridPoint | null>([[startKey, null]]);
  const queue: GridPoint[] = [from];

  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    if (tileKey(node.gridX, node.gridY) === goalKey) break;
    for (const [dx, dy] of STEPS) {
      const nx = node.gridX + dx;
      const ny = node.gridY + dy;
      const key = tileKey(nx, ny);
      if (parents.has(key) || !isWalkable(nx, ny, size, blocked)) continue;
      // No corner cutting through furniture.
      if (
        dx !== 0 &&
        dy !== 0 &&
        (blocked.has(tileKey(node.gridX + dx, node.gridY)) ||
          blocked.has(tileKey(node.gridX, node.gridY + dy)))
      ) {
        continue;
      }
      parents.set(key, node);
      queue.push({ gridX: nx, gridY: ny });
    }
  }

  if (!parents.has(goalKey)) return [];
  const path: GridPoint[] = [];
  let cursor: GridPoint = to;
  while (tileKey(cursor.gridX, cursor.gridY) !== startKey) {
    path.push(cursor);
    const parent = parents.get(tileKey(cursor.gridX, cursor.gridY));
    if (!parent) break;
    cursor = parent;
  }
  return path.reverse();
}

export const GAME_LABEL: Record<CasinoGameKind, string> = {
  'teen-patti': 'TEEN PATTI',
  poker: "HOLD'EM",
  blackjack: 'BLACKJACK',
  slots: 'SLOTS',
  roulette: 'ROULETTE',
  baccarat: 'BACCARAT',
  dice: 'NOIR DICE',
};

/** World-space centre of a table, used for camera focus and zoom targets. */
export function tableWorldCenter(table: TableSummary): { x: number; y: number } {
  const p = isoToScreen(table.gridX, table.gridY);
  return { x: p.x, y: p.y - (table.gameType === 'slots' ? 40 : 24) };
}

function previewTable(
  tableId: string,
  label: string,
  gameType: GameKind,
  gridX: number,
  gridY: number,
  maxSeats: number
): TableSummary {
  return {
    tableId,
    label,
    gameType,
    phase: 'IDLE',
    pot: 0,
    occupiedSeats: 0,
    maxSeats,
    minBet: 0,
    maxBet: 0,
    gridX,
    gridY,
  };
}

/** Non-interactive backdrop shown behind the entry desk before a lobby is joined. */
export const PREVIEW_TABLES: readonly TableSummary[] = [
  previewTable('preview-tp', 'Teen Patti Parlor', 'teen-patti', 4, 4, 5),
  previewTable('preview-pk', "Hold'em Noir", 'poker', 12, 4, 6),
  previewTable('preview-bj', 'Blackjack Lounge', 'blackjack', 20, 4, 5),
  previewTable('preview-sl', 'Vintage Noir Slots', 'slots', 12, 11, 0),
];
