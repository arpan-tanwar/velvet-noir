'use client';

import { ReactNode, Ref, useEffect, useState } from 'react';
import { HOUSE_RELOAD_RULES, ROOM_TIERS } from '../lib/progression';
import { claimableMissions, mySeat } from '../store/selectors';
import { PanelId, uiStore, useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { Bankroll } from './Bankroll';
import {
  BookIcon,
  CashierIcon,
  CrownIcon,
  ExitIcon,
  GlassIcon,
  HangerIcon,
  LiftIcon,
  MissionIcon,
} from './icons';
import { requestExit } from './leave';
import { QualityControl, SoundControl } from './SoundControl';
import { StatusStrip, useLedger, VelvetCashPill } from './StatusStrip';

export { XpMeter } from './StatusStrip';

function NavButton({
  id,
  label,
  title,
  badge,
  children,
}: {
  id: PanelId;
  label: string;
  title: string;
  badge?: number;
  children: ReactNode;
}) {
  const active = useUiStore((s) => s.panel === id);
  return (
    <button
      type="button"
      className={`hudbtn hudbtn--${id}`}
      aria-pressed={active}
      title={title}
      onClick={() =>
        active ? uiStore.getState().closePanel() : uiStore.getState().openPanel(id)
      }
    >
      {children}
      <span className="hudbtn__label">{label}</span>
      {badge !== undefined && badge > 0 && (
        <span className="hudbtn__badge" aria-label={`${badge} ready to claim`}>
          {badge}
        </span>
      )}
    </button>
  );
}

export function TopHud({ rootRef }: { rootRef: Ref<HTMLElement> }) {
  const lobby = useCasinoStore((s) => s.lobby);
  const chips = useCasinoStore((s) => s.chips);
  const tableChips = useCasinoStore((s) => mySeat(s)?.chips ?? 0);
  const roomTier = useCasinoStore((s) => s.roomTier);
  const ready = useCasinoStore((s) => claimableMissions(s).length);
  const connection = useCasinoStore((s) => s.connection);
  const latencyMs = useCasinoStore((s) => s.latencyMs);
  const solo = useCasinoStore((s) => s.isSoloMode);
  const onFloor = useCasinoStore((s) => s.table === null);
  const elevatorOpen = useUiStore((s) => s.panel === 'elevator');
  const { ledger } = useLedger();
  const [copied, setCopied] = useState(false);
  // Small screens fold the house menu away behind one labelled button.
  const [menuOpen, setMenuOpen] = useState(false);
  const panel = useUiStore((s) => s.panel);
  useEffect(() => setMenuOpen(false), [panel]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  if (!lobby) return null;
  const tier = ROOM_TIERS.find((t) => t.id === roomTier) ?? ROOM_TIERS[0]!;
  const shortTier =
    tier.id === 'bronze-floor' ? 'Bronze' : tier.id === 'onyx-lounge' ? 'Onyx' : 'Apex';
  const line =
    connection === 'online'
      ? latencyMs === null
        ? 'Online'
        : `Online, ${latencyMs} ms`
      : connection;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/?room=${encodeURIComponent(lobby.roomCode)}`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <header className="tophud" ref={rootRef}>
      <div className="tophud__row">
        <div className="tophud__left">
          <strong className="tophud__brand">Velvet Noir</strong>
          <button
            type="button"
            className="pill"
            aria-pressed={elevatorOpen}
            title={`Room Elevator · ${tier.name}`}
            onClick={() =>
              elevatorOpen
                ? uiStore.getState().closePanel()
                : uiStore.getState().openPanel('elevator')
            }
          >
            <LiftIcon />
            <span>
              <span className="tiername tiername--full">{tier.name}</span>
              <span className="tiername tiername--short">{shortTier}</span>
            </span>
          </button>
          <button
            type="button"
            className="pill pill--dawn"
            title={`Velvet Ledger · ${ledger.chapter.title}: ${ledger.recovered.toLocaleString('en-US')} / ${ledger.goal.toLocaleString('en-US')} marker recovered`}
            onClick={() => uiStore.getState().openPanel('missions')}
          >
            <span>
              {ledger.paidInFull ? 'Dawn ✓' : `Ledger ${ledger.chapter.clock} · ${ledger.percent}%`}
            </span>
          </button>
          {lobby.lobbyType === 'private' && (
            <button type="button" className="pill" title="Copy invite link" onClick={copyInvite}>
              <span>{copied ? 'Invite copied' : `Invite ${lobby.roomCode}`}</span>
            </button>
          )}
          {solo ? (
            <span className="conn conn--solo" title="Playing the Solo House in this browser">
              <i aria-hidden />
              <span>Solo House</span>
            </span>
          ) : (
            <span className={`conn conn--${connection}`} title={`${lobby.lobbyName} · ${line}`}>
              <i aria-hidden />
              <span className={connection === 'online' ? 'sr-only' : undefined}>{line}</span>
            </span>
          )}
        </div>

        <div className="tophud__center">
          <Bankroll />
          <VelvetCashPill compact />
          {lobby.lobbyType === 'public' && chips + tableChips < HOUSE_RELOAD_RULES.threshold && (
            <button
              type="button"
              className="pill pill--urgent"
              title={`Top up to ${HOUSE_RELOAD_RULES.target.toLocaleString('en-US')} chips when wallet + table chips are under ${HOUSE_RELOAD_RULES.threshold}`}
              onClick={() => void casinoStore.getState().reloadChips()}
            >
              <span>+ Reload</span>
            </button>
          )}
        </div>

        <button
          type="button"
          className="tophud__menu"
          aria-expanded={menuOpen}
          aria-controls="house-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          Menu
          {ready > 0 && (
            <span className="hudbtn__badge" aria-label={`${ready} ready to claim`}>
              {ready}
            </span>
          )}
        </button>

        <nav
          id="house-menu"
          className={menuOpen ? 'tophud__right tophud__right--open' : 'tophud__right'}
          aria-label="House menu"
        >
          <NavButton id="cashier" label="Boutique" title="Cashier, VIP Club & Boutique">
            <CashierIcon />
          </NavButton>
          <NavButton id="missions" label="Missions" title="Missions (M)" badge={ready}>
            <MissionIcon />
          </NavButton>
          {!onFloor && (
            <NavButton id="bar" label="Bar" title="The Velvet Bar">
              <GlassIcon />
            </NavButton>
          )}
          <NavButton id="leaderboard" label="Leaders" title="Leaderboard">
            <CrownIcon />
          </NavButton>
          <NavButton id="wardrobe" label="Wardrobe" title="Dressing room">
            <HangerIcon />
          </NavButton>
          <NavButton id="rules" label="Rules" title="Rules & Guide">
            <BookIcon />
          </NavButton>
          <SoundControl />
          <QualityControl />
          <button
            type="button"
            className="hudbtn hudbtn--exit"
            title="Leave the casino"
            onClick={requestExit}
          >
            <ExitIcon />
            <span className="hudbtn__label">Exit</span>
          </button>
        </nav>
      </div>
      <StatusStrip />
    </header>
  );
}
