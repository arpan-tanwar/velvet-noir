'use client';

import { uiStore, useUiStore } from '../store/uiStore';
import { useCasinoStore } from '../store/useCasinoStore';
import { actBilling, isShowSeat, spotLabel } from './show';

/** Crosshair and interaction prompt while on foot; a quiet caption while seated. */
export function WalkHud() {
  const walking = useCasinoStore(
    (s) => s.lobby !== null && !s.table && !s.pendingSit && !s.seatIntent
  );
  const spot = useCasinoStore((s) => s.myLoungeSpotId);
  const act = useCasinoStore((s) => s.stageShow);
  const watching = useUiStore((s) => s.watchingShow);
  const hovered = useUiStore((s) => s.hovered);
  const locked = useUiStore((s) => s.pointerLocked);
  const panel = useUiStore((s) => s.panel);
  if (!walking || panel) return null;
  const caption =
    (watching || isShowSeat(spot)) && act
      ? `Now playing: ${actBilling(act, ' — ')}`
      : spot
        ? `${spotLabel(spot)} · stand up below when you are ready`
        : null;
  return (
    <>
      {!spot && <div className={`crosshair${hovered ? ' crosshair--hot' : ''}`} aria-hidden />}
      {hovered && !spot && (
        <p className="prompt" role="status">
          <kbd>E</kbd> {hovered.prompt}
        </p>
      )}
      {caption && (
        <p className="showcaption" role="status">
          {caption}
        </p>
      )}
      {locked && (
        <button
          type="button"
          className="lockhint"
          onClick={() => uiStore.setState({ pointerLocked: false })}
        >
          Esc releases the mouse
        </button>
      )}
    </>
  );
}
