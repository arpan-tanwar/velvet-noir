import type {
  BlackjackHandView,
  CardView,
  GameKind,
  SeatState,
  TablePhase,
} from '@velvet-noir/shared-events';
import { Rect, drawTag, drawText, rectContains, syncCanvasToDisplay } from './canvasUtils';
import { ViewTransition, drawIris } from './cameraTransition';
import { GAME_LABEL } from './floorLayout';
import {
  CHIP_VALUES,
  ChipValue,
  SLOT_SYMBOLS,
  SlotSymbolName,
  chipSpriteKey,
  drawCard,
  drawSprite,
  preloadSprites,
  resolveAvatarPreset,
} from './spriteAtlas';
import { NOIR, SERIF_FONT } from './theme';

export {
  TRANSITION_MS,
  ViewTransition,
  cubicBezier,
  easeNoir,
  frameAtDepth,
  lerpCamera,
} from './cameraTransition';
export type { CameraMode, TransitionFrame } from './cameraTransition';

export interface SlotStageState {
  spinning: boolean;
  /** Increments on every spin request so the reels know to restart. */
  spinSerial: number;
  reels: string[] | null;
  spinId: string | null;
  revealed: boolean;
  payout: number;
  isJackpot: boolean;
}

export interface FirstPersonModel {
  game: GameKind;
  tableLabel: string;
  phase: TablePhase;
  handId: string;
  maxSeats: number;
  seats: SeatState[];
  mySeatIndex: number | null;
  myCards: CardView[];
  myBlackjackHands: BlackjackHandView[];
  activeBlackjackHandIndex: number;
  /** Teen Patti blind player who may click the cards to look. */
  canPeek: boolean;
  communityCards: CardView[];
  dealerCards: CardView[];
  dealerTotal: number | null;
  dealerSeatIndex: number;
  activeSeatIndex: number;
  pot: number;
  currentStake: number;
  myStack: number;
  /** Largest total the chip rack may stage. */
  betBudget: number;
  stagedBet: number;
  chipsEnabled: boolean;
  winnerSeats: number[];
  slot: SlotStageState;
}

export interface StageCallbacks {
  onChip: (value: ChipValue) => void;
  onPeek: () => void;
  onPull: () => void;
  onReelsSettled: (spinId: string) => void;
}

interface Reel {
  /** Continuous position in symbol units. */
  pos: number;
  from: number;
  to: number;
  startedAt: number;
  duration: number;
  mode: 'idle' | 'spin' | 'stopping';
}

interface HitZone {
  rect: Rect;
  id: string;
  action: () => void;
}

const REEL_SPEED = 16; // symbols per second
const FLIP_MS = 340;

export interface Point {
  x: number;
  y: number;
}

/**
 * Angle (screen radians, π/2 = bottom) for a seat around the felt, rotated so
 * the local player always sits at the bottom edge.
 */
export function seatAngle(
  seatIndex: number,
  maxSeats: number,
  mySeatIndex: number | null,
  game: GameKind
): number {
  const count = Math.max(1, maxSeats);
  const relative = (seatIndex - (mySeatIndex ?? 0) + count) % count;
  if (game === 'blackjack') {
    // Players share the lower arc; the dealer holds the top.
    if (mySeatIndex === null) {
      return count === 1 ? Math.PI / 2 : Math.PI * (0.94 - (0.88 * seatIndex) / (count - 1));
    }
    if (relative === 0) return Math.PI / 2;
    const step = Math.ceil(relative / 2);
    const flank = Math.max(1, Math.ceil((count - 1) / 2));
    const fromEdge = (flank - step) / flank;
    // Spread each flank from just above the midline down toward the player.
    const offset = -0.06 + fromEdge * 0.46;
    return relative % 2 === 1 ? Math.PI * (1 - offset) : Math.PI * offset;
  }
  return Math.PI / 2 + (relative * Math.PI * 2) / count;
}

const formatChips = (n: number) => n.toLocaleString('en-US');

/**
 * The seated, first-person tactile stage: felt, hands, cards, chip rack,
 * opponents and the slot cabinet, rendered on its own canvas.
 */
export class FirstPersonStage {
  private readonly ctx: CanvasRenderingContext2D;
  private model: FirstPersonModel | null = null;
  private insets = { top: 64, bottom: 150 };
  private frameId = 0;
  private lastTime = 0;
  private pointer: Point | null = null;
  private zones: HitZone[] = [];
  private hoverId: string | null = null;
  private flipStartedAt = 0;
  private cardsWereFaceUp = false;
  private squeezeHidden = false;
  private handKey = '';
  private spinSerial = 0;
  private settledSpinId: string | null = null;
  private readonly reels: Reel[] = [0, 1, 2].map((i) => ({
    pos: i * 2,
    from: 0,
    to: 0,
    startedAt: 0,
    duration: 0,
    mode: 'idle' as const,
  }));
  private readonly abort = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: StageCallbacks,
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
      this.updateReels(now, dt);
      this.render(now);
    };
    this.frameId = requestAnimationFrame(tick);
  }

  destroy(): void {
    cancelAnimationFrame(this.frameId);
    this.abort.abort();
  }

  setInsets(top: number, bottom: number): void {
    this.insets = { top, bottom };
  }

  setModel(model: FirstPersonModel | null, nowMs = performance.now()): void {
    // The last model is kept while standing up so the stage can fade out.
    if (!model) return;
    const handKey = `${model.tableLabel}:${model.handId}`;
    if (handKey !== this.handKey) {
      this.handKey = handKey;
      this.cardsWereFaceUp = false;
      this.squeezeHidden = false;
      this.flipStartedAt = 0;
    }
    const faceUp = model.myCards.some((c) => c.faceUp);
    if (faceUp && !this.cardsWereFaceUp) this.flipStartedAt = nowMs;
    this.cardsWereFaceUp = faceUp;

    this.syncReels(model.slot, nowMs);
    this.model = model;
  }

  private syncReels(slot: SlotStageState, nowMs: number): void {
    if (slot.spinSerial !== this.spinSerial) {
      this.spinSerial = slot.spinSerial;
      if (slot.spinning) {
        for (const reel of this.reels) reel.mode = 'spin';
        this.settledSpinId = null;
      }
    }
    if (!slot.spinning && !slot.reels) {
      // Rejected spin: let the reels coast to rest where they are.
      for (const reel of this.reels) {
        if (reel.mode === 'spin') this.stopReel(reel, Math.ceil(reel.pos), nowMs, 250);
      }
      return;
    }
    if (slot.reels && slot.spinId && slot.spinId !== this.settledSpinId) {
      this.reels.forEach((reel, i) => {
        if (reel.mode !== 'spin') return;
        const index = Math.max(0, SLOT_SYMBOLS.indexOf(slot.reels![i] as SlotSymbolName));
        const count = SLOT_SYMBOLS.length;
        const minimum = Math.ceil(reel.pos) + count;
        const target = minimum + ((index - (minimum % count) + count) % count);
        this.stopReel(reel, target, nowMs, 650 + i * 320);
      });
    }
  }

  private stopReel(reel: Reel, target: number, nowMs: number, duration: number): void {
    reel.mode = 'stopping';
    reel.from = reel.pos;
    reel.to = target;
    reel.startedAt = nowMs;
    reel.duration = duration;
  }

  private updateReels(now: number, dt: number): void {
    for (const reel of this.reels) {
      if (reel.mode === 'spin') {
        reel.pos += REEL_SPEED * dt;
      } else if (reel.mode === 'stopping') {
        const t = Math.min(1, Math.max(0, (now - reel.startedAt) / reel.duration));
        reel.pos = reel.from + (reel.to - reel.from) * (1 - Math.pow(1 - t, 3));
        if (t >= 1) reel.mode = 'idle';
      }
    }
    const slot = this.model?.slot;
    if (
      slot?.spinId &&
      slot.reels &&
      slot.spinId !== this.settledSpinId &&
      this.reels.every((r) => r.mode === 'idle')
    ) {
      this.settledSpinId = slot.spinId;
      this.callbacks.onReelsSettled(slot.spinId);
    }
  }

  private bindEvents(): void {
    const signal = this.abort.signal;
    const local = (e: MouseEvent) => {
      const bounds = this.canvas.getBoundingClientRect();
      return { x: e.clientX - bounds.left, y: e.clientY - bounds.top };
    };
    this.canvas.addEventListener('pointermove', (e) => (this.pointer = local(e)), { signal });
    this.canvas.addEventListener('pointerleave', () => (this.pointer = null), { signal });
    this.canvas.addEventListener(
      'click',
      (e) => {
        if (!this.transition.sample(performance.now()).settled) return;
        const p = local(e);
        // Later zones are drawn on top, so search from the end.
        for (let i = this.zones.length - 1; i >= 0; i--) {
          if (rectContains(this.zones[i].rect, p.x, p.y)) {
            this.zones[i].action();
            return;
          }
        }
      },
      { signal }
    );
  }

  private render(now: number): void {
    const frame = this.transition.sample(now);
    const visible = frame.layer === 'stage' && this.model !== null;
    this.canvas.style.visibility = visible ? 'visible' : 'hidden';
    if (!visible || !this.model) return;

    const { ctx } = this;
    const { width, height } = syncCanvasToDisplay(this.canvas, ctx);
    ctx.fillStyle = NOIR.void;
    ctx.fillRect(0, 0, width, height);
    this.zones = [];

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(frame.stageScale, frame.stageScale);
    ctx.translate(-width / 2, -height / 2);
    if (this.model.game === 'slots') this.drawSlotStage(this.model, width, height, now);
    else this.drawTableStage(this.model, width, height, now);
    ctx.restore();

    const hovered = this.pointer
      ? [...this.zones]
          .reverse()
          .find((z) => rectContains(z.rect, this.pointer!.x, this.pointer!.y))
      : undefined;
    this.hoverId = hovered?.id ?? null;
    this.canvas.style.cursor = hovered ? 'pointer' : 'default';

    drawIris(ctx, width, height, frame.iris);
  }

  // ------------------------------------------------------------ card tables

  private drawTableStage(m: FirstPersonModel, width: number, height: number, now: number): void {
    // Narrow screens reserve a band under the HUD for the chip rack.
    const compact = width < 720;
    const hasRack = m.mySeatIndex !== null && m.game !== 'teen-patti';
    const top = this.insets.top + (compact && hasRack ? 60 : 0);
    const bottom = height - this.insets.bottom;
    const usable = Math.max(240, bottom - top);
    const cx = width / 2;
    const cy = top + usable * 0.44;
    const rx = Math.min(width * 0.43, 600);
    const ry = Math.min(usable * 0.34, rx * 1.3);

    this.drawFelt(m, cx, cy, rx, ry);

    const cardW = Math.max(34, Math.min(70, width * 0.065, usable * 0.12));
    if (m.game === 'blackjack') this.drawDealer(m, cx, cy - ry * 0.52, cardW);
    this.drawCentre(m, cx, cy, cardW);
    this.drawOpponents(m, cx, cy, rx, ry, width, cardW);

    if (m.mySeatIndex === null) {
      drawTag(this.ctx, 'SPECTATING FROM THE RAIL — HOLE CARDS SEALED', cx, bottom - 18, {
        accent: true,
      });
      return;
    }
    this.drawHands(width, bottom, now);
    this.drawMyCards(m, cx, bottom, width, usable, now);
    this.drawMyPlate(m, cx, bottom, width);
    // Teen Patti stakes are fixed, so there is nothing to select.
    if (hasRack) this.drawChipRack(m, width, bottom);
  }

  private drawFelt(m: FirstPersonModel, cx: number, cy: number, rx: number, ry: number): void {
    const { ctx } = this;
    const ellipse = (sx: number, sy: number, dy = 0) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy + dy, sx, sy, 0, 0, Math.PI * 2);
    };
    ellipse(rx * 1.07, ry * 1.1, 14);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ellipse(rx * 1.07, ry * 1.1);
    ctx.fillStyle = NOIR.raised;
    ctx.fill();
    ctx.strokeStyle = NOIR.hairlineStrong;
    ctx.lineWidth = 1;
    ctx.stroke();

    ellipse(rx, ry);
    const felt = ctx.createRadialGradient(cx, cy - ry * 0.3, ry * 0.2, cx, cy, rx);
    felt.addColorStop(0, '#16181E');
    felt.addColorStop(1, '#0B0C10');
    ctx.fillStyle = felt;
    ctx.fill();
    ctx.strokeStyle = NOIR.crimson;
    ctx.stroke();

    ellipse(rx * 0.84, ry * 0.8);
    ctx.setLineDash([2, 6]);
    ctx.strokeStyle = NOIR.hairlineStrong;
    ctx.stroke();
    ctx.setLineDash([]);

    if (rx < 300) return;
    drawText(ctx, `VELVET NOIR · ${GAME_LABEL[m.game]}`, cx, cy + ry * 0.45, {
      size: 10,
      color: NOIR.muted,
      tracking: 4,
    });
  }

  private drawDealer(m: FirstPersonModel, cx: number, y: number, cardW: number): void {
    const { ctx } = this;
    drawText(ctx, 'DEALER', cx, y - cardW * 0.7 - 12, { size: 9, color: NOIR.muted, tracking: 3 });
    const gap = cardW * 1.08;
    m.dealerCards.forEach((card, i) => {
      drawCard(ctx, card, cx + (i - (m.dealerCards.length - 1) / 2) * gap, y, cardW);
    });
    if (m.dealerTotal !== null && m.dealerCards.length > 0) {
      drawTag(ctx, `SHOWS ${m.dealerTotal}`, cx, y + cardW * 0.7 + 12);
    }
  }

  private drawCentre(m: FirstPersonModel, cx: number, cy: number, cardW: number): void {
    const { ctx } = this;
    if (m.game === 'poker') {
      const gap = cardW * 1.1;
      for (let i = 0; i < 5; i++) {
        const x = cx + (i - 2) * gap;
        const card = m.communityCards[i];
        if (card) {
          drawCard(ctx, card, x, cy, cardW);
        } else {
          ctx.strokeStyle = NOIR.hairline;
          ctx.strokeRect(x - cardW / 2, cy - cardW * 0.7, cardW, cardW * 1.4);
        }
      }
    }
    if (m.game === 'blackjack') return;

    const potY = m.game === 'poker' ? cy - cardW * 0.7 - 26 : cy - 12;
    drawText(ctx, 'POT', cx, potY - 16, { size: 9, color: NOIR.muted, tracking: 4 });
    drawText(ctx, formatChips(m.pot), cx, potY + 4, { size: 24, family: SERIF_FONT });
    if (m.game === 'teen-patti') {
      if (m.pot > 0) this.drawStack(m.pot, cx, cy + 36, 26);
      if (m.currentStake > 0) {
        drawText(ctx, `STAKE ${formatChips(m.currentStake)}`, cx, cy + 56, {
          size: 10,
          color: NOIR.muted,
        });
      }
    }
  }

  private drawStack(amount: number, x: number, y: number, size: number): void {
    const layers = Math.min(6, Math.max(1, Math.round(Math.log2(amount / 10 + 1))));
    const key = chipSpriteKey(amount);
    for (let i = 0; i < layers; i++) {
      this.ctx.save();
      this.ctx.translate(x, y - i * 4);
      this.ctx.scale(1, 0.55);
      drawSprite(this.ctx, key, 0, 0, { scale: size / 64 });
      this.ctx.restore();
    }
  }

  private drawOpponents(
    m: FirstPersonModel,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    width: number,
    cardW: number
  ): void {
    const { ctx } = this;
    const compact = width < 720;
    for (const seat of m.seats) {
      if (seat.seatIndex === m.mySeatIndex) continue;
      const angle = seatAngle(seat.seatIndex, m.maxSeats, m.mySeatIndex, m.game);
      const x = Math.min(width - 62, Math.max(62, cx + Math.cos(angle) * rx));
      const y = Math.max(this.insets.top + 30, cy + Math.sin(angle) * ry);
      const empty = seat.status === 'EMPTY';
      const active = seat.seatIndex === m.activeSeatIndex;
      const winner = m.winnerSeats.includes(seat.seatIndex);
      const dimmed = seat.status === 'FOLDED' || seat.status === 'DISCONNECTED';
      const radius = compact ? 18 : 24;

      ctx.beginPath();
      ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
      ctx.fillStyle = NOIR.void;
      ctx.fill();
      ctx.strokeStyle = active || winner ? NOIR.crimson : NOIR.hairlineStrong;
      ctx.lineWidth = active || winner ? 2 : 1;
      ctx.setLineDash(empty ? [3, 4] : []);
      ctx.stroke();
      ctx.setLineDash([]);

      if (empty) {
        drawText(ctx, `${seat.seatIndex + 1}`, x, y, { size: 11, color: NOIR.muted });
        continue;
      }

      drawSprite(ctx, `token:${resolveAvatarPreset(seat.avatarPreset, seat.isBot)}`, x, y, {
        scale: (radius * 2) / 64,
        alpha: dimmed ? 0.35 : 1,
      });
      if (seat.seatIndex === m.dealerSeatIndex && m.game !== 'blackjack') {
        this.drawDealerButton(x + radius, y - radius);
      }

      const name = seat.displayName.slice(0, compact ? 9 : 16);
      drawText(ctx, name, x, y + radius + 13, { size: compact ? 9 : 11 });
      drawText(ctx, formatChips(seat.chips), x, y + radius + 26, {
        size: 10,
        color: NOIR.muted,
      });
      const bet = seat.roundBet || (m.game === 'blackjack' ? seat.totalBet : 0);
      const status =
        seat.status === 'DISCONNECTED'
          ? 'LINE CUT'
          : winner
            ? 'WINNER'
            : seat.status === 'FOLDED'
              ? 'FOLDED'
              : (seat.handCategory ??
                seat.lastAction ??
                (m.game === 'teen-patti' && seat.cards.length > 0
                  ? seat.isSeen
                    ? 'SEEN'
                    : 'BLIND'
                  : ''));
      // Narrow screens have no room for chip stacks, so the bet joins the caption.
      const caption = compact && bet > 0 ? `${status} ${formatChips(bet)}`.trim() : status;
      if (caption) {
        drawText(ctx, caption.toUpperCase(), x, y + radius + 39, {
          size: 9,
          color: NOIR.crimson,
        });
      }
      if (seat.isBot) {
        drawText(ctx, '[HOUSE REGULAR]', x, y - radius - 10, { size: 8, color: '#B08D57' });
      }

      const smallW = cardW * (compact ? 0.42 : 0.52);
      const inward = x < cx ? 1 : -1;
      const hands = seat.blackjackHands?.length
        ? seat.blackjackHands.map((h) => h.cards)
        : [seat.cards];
      hands.forEach((cards, handIndex) => {
        cards.forEach((card, i) => {
          drawCard(
            ctx,
            card,
            x + inward * (radius + smallW * 0.8 + i * smallW * 0.55),
            y + handIndex * smallW * 0.7 - 6,
            smallW,
            { rotation: (i - (cards.length - 1) / 2) * 0.08, alpha: dimmed ? 0.4 : 1 }
          );
        });
      });

      if (bet > 0 && !compact) {
        // Seats at the top or bottom of the oval keep chips beside the token.
        const central = Math.abs(x - cx) < rx * 0.3;
        const bx = central ? x - radius - 34 : x + (cx - x) * 0.32;
        const by = central ? y + 6 : y + (cy - y) * 0.32;
        this.drawStack(bet, bx, by, 22);
        drawText(ctx, formatChips(bet), bx, by + 14, { size: 9 });
      }
    }
  }

  private drawDealerButton(x: number, y: number): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fillStyle = NOIR.ink;
    ctx.fill();
    drawText(ctx, 'D', x, y + 0.5, { size: 9, color: NOIR.void, weight: 700 });
  }

  /** Cuffed forearms entering from the lower corners. */
  private drawHands(width: number, bottom: number, now: number): void {
    const { ctx } = this;
    const scale = Math.max(0.55, Math.min(1.2, width / 1280));
    const breathe = Math.sin(now / 900) * 2;
    const height = bottom + this.insets.bottom;

    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(width / 2 + side * Math.min(width * 0.34, 330), bottom + breathe);
      ctx.scale(-side * scale, scale);
      const drop = (height - bottom) / scale + 40;

      // Sleeve
      ctx.beginPath();
      ctx.moveTo(-190, drop);
      ctx.lineTo(-118, 6);
      ctx.lineTo(-44, -24);
      ctx.lineTo(-30, 44);
      ctx.lineTo(-60, drop);
      ctx.closePath();
      ctx.fillStyle = '#0D0E11';
      ctx.fill();
      ctx.strokeStyle = NOIR.hairlineStrong;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // French cuff and link
      ctx.beginPath();
      ctx.moveTo(-60, -17);
      ctx.lineTo(-34, -28);
      ctx.lineTo(-17, 36);
      ctx.lineTo(-44, 46);
      ctx.closePath();
      ctx.fillStyle = NOIR.ink;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-36, 24, 5, 0, Math.PI * 2);
      ctx.fillStyle = NOIR.crimson;
      ctx.fill();

      // Hand silhouette
      ctx.beginPath();
      ctx.moveTo(-33, -24);
      ctx.bezierCurveTo(-6, -42, 18, -52, 40, -50);
      ctx.bezierCurveTo(52, -66, 70, -74, 82, -70);
      ctx.bezierCurveTo(90, -64, 74, -54, 62, -40);
      ctx.bezierCurveTo(88, -42, 118, -34, 122, -24);
      ctx.bezierCurveTo(124, -15, 100, -18, 72, -18);
      ctx.bezierCurveTo(100, -12, 116, -2, 112, 6);
      ctx.bezierCurveTo(106, 14, 84, 4, 62, 2);
      ctx.bezierCurveTo(82, 10, 94, 20, 88, 27);
      ctx.bezierCurveTo(80, 34, 54, 18, 30, 20);
      ctx.bezierCurveTo(10, 26, -4, 30, -18, 34);
      ctx.closePath();
      ctx.fillStyle = '#1D1E23';
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 240, 234, 0.62)';
      ctx.stroke();

      if (side === -1) {
        // Dress watch on the left wrist.
        ctx.beginPath();
        ctx.arc(-14, 4, 11, 0, Math.PI * 2);
        ctx.fillStyle = NOIR.void;
        ctx.fill();
        ctx.strokeStyle = NOIR.ink;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-14, -3);
        ctx.lineTo(-14, 4);
        ctx.lineTo(-9, 7);
        ctx.strokeStyle = NOIR.crimson;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawMyCards(
    m: FirstPersonModel,
    cx: number,
    bottom: number,
    width: number,
    usable: number,
    now: number
  ): void {
    const { ctx } = this;
    const cardW = Math.max(48, Math.min(112, width * 0.12, usable * 0.17));
    const baseY = bottom - cardW * 0.7 - 22;

    if (m.game === 'blackjack' && m.myBlackjackHands.length > 0) {
      const spread = Math.min(cardW * 2.4, width / (m.myBlackjackHands.length + 0.6));
      m.myBlackjackHands.forEach((hand, h) => {
        const hx = cx + (h - (m.myBlackjackHands.length - 1) / 2) * spread;
        const active =
          m.activeSeatIndex === m.mySeatIndex && h === m.activeBlackjackHandIndex;
        const step = cardW * 0.42;
        hand.cards.forEach((card, i) => {
          drawCard(ctx, card, hx + (i - (hand.cards.length - 1) / 2) * step, baseY, cardW * 0.82, {
            highlight: active && i === hand.cards.length - 1,
          });
        });
        const verdict = hand.isBlackjack
          ? 'BLACKJACK'
          : hand.isBusted
            ? 'BUST'
            : `${hand.isSoft ? 'SOFT ' : ''}${hand.bestTotal}`;
        drawTag(ctx, `${verdict} · BET ${formatChips(hand.bet)}`, hx, baseY - cardW * 0.58 - 15, {
          accent: active,
        });
      });
      return;
    }

    const count = m.myCards.length;
    if (count === 0) return;
    const step = cardW * (count > 2 ? 0.66 : 0.8);
    const flip = this.flipStartedAt ? (now - this.flipStartedAt) / FLIP_MS : 2;

    m.myCards.forEach((card, i) => {
      const offset = i - (count - 1) / 2;
      const x = cx + offset * step;
      const id = `card-${i}`;
      const lift = this.hoverId === id ? 12 : 0;
      const y = baseY + Math.abs(offset) * 8 - lift;
      // Staggered flip: squash to the edge, swap face, open again.
      const t = Math.min(1, Math.max(0, flip - i * 0.22));
      const flipping = card.faceUp && flip < 1 + count * 0.22;
      const squash = flipping ? Math.abs(1 - 2 * t) : 1;
      const showFace = card.faceUp && !this.squeezeHidden && (!flipping || t >= 0.5);
      drawCard(ctx, showFace ? card : { ...card, faceUp: false }, x, y, cardW, {
        rotation: offset * 0.12,
        squashX: squash,
        highlight: this.hoverId === id,
      });
      this.zones.push({
        id,
        rect: { x: x - step / 2, y: y - cardW * 0.7, w: step, h: cardW * 1.4 + lift },
        action: () => {
          if (m.canPeek) this.callbacks.onPeek();
          else if (card.faceUp) this.squeezeHidden = !this.squeezeHidden;
        },
      });
    });

    const hint = m.canPeek
      ? width < 720
        ? 'TAP TO PEEK'
        : 'CLICK CARDS TO PEEK — YOU GO SEEN'
      : m.myCards.some((c) => c.faceUp)
        ? this.squeezeHidden
          ? 'CARDS SHIELDED — CLICK TO LOOK'
          : 'CLICK TO SHIELD'
        : '';
    if (hint) drawTag(ctx, hint, cx, baseY - cardW * 0.7 - 16, { accent: m.canPeek, size: 9 });
  }

  private drawMyPlate(m: FirstPersonModel, cx: number, bottom: number, width: number): void {
    const { ctx } = this;
    const me = m.seats.find((s) => s.seatIndex === m.mySeatIndex);
    const compact = width < 720;
    const x = compact ? cx : Math.max(80, cx - Math.min(width * 0.27, 270));
    const y = compact ? bottom - 6 : bottom - 92;
    const active = m.activeSeatIndex === m.mySeatIndex;
    const winner = m.mySeatIndex !== null && m.winnerSeats.includes(m.mySeatIndex);
    const status = winner ? 'WINNER' : active ? 'YOUR MOVE' : (me?.lastAction ?? '');
    const stack = `YOUR STACK ${formatChips(m.myStack)}`;
    if (compact) {
      // One line under the cards; the dealer button and bet live on the HUD side.
      drawTag(ctx, status ? `${stack} · ${status.toUpperCase()}` : stack, x, y, {
        accent: active || winner,
      });
      return;
    }
    drawTag(ctx, stack, x, y, { accent: active || winner });
    if (status) drawText(ctx, status.toUpperCase(), x, y + 18, { size: 10, color: NOIR.crimson });
    if (me && m.dealerSeatIndex === me.seatIndex && m.game !== 'blackjack') {
      this.drawDealerButton(x, y - 20);
    }
    const bet = me ? me.roundBet || (m.game === 'blackjack' ? me.totalBet : 0) : 0;
    if (bet > 0) {
      drawText(ctx, `IN PLAY ${formatChips(bet)}`, x, y - 36, { size: 10, color: NOIR.muted });
    }
  }

  private drawChipRack(m: FirstPersonModel, width: number, bottom: number): void {
    const { ctx } = this;
    const compact = width < 720;
    const size = compact ? 34 : width < 1000 ? 38 : 46;
    const gap = size + 8;
    const total = gap * CHIP_VALUES.length;
    const x0 = compact ? width / 2 - total / 2 + gap / 2 : width - total - 20 + gap / 2;
    const y = compact ? this.insets.top + size : bottom - size * 0.8;

    CHIP_VALUES.forEach((value, i) => {
      const id = `chip-${value}`;
      const x = x0 + i * gap;
      const affordable = m.chipsEnabled && m.stagedBet + value <= m.betBudget;
      const lift = affordable && this.hoverId === id ? 7 : 0;
      // Stack edge beneath the face chip.
      for (let layer = 3; layer >= 1; layer--) {
        drawSprite(ctx, `chip:${value}`, x, y + layer * 3, {
          scale: size / 64,
          alpha: affordable ? 0.5 : 0.15,
        });
      }
      drawSprite(ctx, `chip:${value}`, x, y - lift, {
        scale: size / 64,
        alpha: affordable ? 1 : 0.28,
      });
      if (affordable) {
        this.zones.push({
          id,
          rect: { x: x - size / 2, y: y - size / 2 - 7, w: size, h: size + 16 },
          action: () => this.callbacks.onChip(value),
        });
      }
    });

    if (m.stagedBet > 0) {
      drawTag(ctx, `STAGED ${formatChips(m.stagedBet)}`, x0 + total / 2 - gap / 2, y - size, {
        accent: true,
      });
    }
  }

  // ------------------------------------------------------------ slot machine

  private drawSlotStage(m: FirstPersonModel, width: number, height: number, now: number): void {
    const { ctx } = this;
    const top = this.insets.top;
    const bottom = height - this.insets.bottom;
    const usable = Math.max(240, bottom - top);
    const reelW = Math.max(64, Math.min(150, (width - 120) / 3.4, usable * 0.26));
    const reelH = reelW * 1.55;
    const gap = reelW * 0.12;
    const cabW = reelW * 3 + gap * 4;
    const cabH = reelH + reelW * 1.05;
    const x = width / 2 - cabW / 2;
    const y = top + (usable - cabH) / 2;
    const slot = m.slot;
    const won = slot.revealed && slot.payout > 0;

    ctx.fillStyle = NOIR.panel;
    ctx.fillRect(x, y, cabW, cabH);
    ctx.strokeStyle = won ? NOIR.crimson : NOIR.hairlineStrong;
    ctx.lineWidth = won ? 2 : 1;
    ctx.strokeRect(x + 0.5, y + 0.5, cabW - 1, cabH - 1);
    ctx.strokeStyle = NOIR.hairline;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 7.5, y + 7.5, cabW - 15, cabH - 15);

    drawText(ctx, m.tableLabel.toUpperCase(), width / 2, y + reelW * 0.28, {
      size: Math.max(16, reelW * 0.2),
      family: SERIF_FONT,
    });

    const reelY = y + reelW * 0.52;
    const symbolH = reelH / 2;
    this.reels.forEach((reel, i) => {
      const rx = x + gap + i * (reelW + gap);
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, reelY, reelW, reelH);
      ctx.clip();
      ctx.fillStyle = NOIR.ink;
      ctx.fillRect(rx, reelY, reelW, reelH);
      const base = Math.floor(reel.pos);
      for (let k = base - 2; k <= base + 2; k++) {
        const symbol =
          SLOT_SYMBOLS[((k % SLOT_SYMBOLS.length) + SLOT_SYMBOLS.length) % SLOT_SYMBOLS.length];
        const sy = reelY + reelH / 2 + (reel.pos - k) * symbolH;
        drawSprite(ctx, `slot:${symbol}`, rx + reelW / 2, sy, {
          scale: Math.min(reelW * 0.72, symbolH * 0.82) / 64,
          alpha: reel.mode === 'spin' ? 0.7 : 1,
        });
      }
      const shade = ctx.createLinearGradient(0, reelY, 0, reelY + reelH);
      shade.addColorStop(0, 'rgba(7, 7, 9, 0.92)');
      shade.addColorStop(0.3, 'rgba(7, 7, 9, 0)');
      shade.addColorStop(0.7, 'rgba(7, 7, 9, 0)');
      shade.addColorStop(1, 'rgba(7, 7, 9, 0.92)');
      ctx.fillStyle = shade;
      ctx.fillRect(rx, reelY, reelW, reelH);
      ctx.restore();
    });

    ctx.beginPath();
    ctx.moveTo(x + 2, reelY + reelH / 2);
    ctx.lineTo(x + gap - 2, reelY + reelH / 2);
    ctx.moveTo(x + cabW - gap + 2, reelY + reelH / 2);
    ctx.lineTo(x + cabW - 2, reelY + reelH / 2);
    ctx.strokeStyle = NOIR.crimson;
    ctx.lineWidth = 3;
    ctx.stroke();

    const verdictY = reelY + reelH + reelW * 0.28;
    let verdict = 'PULL THE LEVER OR PRESS SPIN';
    if (slot.spinning && !slot.revealed) verdict = 'REELS IN MOTION';
    else if (slot.revealed) {
      verdict = slot.isJackpot
        ? `JACKPOT  +${formatChips(slot.payout)}`
        : slot.payout > 0
          ? `PAYS  +${formatChips(slot.payout)}`
          : 'NO MATCH';
    }
    const blink = slot.isJackpot && slot.revealed && Math.floor(now / 240) % 2 === 0;
    drawText(ctx, verdict, width / 2, verdictY, {
      size: Math.max(11, reelW * 0.11),
      color: won && !blink ? NOIR.crimson : NOIR.muted,
      tracking: cabW > 320 ? 3 : 0,
      maxWidth: cabW - 16,
    });

    // Lever
    const lx = Math.min(width - 24, x + cabW + 30);
    const pulled = slot.spinning && !slot.revealed;
    const knobY = reelY + (pulled ? reelH * 0.7 : reelH * 0.12);
    ctx.beginPath();
    ctx.moveTo(x + cabW, reelY + reelH * 0.7);
    ctx.lineTo(lx, reelY + reelH * 0.7);
    ctx.lineTo(lx, knobY);
    ctx.strokeStyle = NOIR.muted;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(lx, knobY, this.hoverId === 'lever' ? 15 : 12, 0, Math.PI * 2);
    ctx.fillStyle = NOIR.crimson;
    ctx.fill();
    if (!pulled) {
      this.zones.push({
        id: 'lever',
        rect: { x: lx - 20, y: knobY - 20, w: 40, h: 40 },
        action: () => this.callbacks.onPull(),
      });
    }
  }
}
