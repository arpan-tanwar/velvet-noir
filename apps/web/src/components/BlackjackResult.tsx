'use client';

/** The end of a blackjack round, told from my chair: me against the dealer. */
import type { BlackjackHandView, PotSettlementEvent, SeatState } from '@velvet-noir/shared-events';
import { useRef } from 'react';
import { activeSnapshot, mySeat } from '../store/selectors';
import { uiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { MiniCard } from './MiniCard';

export type HandVerdict = 'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'surrender';

const VERDICT_LABEL: Record<HandVerdict, string> = {
  blackjack: 'Blackjack!',
  win: 'You win',
  push: 'Push',
  lose: 'Dealer wins',
  bust: 'Bust',
  surrender: 'Surrendered',
};

export function handVerdict(hand: BlackjackHandView): HandVerdict {
  if (hand.isBusted) return 'bust';
  if (hand.payout === hand.bet) return 'push';
  if (hand.payout > hand.bet) return hand.isBlackjack ? 'blackjack' : 'win';
  // Half the stake back only ever comes from surrendering.
  return hand.payout > 0 ? 'surrender' : 'lose';
}

export interface BlackjackOutcome {
  title: string;
  /** Chips won or lost against the dealer, insurance included. */
  net: number;
  hands: BlackjackHandView[];
}

/** Null when I had no wager on this round. */
export function blackjackOutcome(
  seat: SeatState | null,
  settlement: PotSettlementEvent
): BlackjackOutcome | null {
  const hands = seat?.blackjackHands?.filter((h) => h.bet > 0) ?? [];
  if (!seat || hands.length === 0) return null;
  const insurancePaid = settlement.awards
    .filter((a) => a.winningRankName.startsWith('Insurance') && a.winnerSeats.includes(seat.seatIndex))
    .reduce((sum, a) => sum + a.amount, 0);
  const net =
    hands.reduce((sum, h) => sum + h.payout - h.bet, 0) + insurancePaid - (seat.insuranceBet ?? 0);
  const title =
    hands.length === 1
      ? VERDICT_LABEL[handVerdict(hands[0])]
      : net > 0
        ? 'You win'
        : net < 0
          ? 'Dealer wins'
          : 'Even money';
  return { title, net, hands };
}

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${formatChips(Math.abs(n))}`;

export function BlackjackResult() {
  const settlement = useCasinoStore((s) => s.settlement);
  const seat = useCasinoStore((s) =>
    s.settlement && activeSnapshot(s)?.handId === s.settlement.handId ? mySeat(s) : null
  );
  // The next round's snapshot clears the seat while the result is still up.
  const latched = useRef<{ handId: string; outcome: BlackjackOutcome | null } | null>(null);
  if (!settlement) return null;
  const outcome = blackjackOutcome(seat, settlement);
  if (outcome || latched.current?.handId !== settlement.handId) {
    latched.current = { handId: settlement.handId, outcome };
  }
  const mine = latched.current.outcome;
  const dealer = settlement.showdownHands.find((h) => h.seatIndex < 0);
  const tone = !mine || mine.net === 0 ? 'even' : mine.net > 0 ? 'up' : 'down';

  return (
    <aside className={`panel panel--settlement bjresult bjresult--${tone}`} role="status">
      <header>
        <p className="eyebrow">Round over</p>
        <div className="panel__headactions">
          <button
            type="button"
            className="link"
            onClick={() => uiStore.getState().openPanel('fair')}
          >
            Verify Fair
          </button>
          <button
            type="button"
            className="link"
            onClick={() => casinoStore.getState().dismissSettlement()}
          >
            Close
          </button>
        </div>
      </header>
      <p className="bjresult__title">
        <strong>{mine ? mine.title : 'No wager this round'}</strong>
        {mine && <span>{signed(mine.net)} chips</span>}
      </p>
      {mine?.hands.map((hand) => (
        <div key={hand.handIndex} className="panel__hand">
          <span>{mine.hands.length > 1 ? `Hand ${hand.handIndex + 1}` : 'You'}</span>
          <span className="panel__cards">
            {hand.cards.map((card, i) => (
              <MiniCard key={i} card={{ ...card, faceUp: true }} />
            ))}
          </span>
          <em>
            {hand.bestTotal}
            {mine.hands.length > 1 ? ` · ${VERDICT_LABEL[handVerdict(hand)]}` : ''}
          </em>
        </div>
      ))}
      {dealer && (
        <div className="panel__hand">
          <span>Dealer</span>
          <span className="panel__cards">
            {dealer.cards.map((card, i) => (
              <MiniCard key={i} card={{ ...card, faceUp: true }} />
            ))}
          </span>
          <em>{dealer.category}</em>
        </div>
      )}
    </aside>
  );
}
