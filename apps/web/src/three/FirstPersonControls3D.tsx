'use client';

/** WASD walking, mouse look, picking, and damped glides into the fixed table views. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { noirAudio } from '../audio/noirAudio';
import { uiStore } from '../store/uiStore';
import { casinoStore } from '../store/useCasinoStore';
import { interact } from './interactions';
import { resetTouchInput, takeLook, touchInput } from './touchInput';
import {
  approachPose,
  cameraGoal,
  CameraMode,
  CameraPose,
  clampPitch,
  dampPose,
  poseSettled,
  walkStep,
  wrapYaw,
} from './world/camera';
import {
  InteractionTarget,
  nearbyTarget,
  Obstacle,
  pickTarget,
  SlotPlacement,
  SPAWN,
  TablePlacement,
  targetPrompt,
  worldToGrid,
  yawToFacing,
} from './world/layout';

const MOVE_SEND_MS = 100;
const LOOK_SPEED = 0.0024;
const DRAG_THRESHOLD_PX = 5;
const AUDIO_POSE_MS = 150;
/** A thumb covers less ground than a mouse, so the pad turns faster. */
const TOUCH_LOOK_GAIN = 1.8;
const PREVIEW_POSE: CameraPose = { x: 0, y: 2.7, z: 12.5, yaw: 0, pitch: -0.14 };

const KEY_AXES: Record<string, [forward: number, strafe: number]> = {
  KeyW: [1, 0],
  ArrowUp: [1, 0],
  KeyS: [-1, 0],
  ArrowDown: [-1, 0],
  KeyA: [0, -1],
  ArrowLeft: [0, -1],
  KeyD: [0, 1],
  ArrowRight: [0, 1],
};

export function keysToInput(keys: ReadonlySet<string>) {
  let forward = 0;
  let strafe = 0;
  for (const code of keys) {
    const axis = KEY_AXES[code];
    if (!axis) continue;
    forward += axis[0];
    strafe += axis[1];
  }
  return {
    forward: Math.sign(forward),
    strafe: Math.sign(strafe),
    run: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

/** Walking input only applies on the floor with nothing else asking for attention. */
function canRoam(): boolean {
  const s = casinoStore.getState();
  return (
    s.lobby !== null && !s.table && !s.pendingSit && !s.seatIntent && uiStore.getState().panel === null
  );
}

function releasePointer(element: HTMLElement) {
  if (document.pointerLockElement === element) document.exitPointerLock();
}

function lockPointer(element: HTMLElement) {
  try {
    // Sandboxed iframes may refuse; drag-to-look still works there.
    const result = element.requestPointerLock?.() as unknown as Promise<void> | undefined;
    result?.catch?.(() => undefined);
  } catch {
    // Same fallback as above.
  }
}

export interface ControlsProps {
  tables: readonly TablePlacement[];
  slots: readonly SlotPlacement[];
  targets: readonly InteractionTarget[];
  obstacles: readonly Obstacle[];
  /** Height of the table HUD covering the bottom of the canvas. */
  insetBottom: number;
}

export function FirstPersonControls3D(props: ControlsProps) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const world = useRef(props);
  world.current = props;

  const rig = useRef({
    pose: { ...PREVIEW_POSE } as CameraPose,
    /** Where to come back to after standing up. */
    saved: null as CameraPose | null,
    glide: null as CameraPose | null,
    mode: 'walk' as CameraMode,
    keys: new Set<string>(),
    pointer: new THREE.Vector2(0, 0),
    pointerInside: false,
    drag: null as { x: number; y: number; moved: number } | null,
    hover: null as InteractionTarget | null,
    sentAt: 0,
    sent: '',
    heardAt: 0,
    room: '',
    focusNonce: casinoStore.getState().focus.nonce,
    offset: 0,
    reducedMotion: false,
  });

  useEffect(() => {
    const element = gl.domElement;
    const r = rig.current;
    r.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const locked = () => document.pointerLockElement === element;
    const look = (dx: number, dy: number) => {
      if (!canRoam()) return;
      r.glide = null;
      r.saved = null;
      r.pose = {
        ...r.pose,
        yaw: r.pose.yaw - dx * LOOK_SPEED,
        pitch: clampPitch(r.pose.pitch - dy * LOOK_SPEED),
      };
    };
    const trackPointer = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      r.pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      );
      r.pointerInside = true;
    };

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      trackPointer(event);
      // Take keyboard focus back from any HUD button.
      (document.activeElement as HTMLElement | null)?.blur?.();
      r.drag = { x: event.clientX, y: event.clientY, moved: 0 };
      if (!locked()) element.setPointerCapture?.(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (locked()) {
        look(event.movementX, event.movementY);
        return;
      }
      trackPointer(event);
      if (!r.drag) return;
      const dx = event.clientX - r.drag.x;
      const dy = event.clientY - r.drag.y;
      r.drag = { x: event.clientX, y: event.clientY, moved: r.drag.moved + Math.hypot(dx, dy) };
      // Dragging pulls the room, like panning a photograph.
      if (r.drag.moved > DRAG_THRESHOLD_PX) look(-dx * 1.6, -dy * 1.6);
    };
    const onUp = (event: PointerEvent) => {
      const drag = r.drag;
      r.drag = null;
      if (!drag || drag.moved > DRAG_THRESHOLD_PX || event.button !== 0 || !canRoam()) return;
      if (locked()) {
        if (r.hover) interact(r.hover);
        return;
      }
      trackPointer(event);
      const hit = raycast(r.pointer);
      if (hit) interact(hit);
      else if (event.pointerType === 'mouse') lockPointer(element);
    };
    const onLeave = () => {
      r.pointerInside = false;
    };

    const raycaster = new THREE.Raycaster();
    const raycast = (ndc: THREE.Vector2) => {
      raycaster.setFromCamera(ndc, camera);
      const { origin, direction } = raycaster.ray;
      return pickTarget(origin, direction, world.current.targets);
    };
    const centre = new THREE.Vector2(0, 0);
    hoverProbe.current = () => {
      if (!canRoam()) return null;
      const aimed = locked() ? raycast(centre) : r.pointerInside ? raycast(r.pointer) : null;
      return aimed ?? nearbyTarget(r.pose, r.pose.yaw, world.current.targets);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey || !canRoam()) return;
      if (KEY_AXES[event.code]) {
        event.preventDefault();
        r.glide = null;
        r.saved = null;
        r.keys.add(event.code);
      } else if (event.code.startsWith('Shift')) {
        r.keys.add(event.code);
      } else if (event.code === 'KeyE' && !event.repeat && r.hover) {
        interact(r.hover);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => r.keys.delete(event.code);
    const onBlur = () => r.keys.clear();
    const onLockChange = () => uiStore.setState({ pointerLocked: locked() });

    element.addEventListener('pointerdown', onDown);
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerup', onUp);
    element.addEventListener('pointercancel', onBlur);
    element.addEventListener('pointerleave', onLeave);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('pointerlockchange', onLockChange);
    return () => {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onBlur);
      element.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerlockchange', onLockChange);
      releasePointer(element);
      resetTouchInput();
      uiStore.setState({ pointerLocked: false, hovered: null });
    };
  }, [camera, gl]);

  const hoverProbe = useRef<() => InteractionTarget | null>(() => null);

  useFrame((frame, rawDt) => {
    const r = rig.current;
    const dt = Math.min(rawDt, 0.1);
    const state = casinoStore.getState();
    const ui = uiStore.getState();
    const { tables, slots, targets, obstacles, insetBottom } = world.current;
    const lambda = r.reducedMotion ? 60 : 4.5;

    // Entering a lobby or riding the elevator drops the player at the entrance.
    const room = state.lobby ? `${state.lobby.roomCode}:${state.roomTier}` : '';
    if (room !== r.room) {
      r.room = room;
      r.saved = null;
      r.glide = null;
      r.mode = 'walk';
      r.keys.clear();
      r.pose = room ? { ...SPAWN } : { ...PREVIEW_POSE };
    }

    if (state.focus.nonce !== r.focusNonce) {
      r.focusNonce = state.focus.nonce;
      const id = state.focus.tableId;
      const target = targets.find((t) => t.id === id || t.tableId === id);
      r.saved = null;
      r.glide = id === null ? { ...SPAWN } : target ? approachPose(target, obstacles) : null;
    }

    const goal = cameraGoal(state, tables, slots, ui.slotIndex, size.width < size.height);
    let view = r.pose;
    if (goal.pose) {
      if (r.mode === 'walk') r.saved = { ...r.pose };
      r.glide = null;
      r.keys.clear();
      releasePointer(gl.domElement);
      r.pose = dampPose(r.pose, goal.pose, lambda, dt);
      view = r.pose;
      if (goal.mode === 'approach') {
        if (state.pendingSit?.stage === 'walking' && poseSettled(r.pose, goal.pose, 0.12)) {
          state.arriveAtSeat();
        }
      } else if (r.pointerInside) {
        // A little head movement keeps the fixed view alive.
        view = {
          ...r.pose,
          yaw: r.pose.yaw - r.pointer.x * 0.16,
          pitch: r.pose.pitch + r.pointer.y * 0.09,
        };
      }
    } else if (!state.lobby) {
      const sway = r.reducedMotion ? 0 : Math.sin(frame.clock.elapsedTime * 0.12) * 0.22;
      view = { ...r.pose, yaw: sway };
    } else {
      if (ui.panel !== null || state.seatIntent) {
        r.keys.clear();
        releasePointer(gl.domElement);
      }
      const touchLook = takeLook();
      const stick = Math.min(1, Math.hypot(touchInput.forward, touchInput.strafe));
      if (canRoam() && (touchLook.x || touchLook.y || stick > 0)) {
        r.glide = null;
        r.saved = null;
        r.pose = {
          ...r.pose,
          yaw: r.pose.yaw - touchLook.x * LOOK_SPEED * TOUCH_LOOK_GAIN,
          pitch: clampPitch(r.pose.pitch - touchLook.y * LOOK_SPEED * TOUCH_LOOK_GAIN),
        };
      }
      // Standing up glides back to where the player left the floor.
      const destination = r.glide ?? r.saved;
      if (destination) {
        r.pose = dampPose(r.pose, destination, lambda, dt);
        if (poseSettled(r.pose, destination, 0.04)) {
          r.glide = null;
          r.saved = null;
        }
      } else {
        if (stick > 0 && canRoam()) {
          // walkStep normalises direction, so a gentle push walks by shortening the step.
          r.pose = walkStep(r.pose, touchInput, dt * stick, obstacles);
        } else {
          r.pose = walkStep(r.pose, keysToInput(r.keys), dt, obstacles);
        }
        r.pose.y += (SPAWN.y - r.pose.y) * (1 - Math.exp(-8 * dt));
      }
      view = r.pose;
    }
    r.mode = goal.mode;

    camera.position.set(view.x, view.y, view.z);
    camera.rotation.set(view.pitch, view.yaw, 0, 'YXZ');

    // Lift the seated view clear of the HUD, and widen it on tall screens.
    const lift = goal.pose && goal.mode !== 'approach' ? insetBottom * 0.5 : 0;
    r.offset += (lift - r.offset) * (1 - Math.exp(-6 * dt));
    const fov = size.width < size.height ? 82 : 62;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const shift = Math.round(r.offset * 2) / 2;
    const applied = camera.view;
    if (
      !applied ||
      applied.offsetY !== shift ||
      applied.fullWidth !== size.width ||
      applied.fullHeight !== size.height
    ) {
      camera.setViewOffset(size.width, size.height, 0, shift, size.width, size.height);
    }

    const hover = hoverProbe.current();
    r.hover = hover;
    if (hover?.id !== ui.hovered?.id) {
      ui.setHovered(hover ? { id: hover.id, prompt: targetPrompt(hover) } : null);
    }

    const now = performance.now();
    if (state.lobby && now - r.heardAt >= AUDIO_POSE_MS) {
      r.heardAt = now;
      noirAudio.setListenerPose(r.pose.x, r.pose.z, goal.mode === 'seated');
    }
    // Anything still on the pad belongs to the floor, not to the next time I stand.
    if (goal.pose) takeLook();
    if (state.lobby && goal.mode === 'walk' && now - r.sentAt >= MOVE_SEND_MS) {
      const pos3d = {
        x: Math.round(r.pose.x * 100) / 100,
        y: Math.round(r.pose.y * 100) / 100,
        z: Math.round(r.pose.z * 100) / 100,
        yaw: Math.round(wrapYaw(r.pose.yaw) * 100) / 100,
      };
      const key = `${pos3d.x},${pos3d.z},${pos3d.yaw}`;
      if (key !== r.sent && state.connection === 'online') {
        r.sentAt = now;
        r.sent = key;
        const { gridX, gridY } = worldToGrid(pos3d.x, pos3d.z);
        state.walkStep(gridX, gridY, yawToFacing(pos3d.yaw), pos3d);
      }
    }
  });

  return null;
}
