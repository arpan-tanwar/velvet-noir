'use client';

import type { TableActionKind } from '@velvet-noir/shared-events';
import { Ref, useEffect } from 'react';
import { GAME_LABEL } from '../canvas/floorLayout';
import { CHIP_VALUES } from '../canvas/spriteAtlas';
import { heldDrink } from '../lib/cosmetics';
import { describeHand } from '../lib/handHelper';
import {
  activeSnapshot,
  activeTableSummary,
  canDeal,
  currentPrompt,
  myHoleCards,
  mySeat,
  TableControl,
  tableControls,
  wagerAmount,
  wagering,
} from '../store/selectors';
import type { CasinoState } from '../store/types';
import { uiStore, useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { Preset, Stake } from './BetControls';
import { formatChips, humanPhase } from './format';
import { RouletteHud } from './RouletteHud';
import { ShieldIcon } from './icons';
import { TurnTimer } from './TurnTimer';

const wholeState = (s: CasinoState) => s;

export const DEALER_TIP = 25;

type Weight = 'primary' | 'strong' | 'neutral' | 'danger';

/** Calls and hits are gold, raises and stands crimson, folding stays quiet. */
const WEIGHT: Partial<Record<TableActionKind, Weight>> = {
  CHECK: 'primary',
  CALL: 'primary',
  CHAAL: 'primary',
  CALL_BLIND: 'primary',
  BJ_HIT: 'primary',
  BET: 'strong',
  RAISE: 'strong',
  RAISE_CHAAL: 'strong',
  RAISE_BLIND: 'strong',
  BJ_STAND: 'strong',
  FOLD: 'danger',
};
// The main move sits rightmost, nearest the thumb and the eye.
const RANK: Record<Weight, number> = { danger: 0, neutral: 1, strong: 2, primary: 3 };
const weightOf = (c: TableControl): Weight => WEIGHT[c.action] ?? 'neutral';

/** The one line that tells the player where the hand stands. */
function statusLine(state: CasinoState): string {
  const summary = activeTableSummary(state)!;
  const snapshot = activeSnapshot(state);
  if (state.table?.mode === 'slot') {
    const { slot, freeSpinsRemaining } = state;
    if (slot.spinning) return 'Reels spinning…';
    if (slot.revealed && slot.result) {
      return slot.result.payout > 0 ? `Paid ${formatChips(slot.result.payout)}` : 'No match this time';
    }
    return freeSpinsRemaining > 0 ? `${freeSpinsRemaining} free spins waiting` : 'Pick a wager and spin';
  }
  if (state.table?.mode === 'spectating') {
    return `Watching with ${snapshot?.spectatorCount ?? 1} at the rail. Hidden cards stay hidden.`;
  }
  const prompt = currentPrompt(state);
  if (state.table?.mode === 'roulette') {
    return `Table limits ${formatChips(summary.minBet)}–${formatChips(summary.maxBet)}`;
  }
  if (summary.gameType === 'blackjack' && wagering(state).open) {
    return `Table limits ${formatChips(summary.minBet)}–${formatChips(summary.maxBet)}`;
  }
  if (summary.gameType === 'poker' && prompt) {
    return `Your turn. Raise between ${formatChips(prompt.minBet)} and ${formatChips(prompt.maxBet)}`;
  }
  if (summary.gameType === 'teen-patti' && snapshot) {
    return `Stake ${formatChips(snapshot.currentStake)}, playing ${mySeat(state)?.isSeen ? 'seen' : 'blind'}`;
  }
  return prompt ? 'Your turn' : 'Awaiting the dealer';
}

/** The badge opens the verifier, where seeds and hashes can be checked. */
function FairBadge() {
  return (
    <button
      type="button"
      className="fair"
      title="Verify the deal"
      onClick={() => uiStore.getState().openPanel('fair')}
    >
      <ShieldIcon />
      <span>Fair</span>
    </button>
  );
}

/** Optional pill naming my made hand, computed locally from cards I can see. */
export function HandHelper({ state }: { state: CasinoState }) {
  const on = useUiStore((s) => s.handHelper);
  const summary = activeTableSummary(state)!;
  if (state.table?.mode !== 'seated') return null;
  if (summary.gameType !== 'poker' && summary.gameType !== 'teen-patti') return null;
  const snapshot = activeSnapshot(state);
  const holeCards = myHoleCards(state);
  const made = on
    ? describeHand({
        game: summary.gameType,
        holeCards,
        communityCards: snapshot?.communityCards,
        variant: snapshot?.teenPattiVariant ?? summary.teenPattiVariant,
      })
    : null;
  const text = !on
    ? 'Hand helper'
    : (made ??
      (holeCards.length === 0 ? 'No cards yet' : 'Blind — peek to read your hand'));
  return (
    <button
      type="button"
      className="pill handhelper"
      aria-pressed={on}
      title={on ? 'Hide the hand helper' : 'Show what you are holding'}
      onClick={() => uiStore.getState().setHandHelper(!on)}
    >
      <span>{text}</span>
    </button>
  );
}

/** Toast, tip, sit out and the waitlist: the table's social row. */
function TableExtras({ state }: { state: CasinoState }) {
  const summary = activeTableSummary(state)!;
  const mode = state.table!.mode;
  if (mode === 'slot') return null;
  const seat = mySeat(state);
  const drink = heldDrink(seat?.activeDrink ?? state.myDrink, state.equippedCosmetics);
  const full = summary.gameType !== 'roulette' && summary.occupiedSeats >= summary.maxSeats;
  const queued = state.waitlist[summary.tableId] === true;
  return (
    <div className="tablehud__extras" role="group" aria-label="Table extras">
      <HandHelper state={state} />
      {drink && (
        <button type="button" className="btn btn--small" onClick={() => casinoStore.getState().toastGlass()}>
          Toast (T)
        </button>
      )}
      {mode !== 'spectating' && (
        <button
          type="button"
          className="btn btn--small"
          onClick={() => casinoStore.getState().tipDealer(DEALER_TIP)}
        >
          Tip Dealer ({DEALER_TIP})
        </button>
      )}
      {mode === 'seated' && (
        <button
          type="button"
          className="btn btn--small"
          aria-pressed={seat?.isSittingOut === true}
          onClick={() => casinoStore.getState().toggleSitOut(seat?.isSittingOut !== true)}
        >
          {seat?.isSittingOut ? 'Sitting out — return' : 'Sit Out'}
        </button>
      )}
      {mode === 'spectating' && (full || queued) && (
        <button
          type="button"
          className="btn btn--small btn--primary"
          aria-pressed={queued}
          onClick={() => casinoStore.getState().queueForSeat(summary.tableId, !queued)}
        >
          {queued ? 'Leave the queue' : 'Queue for Seat'}
        </button>
      )}
    </div>
  );
}

function SlotControls({ state }: { state: CasinoState }) {
  const summary = activeTableSummary(state)!;
  const { slot, stagedBet, chips, freeSpinsRemaining } = state;
  const bet = stagedBet || summary.minBet;
  const busy = slot.spinning;
  const cap = Math.min(chips, summary.maxBet > 0 ? summary.maxBet : chips);

  return (
    <div className="tablehud__row">
      <Stake
        budget={cap}
        disabled={busy}
        amount={bet}
        presets={[
          { label: 'Min', amount: summary.minBet },
          { label: 'Max', amount: cap },
        ]}
      />
      <div className="tablehud__actions">
        {freeSpinsRemaining > 0 && (
          <button
            type="button"
            className="btn btn--strong"
            disabled={busy}
            onClick={() => casinoStore.getState().spinSlot(true)}
          >
            Free spin ({freeSpinsRemaining})
          </button>
        )}
        <button
          type="button"
          className="btn btn--primary btn--lead"
          disabled={busy || bet <= 0 || bet > chips}
          onClick={() => casinoStore.getState().spinSlot(false)}
        >
          Spin
        </button>
      </div>
    </div>
  );
}

function CardControls({ state }: { state: CasinoState }) {
  if (state.table?.mode === 'spectating') return null;

  const summary = activeTableSummary(state)!;
  const snapshot = activeSnapshot(state);
  const seat = mySeat(state);
  const prompt = currentPrompt(state);
  const wager = wagering(state);
  const dealable = canDeal(state);
  const bettingWindow = summary.gameType === 'blackjack' && wager.open;
  // Only moves that can be made right now take up room.
  const moves = tableControls(state)
    .filter((c) => c.enabled)
    .sort((a, b) => RANK[weightOf(a)] - RANK[weightOf(b)]);

  let presets: Preset[] = [];
  if (summary.gameType === 'blackjack') {
    presets = [
      { label: 'Min', amount: summary.minBet },
      { label: 'Max', amount: Math.min(summary.maxBet > 0 ? summary.maxBet : wager.budget, wager.budget) },
    ];
  } else if (summary.gameType === 'poker' && prompt) {
    // Raise-to totals: match the standing bet, then add a share of the resulting pot.
    const stake = snapshot?.currentStake ?? 0;
    const pot = (snapshot?.pot ?? 0) + Math.max(0, stake - (seat?.roundBet ?? 0));
    const clamp = (n: number) => wagerAmount(Math.floor(n), prompt);
    presets = [
      { label: 'Min', amount: prompt.minBet },
      { label: '½ Pot', amount: clamp(stake + pot / 2) },
      { label: 'Pot', amount: clamp(stake + pot) },
      { label: 'All-In', amount: prompt.maxBet },
    ];
  }

  const showStake =
    (summary.gameType === 'blackjack' && wager.open) ||
    (summary.gameType === 'poker' && wager.open);
  const activeName = snapshot?.seats.find((s) => s.seatIndex === snapshot.activeSeatIndex)?.displayName;

  return (
    <div className="tablehud__row">
      {showStake && (
        <Stake budget={wager.budget} disabled={!wager.open} amount={state.stagedBet} presets={presets} />
      )}
      <div className="tablehud__actions">
        {bettingWindow && state.stagedBet > 0 && (
          <button
            type="button"
            className="btn btn--strong"
            disabled={state.stagedBet < summary.minBet || state.stagedBet > wager.budget}
            onClick={() => casinoStore.getState().placeBet(state.stagedBet)}
          >
            Bet {formatChips(state.stagedBet)}
          </button>
        )}
        {moves.map((c) => {
          let suffix = '';
          if (prompt && (c.action === 'BET' || c.action === 'RAISE')) {
            suffix = ` ${formatChips(wagerAmount(state.stagedBet, prompt))}`;
          }
          return (
            <button
              type="button"
              key={c.action}
              className={`btn btn--${weightOf(c)}`}
              onClick={() => casinoStore.getState().playerAction(c.action)}
            >
              {c.label}
              {suffix}
            </button>
          );
        })}
        {dealable && (
          <button
            type="button"
            className="btn btn--primary btn--lead"
            onClick={() => casinoStore.getState().dealCards()}
          >
            Deal
          </button>
        )}
        {moves.length === 0 && !dealable && !bettingWindow && (
          <p className="tablehud__waiting">
            {state.actionPending
              ? 'Sending your move…'
              : activeName
                ? `Waiting on ${activeName}`
                : 'Waiting for the next hand'}
          </p>
        )}
      </div>
    </div>
  );
}

export function TableHud({ rootRef }: { rootRef: Ref<HTMLElement> }) {
  const state = useCasinoStore(wholeState);
  const summary = activeTableSummary(state);
  const snapshot = activeSnapshot(state);
  const prompt = currentPrompt(state);
  const mode = state.table?.mode;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const index = Number(event.key) - 1;
      if (index >= 0 && index < CHIP_VALUES.length) {
        casinoStore.getState().addChip(CHIP_VALUES[index]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!summary) return null;

  const leaveLabel =
    mode === 'seated' ? 'Stand up' : mode === 'spectating' ? 'Leave rail' : 'Walk away';
  const roulette = summary.gameType === 'roulette';
  const variant =
    summary.gameType === 'teen-patti'
      ? (snapshot?.teenPattiVariant ?? summary.teenPattiVariant)
      : undefined;
  const expiresAtMs = prompt?.expiresAtMs ?? snapshot?.turnExpiresAtMs ?? 0;
  const activeName = snapshot?.seats.find(
    (s) => s.seatIndex === snapshot.activeSeatIndex
  )?.displayName;
  const phase =
    mode === 'slot' ? '' : humanPhase(snapshot?.phase ?? summary.phase).toLowerCase();
  const detail = [
    GAME_LABEL[summary.gameType].toLowerCase(),
    variant && variant !== 'CLASSIC' ? variant : '',
    phase,
    snapshot?.street?.toLowerCase(),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className="tablehud" aria-label={`${summary.label} controls`} ref={rootRef}>
      {mode !== 'slot' && (!roulette || expiresAtMs > 0) && (
        <TurnTimer
          expiresAtMs={expiresAtMs}
          label={
            roulette
              ? 'Wheel spins'
              : prompt
                ? 'Your move'
                : activeName
                  ? `${activeName} to act`
                  : 'Turn clock'
          }
        />
      )}
      <div className="tablehud__head">
        <div className="tablehud__title">
          <strong>{summary.label}</strong>
          <span>{detail}</span>
        </div>
        <p className="tablehud__status" aria-live="polite">
          {statusLine(state)}
        </p>
        {mode !== 'spectating' && <FairBadge />}
        <button
          type="button"
          className="btn btn--small"
          onClick={() => casinoStore.getState().leaveTable()}
        >
          {leaveLabel}
        </button>
      </div>
      <TableExtras state={state} />
      {roulette ? (
        <RouletteHud state={state} />
      ) : mode === 'slot' ? (
        <SlotControls state={state} />
      ) : (
        <CardControls state={state} />
      )}
    </section>
  );
}
