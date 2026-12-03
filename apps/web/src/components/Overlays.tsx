'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { GAME_LABEL } from '../canvas/floorLayout';
import { activeSnapshot, activeTableSummary, defaultBuyIn } from '../store/selectors';
import { uiStore, useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { BaccaratHud } from './BaccaratHud';
import { BarMenuModal } from './BarMenuModal';
import { BlackjackResult } from './BlackjackResult';
import { CashierStoreModal } from './CashierStoreModal';
import { Celebrations } from './Celebrations';
import { ChatPanel } from './ChatPanel';
import { WheelDock } from './DailyWheel';
import { DiceHud } from './DiceHud';
import { HiLoHud } from './HiLoHud';
import { FairVerifierModal } from './FairVerifierModal';
import { LeaderboardModal } from './LeaderboardModal';
import { LeaveConfirm } from './LeaveConfirm';
import { WardrobeModal } from './WardrobeModal';
import { formatChips } from './format';
import { cancelLeave } from './leave';
import { MiniCard } from './MiniCard';
import { MissionsDrawer } from './MissionsDrawer';
import { useFocusTrap } from './Modal';
import { RoomElevatorModal } from './RoomElevatorModal';
import { RulesModal } from './RulesModal';
import { isShowSeat } from './show';
import { ShowModal } from './ShowModal';
import { useNow } from './useNow';

function useSeatName(): (seatIndex: number) => string {
  const seats = useCasinoStore((s) => activeSnapshot(s)?.seats);
  return (seatIndex) =>
    seatIndex < 0
      ? 'Dealer'
      : seats?.find((s) => s.seatIndex === seatIndex)?.displayName || `Seat ${seatIndex + 1}`;
}

function BuyInDialog() {
  const intent = useCasinoStore((s) => s.seatIntent);
  const table = useCasinoStore((s) =>
    s.lobby?.tables.find((t) => t.tableId === s.seatIntent?.tableId)
  );
  const chips = useCasinoStore((s) => s.chips);
  if (!intent || !table) return null;
  return (
    <BuyInForm
      key={`${intent.tableId}:${intent.seatIndex}`}
      tableId={intent.tableId}
      title={table.label}
      subtitle={`${GAME_LABEL[table.gameType]} · Seat ${intent.seatIndex + 1} · limits ${table.minBet}–${table.maxBet}`}
      initial={defaultBuyIn(table, chips)}
      minBuyIn={Math.min(chips, Math.max(1, table.minBet))}
      bankroll={chips}
    />
  );
}

function BuyInForm(props: {
  tableId: string;
  title: string;
  subtitle: string;
  initial: number;
  minBuyIn: number;
  bankroll: number;
}) {
  const [amount, setAmount] = useState(props.initial);
  const form = useRef<HTMLFormElement>(null);
  useFocusTrap(form);
  const valid = Number.isInteger(amount) && amount >= props.minBuyIn && amount <= props.bankroll;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) casinoStore.getState().confirmSit(amount);
  };
  const clamp = (n: number) => Math.max(props.minBuyIn, Math.min(props.bankroll, Math.floor(n)));
  const presets = [
    { label: 'Min', value: props.minBuyIn },
    { label: '25%', value: clamp(props.bankroll * 0.25) },
    { label: '50%', value: clamp(props.bankroll * 0.5) },
    { label: 'Max', value: props.bankroll },
  ];

  return (
    <div className="modal">
      <form
        ref={form}
        tabIndex={-1}
        className="modal__card"
        role="dialog"
        aria-modal="true"
        aria-label={`Take a seat at ${props.title}`}
        onSubmit={submit}
        onKeyDown={(e) => e.key === 'Escape' && casinoStore.getState().cancelSeatRequest()}
      >
        <p className="eyebrow">{props.subtitle}</p>
        <h2>{props.title}</h2>
        <label className="field">
          <span>Chips to bring to the table (of {formatChips(props.bankroll)})</span>
          <input
            type="number"
            autoFocus
            min={props.minBuyIn}
            max={props.bankroll}
            value={amount}
            onChange={(e) => setAmount(Math.floor(Number(e.target.value)))}
          />
        </label>
        <div className="buyin__presets" role="group" aria-label="Quick buy-in amounts">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              className="btn btn--small"
              disabled={props.bankroll < props.minBuyIn}
              onClick={() => setAmount(p.value)}
            >
              {p.label} ({formatChips(p.value)})
            </button>
          ))}
        </div>
        <div className="modal__actions">
          <button type="submit" className="btn btn--primary" disabled={!valid}>
            Take seat
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => casinoStore.getState().cancelSeatRequest()}
          >
            Not yet
          </button>
          <button
            type="button"
            className="btn btn--quiet"
            onClick={() => {
              const store = casinoStore.getState();
              store.cancelSeatRequest();
              store.spectate(props.tableId);
            }}
          >
            Watch from the rail
          </button>
        </div>
      </form>
    </div>
  );
}

function SettlementPanel() {
  const game = useCasinoStore((s) => activeTableSummary(s)?.gameType);
  return game === 'blackjack' ? <BlackjackResult /> : <ShowdownPanel />;
}

function ShowdownPanel() {
  const board = useCasinoStore((s) => {
    const snapshot = activeSnapshot(s);
    return snapshot && snapshot.handId === s.settlement?.handId ? snapshot.communityCards : undefined;
  });
  const settlement = useCasinoStore((s) => s.settlement);
  const myId = useCasinoStore((s) => s.lobby?.yourPlayerId);
  const seatName = useSeatName();
  if (!settlement) return null;
  const balance = myId ? settlement.updatedBalances[myId] : undefined;

  return (
    <aside className="panel panel--settlement" role="status">
      <header>
        <p className="eyebrow">
          {settlement.wonByFold ? 'Pot taken uncontested' : 'Showdown'}
        </p>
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
      {board && board.length > 0 && (
        <div className="panel__hand panel__board">
          <span>Board</span>
          <span className="panel__cards">
            {board.map((card, i) => (
              <MiniCard key={i} card={{ ...card, faceUp: true }} />
            ))}
          </span>
        </div>
      )}
      {settlement.awards.map((award) => (
        <p key={award.potIndex} className="panel__award">
          <strong>{award.winnerSeats.map(seatName).join(' & ')}</strong>
          <span>
            {formatChips(award.amount)}
            {award.potIndex > 0 ? ` (side pot ${award.potIndex})` : ''}
          </span>
          <em>{award.winningRankName}</em>
        </p>
      ))}
      {settlement.showdownHands.map((hand, index) => (
        // Split hands share a seat, so the position is the stable key here.
        <div key={`${settlement.handId}-${index}`} className="panel__hand">
          <span>{seatName(hand.seatIndex)}</span>
          <span className="panel__cards">
            {hand.cards.map((card, i) => (
              <MiniCard key={i} card={{ ...card, faceUp: true }} />
            ))}
          </span>
          <em>{hand.category}</em>
        </div>
      ))}
      {balance !== undefined && <p className="eyebrow">Your table stack {formatChips(balance)}</p>}
    </aside>
  );
}

function SideshowPanel() {
  const prompt = useCasinoStore((s) => s.sideshowPrompt);
  const result = useCasinoStore((s) => s.sideshowResult);
  const mySeatIndex = useCasinoStore((s) => s.table?.seatIndex ?? null);
  const seatName = useSeatName();
  const now = useNow(prompt !== null);

  if (prompt) {
    const isTarget = mySeatIndex === prompt.targetSeat;
    const seconds = Math.max(0, Math.ceil((prompt.expiresAtMs - now) / 1000));
    return (
      <aside className="panel panel--sideshow" role="alertdialog" aria-label="Sideshow">
        <p className="eyebrow">Sideshow · {seconds}s</p>
        <p>
          {seatName(prompt.requesterSeat)} asks to compare with{' '}
          {isTarget ? 'you' : seatName(prompt.targetSeat)}.
        </p>
        {isTarget && (
          <div className="modal__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => casinoStore.getState().respondSideshow(true)}
            >
              Accept
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => casinoStore.getState().respondSideshow(false)}
            >
              Decline
            </button>
          </div>
        )}
      </aside>
    );
  }

  if (!result) return null;
  return (
    <aside className="panel panel--sideshow" role="status">
      <header>
        <p className="eyebrow">Sideshow {result.accepted ? 'resolved' : 'declined'}</p>
        <button
          type="button"
          className="link"
          onClick={() => casinoStore.getState().dismissSideshowResult()}
        >
          Close
        </button>
      </header>
      {result.loserSeat !== undefined && <p>{seatName(result.loserSeat)} packs.</p>}
      {Object.entries(result.revealedCards ?? {}).map(([seat, cards]) => (
        <div key={seat} className="panel__hand">
          <span>{seatName(Number(seat))}</span>
          <span className="panel__cards">
            {cards.map((card, i) => (
              <MiniCard key={i} card={{ ...card, faceUp: true }} />
            ))}
          </span>
        </div>
      ))}
    </aside>
  );
}

function LineNotices() {
  const connection = useCasinoStore((s) => s.connection);
  const hasLobby = useCasinoStore((s) => s.lobby !== null);
  const table = useCasinoStore((s) => s.table);
  const disconnected = useCasinoStore((s) => s.disconnected);
  const players = useCasinoStore((s) => s.lobby?.players);
  const others = Object.values(disconnected).filter(
    (d) => d.tableId !== undefined && d.tableId === table?.tableId
  );
  const now = useNow(others.length > 0, 500);
  const holding = others.filter((d) => d.graceExpiresAtMs > now - 2000);
  const lineDown = hasLobby && connection !== 'online';

  if (!lineDown && holding.length === 0) return null;
  return (
    <div className="linenotices" role="alert">
      {lineDown && (
        <p>
          <strong>Line cut.</strong> Reconnecting
          {table?.mode === 'seated' ? ' — the house is holding your seat for a short grace period' : ''}
          …
        </p>
      )}
      {holding.map((d) => (
        <p key={d.playerId}>
          <strong>
            {players?.find((p) => p.playerId === d.playerId)?.displayName ??
              `Seat ${(d.seatIndex ?? 0) + 1}`}
          </strong>{' '}
          lost the line · seat held {Math.max(0, Math.ceil((d.graceExpiresAtMs - now) / 1000))}s
        </p>
      ))}
    </div>
  );
}

function Toasts() {
  const notices = useCasinoStore((s) => s.notices);
  return (
    <div className="toasts" aria-live="polite">
      {notices.map((n) => (
        <button
          type="button"
          key={n.id}
          className={`toast toast--${n.tone}`}
          onClick={() => casinoStore.getState().dismissNotice(n.id)}
        >
          {n.text}
        </button>
      ))}
    </div>
  );
}

/** My place in a queue stays in sight while I wander the floor. */
function WaitlistBanner() {
  const waitlist = useCasinoStore((s) => s.waitlist);
  const tables = useCasinoStore((s) => s.lobby?.tables);
  const queued = (tables ?? []).filter((t) => waitlist[t.tableId]);
  if (queued.length === 0) return null;
  return (
    <div className="waitbanner" role="status">
      {queued.map((t) => (
        <p key={t.tableId}>
          Waiting for a seat at <strong>{t.label}</strong>
          <button
            type="button"
            className="link"
            onClick={() => casinoStore.getState().queueForSeat(t.tableId, false)}
          >
            Leave queue
          </button>
        </p>
      ))}
    </div>
  );
}

export function SeatOfferPrompt() {
  const offer = useCasinoStore((s) => s.seatOffer);
  const label = useCasinoStore(
    (s) => s.lobby?.tables.find((t) => t.tableId === s.seatOffer?.tableId)?.label
  );
  const now = useNow(offer !== null, 500);
  if (!offer) return null;
  const seconds = Math.max(0, Math.ceil((offer.expiresAtMs - now) / 1000));
  return (
    <aside className="panel panel--offer" role="alertdialog" aria-label="Seat open">
      <p className="eyebrow">Your turn in the queue · {seconds}s</p>
      <p>
        Seat {offer.seatIndex + 1} is open at {label ?? 'your table'}.
      </p>
      <div className="modal__actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => casinoStore.getState().acceptSeatOffer()}
        >
          Teleport &amp; Sit
        </button>
        <button type="button" className="btn" onClick={() => casinoStore.getState().declineSeatOffer()}>
          Decline
        </button>
      </div>
    </aside>
  );
}

export function ContextLostBanner() {
  const lost = useUiStore((s) => s.contextLost);
  if (!lost) return null;
  return (
    <div className="contextlost" role="alert">
      <p>
        <strong>The graphics card dropped the room.</strong> Your seat and chips are safe. It
        usually returns by itself.
      </p>
      <div className="modal__actions">
        <button
          type="button"
          className="btn btn--small"
          onClick={() => {
            uiStore.getState().setQuality('low');
          }}
        >
          Switch to Low quality
        </button>
        <button type="button" className="btn btn--small" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    </div>
  );
}

function Panels() {
  const panel = useUiStore((s) => s.panel);
  const inLobby = useCasinoStore((s) => s.lobby !== null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const ui = uiStore.getState();
      if (event.key === 'Escape') {
        // The question on top is answered first.
        if (ui.confirmLeaveOpen) cancelLeave();
        else ui.closePanel();
      } else if (event.code === 'KeyT' && !event.repeat && ui.panel === null) {
        casinoStore.getState().toastGlass();
      } else if (event.code === 'KeyM' && casinoStore.getState().lobby) {
        if (ui.panel === 'missions') ui.closePanel();
        else ui.openPanel('missions');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (inLobby) return;
    const ui = uiStore.getState();
    ui.closePanel();
    ui.setConfirmLeaveOpen(false);
    ui.setWatchingShow(false);
  }, [inLobby]);

  // Getting up from a show chair, by any route, ends the watching.
  useEffect(
    () =>
      casinoStore.subscribe((state, previous) => {
        if (isShowSeat(previous.myLoungeSpotId) && !state.myLoungeSpotId && !state.table) {
          uiStore.getState().setWatchingShow(false);
        }
      }),
    []
  );

  if (!inLobby) return null;
  if (panel === 'bar') return <BarMenuModal />;
  if (panel === 'missions') return <MissionsDrawer />;
  if (panel === 'elevator') return <RoomElevatorModal />;
  if (panel === 'leaderboard') return <LeaderboardModal />;
  if (panel === 'wardrobe') return <WardrobeModal />;
  if (panel === 'fair') return <FairVerifierModal />;
  if (panel === 'cashier') return <CashierStoreModal key="cashier" />;
  if (panel === 'wheel') return <WheelDock />;
  if (panel === 'show') return <ShowModal />;
  if (panel === 'rules') return <RulesModal />;
  if (panel === 'baccarat') return <BaccaratHud />;
  if (panel === 'dice') return <DiceHud />;
  if (panel === 'hilo') return <HiLoHud />;
  return null;
}

export function Overlays() {
  const inLobby = useCasinoStore((s) => s.lobby !== null);
  return (
    <>
      <ContextLostBanner />
      {inLobby && <ChatPanel />}
      <Panels />
      <BuyInDialog />
      <SettlementPanel />
      <SideshowPanel />
      {inLobby && <Celebrations />}
      {inLobby && <LeaveConfirm />}
      {/* One column, so notices, offers and queues never sit on top of each other. */}
      <div className="banners">
        <LineNotices />
        <SeatOfferPrompt />
        <WaitlistBanner />
        <Toasts />
      </div>
    </>
  );
}
