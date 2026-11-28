import type { Direction8, FloorPlayer, TableSummary } from '@velvet-noir/shared-events';
import { drawTag, drawText, syncCanvasToDisplay } from './canvasUtils';
import { ViewTransition, drawIris, lerpCamera } from './cameraTransition';
import {
  FloorSize,
  GAME_LABEL,
  buildBlockedSet,
  computeFloorSize,
  findPath,
  isWalkable,
  seatTiles,
  tableWorldCenter,
} from './floorLayout';
import {
  Camera,
  GridPoint,
  TILE_H,
  TILE_W,
  depthKey,
  directionFromDelta,
  fitCamera,
  isoToScreen,
  pickTile,
  screenToIso,
  viewportToWorld,
  worldToViewport,
} from './isoMath';
import { drawSprite, preloadSprites, resolveAvatarPreset, tableSpriteKey } from './spriteAtlas';
import { NOIR, SERIF_FONT } from './theme';

export interface FloorModel {
  tables: readonly TableSummary[];
  players: readonly FloorPlayer[];
  selfId: string | null;
  /** False for the preview backdrop and while a seat is held. */
  interactive: boolean;
  /** Transient speech bubbles keyed by player id. */
  emotes: Readonly<Record<string, string>>;
}

export interface FloorCallbacks {
  onStep: (gridX: number, gridY: number, facing: Direction8) => void;
  onSeatClick: (tableId: string, seatIndex: number) => void;
  onSpectateClick: (tableId: string) => void;
  onSlotClick: (tableId: string) => void;
}

export type FloorHit =
  | { kind: 'seat'; table: TableSummary; seatIndex: number; occupant: FloorPlayer | null }
  | { kind: 'rail'; table: TableSummary }
  | { kind: 'slot'; table: TableSummary }
  | { kind: 'tile'; tile: GridPoint }
  | null;

interface Walker {
  x: number;
  y: number;
  facing: Direction8;
  path: GridPoint[];
  moving: boolean;
  onArrive: (() => void) | null;
}

interface Drawable {
  depth: number;
  draw: () => void;
}

const WALK_TILES_PER_SEC = 5.5;
const ROPE_RADIUS = 2.65;
const TABLE_ZOOM = 3.4;

/** Finds the topmost interactive thing under an iso world point. */
export function hitTestFloor(
  worldX: number,
  worldY: number,
  tables: readonly TableSummary[],
  players: readonly FloorPlayer[],
  size: FloorSize,
  blocked: ReadonlySet<string>
): FloorHit {
  // Seats first: they are the smallest targets and overlap the rope.
  for (const table of tables) {
    if (table.gameType === 'slots') continue;
    const seats = seatTiles(table);
    for (let seatIndex = 0; seatIndex < seats.length; seatIndex++) {
      const p = isoToScreen(seats[seatIndex].gridX, seats[seatIndex].gridY);
      const occupant =
        players.find((pl) => pl.seatedTableId === table.tableId && pl.seatIndex === seatIndex) ??
        null;
      const dx = Math.abs(worldX - p.x);
      const dy = worldY - p.y;
      if (dx <= 17 && dy >= (occupant ? -52 : -20) && dy <= 10) {
        return { kind: 'seat', table, seatIndex, occupant };
      }
    }
  }

  for (const table of tables) {
    const p = isoToScreen(table.gridX, table.gridY);
    if (table.gameType === 'slots') {
      if (Math.abs(worldX - p.x) <= 28 && worldY >= p.y - 90 && worldY <= p.y + 14) {
        return { kind: 'slot', table };
      }
      continue;
    }
    // The raised felt itself.
    if (Math.pow((worldX - p.x) / 78, 2) + Math.pow((worldY - (p.y - 22)) / 42, 2) <= 1) {
      return { kind: 'rail', table };
    }
    // The velvet rope band around it.
    const g = screenToIso(worldX, worldY);
    const reach = Math.max(Math.abs(g.gridX - table.gridX), Math.abs(g.gridY - table.gridY));
    if (reach >= ROPE_RADIUS - 0.2 && reach <= ROPE_RADIUS + 0.25) {
      return { kind: 'rail', table };
    }
  }

  const tile = pickTile(worldX, worldY);
  return isWalkable(tile.gridX, tile.gridY, size, blocked) ? { kind: 'tile', tile } : null;
}

/**
 * Owns the isometric floor canvas: a DPI-scaled requestAnimationFrame loop,
 * the camera, local walking and pointer/keyboard interaction.
 */
export class IsoFloorCanvas {
  private readonly ctx: CanvasRenderingContext2D;
  private model: FloorModel = {
    tables: [],
    players: [],
    selfId: null,
    interactive: false,
    emotes: {},
  };
  private size: FloorSize = computeFloorSize([]);
  private blocked: Set<string> = new Set();
  private camera: Camera | null = null;
  private renderedCamera: Camera = { x: 0, y: 0, zoom: 1 };
  private viewport = { width: 1, height: 1 };
  private frameId = 0;
  private lastTime = 0;
  private self: Walker | null = null;
  private readonly others = new Map<string, Walker>();
  private pointer: { x: number; y: number } | null = null;
  private hover: FloorHit = null;
  private focusTableId: string | null = null;
  private transitionTableId: string | null = null;
  private zoomFactor = 1;
  private readonly abort = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: FloorCallbacks,
    private readonly transition: ViewTransition
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.bindEvents();
  }

  start(): void {
    void preloadSprites();
    const tick = (now: number) => {
      this.frameId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, this.lastTime ? (now - this.lastTime) / 1000 : 0.016);
      this.lastTime = now;
      this.update(dt);
      this.render(now);
    };
    this.frameId = requestAnimationFrame(tick);
  }

  destroy(): void {
    cancelAnimationFrame(this.frameId);
    this.abort.abort();
  }

  setModel(model: FloorModel): void {
    this.model = model;
    this.size = computeFloorSize(model.tables);
    this.blocked = buildBlockedSet(model.tables);

    const me = model.players.find((p) => p.playerId === model.selfId);
    if (!me) {
      this.self = null;
    } else if (!this.self) {
      this.self = this.walkerAt(me);
    } else if (!this.self.moving) {
      this.self.x = me.gridX;
      this.self.y = me.gridY;
      this.self.facing = me.facing;
    }

    const present = new Set<string>();
    for (const player of model.players) {
      if (player.playerId === model.selfId) continue;
      present.add(player.playerId);
      const walker = this.others.get(player.playerId);
      if (!walker) {
        this.others.set(player.playerId, this.walkerAt(player));
        continue;
      }
      walker.facing = player.facing;
      const last = walker.path[walker.path.length - 1] ?? { gridX: walker.x, gridY: walker.y };
      if (last.gridX !== player.gridX || last.gridY !== player.gridY) {
        walker.path = [{ gridX: player.gridX, gridY: player.gridY }];
      }
    }
    for (const id of this.others.keys()) {
      if (!present.has(id)) this.others.delete(id);
    }
  }

  /** Walks the local avatar; `onArrive` always fires, even if unreachable. */
  walkTo(target: GridPoint, onArrive?: () => void): void {
    const self = this.self;
    if (!self) {
      onArrive?.();
      return;
    }
    const from = { gridX: Math.round(self.x), gridY: Math.round(self.y) };
    const path = findPath(from, target, this.size, this.blocked);
    if (path.length === 0) {
      self.path = [];
      self.moving = false;
      self.onArrive = null;
      onArrive?.();
      return;
    }
    self.path = path;
    self.moving = true;
    self.onArrive = onArrive ?? null;
    this.announceStep(self);
  }

  /** Pans to a table, or back to the whole floor when null. */
  focusTable(tableId: string | null): void {
    this.focusTableId = tableId;
    this.zoomFactor = 1;
  }

  /** Table the sit-down / stand-up zoom is aimed at. */
  setTransitionTable(tableId: string | null): void {
    this.transitionTableId = tableId;
  }

  private walkerAt(p: FloorPlayer): Walker {
    return { x: p.gridX, y: p.gridY, facing: p.facing, path: [], moving: false, onArrive: null };
  }

  private announceStep(walker: Walker): void {
    const next = walker.path[0];
    if (!next) return;
    walker.facing = directionFromDelta(next.gridX - walker.x, next.gridY - walker.y, walker.facing);
    this.callbacks.onStep(next.gridX, next.gridY, walker.facing);
  }

  private advance(walker: Walker, dt: number, isSelf: boolean): void {
    let budget = WALK_TILES_PER_SEC * dt;
    while (budget > 0 && walker.path.length > 0) {
      const next = walker.path[0];
      const dx = next.gridX - walker.x;
      const dy = next.gridY - walker.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= budget) {
        walker.x = next.gridX;
        walker.y = next.gridY;
        walker.path.shift();
        budget -= distance;
        if (isSelf) this.announceStep(walker);
      } else {
        walker.x += (dx / distance) * budget;
        walker.y += (dy / distance) * budget;
        budget = 0;
      }
    }
    walker.moving = walker.path.length > 0;
    if (!walker.moving && walker.onArrive) {
      const done = walker.onArrive;
      walker.onArrive = null;
      done();
    }
  }

  private update(dt: number): void {
    if (this.self) this.advance(this.self, dt, true);
    for (const walker of this.others.values()) this.advance(walker, dt, false);

    const target = this.targetCamera();
    if (!this.camera) {
      this.camera = target;
      return;
    }
    const k = 1 - Math.exp(-dt * 7);
    this.camera = lerpCamera(this.camera, target, k);
  }

  private targetCamera(): Camera {
    const fit = fitCamera(this.size.cols, this.size.rows, {
      width: this.viewport.width,
      height: this.viewport.height - 96,
    });
    const focused = this.model.tables.find((t) => t.tableId === this.focusTableId);
    if (focused) {
      const c = tableWorldCenter(focused);
      return { x: c.x, y: c.y, zoom: Math.max(1.5, fit.zoom) * this.zoomFactor };
    }
    const zoom = fit.zoom * this.zoomFactor;
    // Follow the avatar once the whole floor no longer fits on screen.
    const floorWidth = ((this.size.cols + this.size.rows) / 2) * TILE_W * zoom;
    if (this.self && floorWidth > this.viewport.width * 1.05) {
      const p = isoToScreen(this.self.x, this.self.y);
      return { x: p.x, y: p.y, zoom };
    }
    return { ...fit, zoom };
  }

  private bindEvents(): void {
    const signal = this.abort.signal;
    const local = (event: PointerEvent | MouseEvent) => {
      const bounds = this.canvas.getBoundingClientRect();
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    };

    this.canvas.addEventListener(
      'pointermove',
      (e) => {
        this.pointer = local(e);
      },
      { signal }
    );
    this.canvas.addEventListener(
      'pointerleave',
      () => {
        this.pointer = null;
      },
      { signal }
    );
    this.canvas.addEventListener(
      'click',
      (e) => {
        this.pointer = local(e);
        this.handleClick();
      },
      { signal }
    );
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const next = this.zoomFactor * Math.exp(-e.deltaY * 0.0012);
        this.zoomFactor = Math.min(2.4, Math.max(0.7, next));
      },
      { signal, passive: false }
    );
    window.addEventListener('keydown', (e) => this.handleKey(e), { signal });
  }

  private hitAtPointer(): FloorHit {
    if (!this.pointer || !this.model.interactive) return null;
    const world = viewportToWorld(this.pointer, this.renderedCamera, this.viewport);
    return hitTestFloor(
      world.x,
      world.y,
      this.model.tables,
      this.model.players,
      this.size,
      this.blocked
    );
  }

  private handleClick(): void {
    if (!this.transition.sample(performance.now()).settled) return;
    const hit = this.hitAtPointer();
    if (!hit) return;
    switch (hit.kind) {
      case 'seat':
        if (!hit.occupant) this.callbacks.onSeatClick(hit.table.tableId, hit.seatIndex);
        else this.callbacks.onSpectateClick(hit.table.tableId);
        break;
      case 'rail':
        this.callbacks.onSpectateClick(hit.table.tableId);
        break;
      case 'slot':
        this.callbacks.onSlotClick(hit.table.tableId);
        break;
      case 'tile':
        this.focusTableId = null;
        this.walkTo(hit.tile);
        break;
    }
  }

  private handleKey(event: KeyboardEvent): void {
    if (!this.model.interactive || !this.self || this.self.moving) return;
    const target = event.target as HTMLElement | null;
    if (target && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName)) return;
    // Screen-relative WASD: "up" moves up the screen, i.e. (-1, -1) in grid space.
    const moves: Record<string, [number, number]> = {
      w: [-1, -1],
      arrowup: [-1, -1],
      s: [1, 1],
      arrowdown: [1, 1],
      a: [-1, 1],
      arrowleft: [-1, 1],
      d: [1, -1],
      arrowright: [1, -1],
    };
    const delta = moves[event.key.toLowerCase()];
    if (!delta) return;
    event.preventDefault();
    this.focusTableId = null;
    const gridX = Math.round(this.self.x) + delta[0];
    const gridY = Math.round(this.self.y) + delta[1];
    if (isWalkable(gridX, gridY, this.size, this.blocked)) this.walkTo({ gridX, gridY });
  }

  private render(now: number): void {
    const frame = this.transition.sample(now);
    const visible = frame.layer === 'floor';
    this.canvas.style.visibility = visible ? 'visible' : 'hidden';
    if (!visible) return;

    const { ctx } = this;
    const metrics = syncCanvasToDisplay(this.canvas, ctx);
    this.viewport = { width: metrics.width, height: metrics.height };
    ctx.fillStyle = NOIR.void;
    ctx.fillRect(0, 0, metrics.width, metrics.height);

    let camera = this.camera ?? this.targetCamera();
    const zoomTable = this.model.tables.find((t) => t.tableId === this.transitionTableId);
    if (zoomTable && frame.floorZoomMix > 0) {
      const c = tableWorldCenter(zoomTable);
      camera = lerpCamera(camera, { x: c.x, y: c.y, zoom: TABLE_ZOOM }, frame.floorZoomMix);
    }
    this.renderedCamera = camera;
    this.hover = this.hitAtPointer();
    this.canvas.style.cursor = this.hover ? 'pointer' : 'default';

    ctx.save();
    ctx.translate(metrics.width / 2, metrics.height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);
    this.drawFloor();
    this.drawDepthSorted(now);
    ctx.restore();

    this.drawOverlays(now);
    drawIris(ctx, metrics.width, metrics.height, frame.iris);
  }

  private tracePolygon(points: ReadonlyArray<{ x: number; y: number }>): void {
    const { ctx } = this;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
  }

  private tileDiamond(gridX: number, gridY: number): { x: number; y: number }[] {
    const c = isoToScreen(gridX, gridY);
    return [
      { x: c.x, y: c.y - TILE_H / 2 },
      { x: c.x + TILE_W / 2, y: c.y },
      { x: c.x, y: c.y + TILE_H / 2 },
      { x: c.x - TILE_W / 2, y: c.y },
    ];
  }

  private drawFloor(): void {
    const { ctx } = this;
    const { cols, rows } = this.size;
    const corners = [
      isoToScreen(-0.5, -0.5),
      isoToScreen(cols - 0.5, -0.5),
      isoToScreen(cols - 0.5, rows - 0.5),
      isoToScreen(-0.5, rows - 0.5),
    ];
    this.tracePolygon(corners);
    ctx.fillStyle = '#0B0C0F';
    ctx.fill();

    ctx.beginPath();
    for (let x = 0; x <= cols; x++) {
      const a = isoToScreen(x - 0.5, -0.5);
      const b = isoToScreen(x - 0.5, rows - 0.5);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    for (let y = 0; y <= rows; y++) {
      const a = isoToScreen(-0.5, y - 0.5);
      const b = isoToScreen(cols - 0.5, y - 0.5);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.strokeStyle = 'rgba(244, 240, 234, 0.065)';
    ctx.lineWidth = 1;
    ctx.stroke();

    this.tracePolygon(corners);
    ctx.strokeStyle = NOIR.hairlineStrong;
    ctx.stroke();

    if (this.hover?.kind === 'tile') {
      this.tracePolygon(this.tileDiamond(this.hover.tile.gridX, this.hover.tile.gridY));
      ctx.fillStyle = 'rgba(230, 46, 37, 0.18)';
      ctx.fill();
      ctx.strokeStyle = NOIR.crimson;
      ctx.stroke();
    }

    const goal = this.self?.path[this.self.path.length - 1];
    if (goal) {
      this.tracePolygon(this.tileDiamond(goal.gridX, goal.gridY));
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = NOIR.crimson;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private ropeDrawables(table: TableSummary): Drawable[] {
    const { ctx } = this;
    const r = ROPE_RADIUS;
    const corner = (dx: number, dy: number) => ({
      gridX: table.gridX + dx * r,
      gridY: table.gridY + dy * r,
    });
    // The front corner is left open as the entrance.
    const posts = [corner(1, 0), corner(1, -1), corner(-1, -1), corner(-1, 1), corner(0, 1)];
    const hovered = this.hover?.kind === 'rail' && this.hover.table.tableId === table.tableId;
    const drawables: Drawable[] = [];
    posts.forEach((post, i) => {
      const p = isoToScreen(post.gridX, post.gridY);
      drawables.push({
        depth: depthKey(post.gridX, post.gridY),
        draw: () => drawSprite(ctx, 'prop:rope-post', p.x, p.y),
      });
      const nextPost = posts[i + 1];
      if (!nextPost) return;
      const q = isoToScreen(nextPost.gridX, nextPost.gridY);
      drawables.push({
        depth: Math.min(p.y, q.y),
        draw: () => {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - 28);
          ctx.quadraticCurveTo((p.x + q.x) / 2, (p.y + q.y) / 2 - 16, q.x, q.y - 28);
          ctx.strokeStyle = hovered ? NOIR.crimson : 'rgba(230, 46, 37, 0.45)';
          ctx.lineWidth = hovered ? 2.4 : 1.6;
          ctx.stroke();
        },
      });
    });
    return drawables;
  }

  private drawAvatar(player: FloorPlayer, walker: Walker, now: number, seated: boolean): void {
    const { ctx } = this;
    const p = isoToScreen(walker.x, walker.y);
    const isSelf = player.playerId === this.model.selfId;
    if (isSelf) {
      this.tracePolygon(this.tileDiamond(walker.x, walker.y));
      ctx.strokeStyle = NOIR.crimson;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    const bob = walker.moving ? Math.abs(Math.sin(now / 90)) * -3 : 0;
    const key = `avatar:${resolveAvatarPreset(player.avatarPreset, player.isBot)}`;
    drawSprite(ctx, key, p.x, p.y + bob - (seated ? 4 : 0), {
      scale: seated ? 0.66 : 0.78,
      flipX: walker.facing.includes('W'),
    });
  }

  private drawDepthSorted(now: number): void {
    const { ctx } = this;
    const { tables, players, selfId } = this.model;
    const drawables: Drawable[] = [];

    for (const table of tables) {
      const p = isoToScreen(table.gridX, table.gridY);
      const isSlot = table.gameType === 'slots';
      if (!isSlot) drawables.push(...this.ropeDrawables(table));

      drawables.push({
        depth: depthKey(table.gridX, table.gridY),
        draw: () => {
          const hot =
            (this.hover?.kind === 'rail' || this.hover?.kind === 'slot') &&
            this.hover.table.tableId === table.tableId;
          if (hot) {
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, isSlot ? 32 : 92, isSlot ? 16 : 46, 0, 0, Math.PI * 2);
            ctx.strokeStyle = NOIR.crimson;
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
          drawSprite(ctx, tableSpriteKey(table.gameType), p.x, p.y);
        },
      });

      if (isSlot) continue;
      seatTiles(table).forEach((seat, seatIndex) => {
        const occupied = players.some(
          (pl) => pl.seatedTableId === table.tableId && pl.seatIndex === seatIndex
        );
        const s = isoToScreen(seat.gridX, seat.gridY);
        drawables.push({
          depth: depthKey(seat.gridX, seat.gridY) - 0.5,
          draw: () => {
            drawSprite(ctx, 'prop:stool', s.x, s.y);
            const hovered =
              this.hover?.kind === 'seat' &&
              this.hover.table.tableId === table.tableId &&
              this.hover.seatIndex === seatIndex;
            if (!occupied && this.model.interactive) {
              const pulse = 0.45 + 0.35 * Math.sin(now / 420 + seatIndex);
              ctx.beginPath();
              ctx.ellipse(s.x, s.y - 11, hovered ? 16 : 13, hovered ? 8 : 6.5, 0, 0, Math.PI * 2);
              ctx.strokeStyle = hovered ? NOIR.crimson : `rgba(244, 240, 234, ${pulse})`;
              ctx.lineWidth = hovered ? 2 : 1;
              ctx.stroke();
            }
          },
        });
      });
    }

    for (const player of players) {
      const seatedTable = tables.find((t) => t.tableId === player.seatedTableId);
      let walker = player.playerId === selfId ? this.self : this.others.get(player.playerId);
      if (!walker) continue;
      let seated = false;
      // After standing up the server may lag; a walking avatar is never pinned.
      const walkingAway = player.playerId === selfId && walker.moving;
      if (seatedTable && player.seatIndex !== null && !walkingAway) {
        const seat = seatTiles(seatedTable)[player.seatIndex];
        if (seat) {
          walker = { ...walker, x: seat.gridX, y: seat.gridY, moving: false };
          seated = true;
        }
      }
      const shown = walker;
      drawables.push({
        depth: depthKey(shown.x, shown.y) + 0.25,
        draw: () => this.drawAvatar(player, shown, now, seated),
      });
    }

    drawables.sort((a, b) => a.depth - b.depth);
    for (const d of drawables) d.draw();
  }

  /** Screen-space labels stay crisp and constant-sized at every zoom. */
  private drawOverlays(now: number): void {
    const { ctx } = this;
    const camera = this.renderedCamera;
    const project = (x: number, y: number) => worldToViewport({ x, y }, camera, this.viewport);

    for (const table of this.model.tables) {
      const p = isoToScreen(table.gridX, table.gridY);
      const at = project(p.x, p.y - (table.gameType === 'slots' ? 104 : 92));
      const isSlot = table.gameType === 'slots';
      if (isSlot && camera.zoom < 0.8) continue;
      drawText(ctx, table.label.toUpperCase(), at.x, at.y, {
        size: isSlot ? 11 : 15,
        family: SERIF_FONT,
      });
      if (!isSlot) {
        const pot = table.pot > 0 ? `  POT ${table.pot.toLocaleString('en-US')}` : '';
        drawText(
          ctx,
          `${GAME_LABEL[table.gameType]}  ${table.occupiedSeats}/${table.maxSeats}${pot}`,
          at.x,
          at.y + 14,
          { size: 9, color: NOIR.muted }
        );
      }
    }

    for (const player of this.model.players) {
      if (player.seatedTableId) continue;
      const walker =
        player.playerId === this.model.selfId ? this.self : this.others.get(player.playerId);
      if (!walker) continue;
      const p = isoToScreen(walker.x, walker.y);
      const at = project(p.x, p.y - 74);
      const isSelf = player.playerId === this.model.selfId;
      drawText(ctx, player.displayName, at.x, at.y, {
        size: 10,
        color: isSelf ? NOIR.crimson : NOIR.ink,
      });
      if (player.isBot) {
        drawText(ctx, '[HOUSE REGULAR]', at.x, at.y - 11, { size: 8, color: '#B08D57' });
      }
      const emote = this.model.emotes[player.playerId];
      if (emote) drawTag(ctx, emote, at.x, at.y - 26, { accent: true });
    }

    const hover = this.hover;
    if (hover && this.pointer) {
      let label = '';
      if (hover.kind === 'seat') {
        label = hover.occupant
          ? `SEAT ${hover.seatIndex + 1} · ${hover.occupant.displayName.toUpperCase()}`
          : `SEAT ${hover.seatIndex + 1} · OPEN — SIT`;
      } else if (hover.kind === 'rail') {
        label = `RAIL · SPECTATE ${hover.table.label.toUpperCase()}`;
      } else if (hover.kind === 'slot') {
        label = `PLAY ${hover.table.label.toUpperCase()}`;
      }
      if (label) drawTag(ctx, label, this.pointer.x, this.pointer.y - 22, { accent: true });
    }

    // A slow forensic scan line keeps the room feeling surveilled.
    const sweep = ((now / 9000) % 1) * this.viewport.height;
    ctx.fillStyle = 'rgba(244, 240, 234, 0.025)';
    ctx.fillRect(0, sweep, this.viewport.width, 1);
  }
}
