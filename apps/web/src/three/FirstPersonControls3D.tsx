'use client';

/**
 * WASD walking, mouse look, picking, and routed walks into the fixed table views.
 * Hover and click resolve their target through one function, so whatever the
 * prompt offers is exactly what a click does.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { noirAudio } from '../audio/noirAudio';
import { pollGamepadButtons, readGamepadSticks } from '../lib/useGamepad';
import { isInspectionPanel, uiStore } from '../store/uiStore';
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
  headBob,
  pathLength,
  planRoute,
  poseSettled,
  ROUTE_SPEED,
  segmentClear,
  shortestAngle,
  STRIDE,
  walkStep,
  wrapYaw,
  seatedFraming,
} from './world/camera';
import {
  EYE_HEIGHT,
  InteractionTarget,
  nearbyTarget,
  Obstacle,
  pickTarget,
  Point2,
  resolveCollision,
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
/** Longer walks than this cut through a quick fade instead of a long stroll. */
const FADE_ROUTE_M = 22;
const FADE_OUT_S = 0.22;
const FADE_IN_S = 0.34;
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

/** Sitting in a lounge chair or watching the band, rather than standing. */
function lounging(): boolean {
  return Boolean(casinoStore.getState().myLoungeSpotId) || uiStore.getState().watchingShow;
}

/** Walking input only applies on the floor with nothing else asking for attention. */
function canRoam(): boolean {
  const s = casinoStore.getState();
  return (
    s.lobby !== null &&
    !s.table &&
    !s.pendingSit &&
    !s.seatIntent &&
    uiStore.getState().panel === null &&
    !lounging()
  );
}

/** Stand up from a bar stool, booth, bistro chair or show seat. */
function standFromLounge() {
  casinoStore.getState().leaveLounge();
  if (uiStore.getState().watchingShow) uiStore.getState().setWatchingShow(false);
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
  /** Height of the top bar, which a seated view must not hide the dealer behind. */
  insetTop?: number;
}

interface Route {
  points: Point2[];
  index: number;
  /** Where the walk ends: a seat, a machine, or a spot facing a HUD target. */
  final: CameraPose;
}

interface Fade {
  phase: 'out' | 'in';
  t: number;
  /** Where the camera lands while the screen is dark. */
  land: CameraPose;
}

const posKey = (pose: CameraPose | undefined) =>
  pose ? `${pose.x.toFixed(2)},${pose.y.toFixed(2)},${pose.z.toFixed(2)}` : 'walk';

export function FirstPersonControls3D(props: ControlsProps) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const world = useRef(props);
  world.current = props;
  const veil = useRef<THREE.Mesh>(null);
  const veilMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#020203',
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );
  useEffect(() => () => veilMaterial.dispose(), [veilMaterial]);

  const rig = useRef({
    pose: { ...PREVIEW_POSE } as CameraPose,
    /** A short damped settle (standing up, arriving): never crosses furniture. */
    glide: null as CameraPose | null,
    route: null as Route | null,
    fade: null as Fade | null,
    fadeAmount: 0,
    goalKey: 'walk',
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
    padButtons: [] as boolean[],
    focusNonce: casinoStore.getState().focus.nonce,
    offset: 0,
    offsetX: 0,
    reducedMotion: false,
    stride: 0,
    bob: 0,
    footfalls: 0,
  });

  /** Plans a walk to `final`, around everything in the way. */
  const startRoute = (final: CameraPose) => {
    const r = rig.current;
    const { obstacles } = world.current;
    const from = { x: r.pose.x, z: r.pose.z };
    r.glide = null;
    // Close enough: just settle in.
    if (Math.hypot(final.x - from.x, final.z - from.z) < 1.4) {
      r.route = null;
      return;
    }
    // Nothing in between: walk straight to the open floor beside it, then settle.
    const entry = resolveCollision(final, obstacles);
    if (segmentClear(from, entry, obstacles)) {
      r.route = { points: [entry], index: 0, final };
      return;
    }
    const points = planRoute(from, final, obstacles);
    if (!points || pathLength(from, points) > FADE_ROUTE_M || r.reducedMotion) {
      r.route = null;
      r.fade = { phase: 'out', t: 0, land: final };
      return;
    }
    r.route = { points, index: 0, final };
  };

  useEffect(() => {
    const element = gl.domElement;
    const r = rig.current;
    r.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const locked = () => document.pointerLockElement === element;
    const look = (dx: number, dy: number) => {
      if (!canRoam()) return;
      r.glide = null;
      r.route = null;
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

    const raycaster = new THREE.Raycaster();
    const raycast = (ndc: THREE.Vector2) => {
      raycaster.setFromCamera(ndc, camera);
      const { origin, direction } = raycaster.ray;
      return pickTarget(origin, direction, world.current.targets);
    };
    const centre = new THREE.Vector2(0, 0);
    /** The single source of truth for "what would a click do right now". */
    resolveTarget.current = () => {
      if (!canRoam()) return null;
      const aimed = locked() ? raycast(centre) : r.pointerInside ? raycast(r.pointer) : null;
      return aimed ?? nearbyTarget(r.pose, r.pose.yaw, world.current.targets);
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
      // Dragging pulls the room, like panning a photograph, unless inverted.
      const sign = uiStore.getState().invertDragLook ? 1 : -1;
      if (r.drag.moved > DRAG_THRESHOLD_PX) look(sign * dx * 1.6, sign * dy * 1.6);
    };
    const onUp = (event: PointerEvent) => {
      const drag = r.drag;
      r.drag = null;
      if (!drag || drag.moved > DRAG_THRESHOLD_PX || event.button !== 0 || !canRoam()) return;
      if (!locked()) trackPointer(event);
      const target = resolveTarget.current();
      r.hover = target;
      if (target) interact(target);
      else if (!locked() && event.pointerType === 'mouse') lockPointer(element);
    };
    const onLeave = () => {
      r.pointerInside = false;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const s = casinoStore.getState();
      // Moving off a stool, booth or show seat stands me up.
      if (
        lounging() &&
        (KEY_AXES[event.code] || event.code === 'Escape') &&
        !s.table &&
        uiStore.getState().panel === null
      ) {
        standFromLounge();
      }
      if (!canRoam()) return;
      if (KEY_AXES[event.code]) {
        event.preventDefault();
        r.glide = null;
        r.route = null;
        r.keys.add(event.code);
      } else if (event.code.startsWith('Shift')) {
        r.keys.add(event.code);
      } else if (event.code === 'KeyE' && !event.repeat) {
        const picked = resolveTarget.current();
        r.hover = picked;
        if (picked) interact(picked);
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

  const resolveTarget = useRef<() => InteractionTarget | null>(() => null);
  const takenSpots = useRef(new Set<string>());

  useFrame((frame, rawDt) => {
    const r = rig.current;
    const dt = Math.min(rawDt, 0.1);
    const state = casinoStore.getState();
    const ui = uiStore.getState();
    const { tables, slots, targets, obstacles, insetBottom } = world.current;
    const lambda = r.reducedMotion ? 60 : 4.5;
    const before = { x: r.pose.x, z: r.pose.z };

    // Entering a lobby or riding the elevator drops the player at the entrance.
    const room = state.lobby ? `${state.lobby.roomCode}:${state.roomTier}` : '';
    if (room !== r.room) {
      r.room = room;
      r.glide = null;
      r.route = null;
      r.fade = null;
      r.mode = 'walk';
      r.goalKey = 'walk';
      r.keys.clear();
      r.pose = room ? { ...SPAWN } : { ...PREVIEW_POSE };
    }

    if (state.focus.nonce !== r.focusNonce) {
      r.focusNonce = state.focus.nonce;
      const id = state.focus.tableId;
      const target = targets.find((t) => t.id === id || t.tableId === id);
      const final = id === null ? { ...SPAWN } : target ? approachPose(target, obstacles) : null;
      if (final && !r.reducedMotion) startRoute(final);
      else if (final) r.pose = final;
    }

    const taken = takenSpots.current;
    taken.clear();
    for (const spot of Object.values(state.loungeOccupancy)) {
      if (spot.playerId && spot.playerId !== state.lobby?.yourPlayerId) taken.add(spot.spotId);
    }
    const goal = cameraGoal(
      {
        table: state.table,
        pendingSit: state.pendingSit,
        myLoungeSpotId: state.myLoungeSpotId,
        watchingShow: ui.watchingShow,
        takenSpots: taken,
        wheelRunning:
          state.roulette.spinning || (state.roulette.result !== null && !state.roulette.revealed),
        panel: ui.panel,
      },
      tables,
      slots,
      ui.slotIndex,
      size.width < size.height
    );

    // A new fixed view: walk there around the furniture (or fade across the hall).
    const key = goal.pose ? posKey(goal.pose) : 'walk';
    if (key !== r.goalKey) {
      const wasFixed = r.goalKey !== 'walk';
      r.goalKey = key;
      if (goal.pose) {
        r.keys.clear();
        releasePointer(gl.domElement);
        const dist = Math.hypot(goal.pose.x - r.pose.x, goal.pose.z - r.pose.z);
        if (isInspectionPanel(ui.panel) && dist > 4 && !r.reducedMotion) {
          r.route = null;
          r.fade = { phase: 'out', t: 0, land: goal.pose };
        } else if (!wasFixed) startRoute(goal.pose);
        else r.route = null;
      } else if (wasFixed && state.lobby) {
        // Standing up: step back out from the chair onto open floor.
        r.route = null;
        const out = resolveCollision(r.pose, obstacles);
        r.glide = { x: out.x, y: EYE_HEIGHT, z: out.z, yaw: r.pose.yaw, pitch: Math.max(-0.2, Math.min(0.05, r.pose.pitch)) };
      }
    }

    // The fade: dark, move, light.
    if (r.fade) {
      const f = r.fade;
      f.t += dt;
      if (f.phase === 'out') {
        r.fadeAmount = Math.min(1, f.t / FADE_OUT_S);
        if (f.t >= FADE_OUT_S) {
          r.pose = { ...f.land };
          r.route = null;
          r.fade = { phase: 'in', t: 0, land: f.land };
        }
      } else {
        r.fadeAmount = Math.max(0, 1 - f.t / FADE_IN_S);
        if (f.t >= FADE_IN_S) r.fade = null;
      }
    } else {
      r.fadeAmount = 0;
    }

    /** One frame of an automatic walk; returns true while still under way. */
    const followRoute = (): boolean => {
      const route = r.route;
      if (!route || r.fade) return Boolean(r.fade);
      let budget = ROUTE_SPEED * dt;
      while (budget > 0 && route.index < route.points.length) {
        const to = route.points[route.index];
        const dx = to.x - r.pose.x;
        const dz = to.z - r.pose.z;
        const d = Math.hypot(dx, dz);
        if (d <= budget) {
          r.pose = { ...r.pose, x: to.x, z: to.z };
          budget -= d;
          route.index++;
        } else {
          r.pose = { ...r.pose, x: r.pose.x + (dx / d) * budget, z: r.pose.z + (dz / d) * budget };
          budget = 0;
        }
      }
      // Look where I am going, then turn to the destination on the last stretch.
      const next = route.points[Math.min(route.index, route.points.length - 1)];
      const heading = Math.atan2(-(next.x - r.pose.x), -(next.z - r.pose.z));
      const k = 1 - Math.exp(-7 * dt);
      const remaining = Math.hypot(route.final.x - r.pose.x, route.final.z - r.pose.z);
      const aim = remaining < 1.2 || route.index >= route.points.length ? route.final.yaw : heading;
      r.pose = {
        ...r.pose,
        yaw: r.pose.yaw + shortestAngle(r.pose.yaw, aim) * k,
        pitch: r.pose.pitch + (-0.06 - r.pose.pitch) * k,
        y: r.pose.y + (EYE_HEIGHT - r.pose.y) * k,
      };
      if (route.index >= route.points.length) {
        r.route = null;
        // On the floor, finish by turning to face what I walked up to.
        r.glide = route.final;
        return false;
      }
      return true;
    };

    let view = r.pose;
    if (goal.pose) {
      r.keys.clear();
      releasePointer(gl.domElement);
      if (!followRoute()) r.pose = dampPose(r.pose, goal.pose, lambda, dt);
      r.glide = null;
      view = r.pose;
      if (goal.mode === 'approach') {
        if (
          state.pendingSit?.stage === 'walking' &&
          !r.route &&
          !r.fade &&
          poseSettled(r.pose, goal.pose, 0.12)
        ) {
          state.arriveAtSeat();
        }
      } else if (r.pointerInside && !r.route) {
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
      const pad = canRoam() ? readGamepadSticks() : { moveX: 0, moveZ: 0, lookX: 0, lookY: 0 };
      const stick = Math.min(1, Math.hypot(touchInput.forward, touchInput.strafe));
      const padStick = Math.min(1, Math.hypot(pad.moveZ, pad.moveX));
      const invert = ui.invertDragLook ? -1 : 1;
      if (canRoam() && (touchLook.x || touchLook.y || stick > 0 || pad.lookX || pad.lookY || padStick > 0)) {
        r.glide = null;
        r.route = null;
        const padLookSpeed = 2.1 * dt;
        r.pose = {
          ...r.pose,
          yaw: r.pose.yaw - invert * (touchLook.x * LOOK_SPEED * TOUCH_LOOK_GAIN + pad.lookX * padLookSpeed),
          pitch: clampPitch(
            r.pose.pitch - invert * (touchLook.y * LOOK_SPEED * TOUCH_LOOK_GAIN + pad.lookY * padLookSpeed)
          ),
        };
      }
      if (r.route || r.fade) {
        // A HUD shortcut walking me to a destination; keys or a drag cancel it.
        followRoute();
      } else if (r.glide) {
        r.pose = dampPose(r.pose, r.glide, lambda * 1.4, dt);
        if (poseSettled(r.pose, r.glide, 0.04)) r.glide = null;
      } else {
        if (stick > 0 && canRoam()) {
          // walkStep normalises direction, so a gentle push walks by shortening the step.
          r.pose = walkStep(r.pose, touchInput, dt * stick, obstacles);
        } else if (padStick > 0 && canRoam()) {
          r.pose = walkStep(
            r.pose,
            { forward: -pad.moveZ, strafe: pad.moveX, run: padStick > 0.85 },
            dt * padStick,
            obstacles
          );
        } else {
          r.pose = walkStep(r.pose, keysToInput(r.keys), dt, obstacles);
        }
        r.pose.y += (SPAWN.y - r.pose.y) * (1 - Math.exp(-8 * dt));
      }
      if (canRoam()) {
        pollGamepadButtons(r.padButtons, (btn) => {
          if (btn === 0 && r.hover) {
            interact(r.hover);
          } else if (btn === 1 && lounging()) {
            standFromLounge();
          }
        });
      }
      view = r.pose;
    }
    r.mode = goal.mode;

    // Footfalls: a soft head bob and a step sound on each stride.
    const moved = Math.hypot(r.pose.x - before.x, r.pose.z - before.z);
    const walking = moved > 1e-4 && !r.fade && state.lobby !== null && (goal.mode === 'walk' || r.route !== null);
    r.bob += ((walking ? 1 : 0) - r.bob) * (1 - Math.exp(-8 * dt));
    if (walking) {
      r.stride += moved;
      const footfalls = Math.floor(r.stride / STRIDE);
      if (footfalls !== r.footfalls) {
        r.footfalls = footfalls;
        noirAudio.play('step');
      }
    }
    if (!r.reducedMotion && r.bob > 0.01) {
      const bob = headBob(r.stride, r.bob);
      view = {
        ...view,
        y: view.y + bob.y,
        x: view.x + Math.cos(view.yaw) * bob.x,
        z: view.z - Math.sin(view.yaw) * bob.x,
      };
    }

    camera.position.set(view.x, view.y, view.z);
    camera.rotation.set(view.pitch, view.yaw, 0, 'YXZ');

    // Lift the seated view clear of the HUD, and widen it on tall screens.
    const seatedAt =
      goal.mode === 'seated' && state.table
        ? tables.find((t) => t.tableId === state.table!.tableId)
        : undefined;
    const framing = seatedAt
      ? seatedFraming(seatedAt, state.table!.seatIndex ?? 0, {
          width: size.width,
          height: size.height,
          insetTop: world.current.insetTop ?? 0,
          insetBottom,
        })
      : null;
    const tray =
      goal.mode === 'baccarat' || goal.mode === 'dice' || goal.mode === 'hilo' ? ui.trayInset : null;
    // Slide the picture clear of a tray standing beside or below the table.
    r.offsetX += ((tray?.right ?? 0) * 0.5 - r.offsetX) * (1 - Math.exp(-6 * dt));
    const lift = framing
      ? framing.offsetY
      : tray
        ? (tray.bottom - (world.current.insetTop ?? 0)) * 0.5
      : goal.mode === 'roulette'
        ? (insetBottom - (world.current.insetTop ?? 0)) * 0.5
        : goal.pose && goal.mode !== 'approach'
        ? insetBottom * 0.5
        : 0;
    const ease = 1 - Math.exp(-6 * dt);
    r.offset += (lift - r.offset) * ease;
    const lens = framing?.fov ?? (size.width < size.height ? 82 : 62);
    const fov = Math.abs(lens - camera.fov) < 0.05 ? lens : camera.fov + (lens - camera.fov) * ease;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const shift = Math.round(r.offset * 2) / 2;
    const slide = Math.round(r.offsetX * 2) / 2;
    const applied = camera.view;
    if (
      !applied ||
      applied.offsetX !== slide ||
      applied.offsetY !== shift ||
      applied.fullWidth !== size.width ||
      applied.fullHeight !== size.height
    ) {
      camera.setViewOffset(size.width, size.height, slide, shift, size.width, size.height);
    }

    // The fade veil hangs just in front of the lens.
    const v = veil.current;
    if (v) {
      v.visible = r.fadeAmount > 0.001;
      if (v.visible) {
        veilMaterial.opacity = r.fadeAmount;
        v.position.copy(camera.position);
        v.quaternion.copy(camera.quaternion);
        v.translateZ(-0.2);
      }
    }

    const hover = resolveTarget.current();
    r.hover = hover;
    if (hover?.id !== ui.hovered?.id) {
      ui.setHovered(hover ? { id: hover.id, prompt: targetPrompt(hover) } : null);
    }

    const now = performance.now();
    if (state.lobby && now - r.heardAt >= AUDIO_POSE_MS) {
      r.heardAt = now;
      noirAudio.setListenerPose(r.pose.x, r.pose.z, goal.mode === 'seated', r.pose.yaw);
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
      const sendKey = `${pos3d.x},${pos3d.z},${pos3d.yaw}`;
      if (sendKey !== r.sent && state.connection === 'online') {
        r.sentAt = now;
        r.sent = sendKey;
        const { gridX, gridY } = worldToGrid(pos3d.x, pos3d.z);
        state.walkStep(gridX, gridY, yawToFacing(pos3d.yaw), pos3d);
      }
    }
  });

  return (
    <mesh ref={veil} material={veilMaterial} renderOrder={9999} frustumCulled={false} visible={false}>
      <planeGeometry args={[4, 4]} />
    </mesh>
  );
}
