/** View-only state shared by the 3D stage and the HUD. Never sent to the server. */
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

/** Every modal and drawer; only one is open at a time. */
export type PanelId =
  | 'bar'
  | 'wardrobe'
  | 'missions'
  | 'leaderboard'
  | 'elevator'
  | 'fair'
  | 'cashier'
  | 'show'
  | 'rules'
  | 'baccarat'
  | 'dice'
  | 'hilo'
  | 'wheel';

/** Panels that sit beside their table, leaving the 3D camera free to look at it. */
export const INSPECTION_PANELS: readonly PanelId[] = ['baccarat', 'dice', 'hilo', 'wheel'];

export const isInspectionPanel = (panel: PanelId | null): boolean =>
  panel !== null && INSPECTION_PANELS.includes(panel);

/** True for a modal or drawer that should hold the camera still. */
export const panelBlocksCamera = (panel: PanelId | null): boolean =>
  panel !== null && !isInspectionPanel(panel);

export type QualityPreset = 'low' | 'balanced' | 'ultra';
export const QUALITY_PRESETS: readonly QualityPreset[] = ['low', 'balanced', 'ultra'];
export type TextScale = 'standard' | 'large';

const QUALITY_KEY = 'vn.quality';
const HELPER_KEY = 'vn.handHelper';
const INVERT_KEY = 'vn.invertDragLook';
const TUTORIAL_KEY = 'vn.tutorialSeen';
const TEXT_SCALE_KEY = 'vn.textScale';
/** Shared with the audio engine, which writes them. */
export const AUDIO_KEYS = {
  musicVolume: 'vn.musicVolume',
  sfxVolume: 'vn.sfxVolume',
  musicMuted: 'vn.musicMuted',
  sfxMuted: 'vn.sfxMuted',
} as const;

const level = (value: string | null, fallback: number): number => {
  const parsed = value === null || value === '' ? Number.NaN : Number(value);
  return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : fallback;
};

export interface HoverTarget {
  id: string;
  prompt: string;
}

export interface UiState {
  panel: PanelId | null;
  hovered: HoverTarget | null;
  pointerLocked: boolean;
  /** Which cabinet in the slot row the player is using. */
  slotIndex: number;
  /** Master mute and level. */
  soundMuted: boolean;
  volume: number;
  /** Set through `noirAudio`, which persists them. */
  musicVolume: number;
  sfxVolume: number;
  musicMuted: boolean;
  sfxMuted: boolean;
  invertDragLook: boolean;
  tutorialSeen: boolean;
  textScale: TextScale;
  /** The "really leave the casino?" prompt. */
  confirmLeaveOpen: boolean;
  /** Settled in to watch the jazz show. */
  watchingShow: boolean;
  quality: QualityPreset;
  handHelper: boolean;
  /** The GPU dropped the WebGL context and has not yet handed it back. */
  contextLost: boolean;
  /** Pixels of the stage a scene-side tray covers; null when none is open. */
  trayInset: { right: number; bottom: number } | null;
  openPanel: (panel: PanelId) => void;
  closePanel: () => void;
  setHovered: (hovered: HoverTarget | null) => void;
  setQuality: (quality: QualityPreset) => void;
  setHandHelper: (on: boolean) => void;
  setInvertDragLook: (on: boolean) => void;
  setTutorialSeen: (seen: boolean) => void;
  setTextScale: (scale: TextScale) => void;
  setConfirmLeaveOpen: (open: boolean) => void;
  setWatchingShow: (watching: boolean) => void;
  /** Reads saved choices; called after mount so server and client markup agree. */
  restorePreferences: () => void;
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // No storage here: the choice lasts for this visit only.
  }
}

export const isQuality = (value: unknown): value is QualityPreset =>
  QUALITY_PRESETS.includes(value as QualityPreset);

export const uiStore = createStore<UiState>()((set, get) => ({
  panel: null,
  hovered: null,
  pointerLocked: false,
  slotIndex: 0,
  soundMuted: false,
  volume: 0.5,
  musicVolume: 1,
  sfxVolume: 1,
  musicMuted: false,
  sfxMuted: false,
  invertDragLook: false,
  tutorialSeen: false,
  textScale: 'standard',
  confirmLeaveOpen: false,
  watchingShow: false,
  quality: 'balanced',
  handHelper: false,
  contextLost: false,
  trayInset: null,
  openPanel: (panel) => set({ panel, hovered: null }),
  closePanel: () => set({ panel: null }),
  setHovered: (hovered) => {
    const current = get().hovered;
    if (current?.id !== hovered?.id) set({ hovered });
  },
  setQuality: (quality) => {
    write(QUALITY_KEY, quality);
    set({ quality });
  },
  setHandHelper: (handHelper) => {
    write(HELPER_KEY, handHelper ? '1' : '0');
    set({ handHelper });
  },
  setInvertDragLook: (invertDragLook) => {
    write(INVERT_KEY, invertDragLook ? '1' : '0');
    set({ invertDragLook });
  },
  setTutorialSeen: (tutorialSeen) => {
    write(TUTORIAL_KEY, tutorialSeen ? '1' : '0');
    set({ tutorialSeen });
  },
  setTextScale: (textScale) => {
    write(TEXT_SCALE_KEY, textScale);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('vn-large-text', textScale === 'large');
    }
    set({ textScale });
  },
  setConfirmLeaveOpen: (confirmLeaveOpen) => set({ confirmLeaveOpen }),
  setWatchingShow: (watchingShow) => set({ watchingShow }),
  restorePreferences: () => {
    const saved = read(QUALITY_KEY);
    const savedScale: TextScale = read(TEXT_SCALE_KEY) === 'large' ? 'large' : 'standard';
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('vn-large-text', savedScale === 'large');
    }
    let coarse = false;
    try {
      coarse = window.matchMedia('(pointer: coarse)').matches;
    } catch {
      coarse = false;
    }
    set({
      // Phones start without the post-processing pass.
      quality: isQuality(saved) ? saved : coarse ? 'low' : get().quality,
      handHelper: read(HELPER_KEY) === '1',
      invertDragLook: read(INVERT_KEY) === '1',
      tutorialSeen: read(TUTORIAL_KEY) === '1',
      textScale: savedScale,
      musicVolume: level(read(AUDIO_KEYS.musicVolume), get().musicVolume),
      sfxVolume: level(read(AUDIO_KEYS.sfxVolume), get().sfxVolume),
      musicMuted: read(AUDIO_KEYS.musicMuted) === '1',
      sfxMuted: read(AUDIO_KEYS.sfxMuted) === '1',
    });
  },
}));

export function useUiStore<T>(selector: (state: UiState) => T): T {
  return useStore(uiStore, selector);
}
