'use client';

/**
 * The opening story, shown the first time a guest walks in (and on demand from
 * the main menu): a letterboxed 3D alley shot like a film (cuts, push-ins, a
 * chapter card per beat), a typewriter subtitle strip voiced by synthesised
 * speech blips over a soft rain bed, a five-chapter progress bar, Skip and Sound.
 * Where WebGL is missing (or the scene fails) a 2D storyboard of the same beats
 * stands in.
 */
import { Component, lazy, ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { noirAudio } from '../audio/noirAudio';
import { useUiStore } from '../store/uiStore';
import {
  beatIndexAt,
  beatProgress,
  blipsBetween,
  CHAPTER_NUMERALS,
  cuesBetween,
  INTRO_BEATS,
  INTRO_SECONDS,
  markIntroSeen,
  revealedChars,
  speakerName,
  stageAt,
} from './introScript';

const IntroScene3D = lazy(() => import('../three/IntroScene3D'));

/**
 * Test seam for the screenshot harness: when a page sets `window.__vnIntroClock`
 * to a function returning story seconds, the story follows it instead of the wall
 * clock (slow software-WebGL renders still land on exact frames). Guests never set it.
 */
declare global {
  interface Window {
    __vnIntroClock?: () => number;
  }
}

const externalClock = (): (() => number) | null => {
  try {
    return typeof window !== 'undefined' && typeof window.__vnIntroClock === 'function' ? window.__vnIntroClock : null;
  } catch {
    return null;
  }
};

/** True only in a browser that can actually open a WebGL context. */
export function canRenderWebGL(): boolean {
  try {
    if (typeof document === 'undefined' || typeof window === 'undefined') return false;
    if (!('WebGLRenderingContext' in window)) return false;
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** A failed 3D scene falls back to the storyboard rather than taking the page down. */
class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('[velvet-noir] opening story 3D scene failed, showing the storyboard', error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** A noir silhouette: hat, shoulders, coat, legs. */
function Figure({ hat, className }: { hat: 'fedora' | 'none'; className: string }) {
  return (
    <svg className={`introboard__figure ${className}`} viewBox="0 0 60 180" aria-hidden>
      {hat === 'fedora' && <path d="M14 26 h32 l-4 -12 h-24 z M8 27 h44 v4 h-44 z" />}
      <circle cx="30" cy="38" r="11" />
      <path d="M12 56 q18 -10 36 0 l6 66 h-48 z" />
      <path d="M18 120 h10 l-1 58 h-9 z M32 120 h10 l0 58 h-9 z" />
    </svg>
  );
}

/** The storyboard: the same five beats in flat silhouette, for browsers without WebGL. */
export function IntroStoryboard({ beat }: { beat: number }) {
  return (
    <div className={`introboard introboard--beat-${beat}`} data-testid="intro-storyboard">
      <div className="introboard__rain" aria-hidden />
      <div className="introboard__facade" aria-hidden>
        <span className="introboard__sign">Velvet Noir</span>
        <span className="introboard__door" />
      </div>
      <div className="introboard__lamp" aria-hidden />
      <div className="introboard__street" aria-hidden />
      <span className="introboard__crate" aria-hidden>
        <span className="introboard__case" />
      </span>
      <Figure hat="fedora" className="introboard__collector" />
      <Figure hat="fedora" className="introboard__enforcer" />
      <Figure hat="none" className="introboard__player" />
      <span className="introboard__cash" aria-hidden />
      <span className="introboard__chip" aria-hidden />
    </div>
  );
}

export interface IntroCutsceneProps {
  displayName: string;
  avatarPreset: string;
  seed: string;
  /** Called once, when the story ends or is skipped. */
  onDone: () => void;
}

export function IntroCutscene({ displayName, avatarPreset, seed, onDone }: IntroCutsceneProps) {
  const muted = useUiStore((s) => s.soundMuted);
  const time = useRef(0);
  const [beat, setBeat] = useState(0);
  const [chars, setChars] = useState(0);
  const [webgl, setWebgl] = useState(false);
  const done = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const bars = useRef<Array<HTMLSpanElement | null>>([]);
  const fade = useRef<HTMLDivElement>(null);
  const cut = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);

  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    noirAudio.stopIntroAmbience();
    markIntroSeen();
    doneRef.current();
  }, []);

  useEffect(() => {
    setWebgl(canRenderWebGL());
    skip.current?.focus({ preventScroll: true });
  }, []);

  // A soft rain bed under the whole story; it waits out a mute and stops on exit or skip.
  useEffect(() => {
    noirAudio.startIntroAmbience();
    return () => noirAudio.stopIntroAmbience();
  }, []);

  // The story clock: subtitles, blips, cues, progress and the closing fade.
  useEffect(() => {
    let frame = 0;
    let start = -1;
    let last = 0;
    let lastBeat = 0;
    let lastChars = 0;
    const tick = (now: number) => {
      if (start < 0) start = now;
      const external = externalClock();
      const t = Math.min(INTRO_SECONDS, external ? external() : (now - start) / 1000);
      time.current = t;
      const index = beatIndexAt(t);
      const current = INTRO_BEATS[index]!;
      const shown = revealedChars(current, t);
      if (index !== lastBeat) {
        lastBeat = index;
        lastChars = 0;
        setBeat(index);
      }
      if (shown !== lastChars) {
        // One murmured syllable for every second letter that appears.
        if (blipsBetween(current.line, lastChars, shown) > 0) noirAudio.playTalkBlip(current.speaker);
        lastChars = shown;
        setChars(shown);
      }
      for (const cue of cuesBetween(last, t)) noirAudio.playIntroCue(cue);
      last = t;
      bars.current.forEach((bar, i) => {
        if (bar) bar.style.transform = `scaleX(${beatProgress(i, t)})`;
      });
      const stage = stageAt(t);
      if (fade.current) fade.current.style.opacity = String(stage.fade);
      if (cut.current) cut.current.style.opacity = String(stage.cut);
      if (t >= INTRO_SECONDS) {
        finish();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [finish]);

  // Escape or Space skips; nothing else on the page hears the key meanwhile.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === ' ' || event.code === 'Space') {
        event.preventDefault();
        event.stopPropagation();
        finish();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [finish]);

  const current = INTRO_BEATS[beat]!;
  const name = speakerName(current.speaker, displayName);
  const storyboard = <IntroStoryboard beat={beat} />;

  return (
    <div className="intro" role="dialog" aria-modal="true" aria-label="Opening story">
      <div className="intro__stage">
        {webgl ? (
          <SceneBoundary fallback={storyboard}>
            <Suspense fallback={storyboard}>
              <IntroScene3D time={time} playerPreset={avatarPreset || 'inspector'} playerSeed={seed || 'guest'} />
            </Suspense>
          </SceneBoundary>
        ) : (
          storyboard
        )}
      </div>
      <div className="intro__vignette" aria-hidden />
      <div className="intro__cut" ref={cut} aria-hidden />
      <div className="intro__fade" ref={fade} aria-hidden />
      <p key={current.id} className="intro__card" aria-hidden>
        <span>Chapter {CHAPTER_NUMERALS[beat]}</span>
        <b>{current.title}</b>
      </p>

      <div className="intro__bar intro__bar--top">
        <p className="intro__chapter">
          <span>Chapter {beat + 1}</span>
          <b>{current.title}</b>
        </p>
        <div className="intro__controls">
          <button
            type="button"
            className="intro__btn"
            aria-pressed={!muted}
            aria-label={muted ? 'Sound off. Turn sound on' : 'Sound on. Turn sound off'}
            onClick={() => noirAudio.toggle()}
          >
            {muted ? 'Sound off' : 'Sound on'}
          </button>
          <button ref={skip} type="button" className="intro__btn intro__btn--skip" onClick={finish}>
            Skip ›
          </button>
        </div>
      </div>

      <div className="intro__bar intro__bar--bottom">
        <div className="intro__subtitle">
          <span className={`intro__speaker intro__speaker--${current.speaker}`}>{name}</span>
          <p aria-live="polite">
            <span className="intro__said">{current.line.slice(0, chars)}</span>
            <span className="intro__unsaid" aria-hidden>
              {current.line.slice(chars)}
            </span>
          </p>
        </div>
        <div className="intro__progress" aria-hidden>
          {INTRO_BEATS.map((b, i) => (
            <span key={b.id} className="intro__seg">
              <span
                ref={(el) => {
                  bars.current[i] = el;
                }}
                className="intro__segfill"
              />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
