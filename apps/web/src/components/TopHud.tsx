'use client';

import { Ref, useState } from 'react';
import { ROOM_TIERS, xpProgress } from '../lib/progression';
import { PanelId, uiStore, useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { CrownIcon, ExitIcon, GlassIcon, HangerIcon, LiftIcon, MissionIcon } from './icons';
import { QualityControl, SoundControl } from './SoundControl';

export function XpMeter() {
  const xp = useCasinoStore((s) => s.xp);
  const level = useCasinoStore((s) => s.xpLevel);
  const toNext = useCasinoStore((s) => s.xpToNextLevel);
  const percent = Math.round(xpProgress(level, toNext) * 100);
  return (
    <div className="xp" title={`${formatChips(xp)} XP · ${formatChips(toNext)} to next level`}>
      <span>Level {level}</span>
      <div
        className="meter"
        role="progressbar"
        aria-label={`Experience toward level ${level + 1}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <i style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function TopHud({ rootRef }: { rootRef: Ref<HTMLElement> }) {
  const lobby = useCasinoStore((s) => s.lobby);
  const chips = useCasinoStore((s) => s.chips);
  const roomTier = useCasinoStore((s) => s.roomTier);
  const openMissions = useCasinoStore((s) => s.missions.filter((m) => !m.completed).length);
  const connection = useCasinoStore((s) => s.connection);
  const latencyMs = useCasinoStore((s) => s.latencyMs);
  const onFloor = useCasinoStore((s) => s.table === null);
  const panel = useUiStore((s) => s.panel);
  const [copied, setCopied] = useState(false);

  if (!lobby) return null;
  const tier = ROOM_TIERS.find((t) => t.id === roomTier) ?? ROOM_TIERS[0];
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

  const toggle = (id: PanelId) =>
    panel === id ? uiStore.getState().closePanel() : uiStore.getState().openPanel(id);

  return (
    <header className="tophud" ref={rootRef}>
      <div className="tophud__left">
        <strong className="tophud__brand">Velvet Noir</strong>
        <button
          type="button"
          className="pill"
          aria-pressed={panel === 'elevator'}
          title="Room Elevator"
          onClick={() => toggle('elevator')}
        >
          <LiftIcon />
          <span>{tier.name}</span>
        </button>
        {lobby.lobbyType === 'private' && (
          <button type="button" className="pill" title="Copy invite link" onClick={copyInvite}>
            <span>{copied ? 'Invite copied' : `Invite ${lobby.roomCode}`}</span>
          </button>
        )}
        <span className={`conn conn--${connection}`} title={`${lobby.lobbyName} · ${line}`}>
          <i aria-hidden />
          <span className={connection === 'online' ? 'sr-only' : undefined}>{line}</span>
        </span>
      </div>

      <div className="tophud__center">
        <div className="bankroll">
          <span>Bankroll</span>
          <strong>{formatChips(chips)}</strong>
        </div>
        {lobby.lobbyType === 'public' && chips < 500 && (
          <button
            type="button"
            className="pill"
            title="Top up to 2,500 chips when wallet + table chips are under 500"
            onClick={() => void casinoStore.getState().reloadChips()}
          >
            <span>+ Reload</span>
          </button>
        )}
        <XpMeter />
      </div>

      <nav className="tophud__right" aria-label="House menu">
        <button
          type="button"
          className="hudbtn"
          aria-pressed={panel === 'missions'}
          title="Missions (M)"
          onClick={() => toggle('missions')}
        >
          <MissionIcon />
          <span className="hudbtn__label">Missions</span>
          {openMissions > 0 && (
            <span className="hudbtn__badge" aria-label={`${openMissions} open`}>
              {openMissions}
            </span>
          )}
        </button>
        {onFloor && (
          <button
            type="button"
            className="hudbtn"
            aria-pressed={panel === 'bar'}
            title="The Velvet Bar"
            onClick={() => toggle('bar')}
          >
            <GlassIcon />
            <span className="hudbtn__label">Bar</span>
          </button>
        )}
        <button
          type="button"
          className="hudbtn"
          aria-pressed={panel === 'leaderboard'}
          title="Leaderboard"
          onClick={() => toggle('leaderboard')}
        >
          <CrownIcon />
          <span className="hudbtn__label">Leaders</span>
        </button>
        <button
          type="button"
          className="hudbtn"
          aria-pressed={panel === 'wardrobe'}
          title="Dressing room"
          onClick={() => toggle('wardrobe')}
        >
          <HangerIcon />
          <span className="hudbtn__label">Wardrobe</span>
        </button>
        <SoundControl />
        <QualityControl />
        <button
          type="button"
          className="hudbtn hudbtn--exit"
          title="Leave the casino"
          onClick={() => {
            uiStore.getState().closePanel();
            casinoStore.getState().leaveLobby();
          }}
        >
          <ExitIcon />
          <span className="hudbtn__label">Exit</span>
        </button>
      </nav>
    </header>
  );
}
