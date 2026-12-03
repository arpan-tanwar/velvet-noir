'use client';

/** The European layout as buttons: pick a spot, size the chip, place it, spin. */
import type { RouletteBetKind } from '@velvet-noir/shared-events';
import { useState } from 'react';
import {
  BetSelection,
  colorOf,
  isLegalRouletteBet,
  normalizeBetNumbers,
  OUTSIDE_LABEL,
  payoutOdds,
  selectionKey,
  selectionLabel,
} from '../lib/roulette';
import {
  activeSnapshot,
  activeTableSummary,
  rouletteRebetTotal,
  wagering,
} from '../store/selectors';
import type { CasinoState, RouletteHistory } from '../store/types';
import { casinoStore } from '../store/useCasinoStore';
import { Stake } from './BetControls';
import { formatChips } from './format';

const COLUMNS = Array.from({ length: 12 }, (_, i) => i);
/** Printed top row first: 3-6-9…, then 2-5-8…, then 1-4-7…. */
const ROWS: ReadonlyArray<{ offset: number; column: RouletteBetKind }> = [
  { offset: 3, column: 'COLUMN_3' },
  { offset: 2, column: 'COLUMN_2' },
  { offset: 1, column: 'COLUMN_1' },
];
const DOZENS: RouletteBetKind[] = ['DOZEN_1', 'DOZEN_2', 'DOZEN_3'];
const EVENS: RouletteBetKind[] = ['LOW_1_18', 'EVEN', 'RED', 'BLACK', 'ODD', 'HIGH_19_36'];
const NO_HISTORY: RouletteHistory = [];

function Spot({
  bet,
  label,
  className,
  selected,
  staked,
  onSelect,
}: {
  bet: BetSelection;
  label: string;
  className: string;
  selected: boolean;
  /** My chips already resting here. */
  staked: number;
  onSelect: (bet: BetSelection) => void;
}) {
  return (
    <button
      type="button"
      className={`rfelt__spot ${className}`}
      aria-pressed={selected}
      aria-label={`${selectionLabel(bet)}, pays ${payoutOdds(bet.betType)} to 1${staked ? `, ${staked} staked` : ''}`}
      onClick={() => onSelect(bet)}
    >
      {label}
      {staked > 0 && <i className="rfelt__chip">{formatChips(staked)}</i>}
    </button>
  );
}

export function RecentNumbers({ history }: { history: RouletteHistory }) {
  return (
    <ol className="rhistory" aria-label="Recent winning numbers, newest first">
      {history.length === 0 && <li className="rhistory__empty">No spins yet</li>}
      {history.slice(0, 14).map((entry, i) => (
        <li key={i} className={`rhistory__n rhistory__n--${entry.color.toLowerCase()}`}>
          {entry.number}
        </li>
      ))}
    </ol>
  );
}

type InsideMode = 'STRAIGHT' | 'SPLIT' | 'STREET' | 'CORNER';
const INSIDE_MODES: ReadonlyArray<{ mode: InsideMode; label: string; odds: string }> = [
  { mode: 'STRAIGHT', label: 'Straight', odds: '35:1' },
  { mode: 'SPLIT', label: 'Split', odds: '17:1' },
  { mode: 'STREET', label: 'Street', odds: '11:1' },
  { mode: 'CORNER', label: 'Corner', odds: '8:1' },
];

/** From the call of "no more bets" until the felt is cleared, the wheel has the stage. */
export function watchingWheel(state: CasinoState): boolean {
  const { roulette } = state;
  return (
    roulette.spinning ||
    (roulette.result !== null && !roulette.revealed) ||
    (roulette.result !== null && activeSnapshot(state)?.phase === 'POT_SETTLEMENT')
  );
}

export function RouletteHud({ state }: { state: CasinoState }) {
  const summary = activeTableSummary(state)!;
  const snapshot = activeSnapshot(state);
  const [selected, setSelected] = useState<BetSelection | null>(null);
  const [insideMode, setInsideMode] = useState<InsideMode>('STRAIGHT');
  const [splitAnchor, setSplitAnchor] = useState<number | null>(null);
  /** Narrow screens show half the numbers at a time, or full horizontal scroll on 'all'. */
  const [half, setHalf] = useState<'lo' | 'hi' | 'all'>('lo');
  const { roulette, chips, stagedBet } = state;
  const me = state.lobby?.yourPlayerId;
  const wager = wagering(state);
  const amount = stagedBet || summary.minBet;
  const result =
    roulette.revealed && roulette.result?.tableId === summary.tableId ? roulette.result : null;
  // Between the result and the next round the house takes no chips.
  const closed = snapshot?.phase === 'POT_SETTLEMENT';
  const moving = !wager.open;

  const mine = (result ? [] : (snapshot?.rouletteBets ?? [])).filter((b) => b.playerId === me);
  const staked = new Map<string, number>();
  for (const bet of mine) {
    const key = selectionKey(bet);
    staked.set(key, (staked.get(key) ?? 0) + bet.amount);
  }
  const totalStaked = mine.reduce((n, b) => n + b.amount, 0);
  const rebetTotal = rouletteRebetTotal(state);
  const locked = moving || closed;

  /** Lays my chips on every spot a second time. */
  const double = () => {
    const spots = new Map<string, { bet: BetSelection; amount: number }>();
    for (const bet of mine) {
      const key = selectionKey(bet);
      const spot = spots.get(key) ?? { bet: { betType: bet.betType, numbers: bet.numbers }, amount: 0 };
      spot.amount += bet.amount;
      spots.set(key, spot);
    }
    const before = casinoStore.getState().stagedBet;
    for (const { bet, amount } of spots.values()) {
      // A spot holding more than one maximum chip is repeated in pieces.
      for (let left = amount; left >= summary.minBet; ) {
        const piece = summary.maxBet > 0 ? Math.min(left, summary.maxBet) : left;
        casinoStore.getState().setStake(piece);
        casinoStore.getState().placeRouletteBet(bet.betType, bet.numbers);
        left -= piece;
      }
    }
    casinoStore.getState().setStake(before);
  };
  const myResults = result?.bets.filter((b) => b.playerId === me) ?? [];
  const paid = myResults.reduce((n, b) => n + b.payout, 0);
  const risked = myResults.reduce((n, b) => n + b.amount, 0);

  const pickInsideNumber = (n: number) => {
    if (insideMode === 'STRAIGHT') {
      setSplitAnchor(null);
      setSelected({ betType: 'STRAIGHT', numbers: [n] });
      return;
    }
    if (insideMode === 'SPLIT') {
      if (splitAnchor === null || splitAnchor === n || !isLegalRouletteBet('SPLIT', [splitAnchor, n])) {
        setSplitAnchor(n);
        return;
      }
      const nums = normalizeBetNumbers('SPLIT', [splitAnchor, n]);
      setSplitAnchor(null);
      setSelected({ betType: 'SPLIT', numbers: nums });
      return;
    }
    if (insideMode === 'STREET') {
      setSplitAnchor(null);
      const nums = n === 0 ? [0, 1, 2] : (() => {
        const base = Math.floor((n - 1) / 3) * 3 + 1;
        return [base, base + 1, base + 2];
      })();
      setSelected({ betType: 'STREET', numbers: nums });
      return;
    }
    // CORNER
    setSplitAnchor(null);
    if (n === 0) {
      setSelected({ betType: 'CORNER', numbers: [0, 1, 2, 3] });
      return;
    }
    const rowTop = n % 3 === 0 ? n - 1 : n;
    const base = rowTop > 33 ? rowTop - 3 : rowTop;
    setSelected({ betType: 'CORNER', numbers: [base, base + 1, base + 3, base + 4] });
  };

  const spot = (bet: BetSelection, label: string, className: string) => {
    const key = selectionKey(bet);
    return (
      <Spot
        key={key}
        bet={bet}
        label={label}
        className={className}
        selected={selected !== null && selectionKey(selected) === key}
        staked={staked.get(key) ?? 0}
        onSelect={setSelected}
      />
    );
  };
  const outside = (betType: RouletteBetKind, className = '') =>
    spot(
      { betType, numbers: [] },
      betType === 'RED' || betType === 'BLACK' || betType === 'ODD' || betType === 'EVEN'
        ? (OUTSIDE_LABEL[betType] ?? betType).toUpperCase()
        : betType.startsWith('COLUMN')
          ? '2:1'
          : (OUTSIDE_LABEL[betType] ?? betType),
      className
    );
  const straight = (n: number) => {
    const isHighlighted =
      (selected !== null && selected.numbers.includes(n)) ||
      (insideMode === 'SPLIT' && splitAnchor === n);
    const straightKey = selectionKey({ betType: 'STRAIGHT', numbers: [n] });
    const insideTotal = mine
      .filter((b) => b.numbers.includes(n) && (b.betType === 'STRAIGHT' || b.betType === insideMode))
      .reduce((s, b) => s + b.amount, 0);
    return (
      <Spot
        key={straightKey}
        bet={{ betType: 'STRAIGHT', numbers: [n] }}
        label={String(n)}
        className={`rfelt__spot--${colorOf(n).toLowerCase()}${n > 18 ? ' rfelt__spot--hi' : n > 0 ? ' rfelt__spot--lo' : ''}${splitAnchor !== null && insideMode === 'SPLIT' && isLegalRouletteBet('SPLIT', [splitAnchor, n]) ? ' rfelt__spot--neighbor' : ''}`}
        selected={isHighlighted}
        staked={staked.get(straightKey) ?? insideTotal}
        onSelect={() => pickInsideNumber(n)}
      />
    );
  };

  return (
    <div className="roulettehud">
      <RecentNumbers history={state.rouletteHistory[summary.tableId] ?? NO_HISTORY} />

      {result && (
        <p
          className={`payout${paid > 0 ? ' payout--win' : ''}`}
          role="status"
          data-testid="payout"
        >
          <strong className={`rhistory__n rhistory__n--${result.winningColor.toLowerCase()}`}>
            {result.winningNumber}
          </strong>
          <span>
            {myResults.length === 0
              ? `${result.winningColor.toLowerCase()} wins`
              : paid > 0
                ? `Paid ${formatChips(paid)} on ${formatChips(risked)} staked`
                : `No win on ${formatChips(risked)} staked`}
          </span>
        </p>
      )}

      <div className="rtools rtools--inside" role="group" aria-label="Inside bet mode">
        <span className="rtools__label">Inside bet:</span>
        {INSIDE_MODES.map((m) => (
          <button
            key={m.mode}
            type="button"
            className="btn btn--small"
            aria-pressed={insideMode === m.mode}
            onClick={() => {
              setInsideMode(m.mode);
              setSplitAnchor(null);
            }}
          >
            {m.label} ({m.odds})
          </button>
        ))}
        {insideMode === 'SPLIT' && splitAnchor !== null && (
          <span className="rtools__hint">Tap adjacent number to {splitAnchor}</span>
        )}
      </div>

      <div className="rpager" role="group" aria-label="Numbers shown">
        {(
          [
            ['lo', '1 to 18'],
            ['hi', '19 to 36'],
            ['all', 'All 1–36'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="btn btn--small"
            aria-pressed={half === id}
            onClick={() => setHalf(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={`rfelt rfelt--${half}`} role="group" aria-label="European roulette layout">
        <div className="rfelt__zero">{straight(0)}</div>
        <div className="rfelt__numbers">
          {ROWS.map((row) => COLUMNS.map((c) => straight(c * 3 + row.offset)))}
        </div>
        <div className="rfelt__columns">{ROWS.map((row) => outside(row.column))}</div>
        <div className="rfelt__dozens">{DOZENS.map((kind) => outside(kind))}</div>
        <div className="rfelt__evens">
          {EVENS.map((kind) =>
            outside(
              kind,
              kind === 'RED' ? 'rfelt__spot--red' : kind === 'BLACK' ? 'rfelt__spot--black' : ''
            )
          )}
        </div>
      </div>

      <div className="rtools" role="group" aria-label="Bet controls">
        <button
          type="button"
          className="btn btn--small"
          disabled={locked || totalStaked === 0}
          title="Take back the last chip"
          onClick={() => casinoStore.getState().rouletteUndoBet()}
        >
          Undo
        </button>
        <button
          type="button"
          className="btn btn--small"
          disabled={locked || totalStaked === 0}
          title="Take every chip off the felt"
          onClick={() => casinoStore.getState().rouletteClearBets()}
        >
          Clear bets
        </button>
        <button
          type="button"
          className="btn btn--small"
          disabled={moving || rebetTotal === 0 || rebetTotal > chips || totalStaked > 0}
          title={rebetTotal > 0 ? `Repeat ${formatChips(rebetTotal)} from your last spin` : 'No previous bets yet'}
          onClick={() => casinoStore.getState().rouletteRebet()}
        >
          Rebet
        </button>
        <button
          type="button"
          className="btn btn--small"
          disabled={locked || totalStaked === 0 || totalStaked > chips}
          title="Double every bet on the layout"
          onClick={double}
        >
          2× Double
        </button>
      </div>

      <div className="tablehud__row">
        <Stake
          budget={wager.budget}
          disabled={moving}
          amount={amount}
          presets={[
            { label: 'Min', amount: summary.minBet },
            { label: 'Max', amount: wager.budget },
          ]}
        />
        <div className="tablehud__actions">
          <p className="tablehud__waiting">
            {roulette.spinning || (roulette.result && !roulette.revealed)
              ? 'No more bets'
              : closed
                ? 'Clearing the felt…'
              : selected
                ? `${selectionLabel(selected)} · pays ${payoutOdds(selected.betType)}:1`
                : 'Pick a spot on the felt'}
            {totalStaked > 0 && ` · ${formatChips(totalStaked)} on the layout`}
          </p>
          <button
            type="button"
            className="btn btn--strong"
            disabled={moving || closed || !selected || amount > chips || amount < summary.minBet}
            onClick={() => {
              if (selected) {
                casinoStore.getState().placeRouletteBet(selected.betType, selected.numbers);
              }
            }}
          >
            Place Bet
          </button>
          <button
            type="button"
            className="btn btn--primary btn--lead"
            disabled={moving || closed || totalStaked === 0}
            title={totalStaked === 0 ? 'Place a bet before calling the spin' : undefined}
            onClick={() => casinoStore.getState().spinRoulette()}
          >
            Spin Wheel
          </button>
        </div>
      </div>
    </div>
  );
}
