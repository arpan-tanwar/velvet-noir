/**
 * The bridge from the on-screen joystick and look pad to the camera rig. A plain
 * mutable record: it changes every pointer move and nothing renders from it.
 */
export const touchInput = {
  /** -1..1, positive walks forward. */
  forward: 0,
  /** -1..1, positive steps right. */
  strafe: 0,
  /** Look drag in CSS pixels, accumulated until the next frame takes it. */
  lookX: 0,
  lookY: 0,
};

export function resetTouchInput(): void {
  touchInput.forward = 0;
  touchInput.strafe = 0;
  touchInput.lookX = 0;
  touchInput.lookY = 0;
}

export function takeLook(): { x: number; y: number } {
  const look = { x: touchInput.lookX, y: touchInput.lookY };
  touchInput.lookX = 0;
  touchInput.lookY = 0;
  return look;
}

/** Knob offset from the stick's centre, turned into walking input with a dead zone. */
export function joystickVector(
  dx: number,
  dy: number,
  radius: number,
  deadZone = 0.14
): { forward: number; strafe: number; knobX: number; knobY: number } {
  const length = Math.hypot(dx, dy);
  const clamped = length > radius ? radius / length : 1;
  const knobX = dx * clamped;
  const knobY = dy * clamped;
  const reach = Math.min(1, length / radius);
  if (reach < deadZone) return { forward: 0, strafe: 0, knobX, knobY };
  return { forward: -knobY / radius || 0, strafe: knobX / radius || 0, knobX, knobY };
}
