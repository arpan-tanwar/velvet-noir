'use client';

import { noirAudio } from '../audio/noirAudio';
import {
  isQuality,
  QUALITY_PRESETS,
  QualityPreset,
  uiStore,
  useUiStore,
} from '../store/uiStore';
import { SoundIcon } from './icons';

/** Mute button; the volume slider unfolds on hover or keyboard focus. */
export function SoundControl() {
  const muted = useUiStore((s) => s.soundMuted);
  const volume = useUiStore((s) => s.volume);
  return (
    <div className="sound">
      <button
        type="button"
        className="hudbtn"
        aria-pressed={!muted}
        title={muted ? 'Turn music and sound on' : 'Mute music and sound'}
        onClick={() => noirAudio.toggle()}
      >
        <SoundIcon muted={muted} />
        <span className="hudbtn__label">{muted ? 'Sound off' : 'Music on'}</span>
      </button>
      {!muted && (
        <div className="sound__slider">
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            aria-label="Volume"
            onChange={(e) => noirAudio.setVolume(Number(e.target.value))}
          />
        </div>
      )}
    </div>
  );
}

const QUALITY_LABEL: Record<QualityPreset, string> = {
  low: 'Low',
  balanced: 'Balanced',
  ultra: 'Ultra',
};

/** Graphics preset: resolution and the bloom pass. Remembered on this device. */
export function QualityControl() {
  const quality = useUiStore((s) => s.quality);
  return (
    <label className="quality" title="Graphics quality">
      <span className="sr-only">Graphics quality</span>
      <select
        value={quality}
        onChange={(e) => {
          if (isQuality(e.target.value)) uiStore.getState().setQuality(e.target.value);
        }}
      >
        {QUALITY_PRESETS.map((preset) => (
          <option key={preset} value={preset}>
            {QUALITY_LABEL[preset]}
          </option>
        ))}
      </select>
    </label>
  );
}
