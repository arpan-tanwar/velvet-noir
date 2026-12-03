'use client';

import type { GameKind } from '@velvet-noir/shared-events';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { heldDrink } from '../lib/cosmetics';
import { dailyWheelReady } from '../store/selectors';
import { PanelId, uiStore, useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { firstOpenSeat } from '../three/world/layout';
import { EmoteTray } from './EmoteTray';
import { formatChips } from './format';
import {
  BookIcon,
  CashierIcon,
  EmoteIcon,
  GlassIcon,
  ListIcon,
  MusicIcon,
  WheelIcon,
} from './icons';
import { spotLabel, standUpFromLounge } from './show';
import { useNow } from './useNow';

const ORDER: GameKind[] = ['teen-patti', 'poker', 'blackjack', 'roulette', 'slots'];
const NAMES: Record<GameKind, string> = {
  roulette: 'Roulette',
  'teen-patti': 'Teen Patti',
  poker: "Hold'em",
  blackjack: 'Blackjack',
  slots: 'Slots',
};

const PLACES: ReadonlyArray<[id: string | null, label: string]> = [
  [null, 'Entrance'],
  ['zone:bar', 'Velvet Bar'],
  ['zone:stage', 'Jazz Stage'],
];

/** Keyboard- and screen-reader-friendly mirror of the clickable floor. */
function Directory({ onClose }: { onClose: () => void }) {
  const lobby = useCasinoStore((s) => s.lobby);
  const waitlist = useCasinoStore((s) => s.waitlist);
  if (!lobby) return null;
  const walkTo = (id: string | null) => {
    onClose();
    casinoStore.getState().focusTable(id);
  };

  return (
    <div className="popover directory" role="dialog" aria-label="Table directory">
      <table>
        <thead>
          <tr>
            <th>Table</th>
            <th>Seats</th>
            <th>Stakes</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {[...lobby.tables]
            .sort((a, b) => ORDER.indexOf(a.gameType) - ORDER.indexOf(b.gameType))
            .map((table) => {
              const seat = firstOpenSeat(table, lobby.players);
              const slot = table.gameType === 'slots';
              const roulette = table.gameType === 'roulette';
              const full = !slot && !roulette && seat === null;
              const queued = waitlist[table.tableId] === true;
              return (
                <tr key={table.tableId}>
                  <td>
                    <button
                      type="button"
                      className="directory__name"
                      title="Walk over"
                      onClick={() => walkTo(table.tableId)}
                    >
                      {table.label}
                    </button>
                    <span>{NAMES[table.gameType]}</span>
                  </td>
                  <td>{slot ? '–' : `${table.occupiedSeats}/${table.maxSeats}`}</td>
                  <td>
                    {formatChips(table.minBet)}–{formatChips(table.maxBet)}
                  </td>
                  <td>
                    {slot || roulette ? (
                      <button
                        type="button"
                        className="btn btn--small btn--primary"
                        onClick={() => {
                          onClose();
                          const store = casinoStore.getState();
                          if (slot) store.openSlot(table.tableId);
                          else store.openRoulette(table.tableId);
                        }}
                      >
                        Play
                      </button>
                    ) : (
                      <>
                        {full ? (
                          <button
                            type="button"
                            className="btn btn--small btn--primary"
                            aria-pressed={queued}
                            onClick={() =>
                              casinoStore.getState().queueForSeat(table.tableId, !queued)
                            }
                          >
                            {queued ? 'Queued' : 'Queue for Seat'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn--small btn--primary"
                            disabled={seat === null}
                            onClick={() => {
                              onClose();
                              if (seat !== null) {
                                casinoStore.getState().requestSeat(table.tableId, seat);
                              }
                            }}
                          >
                            Sit
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn--small"
                          onClick={() => {
                            onClose();
                            casinoStore.getState().spectate(table.tableId);
                          }}
                        >
                          Watch
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
      <div className="directory__places">
        <span>Walk to</span>
        {PLACES.map(([id, label]) => (
          <button type="button" className="btn btn--small" key={label} onClick={() => walkTo(id)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** One press per game: the accessible shortcut past walking and aiming. */
function QuickSeat() {
  const lobby = useCasinoStore((s) => s.lobby);
  const freeSpins = useCasinoStore((s) => s.freeSpinsRemaining);
  const busy = useCasinoStore((s) => s.pendingSit !== null || s.seatIntent !== null);
  if (!lobby) return null;
  return (
    <div className="dock__games" role="group" aria-label="Quick seat">
      {ORDER.map((game) => {
        const tables = lobby.tables.filter((t) => t.gameType === game);
        const table = tables.find((t) => firstOpenSeat(t, lobby.players) !== null) ?? tables[0];
        if (!table) return null;
        const seat = firstOpenSeat(table, lobby.players);
        const slot = game === 'slots';
        const roulette = game === 'roulette';
        const taken = tables.reduce((n, t) => n + t.occupiedSeats, 0);
        const total = tables.reduce((n, t) => n + t.maxSeats, 0);
        const verb = slot || roulette ? 'Play' : seat === null ? 'Watch' : 'Sit at';
        const detail = roulette
          ? 'Open rail'
          : slot
          ? freeSpins > 0
            ? `${freeSpins} free spins`
            : 'Open now'
          : seat === null
            ? `${taken}/${total} · watch`
            : `${taken}/${total} seated`;
        return (
          <button
            type="button"
            key={game}
            className="gamepill"
            disabled={busy}
            aria-label={`${verb} ${NAMES[game]}, ${detail}`}
            title={`${verb} ${table.label}`}
            onClick={() => {
              const store = casinoStore.getState();
              if (slot) {
                uiStore.setState({ slotIndex: 0 });
                store.openSlot(table.tableId);
              } else if (roulette) {
                store.openRoulette(table.tableId);
              } else if (seat !== null) {
                store.requestSeat(table.tableId, seat);
              } else {
                store.spectate(table.tableId);
              }
            }}
          >
            <strong>{NAMES[game]}</strong>
            <span>{detail}</span>
          </button>
        );
      })}
      {(
        [
          ['baccarat', 'Baccarat', 'Punto banco'],
          ['dice', 'Noir Dice', 'Under · 7 · over'],
          ['hilo', 'Hi-Lo', 'Card ladder'],
        ] as const
      ).map(([id, name, detail]) => (
        <button
          type="button"
          key={id}
          className="gamepill"
          disabled={busy}
          aria-label={`Play ${name}`}
          title={`Play ${name}`}
          onClick={() => uiStore.getState().openPanel(id)}
        >
          <strong>{name}</strong>
          <span>{detail}</span>
        </button>
      ))}
    </div>
  );
}

function Tool({
  panel,
  label,
  title,
  dot,
  children,
}: {
  panel: PanelId;
  label: string;
  title: string;
  dot?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="hudbtn"
      title={title}
      onClick={() => uiStore.getState().openPanel(panel)}
    >
      {children}
      <span className="hudbtn__label">{label}</span>
      {dot && <span className="hudbtn__dot" aria-label="Ready" />}
    </button>
  );
}

function WheelTool() {
  const now = useNow(true, 30_000);
  const ready = useCasinoStore((s) => dailyWheelReady(s, Math.max(now, Date.now())));
  return (
    <Tool panel="wheel" label="Daily Wheel" title="Daily Lucky Wheel" dot={ready}>
      <WheelIcon />
    </Tool>
  );
}

export const STAGE_TIP_QUICK = 25;

/** Shown while I hold a stool, booth or show chair. */
export function LoungeBar() {
  const spotId = useCasinoStore((s) => s.myLoungeSpotId);
  const drink = useCasinoStore((s) => s.myDrink);
  const glass = useCasinoStore((s) => heldDrink(s.myDrink, s.equippedCosmetics) !== null);
  const intermission = useCasinoStore((s) => s.stageShow?.phase === 'INTERMISSION');
  const chips = useCasinoStore((s) => s.chips);
  if (!spotId) return null;
  const act = () => casinoStore.getState();
  return (
    <div className="loungebar" role="group" aria-label="Lounge seat">
      <span className="loungebar__where">{spotLabel(spotId)}</span>
      <button type="button" className="btn btn--small" onClick={standUpFromLounge}>
        Stand Up
      </button>
      {drink ? (
        <button type="button" className="btn btn--small" onClick={() => act().sipDrink()}>
          Sip Drink ({drink.sipsLeft})
        </button>
      ) : (
        <button
          type="button"
          className="btn btn--small"
          onClick={() => uiStore.getState().openPanel('bar')}
        >
          Order a drink
        </button>
      )}
      <button
        type="button"
        className="btn btn--small"
        disabled={!glass}
        onClick={() => act().toastGlass()}
      >
        Toast
      </button>
      <button
        type="button"
        className="btn btn--small"
        disabled={intermission}
        onClick={() => act().applaudStage()}
      >
        Applaud
      </button>
      <button
        type="button"
        className="btn btn--small btn--strong"
        disabled={intermission || chips < STAGE_TIP_QUICK}
        onClick={() => act().tipStage(STAGE_TIP_QUICK)}
      >
        Tip Band ({STAGE_TIP_QUICK})
      </button>
    </div>
  );
}

export function FloorBar() {
  const pendingSit = useCasinoStore((s) => s.pendingSit);
  const holding = useCasinoStore((s) => heldDrink(s.myDrink, s.equippedCosmetics) !== null);
  const panel = useUiStore((s) => s.panel);
  const [open, setOpen] = useState<'directory' | 'emotes' | null>(null);
  const root = useRef<HTMLElement>(null);
  const close = () => setOpen(null);
  const toggle = (id: 'directory' | 'emotes') => setOpen((current) => (current === id ? null : id));

  useEffect(() => {
    if (panel) setOpen(null);
  }, [panel]);

  // The thumb pads sit just above the dock, whatever height it wraps to.
  useEffect(() => {
    const dock = root.current;
    const app = dock?.closest<HTMLElement>('.app');
    if (!dock || !app || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() =>
      app.style.setProperty('--dock-h', `${dock.offsetHeight}px`)
    );
    observer.observe(dock);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(null);
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
    };
  }, [open]);

  return (
    <footer className="dock" ref={root}>
      {open === 'directory' && <Directory onClose={close} />}
      {open === 'emotes' && <EmoteTray onSent={close} />}
      {pendingSit && (
        <p className="dock__status" role="status">
          {pendingSit.stage === 'walking'
            ? 'Walking to your chair…'
            : 'Waiting for the house to seat you…'}
        </p>
      )}
      <LoungeBar />
      <div className="dock__bar">
        <QuickSeat />
        <div className="dock__tools">
          {holding && (
            <button
              type="button"
              className="hudbtn"
              title="Raise your glass (T)"
              onClick={() => casinoStore.getState().toastGlass()}
            >
              <GlassIcon />
              <span className="hudbtn__label">Toast (T)</span>
            </button>
          )}
          <button
            type="button"
            className="hudbtn"
            aria-expanded={open === 'directory'}
            title="Table directory"
            onClick={() => toggle('directory')}
          >
            <ListIcon />
            <span className="hudbtn__label">Tables</span>
          </button>
          <Tool panel="cashier" label="Cashier" title="Cashier & Boutique">
            <CashierIcon />
          </Tool>
          <WheelTool />
          <Tool panel="show" label="Jazz Show" title="The Jazz Show playbill">
            <MusicIcon />
          </Tool>
          <Tool panel="bar" label="Bar" title="The Velvet Bar">
            <GlassIcon />
          </Tool>
          <Tool panel="rules" label="Rules" title="Rules & Guide">
            <BookIcon />
          </Tool>
          <button
            type="button"
            className="hudbtn"
            aria-expanded={open === 'emotes'}
            title="Emotes"
            onClick={() => toggle('emotes')}
          >
            <EmoteIcon />
            <span className="hudbtn__label">Emotes</span>
          </button>
        </div>
      </div>
      <p className="dock__hint">
        <span className="dock__keys">
          <kbd>WASD</kbd> Walk · <kbd>Drag</kbd>/<kbd>Click</kbd> Look · <kbd>E</kbd> Interact
        </span>
        <span>Play chips only, no cash value</span>
      </p>
    </footer>
  );
}
