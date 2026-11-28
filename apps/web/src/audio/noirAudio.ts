/** Late-night noir jazz and table SFX, synthesised on plain WebAudio: no audio files. */
import { uiStore } from '../store/uiStore';
import { BAR, STAGE } from '../three/world/layout';

export type SfxName = 'chip' | 'card' | 'win' | 'spin' | 'drink' | 'toast' | 'wheel';

export interface SpatialMix {
  /** Band level, 0..1.2. */
  music: number;
  /** Low-pass corner on the band: muffled across the hall, open by the stage. */
  brightness: number;
  /** Level of the glass-and-ice ambience from the bar, 0..1. */
  bar: number;
}

/** Where I stand, turned into what I hear. */
export function spatialMix(x: number, z: number, seated = false): SpatialMix {
  const near = (distance: number, full: number, gone: number) =>
    Math.min(1, Math.max(0, (gone - distance) / (gone - full)));
  const stage = near(Math.hypot(x - STAGE.x, z - STAGE.z), 4, 28);
  // The counter runs along z, so distance is to its nearest point.
  const dz = Math.max(0, Math.abs(z - BAR.z) - BAR.length / 2);
  const bar = near(Math.hypot(x - BAR.x, dz), 1.5, 11) ** 2;
  // A seated player attends to the felt; the room recedes a little.
  const hush = seated ? 0.82 : 1;
  return {
    music: (0.5 + stage * 0.7) * hush,
    brightness: 1600 + stage ** 2 * 10_400,
    bar: bar * hush,
  };
}

const MUTE_KEY = 'vn.soundMuted';

const BPM = 74;
const BEAT = 60 / BPM;
export const BAR_SECONDS = BEAT * 4;
/** Off-beat eighths land two thirds of the way through the beat. */
const SWING = BEAT * (2 / 3);
const TICK_MS = 200;
/** Wide enough to survive the one-second timer throttle of a background tab. */
const LOOKAHEAD_SECONDS = 1.6;

interface Chord {
  name: string;
  /** Rootless Rhodes voicing. */
  keys: readonly number[];
  /** Four quarter notes; the last one leans into the next bar's root. */
  walk: readonly [number, number, number, number];
}

// ii–V–i–VI in C minor, then the same turn in F minor and back again.
export const PROGRESSION: readonly Chord[] = [
  { name: 'Dm7b5', keys: [53, 56, 60, 62], walk: [38, 41, 44, 42] },
  { name: 'G7b9', keys: [53, 56, 59, 62], walk: [43, 41, 38, 37] },
  { name: 'Cm9', keys: [51, 55, 58, 62], walk: [36, 38, 39, 45] },
  { name: 'Abmaj7', keys: [51, 55, 60, 63], walk: [44, 43, 41, 42] },
  { name: 'Gm7b5', keys: [53, 58, 61, 65], walk: [43, 46, 49, 47] },
  { name: 'C7b9', keys: [52, 55, 58, 61], walk: [36, 40, 43, 40] },
  { name: 'Fm9', keys: [51, 55, 56, 60], walk: [41, 43, 44, 36] },
  { name: 'G7alt', keys: [53, 56, 59, 63], walk: [43, 47, 41, 39] },
];

/** Muted-horn phrases as [beat, midi, beats], keyed by bar of the progression. */
type Phrase = ReadonlyArray<readonly [number, number, number]>;
const PHRASES: ReadonlyArray<Partial<Record<number, Phrase>>> = [
  {
    1: [[1.66, 71, 0.34], [2, 74, 0.66], [2.66, 68, 1.2]],
    2: [[0, 67, 2.2], [2.66, 70, 0.34], [3, 74, 0.9]],
    6: [[0.66, 68, 0.34], [1, 72, 1], [2.66, 67, 0.34], [3, 65, 0.9]],
  },
  {
    0: [[2, 65, 0.66], [2.66, 68, 0.34], [3, 72, 1]],
    3: [[0, 75, 1.6], [1.66, 72, 0.34], [2, 70, 0.66], [2.66, 67, 1.2]],
    5: [[1, 73, 0.66], [1.66, 70, 0.34], [2, 67, 1.8]],
    7: [[0, 71, 0.66], [0.66, 68, 0.34], [1, 65, 0.66], [1.66, 63, 2]],
  },
];

export const midiToHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export type ContextFactory = () => AudioContext | null;

const browserContext: ContextFactory = () => {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
};

/** Everything that outlives mute and unmute. */
interface Rig {
  master: GainNode;
  glue: DynamicsCompressorNode;
  sfx: GainNode;
  reverb: ConvolverNode;
  noise: AudioBuffer;
  /** The band passes through these on its way out, so distance can shape it. */
  stage: GainNode;
  air: BiquadFilterNode;
  stageSend: GainNode;
  ambience: GainNode;
}

/** The band's own nodes, thrown away on mute so no tail resurfaces later. */
interface Band {
  bus: GainNode;
  keys: BiquadFilterNode;
  bass: BiquadFilterNode;
  brush: BiquadFilterNode;
  horn: GainNode;
  tremolo: OscillatorNode;
}

export function createNoirAudio(factory: ContextFactory = browserContext) {
  let ctx: AudioContext | null = null;
  let rig: Rig | null = null;
  let band: Band | null = null;
  let loop: ReturnType<typeof setInterval> | null = null;
  let bar = 0;
  let nextBarAt = 0;
  let muted = false;
  let volume = 0.5;
  // The middle of the hall until the walker reports in.
  let mix: SpatialMix = { music: 1, brightness: 12_000, bar: 0 };

  const impulse = (audio: AudioContext, seconds: number): AudioBuffer => {
    const length = Math.floor(audio.sampleRate * seconds);
    const buffer = audio.createBuffer(2, length, audio.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
    }
    return buffer;
  };

  const ensure = (): boolean => {
    if (ctx) return true;
    ctx = factory();
    if (!ctx) return false;

    const master = ctx.createGain();
    master.gain.value = muted ? 0 : volume;
    master.connect(ctx.destination);

    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -18;
    glue.knee.value = 14;
    glue.ratio.value = 3.5;
    glue.attack.value = 0.012;
    glue.release.value = 0.25;
    glue.connect(master);

    const sfx = ctx.createGain();
    sfx.connect(glue);

    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx, 2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.34;
    reverb.connect(wet);
    wet.connect(glue);

    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const stage = ctx.createGain();
    stage.gain.value = mix.music;
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = mix.brightness;
    air.connect(stage);
    stage.connect(glue);
    const stageSend = ctx.createGain();
    stageSend.gain.value = mix.music;
    stageSend.connect(reverb);
    const ambience = ctx.createGain();
    ambience.gain.value = mix.bar;
    ambience.connect(glue);

    rig = { master, glue, sfx, reverb, noise, stage, air, stageSend, ambience };
    return true;
  };

  const filter = (type: BiquadFilterType, hz: number, q = 0.7): BiquadFilterNode => {
    const node = ctx!.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    return node;
  };

  const buildBand = (): Band => {
    const audio = ctx!;
    const bus = audio.createGain();
    bus.gain.setValueAtTime(0.0001, audio.currentTime);
    bus.gain.exponentialRampToValueAtTime(1, audio.currentTime + 1.5);
    bus.connect(rig!.air);

    const send = (from: AudioNode, amount: number) => {
      const gain = audio.createGain();
      gain.gain.value = amount;
      from.connect(gain);
      gain.connect(rig!.stageSend);
    };

    // Rhodes: a soft low-pass with a slow suitcase tremolo.
    const keys = filter('lowpass', 1900);
    const shimmer = audio.createGain();
    shimmer.gain.value = 0.85;
    const tremolo = audio.createOscillator();
    tremolo.frequency.value = 4.2;
    const depth = audio.createGain();
    depth.gain.value = 0.15;
    tremolo.connect(depth);
    depth.connect(shimmer.gain);
    tremolo.start();
    keys.connect(shimmer);
    shimmer.connect(bus);
    send(shimmer, 0.5);

    const bass = filter('lowpass', 520);
    bass.connect(bus);

    const brush = filter('highpass', 1200);
    brush.connect(bus);
    send(brush, 0.12);

    // The horn trails into a dotted-eighth echo.
    const horn = audio.createGain();
    horn.connect(bus);
    send(horn, 0.8);
    const delay = audio.createDelay(2);
    delay.delayTime.value = BEAT * 0.75;
    const feedback = audio.createGain();
    feedback.gain.value = 0.28;
    const damp = filter('lowpass', 1600);
    horn.connect(delay);
    delay.connect(damp);
    damp.connect(feedback);
    feedback.connect(delay);
    damp.connect(bus);

    return { bus, keys, bass, brush, horn, tremolo };
  };

  /** A percussive or swelling envelope feeding `out`. */
  const envelope = (
    out: AudioNode,
    at: number,
    attack: number,
    peak: number,
    release: number
  ): GainNode => {
    const gain = ctx!.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
    gain.connect(out);
    return gain;
  };

  const tone = (
    out: AudioNode,
    type: OscillatorType,
    hz: number,
    at: number,
    attack: number,
    peak: number,
    release: number,
    detune = 0
  ): OscillatorNode => {
    const osc = ctx!.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, at);
    if (detune) osc.detune.value = detune;
    osc.connect(envelope(out, at, attack, peak, release));
    osc.start(at);
    osc.stop(at + attack + release + 0.05);
    return osc;
  };

  const hiss = (
    out: AudioNode,
    at: number,
    hz: number,
    peak: number,
    attack: number,
    release: number,
    q = 1
  ) => {
    const source = ctx!.createBufferSource();
    source.buffer = rig!.noise;
    const colour = filter('bandpass', hz, q);
    source.connect(colour);
    colour.connect(envelope(out, at, attack, peak, release));
    source.start(at, Math.random() * 0.4);
    source.stop(at + attack + release + 0.05);
  };

  const rhodes = (out: AudioNode, midi: number, at: number, length: number, peak: number) => {
    const hz = midiToHz(midi);
    tone(out, 'sine', hz, at, 0.012, peak, length);
    tone(out, 'triangle', hz, at, 0.02, peak * 0.45, length * 0.8, 7);
    // The tine: a short bell two octaves up.
    tone(out, 'sine', hz * 4, at, 0.004, peak * 0.12, 0.28);
  };

  const horn = (out: AudioNode, midi: number, at: number, length: number) => {
    const audio = ctx!;
    const hz = midiToHz(midi);
    const osc = audio.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(hz * 0.97, at);
    // Scoop up into the note.
    osc.frequency.exponentialRampToValueAtTime(hz, at + 0.09);

    const vibrato = audio.createOscillator();
    vibrato.frequency.value = 5.3;
    const depth = audio.createGain();
    depth.gain.setValueAtTime(0.0001, at);
    depth.gain.exponentialRampToValueAtTime(hz * 0.012, at + Math.min(length * 0.7, 0.7));
    vibrato.connect(depth);
    depth.connect(osc.frequency);

    // The mute: a nasal band that opens and closes like a plunger.
    const mute = filter('bandpass', 900, 2.2);
    mute.frequency.setValueAtTime(600, at);
    mute.frequency.exponentialRampToValueAtTime(1500, at + 0.14);
    mute.frequency.exponentialRampToValueAtTime(850, at + length);

    const body = audio.createGain();
    body.gain.setValueAtTime(0.0001, at);
    body.gain.exponentialRampToValueAtTime(0.085, at + 0.07);
    body.gain.setTargetAtTime(0.06, at + 0.1, 0.2);
    body.gain.setTargetAtTime(0.0001, at + length * 0.85, 0.09);

    osc.connect(mute);
    mute.connect(body);
    body.connect(out);
    osc.start(at);
    vibrato.start(at);
    osc.stop(at + length + 0.4);
    vibrato.stop(at + length + 0.4);
  };

  const scheduleBar = (at: number) => {
    const players = band!;
    const index = bar % PROGRESSION.length;
    const chorus = Math.floor(bar / PROGRESSION.length);
    const chord = PROGRESSION[index];

    // Comping: a held chord on one, a light push on the "and" of two or three.
    const push = bar % 2 === 0 ? BEAT + SWING : BEAT * 2 + SWING;
    chord.keys.forEach((note, i) => {
      rhodes(players.keys, note, at + i * 0.014, push * 1.1, 0.062);
      rhodes(players.keys, note, at + push + i * 0.008, BEAT * 1.1, 0.034);
    });

    // Walking upright bass with a soft finger thump.
    chord.walk.forEach((note, beat) => {
      const t = at + beat * BEAT;
      const hz = midiToHz(note);
      tone(players.bass, 'sine', hz, t, 0.016, 0.24, BEAT * 0.92);
      tone(players.bass, 'triangle', hz, t, 0.008, 0.11, BEAT * 0.55);
    });

    // Ride pattern: ding, ding-da, ding, ding-da; hat chick on two and four.
    for (let beat = 0; beat < 4; beat++) {
      const t = at + beat * BEAT;
      hiss(players.brush, t, 8200, 0.032, 0.003, 0.22, 0.8);
      if (beat % 2 === 1) {
        hiss(players.brush, t + SWING, 8600, 0.018, 0.003, 0.12, 0.8);
        hiss(players.brush, t, 5200, 0.045, 0.002, 0.06, 2);
      }
      // The brush stirring the snare head.
      hiss(players.brush, t, 2600, 0.016, BEAT * 0.45, BEAT * 0.5, 0.6);
    }

    // The horn takes alternate choruses, then lays out.
    const phrase = chorus % 3 === 2 ? undefined : PHRASES[chorus % 3][index];
    for (const [beat, note, beats] of phrase ?? []) {
      horn(players.horn, note, at + beat * BEAT, beats * BEAT);
    }
    bar += 1;
  };

  /** Now and then at the bar: ice settling, or two glasses meeting. */
  const barSounds = () => {
    if (mix.bar < 0.05 || Math.random() > 0.16) return;
    const at = ctx!.currentTime + 0.02;
    if (Math.random() > 0.5) {
      for (let i = 0; i < 3; i++) {
        hiss(rig!.ambience, at + i * 0.07, 3200 + Math.random() * 2400, 0.09, 0.002, 0.04, 6);
      }
    } else {
      const hz = 2200 + Math.random() * 1400;
      tone(rig!.ambience, 'sine', hz, at, 0.003, 0.05, 0.35);
      tone(rig!.ambience, 'sine', hz * 1.5, at, 0.003, 0.025, 0.25);
    }
  };

  const tick = () => {
    if (!ctx || !band) return;
    barSounds();
    // A suspended or stalled clock must not queue a pile-up of late bars.
    if (nextBarAt < ctx.currentTime) nextBarAt = ctx.currentTime + 0.08;
    while (nextBarAt - ctx.currentTime < LOOKAHEAD_SECONDS) {
      scheduleBar(nextBarAt);
      nextBarAt += BAR_SECONDS;
    }
  };

  const startBand = () => {
    if (!ctx || band || muted) return;
    band = buildBand();
    nextBarAt = ctx.currentTime + 0.08;
    tick();
    loop = setInterval(tick, TICK_MS);
  };

  const stopBand = () => {
    if (loop !== null) clearInterval(loop);
    loop = null;
    const gone = band;
    band = null;
    if (!gone || !ctx) return;
    gone.bus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
    setTimeout(() => {
      gone.tremolo.stop();
      gone.bus.disconnect();
    }, 400);
  };

  const applyGain = () => {
    if (rig && ctx) rig.master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.05);
  };

  const setMuted = (next: boolean) => {
    muted = next;
    if (!muted && ensure()) void ctx!.resume?.();
    applyGain();
    if (muted) stopBand();
    else startBand();
    uiStore.setState({ soundMuted: muted });
  };

  const remember = (value: boolean) => {
    try {
      window.localStorage.setItem(MUTE_KEY, value ? '1' : '0');
    } catch {
      // No storage here: the choice lasts for this visit only.
    }
  };

  const effects: Record<SfxName, (out: AudioNode, at: number) => void> = {
    chip: (out, at) => {
      tone(out, 'square', 2300 + Math.random() * 500, at, 0.002, 0.045, 0.045);
      hiss(out, at + 0.035, 4200, 0.16, 0.003, 0.06);
      tone(out, 'triangle', 3100 + Math.random() * 300, at + 0.05, 0.002, 0.04, 0.07);
    },
    card: (out, at) => {
      hiss(out, at, 2400, 0.2, 0.02, 0.12, 0.8);
      hiss(out, at + 0.11, 900, 0.14, 0.003, 0.05);
    },
    win: (out, at) => {
      [72, 75, 79, 82, 86].forEach((note, i) => {
        tone(out, 'triangle', midiToHz(note), at + i * 0.085, 0.008, 0.11, 0.7);
        tone(out, 'sine', midiToHz(note + 12), at + i * 0.085, 0.004, 0.035, 0.45);
      });
      out.connect(rig!.reverb);
    },
    spin: (out, at) => {
      for (let i = 0; i < 12; i++) {
        tone(out, 'square', 320 + i * 38, at + i * 0.065, 0.002, 0.032, 0.035);
      }
      hiss(out, at, 700, 0.09, 0.25, 0.55, 0.5);
      // The mechanism: a ratchet that slows, then three reels thudding home.
      for (let i = 0, t = 0; i < 16; i++) {
        t += 0.05 + i * 0.006;
        hiss(out, at + t, 2100, 0.11, 0.001, 0.018, 5);
      }
      [1.15, 1.45, 1.75].forEach((t) => {
        tone(out, 'triangle', 150, at + t, 0.002, 0.14, 0.08);
        hiss(out, at + t, 1200, 0.1, 0.001, 0.04, 2);
      });
    },
    toast: (out, at) => {
      // Crystal: two inharmonic partial stacks, a hair apart.
      [
        [2093, 0.1],
        [3322, 0.07],
        [4978, 0.035],
        [6645, 0.018],
      ].forEach(([hz, peak]) => {
        tone(out, 'sine', hz, at, 0.002, peak, 1.4);
        tone(out, 'sine', hz * 1.007, at + 0.012, 0.002, peak * 0.7, 1.1);
      });
      out.connect(rig!.reverb);
    },
    wheel: (out, at) => {
      hiss(out, at, 3600 + Math.random() * 900, 0.14, 0.001, 0.03, 7);
      tone(out, 'triangle', 900 + Math.random() * 300, at, 0.001, 0.04, 0.03);
    },
    drink: (out, at) => {
      hiss(out, at, 1500, 0.07, 0.18, 0.4, 3);
      [2637, 3520].forEach((hz, i) => tone(out, 'sine', hz, at + 0.5 + i * 0.07, 0.003, 0.075, 0.6));
    },
  };

  return {
    /** Must be called from a user gesture the first time sound is switched on. */
    setMuted,
    toggle() {
      setMuted(!muted);
      remember(muted);
    },
    setVolume(next: number) {
      volume = Math.min(1, Math.max(0, next));
      applyGain();
      uiStore.setState({ volume });
    },
    isMuted: () => muted,
    /** Called as the walker moves; the caller throttles it. */
    setListenerPose(x: number, z: number, seated: boolean) {
      mix = spatialMix(x, z, seated);
      if (!ctx || !rig) return;
      const now = ctx.currentTime;
      rig.stage.gain.setTargetAtTime(mix.music, now, 0.25);
      rig.stageSend.gain.setTargetAtTime(mix.music, now, 0.25);
      rig.air.frequency.setTargetAtTime(mix.brightness, now, 0.25);
      rig.ambience.gain.setTargetAtTime(mix.bar, now, 0.25);
    },
    /** Honour a mute chosen on an earlier visit. */
    restorePreference() {
      try {
        if (window.localStorage.getItem(MUTE_KEY) === '1') setMuted(true);
      } catch {
        // No storage: keep the default.
      }
    },
    /**
     * Browsers only start audio from a click or key press, so call this from one.
     * Returns true once the context is running and no further gesture is needed.
     */
    unlockFromGesture(): boolean {
      if (muted || !ensure()) return false;
      void ctx!.resume?.()?.catch?.(() => undefined);
      applyGain();
      startBand();
      return ctx!.state === 'running';
    },
    play(name: SfxName) {
      // Never builds the context itself: that is the gesture's job.
      if (muted || !ctx) return;
      const out = ctx.createGain();
      out.connect(rig!.sfx);
      effects[name](out, ctx.currentTime);
      setTimeout(() => out.disconnect(), 4000);
    },
    dispose() {
      muted = true;
      stopBand();
      void ctx?.close?.();
      ctx = null;
      rig = null;
      bar = 0;
      uiStore.setState({ soundMuted: true });
    },
  };
}

export const noirAudio = createNoirAudio();
