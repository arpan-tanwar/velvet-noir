'use client';

/** The European layout as buttons: pick a spot, size the chip, place it, spin. */
import type { RouletteBetKind } from '@velvet-noir/shared-events';
import { useState } from 'react';
import {
  BetSelection,
  colorOf,
  OUTSIDE_LABEL,
  payoutOdds,
  selectionKey,
  selectionLabel,
} from '../lib/roulette';
import { activeSnapshot, activeTableSummary, wagering } from '../store/selectors';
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

export function RouletteHud({ state }: { state: CasinoState }) {
  const summary = activeTableSummary(state)!;
  const snapshot = activeSnapshot(state);
  const [selected, setSelected] = useState<BetSelection | null>(null);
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
  const myResults = result?.bets.filter((b) => b.playerId === me) ?? [];
  const paid = myResults.reduce((n, b) => n + b.payout, 0);
  const risked = myResults.reduce((n, b) => n + b.amount, 0);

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
  const straight = (n: number) =>
    spot({ betType: 'STRAIGHT', numbers: [n] }, String(n), `rfelt__spot--${colorOf(n).toLowerCase()}`);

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

      <div className="rfelt" role="group" aria-label="European roulette layout">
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
