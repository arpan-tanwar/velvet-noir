'use client';

import type { GameKind, PotSettlementEvent, TableActionKind } from '@velvet-noir/shared-events';
import { Ref, useCallback, useEffect, useRef, useState } from 'react';
import { GAME_LABEL } from '../canvas/floorLayout';
import { CHIP_VALUES } from '../canvas/spriteAtlas';
import { heldDrink } from '../lib/cosmetics';
import { describeHand } from '../lib/handHelper';
import { ROOM_DEALERS } from '../lib/storyArc';
import { pollGamepadButtons } from '../lib/useGamepad';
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
import { EmoteTray } from './EmoteTray';
import { formatChips, humanPhase } from './format';
import { ShieldIcon } from './icons';
import { requestStandUp } from './leave';
import { useMediaQuery } from './Modal';
import { RouletteHud, watchingWheel } from './RouletteHud';
import { SlotControls } from './SlotControls';
import { TableStatus } from './TableStatus';
import { TurnTimer } from './TurnTimer';

/** Subscribes only to table-relevant slices so latency, chat, and floor walks never re-render the table tray. */
function useTableHudState(): CasinoState {
  const cached = useRef<CasinoState | null>(null);
  const selector = useCallback((s: CasinoState): CasinoState => {
    const prev = cached.current;
    const tid = s.table?.tableId;
    if (
      prev &&
      prev.table === s.table &&
      prev.lobby?.tables === s.lobby?.tables &&
      (tid ? prev.snapshots[tid] === s.snapshots[tid] : prev.snapshots === s.snapshots) &&
      prev.chips === s.chips &&
      prev.walletChips === s.walletChips &&
      prev.stagedBet === s.stagedBet &&
      prev.turnPrompt === s.turnPrompt &&
      prev.sideshowPrompt === s.sideshowPrompt &&
      prev.actionPending === s.actionPending &&
      prev.roulette === s.roulette &&
      prev.slot === s.slot &&
      prev.settlement === s.settlement &&
      prev.dealt === s.dealt &&
      prev.waitlist === s.waitlist &&
      prev.reservedSeat === s.reservedSeat &&
      prev.myDrink === s.myDrink &&
      prev.equippedCosmetics === s.equippedCosmetics &&
      prev.freeSpinsRemaining === s.freeSpinsRemaining
    ) {
      return prev;
    }
    cached.current = s;
    return s;
  }, []);
  return useCasinoStore(selector);
}

const COACH_KEY = 'vn.coachSeen';
const COACH_TIPS: Partial<Record<GameKind, string>> = {
  poker: 'Keys: F Fold · C Check/Call · R Bet/Raise · A All-In · 1–5 Stake · Space Deal',
  'teen-patti': 'Blind plays half stake for up to 4 turns; P peeks. Keys: F Fold · C Chaal/Blind · R Raise · A Show',
  blackjack: 'Beat 21; natural pays 3:2. Keys: H Hit · S Stand · D Double · P Split · Space Deal/Bet',
  roulette: 'Tap spots to lay chips, then Spin. Keys: 1–5 Stake Size · R Rebet',
  slots: 'Press Spin or Space to pull the lever. Match three across the brass payline.',
};
/** The same advice for thumbs, with no keyboard to speak of. */
const TOUCH_TIPS: Partial<Record<GameKind, string>> = {
  poker: 'Set your stake with the chips, then tap Fold, Check, Call or Raise.',
  'teen-patti': 'Blind plays half stake for up to 4 turns; tap Peek to see your cards, then Chaal, Raise or Show.',
  blackjack: 'Beat 21; natural pays 3:2. Tap Hit, Stand, Double or Split.',
  roulette: 'Tap a chip, tap spots to lay it, then Spin.',
  slots: 'Tap Spin to pull the lever. Match three across the brass payline.',
};

const PHASE_WORDS: Readonly<Record<string, string>> = {
  BETTING_LOOP: 'live hand',
  POT_SETTLEMENT: 'settled',
  DEAL_CARDS: 'dealing',
  DEALER_TURN: 'dealer turn',
  INSURANCE: 'insurance',
  SIDESHOW_PENDING: 'sideshow',
};
const phaseWords = (phase: string): string => PHASE_WORDS[phase] ?? humanPhase(phase).toLowerCase();

const titleCase = (text: string): string =>
  text.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

function readCoachSeen(): Partial<Record<GameKind, boolean>> {
  try {
    const raw = window.localStorage.getItem(COACH_KEY);
    return raw ? (JSON.parse(raw) as Partial<Record<GameKind, boolean>>) : {};
  } catch {
    return {};
  }
}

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
  BJ_SURRENDER: 'danger',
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
  if (state.reservedSeat && state.reservedSeat.tableId === state.table?.tableId) {
    return `Seat ${state.reservedSeat.seatIndex + 1} is held for you. You sit when this hand ends.`;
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
    const toCall = Math.max(0, (snapshot?.currentStake ?? 0) - (mySeat(state)?.roundBet ?? 0));
    if (toCall > 0) {
      return prompt.validActions.includes('RAISE') || prompt.validActions.includes('BET')
        ? `Call ${formatChips(toCall)}, or raise ${formatChips(prompt.minBet)}–${formatChips(prompt.maxBet)}`
        : `Call ${formatChips(toCall)}, or fold`;
    }
    return `Your turn. Raise between ${formatChips(prompt.minBet)} and ${formatChips(prompt.maxBet)}`;
  }
  if (summary.gameType === 'teen-patti' && snapshot && (snapshot.phase ?? 'IDLE') !== 'IDLE' && snapshot.currentStake > 0) {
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
        hukamWildCard: snapshot?.hukamWildCard,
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

/** Toast, tip, sit out, hand log and the waitlist: the table's social row. */
function TableExtras({
  state,
  history,
  coach,
  touch,
}: {
  state: CasinoState;
  history: readonly PotSettlementEvent[];
  /** Small screens keep the house tip behind a `?` until asked. */
  coach?: { open: boolean; toggle: () => void };
  touch: boolean;
}) {
  const [emoting, setEmoting] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const summary = activeTableSummary(state)!;
  const mode = state.table!.mode;
  const seat = mySeat(state);
  const drink = heldDrink(seat?.activeDrink ?? state.myDrink, state.equippedCosmetics);
  const full = summary.gameType !== 'roulette' && summary.occupiedSeats >= summary.maxSeats;
  const queued = state.waitlist[summary.tableId] === true;
  return (
    <div className="tablehud__extras" role="group" aria-label="Table extras">
      {coach && (
        <button
          type="button"
          className="pill coachtoggle"
          aria-label="How to play"
          aria-expanded={coach.open}
          onClick={coach.toggle}
        >
          ?
        </button>
      )}
      <HandHelper state={state} />
      {history.length > 0 && (
        <button
          type="button"
          className="btn btn--small"
          aria-expanded={logOpen}
          onClick={() => setLogOpen((v) => !v)}
        >
          {`Log (${history.length})`}
        </button>
      )}
      {logOpen && history.length > 0 && (
        <ul className="tablelog" aria-label="Recent table hands">
          {history.slice(0, 6).map((h) => {
            const total = h.awards.reduce((n, a) => n + a.amount, 0);
            const label = h.wonByFold ? 'Uncontested' : (h.awards[0]?.winningRankName ?? 'Settled');
            return (
              <li key={h.handId}>
                <span>{label}</span>
                <strong>{total > 0 ? formatChips(total) : 'Push'}</strong>
              </li>
            );
          })}
        </ul>
      )}
      {state.myDrink && (
        <button type="button" className="btn btn--small" onClick={() => casinoStore.getState().sipDrink()}>
          Sip ({state.myDrink.sipsLeft})
        </button>
      )}
      {drink && (
        <button type="button" className="btn btn--small" onClick={() => casinoStore.getState().toastGlass()}>
          {touch ? 'Toast' : 'Toast (T)'}
        </button>
      )}
      {(mode === 'seated' || mode === 'roulette') && (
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
      {mode === 'spectating' && !state.reservedSeat && (full || queued) && (
        <button
          type="button"
          className="btn btn--small btn--primary"
          aria-pressed={queued}
          onClick={() => casinoStore.getState().queueForSeat(summary.tableId, !queued)}
        >
          {queued ? 'Leave the queue' : 'Queue for Seat'}
        </button>
      )}
      <button
        type="button"
        className="btn btn--small"
        aria-expanded={emoting}
        onClick={() => setEmoting((v) => !v)}
      >
        Emotes
      </button>
      {emoting && <EmoteTray className="emotes emotes--inline" onSent={() => setEmoting(false)} />}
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
        {moves.length === 0 && !dealable && bettingWindow && state.stagedBet === 0 && (
          <p className="tablehud__waiting">Pick a chip or Min to place your bet</p>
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
  const state = useTableHudState();
  const summary = activeTableSummary(state);
  const snapshot = activeSnapshot(state);
  const prompt = currentPrompt(state);
  const mode = state.table?.mode;
  /** Small screens and the roulette tray keep the courtesies folded away. */
  const [more, setMore] = useState(false);
  const [coachDismissed, setCoachDismissed] = useState<Partial<Record<GameKind, boolean>>>(() =>
    typeof window === 'undefined' ? {} : readCoachSeen()
  );
  const [history, setHistory] = useState<PotSettlementEvent[]>([]);
  const touch = useMediaQuery('(pointer: coarse)');
  const narrow = useMediaQuery('(max-width: 759px)');
  const [coachOpen, setCoachOpen] = useState(false);
  useEffect(() => setCoachOpen(false), [summary?.tableId]);
  const padButtons = useRef<boolean[]>([]);

  useEffect(() => {
    const settled = state.settlement;
    if (!settled || settled.tableId !== summary?.tableId) return;
    setHistory((prev) => (prev[0]?.handId === settled.handId ? prev : [settled, ...prev.slice(0, 11)]));
  }, [state.settlement, summary?.tableId]);

  useEffect(() => {
    const dispatchMove = (prefs: readonly TableActionKind[]): boolean => {
      const s = casinoStore.getState();
      const valid = currentPrompt(s)?.validActions ?? tableControls(s).filter((c) => c.enabled).map((c) => c.action);
      for (const act of prefs) {
        if (valid.includes(act)) {
          s.playerAction(act);
          return true;
        }
      }
      return false;
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const ui = uiStore.getState();
      if (ui.panel !== null || ui.confirmLeaveOpen) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;

      const index = Number(event.key) - 1;
      if (index >= 0 && index < CHIP_VALUES.length && event.key >= '1' && event.key <= '5') {
        casinoStore.getState().addChip(CHIP_VALUES[index]);
        return;
      }
      const s = casinoStore.getState();
      const curSummary = activeTableSummary(s);
      if (!curSummary) return;
      const k = event.key.toLowerCase();

      if (event.code === 'Space') {
        if (canDeal(s)) {
          event.preventDefault();
          s.dealCards();
        } else if (curSummary.gameType === 'blackjack' && wagering(s).open && s.stagedBet >= curSummary.minBet) {
          event.preventDefault();
          s.placeBet(s.stagedBet);
        } else if (s.table?.mode === 'slot' && !s.slot.spinning) {
          event.preventDefault();
          s.spinSlot();
        }
        return;
      }
      if (k === 'f') dispatchMove(['FOLD']);
      else if (k === 'c') dispatchMove(['CALL', 'CHECK', 'CHAAL', 'CALL_BLIND']);
      else if (k === 'r') dispatchMove(['RAISE', 'BET', 'RAISE_CHAAL', 'RAISE_BLIND']);
      else if (k === 'a') dispatchMove(['ALL_IN', 'SHOW']);
      else if (k === 'p') dispatchMove(['PEEK', 'BJ_SPLIT']);
      else if (k === 'h') dispatchMove(['BJ_HIT']);
      else if (k === 's') dispatchMove(['BJ_STAND', 'REQUEST_SIDESHOW']);
      else if (k === 'u') dispatchMove(['BJ_SURRENDER']);
      else if (k === 'd') {
        if (!dispatchMove(['BJ_DOUBLE']) && canDeal(s)) s.dealCards();
      }
    };
    window.addEventListener('keydown', onKey);
    const padTimer = window.setInterval(() => {
      const ui = uiStore.getState();
      if (ui.panel !== null || ui.confirmLeaveOpen) return;
      pollGamepadButtons(padButtons.current, (btn) => {
        const s = casinoStore.getState();
        if (btn === 0) {
          if (canDeal(s)) s.dealCards();
          else dispatchMove(['CALL', 'CHECK', 'CHAAL', 'CALL_BLIND', 'BJ_HIT']);
        } else if (btn === 1) {
          // Never stands me up: a stray B with nothing to fold or stand on does nothing.
          dispatchMove(['FOLD', 'BJ_STAND']);
        } else if (btn === 2) {
          dispatchMove(['PEEK', 'BJ_SPLIT', 'SHOW']);
        } else if (btn === 3) {
          dispatchMove(['RAISE', 'BET', 'RAISE_CHAAL', 'BJ_DOUBLE']);
        } else if (btn === 5) {
          s.addChip(CHIP_VALUES[1]);
        } else if (btn === 4) {
          s.addChip(CHIP_VALUES[0]);
        }
      });
    }, 60);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearInterval(padTimer);
    };
  }, []);

  if (!summary) return null;

  const leaveLabel =
    mode === 'seated' ? 'Stand up' : state.reservedSeat ? 'Give up seat' : mode === 'spectating' ? 'Leave rail' : 'Walk away';
  const roulette = summary.gameType === 'roulette';
  const watching = roulette && watchingWheel(state);
  const variant =
    summary.gameType === 'teen-patti'
      ? (snapshot?.teenPattiVariant ?? summary.teenPattiVariant)
      : undefined;
  const expiresAtMs = prompt?.expiresAtMs ?? snapshot?.turnExpiresAtMs ?? 0;
  const activeName = snapshot?.seats.find(
    (s) => s.seatIndex === snapshot.activeSeatIndex
  )?.displayName;
  const phase =
    mode === 'slot' ? '' : phaseWords(snapshot?.phase ?? summary.phase);
  const hukamRanks: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const hukamLabel = snapshot?.hukamWildCard
    ? `Hukam: ${hukamRanks[snapshot.hukamWildCard.rank] ?? String(snapshot.hukamWildCard.rank)} wild`
    : '';
  const dealer = ROOM_DEALERS[summary.gameType];
  const detail = [
    titleCase(GAME_LABEL[summary.gameType]),
    dealer ? `Dealt by ${dealer.name}` : '',
    variant && variant !== 'CLASSIC' ? variant : '',
    hukamLabel,
    phase,
    snapshot?.street?.toLowerCase(),
  ]
    .filter(Boolean)
    .join(' · ');
  const tip =
    mode === 'seated' ? (touch ? TOUCH_TIPS : COACH_TIPS)[summary.gameType] : undefined;
  const showTip = tip && (narrow ? coachOpen : !coachDismissed[summary.gameType]);

  return (
    <section
      className={`tablehud tablehud--${summary.gameType}${watching ? ' tablehud--watch' : ''}${more ? ' tablehud--more' : ''}`}
      aria-label={`${summary.label} controls`}
      ref={rootRef}
    >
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
          className="btn btn--small tablehud__more"
          aria-expanded={more}
          onClick={() => setMore((v) => !v)}
        >
          {more ? 'Less' : 'More'}
        </button>
        <button
          type="button"
          className="btn btn--small"
          onClick={requestStandUp}
        >
          {leaveLabel}
        </button>
      </div>
      <TableStatus key={summary.tableId} state={state} />
      <TableExtras
        state={state}
        history={history}
        touch={touch}
        coach={narrow && tip ? { open: coachOpen, toggle: () => setCoachOpen((v) => !v) } : undefined}
      />
      {showTip && (
        <div className="coachtip" role="note">
          <span>{tip}</span>
          <button
            type="button"
            className="link"
            onClick={() => {
              const next = { ...coachDismissed, [summary.gameType]: true };
              setCoachDismissed(next);
              setCoachOpen(false);
              try {
                window.localStorage.setItem(COACH_KEY, JSON.stringify(next));
              } catch {
                // ignore storage errors
              }
            }}
          >
            Got it
          </button>
        </div>
      )}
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
