/** View-only state shared by the 3D stage and the HUD. Never sent to the server. */
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

export type PanelId = 'bar' | 'missions' | 'elevator' | 'leaderboard' | 'wardrobe' | 'fair';

export type QualityPreset = 'low' | 'balanced' | 'ultra';
export const QUALITY_PRESETS: readonly QualityPreset[] = ['low', 'balanced', 'ultra'];

const QUALITY_KEY = 'vn.quality';
const HELPER_KEY = 'vn.handHelper';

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
  soundMuted: boolean;
  volume: number;
  quality: QualityPreset;
  handHelper: boolean;
  /** The GPU dropped the WebGL context and has not yet handed it back. */
  contextLost: boolean;
  openPanel: (panel: PanelId) => void;
  closePanel: () => void;
  setHovered: (hovered: HoverTarget | null) => void;
  setQuality: (quality: QualityPreset) => void;
  setHandHelper: (on: boolean) => void;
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
  quality: 'balanced',
  handHelper: false,
  contextLost: false,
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
  restorePreferences: () => {
    const saved = read(QUALITY_KEY);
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
    });
  },
}));

export function useUiStore<T>(selector: (state: UiState) => T): T {
  return useStore(uiStore, selector);
}
