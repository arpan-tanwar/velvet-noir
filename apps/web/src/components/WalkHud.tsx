'use client';

import { uiStore, useUiStore } from '../store/uiStore';
import { useCasinoStore } from '../store/useCasinoStore';

/** Crosshair and interaction prompt while on foot. */
export function WalkHud() {
  const walking = useCasinoStore(
    (s) => s.lobby !== null && !s.table && !s.pendingSit && !s.seatIntent
  );
  const hovered = useUiStore((s) => s.hovered);
  const locked = useUiStore((s) => s.pointerLocked);
  const panel = useUiStore((s) => s.panel);
  if (!walking || panel) return null;
  return (
    <>
      <div className={`crosshair${hovered ? ' crosshair--hot' : ''}`} aria-hidden />
      {hovered && (
        <p className="prompt" role="status">
          <kbd>E</kbd> {hovered.prompt}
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
