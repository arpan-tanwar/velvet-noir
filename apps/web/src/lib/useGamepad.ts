/** Lightweight standard-mapping Gamepad polling helpers (analog walk/look + table buttons). */

export interface GamepadLookMove {
  moveX: number;
  moveZ: number;
  lookX: number;
  lookY: number;
}

const DEADZONE = 0.16;

function axis(v: number | undefined): number {
  if (v === undefined || !Number.isFinite(v)) return 0;
  const abs = Math.abs(v);
  if (abs < DEADZONE) return 0;
  return ((abs - DEADZONE) / (1 - DEADZONE)) * Math.sign(v);
}

/** Reads primary connected gamepad analog sticks without allocating. */
export function readGamepadSticks(): GamepadLookMove {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return { moveX: 0, moveZ: 0, lookX: 0, lookY: 0 };
  }
  const pads = navigator.getGamepads();
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    if (!pad || !pad.connected) continue;
    return {
      moveX: axis(pad.axes[0]),
      moveZ: axis(pad.axes[1]),
      lookX: axis(pad.axes[2]),
      lookY: axis(pad.axes[3]),
    };
  }
  return { moveX: 0, moveZ: 0, lookX: 0, lookY: 0 };
}

/** Standard gamepad button indices: 0=A, 1=B, 2=X, 3=Y, 4=LB, 5=RB. */
export function pollGamepadButtons(
  prevPressed: boolean[],
  onPress: (buttonIndex: number) => void
): void {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
  const pads = navigator.getGamepads();
  const pad = Array.from(pads).find((p) => p?.connected);
  if (!pad) return;
  const count = Math.min(8, pad.buttons.length);
  for (let b = 0; b < count; b++) {
    const down = Boolean(pad.buttons[b]?.pressed);
    if (down && !prevPressed[b]) onPress(b);
    prevPressed[b] = down;
  }
}
