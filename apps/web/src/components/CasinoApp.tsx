'use client';

import { useEffect } from 'react';
import { noirAudio } from '../audio/noirAudio';
import { AVATAR_PRESETS } from '../canvas/spriteAtlas';
import { measureLatency, randomSeed } from '../network/socketClient';
import { uiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { CLINK_AT, TOAST_SECONDS } from '../three/handsMotion';
import { CasinoStage } from './CasinoStage';
import { FloorBar } from './FloorBar';
import { LobbyGate } from './LobbyGate';
import { Overlays } from './Overlays';
import { TableHud } from './TableHud';
import { TopHud } from './TopHud';
import { TouchControls } from './TouchControls';
import { useElementHeight } from './useElementHeight';

const LATENCY_POLL_MS = 5000;

function readStorage(area: 'local' | 'session', key: string): string | null {
  try {
    return (area === 'local' ? window.localStorage : window.sessionStorage).getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(area: 'local' | 'session', key: string, value: string): void {
  try {
    (area === 'local' ? window.localStorage : window.sessionStorage).setItem(key, value);
  } catch {
    // Private windows may refuse storage; the session still works without it.
  }
}

export function CasinoApp() {
  const hasLobby = useCasinoStore((s) => s.lobby !== null);
  const seated = useCasinoStore((s) => s.table !== null);
  const [, topRef] = useElementHeight(60);
  const [hudHeight, hudRef] = useElementHeight(160);

  useEffect(() => {
    // Per tab, so a refresh reclaims the seat while two tabs stay two players.
    const playerId = readStorage('session', 'vn.playerId') ?? `vn-${randomSeed(10)}`;
    const sessionToken = readStorage('session', 'vn.sessionToken') ?? randomSeed(24);
    writeStorage('session', 'vn.playerId', playerId);
    writeStorage('session', 'vn.sessionToken', sessionToken);
    casinoStore.getState().setProfile({
      playerId,
      sessionToken,
      displayName: readStorage('local', 'vn.displayName') ?? '',
      avatarPreset: readStorage('local', 'vn.avatarPreset') ?? AVATAR_PRESETS[0],
    });
    return casinoStore.subscribe((state, previous) => {
      if (state.profile === previous.profile) return;
      if (state.profile.sessionToken) {
        writeStorage('session', 'vn.sessionToken', state.profile.sessionToken);
      }
      writeStorage('local', 'vn.displayName', state.profile.displayName);
      writeStorage('local', 'vn.avatarPreset', state.profile.avatarPreset);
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
  useEffect(
    () =>
      casinoStore.subscribe((state, previous) => {
        if (state.slot.spinSerial > previous.slot.spinSerial) noirAudio.play('spin');
        const served = state.barDrinks.at(-1);
        if (
          served &&
          served !== previous.barDrinks.at(-1) &&
          served.playerId === state.lobby?.yourPlayerId
        ) {
          noirAudio.play('drink');
        }
        const toast = state.lastToast;
        if (
          toast &&
          toast !== previous.lastToast &&
          (toast.playerId === state.lobby?.yourPlayerId ||
            (state.table !== null && toast.tableId === state.table.tableId))
        ) {
          // Rings as the raised glasses meet.
          setTimeout(() => noirAudio.play('toast'), TOAST_SECONDS * CLINK_AT * 1000);
        }
        const { roulette, lobby } = state;
        if (
          roulette.revealed &&
          !previous.roulette.revealed &&
          roulette.result?.bets.some((b) => b.playerId === lobby?.yourPlayerId && b.payout > 0)
        ) {
          noirAudio.play('win');
        }
      }),
    []
  );

  useEffect(() => {
    if (!hasLobby) return;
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
  }, [hasLobby]);

  return (
    <main className="app">
      <CasinoStage insetBottom={seated ? hudHeight : 0} />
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
