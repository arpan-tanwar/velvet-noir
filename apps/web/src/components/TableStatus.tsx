'use client';

/** The strip that never leaves the table: stack, pot, what it costs, and my hands. */
import type { BlackjackHandView, CardView } from '@velvet-noir/shared-events';
import { ReactNode, useState } from 'react';
import {
  activeSnapshot,
  activeTableSummary,
  myHoleCards,
  mySeat,
  rebuyCapacity,
} from '../store/selectors';
import type { CasinoState } from '../store/types';
import { casinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { MiniCard } from './MiniCard';
import { freeSpinValue } from './SlotControls';

export function handTotalLabel(
  hand: Pick<BlackjackHandView, 'bestTotal' | 'isSoft' | 'isBlackjack' | 'isBusted'>
): string {
  if (hand.isBlackjack) return 'BLACKJACK';
  if (hand.isBusted) return `BUST ${hand.bestTotal}`;
  return `${hand.isSoft ? 'Soft ' : ''}${hand.bestTotal}`;
}

function Stat({
  label,
  value,
  tone,
  title,
}: {
  label: string;
  value: ReactNode;
  tone?: 'gold';
  title?: string;
}) {
  return (
    <div className={`stat${tone ? ` stat--${tone}` : ''}`} title={title}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function BlackjackHands({ hands, active }: { hands: BlackjackHandView[]; active: number }) {
  return (
    <ul className="bjhands" aria-label="Your hands" aria-live="polite">
      {hands.map((hand) => (
        <li
          key={hand.handIndex}
          className={`bjhand${hands.length > 1 && hand.handIndex === active ? ' bjhand--active' : ''}`}
        >
          <span className="panel__cards">
            {hand.cards.map((card, i) => (
              <MiniCard key={i} card={card} />
            ))}
          </span>
          <span
            className={`bjtotal${hand.isBlackjack ? ' bjtotal--natural' : ''}${hand.isBusted ? ' bjtotal--bust' : ''}`}
          >
            {hands.length > 1 && <em>Hand {hand.handIndex + 1}</em>}
            <strong>{handTotalLabel(hand)}</strong>
            {hand.isDoubled && <em>doubled</em>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The 2D read of the felt: the board and my hand. Hidden cards come from
 * `myHoleCards`, which never promotes a masked card to a face.
 */
export function CardStrip({
  board,
  hole,
}: {
  /** Community cards; undefined for games without a board. */
  board?: CardView[];
  hole: CardView[];
}) {
  if (!board?.length && hole.length === 0) return null;
  const blind = hole.length > 0 && hole.every((card) => !card.faceUp);
  return (
    <div className="cardstrip" aria-live="polite">
      {board && (
        <div className="cardstrip__group" role="group" aria-label="Board">
          <span>Board</span>
          <span className="panel__cards">
            {Array.from({ length: 5 }, (_, i) =>
              board[i] ? (
                <MiniCard key={i} card={board[i]} />
              ) : (
                <i key={i} className="cardstrip__slot" aria-hidden="true" />
              )
            )}
          </span>
        </div>
      )}
      {hole.length > 0 && (
        <div className="cardstrip__group" role="group" aria-label="Your hand">
          <span>{blind ? 'Your hand · blind' : 'Your hand'}</span>
          <span className="panel__cards">
            {hole.map((card, i) => (
              <MiniCard key={i} card={card} />
            ))}
          </span>
        </div>
      )}
    </div>
  );
}

/** Preset sizes for topping up, never more than the wallet can cover. */
export function rebuyPresets(minBet: number, capacity: number): number[] {
  const wanted = [25, 50, 100].map((n) => n * Math.max(1, minBet));
  const presets = wanted.filter((amount) => amount <= capacity);
  return presets.length > 0 || capacity <= 0 ? presets : [capacity];
}

function RebuyPanel({
  minBet,
  capacity,
  onDone,
}: {
  minBet: number;
  capacity: number;
  onDone: () => void;
}) {
  const max = Math.min(capacity, Math.max(1, minBet) * 200);
  const min = Math.min(max, Math.max(1, minBet));
  const [amount, setAmount] = useState(() => Math.min(max, Math.max(min, minBet * 50)));
  const chosen = Math.min(max, Math.max(min, amount));

  return (
    <div className="rebuy" role="group" aria-label="Add chips to your stack">
      <div className="presets">
        {rebuyPresets(minBet, capacity).map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={chosen === value}
            onClick={() => setAmount(value)}
          >
            +{formatChips(value)}
          </button>
        ))}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={min}
        value={chosen}
        aria-label="Rebuy amount"
        onChange={(e) => setAmount(Number(e.target.value))}
      />
      <button
        type="button"
        className="btn btn--small btn--primary"
        onClick={() => {
          casinoStore.getState().tableRebuy(chosen);
          onDone();
        }}
      >
        Add {formatChips(chosen)}
      </button>
    </div>
  );
}

export function TableStatus({ state }: { state: CasinoState }) {
  const [rebuying, setRebuying] = useState(false);
  const summary = activeTableSummary(state)!;
  const snapshot = activeSnapshot(state);
  const seat = mySeat(state);
  const mode = state.table!.mode;
  const game = summary.gameType;
  const seated = mode === 'seated';
  const capacity = rebuyCapacity(state);
  const me = state.lobby?.yourPlayerId;

  const stats: ReactNode[] = [];
  let hands: ReactNode = null;

  if (mode === 'slot') {
    stats.push(
      <Stat key="wallet" label="Wallet" value={formatChips(state.chips)} tone="gold" />,
      state.freeSpinsRemaining > 0 ? (
        <Stat key="bet" label="Free spin value" value={formatChips(freeSpinValue(state))} />
      ) : (
        <Stat key="bet" label="Bet" value={formatChips(state.stagedBet || summary.minBet)} />
      ),
      <Stat key="free" label="Free spins" value={state.freeSpinsRemaining} />
    );
  } else if (game === 'roulette') {
    const onLayout = (snapshot?.rouletteBets ?? [])
      .filter((b) => b.playerId === me)
      .reduce((sum, b) => sum + b.amount, 0);
    stats.push(
      <Stat key="wallet" label="Wallet" value={formatChips(state.chips)} tone="gold" />,
      <Stat key="mine" label="Your chips down" value={formatChips(onLayout)} />,
      <Stat key="pot" label="Table total" value={formatChips(snapshot?.pot ?? summary.pot)} />
    );
  } else {
    if (game !== 'blackjack') {
      hands = (
        <CardStrip
          board={game === 'poker' ? (snapshot?.communityCards ?? []) : undefined}
          hole={myHoleCards(state)}
        />
      );
    }
    const pot = snapshot?.pot ?? summary.pot;
    const stake = snapshot?.currentStake ?? 0;
    stats.push(
      seated ? (
        <Stat
          key="stack"
          label="Your Table Stack"
          value={seat ? formatChips(seat.chips) : '—'}
          tone="gold"
        />
      ) : (
        <Stat key="wallet" label="Wallet" value={formatChips(state.chips)} tone="gold" />
      )
    );
    if (game === 'blackjack') {
      const wagered =
        seat?.blackjackHands?.reduce((sum, h) => sum + h.bet, 0) || seat?.roundBet || 0;
      stats.push(
        <Stat key="bet" label="Current Bet" value={formatChips(wagered)} />,
        <Stat key="dealer" label="Dealer shows" value={snapshot?.dealerTotal || '—'} />
      );
      if (seated && seat?.blackjackHands?.some((h) => h.cards.length > 0)) {
        hands = (
          <BlackjackHands
            hands={seat.blackjackHands}
            active={seat.activeBlackjackHandIndex ?? 0}
          />
        );
      }
    } else {
      const toCall = Math.max(0, stake - (seat?.roundBet ?? 0));
      stats.push(<Stat key="pot" label="Pot" value={formatChips(pot)} />);
      stats.push(
        game === 'poker' && seated ? (
          <Stat key="call" label="To Call" value={seat ? formatChips(toCall) : '—'} />
        ) : (
          <Stat
            key="stake"
            label="Current Bet"
            value={formatChips(stake)}
            title={game === 'teen-patti' ? 'Seen players pay twice the stake' : undefined}
          />
        )
      );
    }
  }

  return (
    <div className="tablestatus">
      <div className="tablestatus__row">
        {stats}
        {seated && (
          <button
            type="button"
            className="btn btn--small tablestatus__rebuy"
            aria-expanded={rebuying && capacity > 0}
            disabled={capacity <= 0}
            title={
              capacity > 0
                ? 'Add chips from your bankroll'
                : state.chips <= 0
                  ? 'Your bankroll is empty'
                  : 'Rebuy opens between hands'
            }
            onClick={() => setRebuying((v) => !v)}
          >
            + Add Chips
          </button>
        )}
        {hands}
      </div>
      {seated && rebuying && capacity > 0 && (
        <RebuyPanel minBet={summary.minBet} capacity={capacity} onDone={() => setRebuying(false)} />
      )}
    </div>
  );
}
