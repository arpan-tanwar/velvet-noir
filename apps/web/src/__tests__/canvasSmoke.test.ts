import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FirstPersonModel, FirstPersonStage, ViewTransition } from '../canvas/FirstPersonView';
import { IsoFloorCanvas, hitTestFloor } from '../canvas/IsoFloorCanvas';
import { PREVIEW_TABLES, buildBlockedSet, computeFloorSize, seatTiles } from '../canvas/floorLayout';
import { isoToScreen } from '../canvas/isoMath';

// Runs both render loops against a recording context: catches runtime errors
// and NaN geometry without a browser.
const numbers: number[] = [];
const texts: string[] = [];

function fakeContext(): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => undefined };
  const target: Record<string, unknown> = {};
  return new Proxy(target, {
    get(_, prop: string) {
      if (prop in target) return target[prop];
      if (prop === 'measureText') return (t: string) => ({ width: t.length * 6 });
      if (prop.startsWith('create')) return () => gradient;
      return (...args: unknown[]) => {
        if (prop === 'fillText') texts.push(String(args[0]));
        for (const a of args) if (typeof a === 'number') numbers.push(a);
      };
    },
    set(_, prop: string, value) {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

function fakeCanvas(width: number, height: number) {
  const listeners = new Map<string, (e: unknown) => void>();
  const ctx = fakeContext();
  const canvas = {
    width: 0,
    height: 0,
    clientWidth: width,
    clientHeight: height,
    style: {} as Record<string, string>,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, fn),
  };
  return { canvas: canvas as unknown as HTMLCanvasElement, listeners };
}

let frames: FrameRequestCallback[] = [];
let clock = 0;

function advance(count: number) {
  for (let i = 0; i < count; i++) {
    clock += 16;
    const pending = frames;
    frames = [];
    for (const frame of pending) frame(clock);
  }
}

beforeEach(() => {
  frames = [];
  clock = 0;
  numbers.length = 0;
  texts.length = 0;
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn));
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  vi.stubGlobal('window', { devicePixelRatio: 2, addEventListener: () => undefined });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('isometric floor', () => {
  it('hit-tests seats, rail, machines and open floor', () => {
    const size = computeFloorSize(PREVIEW_TABLES);
    const blocked = buildBlockedSet(PREVIEW_TABLES);
    const at = (x: number, y: number) => hitTestFloor(x, y, PREVIEW_TABLES, [], size, blocked);
    const poker = PREVIEW_TABLES[1];
    seatTiles(poker).forEach((seat, seatIndex) => {
      const p = isoToScreen(seat.gridX, seat.gridY);
      expect(at(p.x, p.y - 10)).toMatchObject({ kind: 'seat', seatIndex, table: poker });
    });
    const c = isoToScreen(poker.gridX, poker.gridY);
    expect(at(c.x, c.y - 22)).toMatchObject({ kind: 'rail', table: poker });
    const slot = PREVIEW_TABLES[3];
    const s = isoToScreen(slot.gridX, slot.gridY);
    expect(at(s.x, s.y - 40)).toMatchObject({ kind: 'slot', table: slot });
    const open = isoToScreen(1, 1);
    expect(at(open.x, open.y)).toEqual({ kind: 'tile', tile: { gridX: 1, gridY: 1 } });
  });

  it('renders at DPR 2 and walks one reported tile at a time', () => {
    const { canvas } = fakeCanvas(1280, 720);
    const steps: Array<[number, number]> = [];
    const floor = new IsoFloorCanvas(
      canvas,
      {
        onStep: (x, y) => steps.push([x, y]),
        onSeatClick: () => undefined,
        onSpectateClick: () => undefined,
        onSlotClick: () => undefined,
      },
      new ViewTransition()
    );
    floor.setModel({
      tables: PREVIEW_TABLES,
      players: [
        {
          playerId: 'me',
          displayName: 'Me',
          avatarPreset: 'widow',
          gridX: 1,
          gridY: 1,
          facing: 'S',
          seatedTableId: null,
          seatIndex: null,
        },
      ],
      selfId: 'me',
      interactive: true,
      emotes: { me: 'CHEERS' },
    });
    floor.start();
    const arrived = vi.fn();
    floor.walkTo({ gridX: 4, gridY: 1 }, arrived);
    advance(90);
    floor.destroy();

    expect(canvas.width).toBe(2560);
    expect(steps).toEqual([
      [2, 1],
      [3, 1],
      [4, 1],
    ]);
    expect(arrived).toHaveBeenCalledTimes(1);
    expect(texts).toContain('CHEERS');
    expect(numbers.every(Number.isFinite)).toBe(true);
  });
});

const baseModel: FirstPersonModel = {
  game: 'poker',
  tableLabel: 'Table',
  phase: 'BETTING_LOOP',
  handId: 'h1',
  maxSeats: 6,
  seats: Array.from({ length: 6 }, (_, seatIndex) => ({
    seatIndex,
    playerId: seatIndex < 3 ? `p${seatIndex}` : null,
    displayName: `P${seatIndex}`,
    avatarPreset: 'broker',
    status: seatIndex < 3 ? ('ACTIVE' as const) : ('EMPTY' as const),
    chips: 900,
    roundBet: 40,
    totalBet: 40,
    isSeen: false,
    blindTurnsUsed: 0,
    cards: seatIndex < 3 ? [{ suit: 'clubs' as const, rank: 9 as const, faceUp: false }] : [],
  })),
  mySeatIndex: 0,
  myCards: [
    { suit: 'hearts', rank: 14, faceUp: true },
    { suit: 'spades', rank: 13, faceUp: true },
  ],
  myBlackjackHands: [],
  activeBlackjackHandIndex: 0,
  canPeek: false,
  communityCards: [{ suit: 'diamonds', rank: 10, faceUp: true }],
  dealerCards: [],
  dealerTotal: null,
  dealerSeatIndex: 1,
  activeSeatIndex: 0,
  pot: 120,
  currentStake: 20,
  myStack: 900,
  betBudget: 940,
  stagedBet: 0,
  chipsEnabled: true,
  winnerSeats: [1],
  slot: {
    spinning: false,
    spinSerial: 0,
    reels: null,
    spinId: null,
    revealed: false,
    payout: 0,
    isJackpot: false,
  },
};

describe('first-person stage', () => {
  const callbacks = () => ({
    onChip: vi.fn(),
    onPeek: vi.fn(),
    onPull: vi.fn(),
    onReelsSettled: vi.fn(),
  });

  it.each([
    ['poker', 1280],
    ['poker', 390],
    ['teen-patti', 1280],
    ['blackjack', 900],
    ['slots', 1280],
  ] as const)('renders %s at %ipx with finite geometry', (game, width) => {
    const { canvas } = fakeCanvas(width, 760);
    const transition = new ViewTransition();
    transition.moveTo('FIRST_PERSON_TABLE', -1000);
    const stage = new FirstPersonStage(canvas, callbacks(), transition);
    stage.setModel({
      ...baseModel,
      game,
      dealerCards: [{ suit: 'clubs', rank: 5, faceUp: true }],
      dealerTotal: 5,
    });
    stage.start();
    advance(40);
    stage.destroy();
    expect(canvas.style.visibility).toBe('visible');
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.every(Number.isFinite)).toBe(true);
  });

  it('settles the reels on the server result exactly once', () => {
    const { canvas } = fakeCanvas(1280, 760);
    const cb = callbacks();
    const stage = new FirstPersonStage(canvas, cb, new ViewTransition());
    const model = { ...baseModel, game: 'slots' as const };
    stage.setModel(model, clock);
    stage.start();
    const spinning = { ...model.slot, spinning: true, spinSerial: 1 };
    stage.setModel({ ...model, slot: spinning }, clock);
    advance(30);
    expect(cb.onReelsSettled).not.toHaveBeenCalled();
    stage.setModel(
      {
        ...model,
        slot: { ...spinning, reels: ['VELVET_7', 'CHERRY', 'CIGAR'], spinId: 'x-1' },
      },
      clock
    );
    advance(60);
    expect(cb.onReelsSettled).not.toHaveBeenCalled();
    advance(60);
    stage.destroy();
    expect(cb.onReelsSettled).toHaveBeenCalledExactlyOnceWith('x-1');
  });
});
