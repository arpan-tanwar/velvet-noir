'use client';

/** Thumb controls for phones and tablets: walk with the left pad, look with the right. */
import { PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react';
import { uiStore, useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { interact } from '../three/interactions';
import { joystickVector, resetTouchInput, touchInput } from '../three/touchInput';
import { buildTargets, layoutSlots, layoutTables } from '../three/world/layout';

const COARSE = '(pointer: coarse)';
const STICK_RADIUS = 46;

export function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.(COARSE);
    if (!query) return;
    const update = () => setCoarse(query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);
  return coarse;
}

function Joystick() {
  const origin = useRef<{ id: number; x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const release = () => {
    origin.current = null;
    touchInput.forward = 0;
    touchInput.strafe = 0;
    setKnob({ x: 0, y: 0 });
  };
  const move = (event: ReactPointerEvent) => {
    const start = origin.current;
    if (!start || start.id !== event.pointerId) return;
    const v = joystickVector(event.clientX - start.x, event.clientY - start.y, STICK_RADIUS);
    touchInput.forward = v.forward;
    touchInput.strafe = v.strafe;
    setKnob({ x: v.knobX, y: v.knobY });
  };

  return (
    <div
      className="touch__stick"
      role="application"
      aria-label="Walk joystick"
      onPointerDown={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        origin.current = {
          id: event.pointerId,
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        move(event);
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <i style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

function LookPad() {
  const last = useRef<{ id: number; x: number; y: number } | null>(null);
  const end = () => {
    last.current = null;
  };
  return (
    <div
      className="touch__look"
      role="application"
      aria-label="Look pad"
      onPointerDown={(event) => {
        last.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={(event) => {
        const from = last.current;
        if (!from || from.id !== event.pointerId) return;
        touchInput.lookX += event.clientX - from.x;
        touchInput.lookY += event.clientY - from.y;
        last.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span>Look</span>
    </div>
  );
}

/** The touch stand-in for the E key. */
function UseButton() {
  const hovered = useUiStore((s) => s.hovered);
  if (!hovered) return null;
  return (
    <button
      type="button"
      className="btn btn--primary touch__use"
      onClick={() => {
        const lobby = casinoStore.getState().lobby;
        if (!lobby) return;
        const targets = buildTargets(layoutTables(lobby.tables), layoutSlots(lobby.tables));
        const target = targets.find((t) => t.id === uiStore.getState().hovered?.id);
        if (target) interact(target);
      }}
    >
      Use
    </button>
  );
}

export function TouchControls() {
  const coarse = useCoarsePointer();
  const walking = useCasinoStore(
    (s) => s.lobby !== null && !s.table && !s.pendingSit && !s.seatIntent
  );
  const panel = useUiStore((s) => s.panel);
  const shown = coarse && walking && panel === null;
  useEffect(() => {
    if (!shown) resetTouchInput();
    return resetTouchInput;
  }, [shown]);
  if (!shown) return null;
  return (
    <div className="touch">
      <Joystick />
      <UseButton />
      <LookPad />
    </div>
  );
}
