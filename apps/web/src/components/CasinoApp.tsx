'use client';

import { CSSProperties, useEffect } from 'react';
import { noirAudio } from '../audio/noirAudio';
import { AVATAR_PRESETS } from '../canvas/spriteAtlas';
import { measureLatency } from '../network/socketClient';
import { uiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { CasinoStage } from './CasinoStage';
import { FloorBar } from './FloorBar';
import { loadIdentity, randomAlias, saveProfile } from './identity';
import { LobbyGate } from './LobbyGate';
import { Overlays } from './Overlays';
import { holdRemaining, WHEEL_SPIN_MS } from './reveal';
import { soundCues } from './soundCues';
import { TableHud } from './TableHud';
import { TopHud } from './TopHud';
import { TouchControls } from './TouchControls';
import { useElementHeight } from './useElementHeight';

const LATENCY_POLL_MS = 5000;

export function CasinoApp() {
  const hasLobby = useCasinoStore((s) => s.lobby !== null);
  const seated = useCasinoStore((s) => s.table !== null);
  const solo = useCasinoStore((s) => s.isSoloMode);
  const [topHeight, topRef] = useElementHeight(96);
  const [hudHeight, hudRef] = useElementHeight(160);

  useEffect(() => {
    // The member card survives closing the tab, so progress is never lost on return.
    const identity = loadIdentity(undefined, {
      displayName: randomAlias(),
      avatarPreset: AVATAR_PRESETS[0],
    });
    const { isGuest: _isGuest, ...profile } = identity;
    casinoStore.getState().setProfile(profile);
    saveProfile(profile);
    return casinoStore.subscribe((state, previous) => {
      if (state.profile !== previous.profile) saveProfile(state.profile);
    });
  }, []);

  // Music is on by default, but the browser holds it until the first click or key.
  useEffect(() => {
    uiStore.getState().restorePreferences();
    noirAudio.restorePreference();
    // Touch only counts as a gesture on release, hence pointerup as well.
    const events = ['pointerdown', 'pointerup', 'keydown'] as const;
    const detach = () => events.forEach((name) => window.removeEventListener(name, unlock, true));
    const unlock = () => {
      if (noirAudio.unlockFromGesture()) detach();
    };
    events.forEach((name) => window.addEventListener(name, unlock, true));
    return detach;
  }, []);

  // Sounds that follow from the store rather than from a particular button.
  useEffect(() => {
    const pending = new Set<ReturnType<typeof setTimeout>>();
    const unsubscribe = casinoStore.subscribe((state, previous) => {
      // Leaving the floor silences whatever was still queued.
      if (!state.lobby) {
        pending.forEach(clearTimeout);
        pending.clear();
        return;
      }
      for (const cue of soundCues(state, previous, holdRemaining(), WHEEL_SPIN_MS)) {
        if (cue.delayMs <= 0) {
          noirAudio.play(cue.name);
          continue;
        }
        const id = setTimeout(() => {
          pending.delete(id);
          noirAudio.play(cue.name);
        }, cue.delayMs);
        pending.add(id);
      }
    });
    return () => {
      unsubscribe();
      pending.forEach(clearTimeout);
    };
  }, []);

  // A soft click under every button; chips have their own voice.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const button = (event.target as Element | null)?.closest?.('button');
      if (button && !button.disabled && button.dataset.sfx !== 'own') noirAudio.play('click');
    };
    window.addEventListener('click', onClick, true);
    return () => window.removeEventListener('click', onClick, true);
  }, []);

  useEffect(() => {
    if (!hasLobby || solo) return;
    let alive = true;
    const probe = async () => {
      const latency = await measureLatency();
      if (alive) casinoStore.getState().setLatency(latency);
    };
    void probe();
    const id = setInterval(probe, LATENCY_POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [hasLobby, solo]);

  return (
    <main
      className="app"
      style={
        hasLobby
          ? ({
              '--hud-top': `${topHeight + 8}px`,
              ...(seated ? { '--tray-h': `${hudHeight}px` } : {}),
            } as CSSProperties)
          : undefined
      }
    >
      <CasinoStage insetBottom={seated ? hudHeight : 0} insetTop={hasLobby ? topHeight : 0} />
      <TopHud rootRef={topRef} />
      {hasLobby ? (
        seated ? (
          <TableHud rootRef={hudRef} />
        ) : (
          <FloorBar />
        )
      ) : (
        <LobbyGate />
      )}
      <TouchControls />
      <Overlays />
    </main>
  );
}
