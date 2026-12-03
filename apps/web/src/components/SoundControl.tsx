'use client';

import { useEffect, useRef, useState } from 'react';
import { noirAudio } from '../audio/noirAudio';
import {
  isQuality,
  QUALITY_PRESETS,
  QualityPreset,
  uiStore,
  useUiStore,
} from '../store/uiStore';
import { SoundIcon } from './icons';

function Channel({
  name,
  volume,
  muted,
  disabled,
  onVolume,
  onMute,
}: {
  name: string;
  volume: number;
  muted: boolean;
  disabled: boolean;
  onVolume: (value: number) => void;
  onMute: (muted: boolean) => void;
}) {
  return (
    <div className="mixer__row">
      <span>{name}</span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={volume}
        disabled={disabled || muted}
        aria-label={`${name} volume`}
        onChange={(e) => onVolume(Number(e.target.value))}
      />
      <button
        type="button"
        className="toggle"
        role="switch"
        aria-checked={!muted}
        aria-label={name}
        disabled={disabled}
        onClick={() => onMute(!muted)}
      >
        {muted ? 'Off' : 'On'}
      </button>
    </div>
  );
}

/** Opens on tap or click: master, music and effects, each with its own switch. */
export function SoundControl() {
  const muted = useUiStore((s) => s.soundMuted);
  const volume = useUiStore((s) => s.volume);
  const musicVolume = useUiStore((s) => s.musicVolume);
  const sfxVolume = useUiStore((s) => s.sfxVolume);
  const musicMuted = useUiStore((s) => s.musicMuted);
  const sfxMuted = useUiStore((s) => s.sfxMuted);
  const textScale = useUiStore((s) => s.textScale);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
    };
  }, [open]);

  return (
    <div className="sound" ref={root}>
      <button
        type="button"
        className="hudbtn"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Sound settings"
        onClick={() => setOpen((v) => !v)}
      >
        <SoundIcon muted={muted} />
        <span className="hudbtn__label">{muted ? 'Sound off' : 'Sound'}</span>
      </button>
      {open && (
        <div className="popover mixer" role="dialog" aria-label="Sound settings">
          <button
            type="button"
            className={muted ? 'btn btn--small btn--primary' : 'btn btn--small'}
            onClick={() => noirAudio.toggle()}
          >
            {muted ? 'Turn sound on' : 'Mute everything'}
          </button>
          <div className="mixer__row">
            <span>Master</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              disabled={muted}
              aria-label="Master volume"
              onChange={(e) => noirAudio.setVolume(Number(e.target.value))}
            />
            <i />
          </div>
          <Channel
            name="Music"
            volume={musicVolume}
            muted={musicMuted}
            disabled={muted}
            onVolume={(v) => noirAudio.setMusicVolume(v)}
            onMute={(v) => noirAudio.setMusicMuted(v)}
          />
          <Channel
            name="Effects"
            volume={sfxVolume}
            muted={sfxMuted}
            disabled={muted}
            onVolume={(v) => noirAudio.setSfxVolume(v)}
            onMute={(v) => noirAudio.setSfxMuted(v)}
          />
          <div className="mixer__row">
            <span>Large Text</span>
            <span className="fineprint">{textScale === 'large' ? 'On' : 'Standard'}</span>
            <button
              type="button"
              className="toggle"
              role="switch"
              aria-checked={textScale === 'large'}
              aria-label="Large HUD Text"
              onClick={() => uiStore.getState().setTextScale(textScale === 'large' ? 'standard' : 'large')}
            >
              {textScale === 'large' ? 'On' : 'Off'}
            </button>
          </div>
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
