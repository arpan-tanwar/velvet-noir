import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JAZZ_SHOW_ACTS } from '@velvet-noir/shared-events';
import {
  arrangementFor,
  BLIP_VOWELS,
  BPM,
  CC_MUSIC_TRACKS,
  createNoirAudio,
  INTRO_CUE_NAMES,
  INTRO_RAIN_LEVEL,
  TALK_VOICES,
  musicTrackFor,
  PROGRESSION,
  stemLevel,
  TEMPO_RANGE,
  TRACK_META,
  TRACK_PLAYBACK_RATE,
  type SfxName,
} from '../audio/noirAudio';
import { requestHouseReload, wakeServer } from '../network/socketClient';
import { uiStore } from '../store/uiStore';

interface FakeSource {
  buffer: { url?: string } | null;
  loop: boolean;
  playbackRate: { value: number; setTargetAtTime: (value: number) => void };
  started: number;
  stops: number[];
  connections: unknown[];
}

function context(options: { decode?: boolean } = {}) {
  let sources = 0;
  const bufferSources: FakeSource[] = [];
  const param = () => ({
    value: 0,
    setValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
    setTargetAtTime: () => undefined,
  });
  const node = () => ({
    connect: () => undefined,
    disconnect: () => undefined,
    start: () => void sources++,
    stop: () => undefined,
    gain: param(),
    frequency: param(),
    detune: param(),
    Q: param(),
    delayTime: param(),
    threshold: param(),
    knee: param(),
    ratio: param(),
    attack: param(),
    release: param(),
  });
  const ctx: Record<string, unknown> & { currentTime: number; state: string } = {
    currentTime: 0,
    sampleRate: 800,
    state: 'running',
    destination: {},
    resume: () => Promise.resolve(),
    close: () => Promise.resolve(),
    createGain: node,
    createOscillator: node,
    createBiquadFilter: node,
    // Records what a recording is played with: buffer, pitch, looping, stops, wiring.
    createBufferSource: () => {
      const source: FakeSource & ReturnType<typeof node> = {
        ...node(),
        buffer: null,
        loop: false,
        playbackRate: {
          value: 1,
          setTargetAtTime(value: number) {
            this.value = value;
          },
        },
        started: 0,
        stops: [],
        connections: [],
      };
      source.start = () => {
        sources++;
        source.started++;
      };
      source.stop = (at?: number) => void source.stops.push(at ?? 0);
      source.connect = (to?: unknown) => void source.connections.push(to);
      bufferSources.push(source);
      return source;
    },
    createConvolver: node,
    createDynamicsCompressor: node,
    createDelay: node,
    createBuffer: (_c: number, length: number) => {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
  };
  if (options.decode) {
    ctx.decodeAudioData = (raw: { url: string }) =>
      Promise.resolve({ url: raw.url, duration: 3 });
  }
  /** One-shot recordings played so far, and the looping music/ambience tracks separately. */
  const real = () => bufferSources.filter((source) => source.buffer?.url && !source.loop);
  const loops = () => bufferSources.filter((source) => source.buffer?.url && source.loop);
  const musicLoops = () =>
    loops().filter(
      (source) => source.buffer?.url?.startsWith('/audio/music/') && !source.buffer?.url?.includes('-solo.')
    );
  const soloLoops = () =>
    loops().filter((source) => source.buffer?.url?.includes('-solo.'));
  const ambienceLoops = () =>
    loops().filter((source) => source.buffer?.url?.includes('ambience-floor'));
  return { ctx, started: () => sources, bufferSources, real, loops, musicLoops, soloLoops, ambienceLoops };
}

/** A fetch that serves every audio file (or only those the predicate allows). */
function serveAudio(allow: (url: string) => boolean = () => true) {
  const fetcher = vi.fn(async (url: string) =>
    allow(url)
      ? { ok: true, status: 200, arrayBuffer: async () => ({ url }) }
      : { ok: false, status: 404, arrayBuffer: async () => ({}) }
  );
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

const ALL: SfxName[] = [
  'chip', 'card', 'cardFlip', 'win', 'spin', 'slotStop', 'slotNearMiss', 'drink', 'toast', 'wheel',
  'fret', 'applause', 'lose', 'bust', 'turn', 'tick', 'shuffle', 'allin', 'jackpot', 'levelup',
  'mission', 'click', 'step', 'sip', 'dice', 'diceTap', 'wheelTick',
];

describe('house audio', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('voices every effect, with separate music and SFX mutes', () => {
    const { ctx, started } = context();
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    audio.unlockFromGesture();
    for (const name of ALL) {
      const before = started();
      audio.play(name);
      expect(started(), name).toBeGreaterThan(before);
    }

    audio.setSfxMuted(true);
    let before = started();
    audio.play('jackpot');
    expect(started()).toBe(before);
    expect(uiStore.getState().sfxMuted).toBe(true);
    audio.setSfxMuted(false);

    audio.setMusicMuted(true);
    expect(audio.getBeatPhase().playing).toBe(false);
    before = started();
    audio.play('click');
    expect(started()).toBeGreaterThan(before);
    audio.setMusicMuted(false);
    audio.setMusicVolume(2);
    expect(uiStore.getState().musicVolume).toBe(1);

    ctx.currentTime += 10;
    const beat = audio.getBeatPhase();
    expect(beat).toMatchObject({ bpm: BPM, playing: true });
    expect(beat.beat).toBeGreaterThan(1);
    expect(beat.phase).toBeLessThan(1);
    audio.dispose();
  });

  it('holds the win jingle when the gate says the chips are not mine', () => {
    const { ctx, started } = context();
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    audio.unlockFromGesture();
    audio.setWinGate(() => false);
    const before = started();
    audio.play('win');
    expect(started()).toBe(before);
    audio.play('chip');
    expect(started()).toBeGreaterThan(before);
    audio.dispose();
  });
});

/** Records every oscillator's waveform and the pitch it starts on. */
function voiced(ctx: Record<string, unknown>) {
  const made = ctx.createOscillator as () => Record<string, unknown> & {
    type?: string;
    frequency: { setValueAtTime: (v: number) => void };
  };
  const oscillators: Array<{ type: string; hz: number }> = [];
  ctx.createOscillator = () => {
    const osc = made();
    const entry = { type: '', hz: 0 };
    oscillators.push(entry);
    osc.frequency.setValueAtTime = (v: number) => {
      if (!entry.hz) entry.hz = v;
    };
    return new Proxy(osc, {
      set(target, key, value) {
        if (key === 'type') entry.type = String(value);
        (target as Record<string | symbol, unknown>)[key] = value;
        return true;
      },
    });
  };
  return oscillators;
}

describe('opening story voices', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('murmurs a low gravelly collector and a tighter mid-register player', () => {
    const { ctx, started } = context();
    const oscillators = voiced(ctx);
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    audio.unlockFromGesture();
    for (let i = 0; i < 20; i++) {
      oscillators.length = 0;
      const before = started();
      expect(audio.playTalkBlip('collector')).toBe(true);
      expect(started()).toBeGreaterThan(before);
      const voice = oscillators.find((o) => o.type === 'sawtooth')!;
      expect(voice.hz).toBeGreaterThanOrEqual(110);
      expect(voice.hz).toBeLessThanOrEqual(140);
    }
    for (let i = 0; i < 20; i++) {
      oscillators.length = 0;
      expect(audio.playTalkBlip('player')).toBe(true);
      const voice = oscillators.find((o) => o.type === 'triangle')!;
      expect(voice.hz).toBeGreaterThanOrEqual(185);
      expect(voice.hz).toBeLessThanOrEqual(225);
    }
    audio.dispose();
  });

  it('keeps the murmur warm and varied: a chest tone under it, wandering pitch, soft peaks', () => {
    const { ctx } = context();
    const oscillators = voiced(ctx);
    // Record every gain envelope's peak.
    const peaks: number[] = [];
    const makeGain = ctx.createGain as () => { gain: Record<string, unknown> };
    ctx.createGain = () => {
      const node = makeGain();
      node.gain.exponentialRampToValueAtTime = (v: number) => void peaks.push(v);
      return node;
    };
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    audio.unlockFromGesture();
    for (const speaker of ['collector', 'player'] as const) {
      const pitches = new Set<number>();
      for (let i = 0; i < 20; i++) {
        oscillators.length = 0;
        peaks.length = 0;
        expect(audio.playTalkBlip(speaker)).toBe(true);
        const voice = oscillators.find((o) => o.type === TALK_VOICES[speaker].wave)!;
        pitches.add(Math.round(voice.hz));
        // A sine an octave down carries the warmth.
        const chest = oscillators.find((o) => o.type === 'sine')!;
        expect(chest.hz).toBeCloseTo(voice.hz / 2, 3);
        // Nothing in a syllable peaks loud enough to clip or bark.
        expect(Math.max(...peaks)).toBeLessThanOrEqual(0.2);
      }
      // Intonation: the pitch wanders rather than buzzing on one note.
      expect(pitches.size).toBeGreaterThan(5);
    }
    expect(BLIP_VOWELS.length).toBeGreaterThanOrEqual(5);
    audio.dispose();
  });

  it('plays every intro cue, with or without the recorded chips', async () => {
    const { ctx, started, real } = context({ decode: true });
    serveAudio();
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    // Nothing has decoded yet: every cue is synthesised.
    audio.unlockFromGesture();
    expect(INTRO_CUE_NAMES).toEqual(['rainStep', 'latchOpen', 'cashSnatch', 'chipsDrop', 'briefcaseSnap', 'doorOpen', 'jazzSpill']);
    for (const cue of INTRO_CUE_NAMES) {
      const before = started();
      expect(audio.playIntroCue(cue)).toBe(true);
      expect(started(), cue).toBeGreaterThan(before);
    }
    expect(real()).toHaveLength(0);

    vi.useRealTimers();
    await audio.samplesReady();
    audio.playIntroCue('chipsDrop');
    expect(real().some((source) => String(source.buffer?.url).includes('/chip-'))).toBe(true);
    audio.dispose();
    vi.unstubAllGlobals();
  });

  it('lays a soft rain bed under the story that follows every mute and stops on exit', () => {
    const { ctx, bufferSources } = context();
    const rainLoops = () => bufferSources.filter((source) => source.loop && !source.buffer?.url);
    const live = () => rainLoops().filter((source) => source.started > 0 && source.stops.length === 0);
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    expect(INTRO_RAIN_LEVEL).toBeGreaterThan(0);
    expect(INTRO_RAIN_LEVEL).toBeLessThanOrEqual(0.08);

    // The story starts from a press, so the rain may wake the context.
    expect(audio.startIntroAmbience()).toBe(true);
    expect(audio.isIntroAmbiencePlaying()).toBe(true);
    expect(live()).toHaveLength(1);
    // Asking twice never doubles the rain.
    expect(audio.startIntroAmbience()).toBe(true);
    expect(live()).toHaveLength(1);

    // An SFX mute stops it; unmuting brings it back.
    audio.setSfxMuted(true);
    vi.advanceTimersByTime(1000);
    expect(audio.isIntroAmbiencePlaying()).toBe(false);
    expect(live()).toHaveLength(0);
    audio.setSfxMuted(false);
    expect(audio.isIntroAmbiencePlaying()).toBe(true);
    expect(live()).toHaveLength(1);

    // So does the master mute.
    audio.setMuted(true);
    vi.advanceTimersByTime(1000);
    expect(live()).toHaveLength(0);
    audio.setMuted(false);
    expect(live()).toHaveLength(1);

    // Skip or the end: it fades out and stays gone, whatever the mutes do next.
    audio.stopIntroAmbience();
    expect(audio.isIntroAmbiencePlaying()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(live()).toHaveLength(0);
    audio.setSfxMuted(true);
    audio.setSfxMuted(false);
    expect(live()).toHaveLength(0);
    expect(() => audio.stopIntroAmbience()).not.toThrow();

    // Started while muted, it waits for the sound to come back.
    audio.setMuted(true);
    expect(audio.startIntroAmbience()).toBe(false);
    expect(live()).toHaveLength(0);
    audio.setMuted(false);
    expect(live()).toHaveLength(1);

    // Disposing the engine takes the rain with it at once.
    audio.dispose();
    expect(live()).toHaveLength(0);
    expect(audio.isIntroAmbiencePlaying()).toBe(false);
  });

  it('keeps the rain silent headless or on a broken context', () => {
    const headless = createNoirAudio(() => null);
    expect(headless.startIntroAmbience()).toBe(false);
    expect(headless.isIntroAmbiencePlaying()).toBe(false);
    expect(() => headless.stopIntroAmbience()).not.toThrow();

    const { ctx } = context();
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    audio.unlockFromGesture();
    ctx.createBufferSource = () => {
      throw new Error('gone');
    };
    expect(audio.startIntroAmbience()).toBe(false);
    expect(audio.isIntroAmbiencePlaying()).toBe(false);
    audio.dispose();
  });

  it('builds the context itself once allowed, and honours every mute', () => {
    const { ctx, started } = context();
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    // No unlock yet: the intro starts from a press, so the voice may wake the context.
    expect(audio.playTalkBlip('player')).toBe(true);

    audio.setSfxMuted(true);
    let before = started();
    expect(audio.playTalkBlip('collector')).toBe(false);
    expect(audio.playIntroCue('doorOpen')).toBe(false);
    expect(started()).toBe(before);
    audio.setSfxMuted(false);

    audio.setMuted(true);
    before = started();
    expect(audio.playTalkBlip('collector')).toBe(false);
    expect(audio.playIntroCue('rainStep')).toBe(false);
    expect(started()).toBe(before);
    audio.setMuted(false);
    expect(audio.playIntroCue('rainStep')).toBe(true);
    audio.dispose();
  });

  it('stays silent and never throws headless or on a broken context', () => {
    const headless = createNoirAudio(() => null);
    expect(headless.playTalkBlip('collector')).toBe(false);
    expect(headless.playIntroCue('cashSnatch')).toBe(false);
    expect(headless.playIntroCue('briefcaseSnap')).toBe(false);

    const { ctx } = context();
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    audio.unlockFromGesture();
    ctx.createOscillator = () => {
      throw new Error('gone');
    };
    expect(() => audio.playTalkBlip('collector')).not.toThrow();
    expect(audio.playTalkBlip('collector')).toBe(false);
    expect(audio.playIntroCue('doorOpen')).toBe(false);
    audio.dispose();
  });
});

const show = (act: number, phase: 'OPENING' | 'SOLO' | 'ENCORE' | 'INTERMISSION', bpm?: number) => {
  const { actId, soloInstrument, bpm: base } = JAZZ_SHOW_ACTS[act]!;
  return { actId, soloInstrument, phase, bpm: bpm ?? base };
};

describe('the band follows the stage', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('gives each act its own tune, a clamped tempo and a soloist', () => {
    const tunes = JAZZ_SHOW_ACTS.map((_, i) =>
      arrangementFor(show(i, 'OPENING')).progression.map((c) => c.name).join()
    );
    expect(new Set(tunes).size).toBe(4);
    expect(arrangementFor(null)).toMatchObject({ bpm: BPM, progression: PROGRESSION });
    expect(arrangementFor(show(1, 'ENCORE', 168)).bpm).toBe(TEMPO_RANGE.max);
    expect(arrangementFor(show(3, 'INTERMISSION', 42))).toMatchObject({
      bpm: TEMPO_RANGE.min,
      resting: true,
      lead: null,
    });
    expect(arrangementFor(show(1, 'OPENING')).lead).toBeNull();
    expect(arrangementFor(show(1, 'SOLO')).lead).toBe('sax');
    expect(stemLevel('sax', 'sax')).toBeGreaterThan(1);
    expect(stemLevel('sax', 'piano')).toBeLessThan(1);
  });

  it('changes tempo without the beat jumping, and rests at the interval', () => {
    const { ctx, started } = context();
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    audio.unlockFromGesture();
    const run = (seconds: number) => {
      for (let i = 0; i < seconds * 5; i++) {
        ctx.currentTime += 0.2;
        vi.advanceTimersByTime(200);
      }
    };
    run(4);
    const before = audio.getBeatPhase();
    audio.setStageShow(show(1, 'SOLO', 148));
    expect(audio.getBeatPhase().beat).toBeCloseTo(before.beat, 5);
    run(8);
    const after = audio.getBeatPhase();
    expect(after.bpm).toBe(148);
    expect(after.beat).toBeGreaterThan(before.beat + 12);

    const playing = started();
    run(8);
    const band = started() - playing;
    audio.setStageShow(show(1, 'INTERMISSION', 118));
    run(8);
    const quiet = started();
    run(8);
    expect(started()).toBeGreaterThan(quiet);
    expect(started() - quiet).toBeLessThan(band / 5);
    audio.dispose();
  });
});

const SFX = '/audio/sfx/';
const MUSIC = '/audio/music/';

describe('recorded sound', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const boot = async (options: { decode?: boolean } = { decode: true }) => {
    const fake = context(options);
    const audio = createNoirAudio(() => fake.ctx as unknown as AudioContext);
    audio.unlockFromGesture();
    await audio.samplesReady();
    return { ...fake, audio };
  };

  it('maps every act of the bill to a distinct tempo-matched jazz track', () => {
    expect(musicTrackFor(null)).toBe(`${MUSIC}house-lounge.mp3`);
    expect(musicTrackFor('velvet-midnight-quartet')).toBe(`${MUSIC}bar-jazz.mp3`);
    expect(musicTrackFor('scarlet-brass-ensemble')).toBe(`${MUSIC}coffee-black.mp3`);
    expect(musicTrackFor('onyx-moon-trio')).toBe(`${MUSIC}acoustic-jazz.mp3`);
    expect(musicTrackFor('golden-hour-solo')).toBe(`${MUSIC}golden-ballad.mp3`);
    expect(musicTrackFor('somebody-new')).toBe(`${MUSIC}house-lounge.mp3`);
    const tracks = JAZZ_SHOW_ACTS.map((act) => musicTrackFor(act.actId));
    for (const track of tracks) expect(track).toMatch(/\.mp3$/);
    expect(new Set(tracks).size).toBe(JAZZ_SHOW_ACTS.length);
  });

  it('wires all three genuine CC-licensed recordings, and stems only synthesized tracks', () => {
    expect([...CC_MUSIC_TRACKS].sort()).toEqual(
      [`${MUSIC}acoustic-jazz.mp3`, `${MUSIC}bar-jazz.mp3`, `${MUSIC}coffee-black.mp3`]
    );
    const wired = new Set(JAZZ_SHOW_ACTS.map((act) => musicTrackFor(act.actId)));
    for (const track of CC_MUSIC_TRACKS) {
      expect(wired.has(track), track).toBe(true);
      // A recording has its own key and length: a synthesized stem over it would clash.
      expect(TRACK_META[track]).toMatchObject({ soloUrl: null });
      expect(TRACK_META[track]!.bpm).toBeGreaterThan(0);
    }
    expect(TRACK_META[`${MUSIC}golden-ballad.mp3`]?.soloUrl).toBe(`${MUSIC}golden-ballad-solo.mp3`);
    expect(TRACK_META[`${MUSIC}house-lounge.mp3`]?.soloUrl).toBeNull();
    for (const [track, meta] of Object.entries(TRACK_META)) {
      if (meta.soloUrl) expect(CC_MUSIC_TRACKS).not.toContain(track);
    }
  });

  it('never transposes: tracks and solo stems stay at playbackRate 1 through solos and encores', async () => {
    serveAudio();
    const { audio, musicLoops, soloLoops } = await boot();
    expect(TRACK_PLAYBACK_RATE).toBe(1);
    const run: Array<[number, 'OPENING' | 'SOLO' | 'ENCORE', number?]> = [
      [3, 'OPENING'],
      [3, 'SOLO', 96],
      [3, 'ENCORE', 110],
      [1, 'SOLO', 168],
      [1, 'ENCORE', 168],
      [2, 'ENCORE', 70],
      [0, 'SOLO'],
    ];
    for (const [act, phase, bpm] of run) {
      audio.setStageShow(show(act, phase, bpm));
      await audio.samplesReady();
      for (const source of [...musicLoops(), ...soloLoops()]) expect(source.playbackRate.value).toBe(1);
      // The beat the room follows is the recording's own tempo, not a re-rated one.
      expect(audio.getBeatPhase().bpm).toBe(Math.round(TRACK_META[audio.getMusicTrack()!]!.bpm));
    }
    expect(soloLoops().length).toBeGreaterThan(0);
    audio.dispose();
  });

  it('never touches the network without decodeAudioData, and stays on the synth', async () => {
    const fetcher = serveAudio();
    const { audio, started, real } = await boot({ decode: false });
    expect(fetcher).not.toHaveBeenCalled();
    for (const name of ALL) {
      const before = started();
      audio.play(name);
      expect(started(), name).toBeGreaterThan(before);
    }
    expect(real()).toHaveLength(0);
    expect(audio.getMusicTrack()).toBeNull();
    audio.dispose();
  });

  it('survives a missing fetch and a house that is offline', async () => {
    vi.stubGlobal('fetch', undefined);
    const noFetch = await boot();
    noFetch.audio.play('chip');
    expect(noFetch.real()).toHaveLength(0);
    noFetch.audio.dispose();

    const offline = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', offline);
    const { audio, started, real } = await boot();
    const before = started();
    audio.play('card');
    expect(started()).toBeGreaterThan(before);
    expect(real()).toHaveLength(0);
    expect(audio.getMusicTrack()).toBeNull();
    // Retries are bounded: unlocking again and again does not hammer a dead network.
    const calls = offline.mock.calls.length;
    for (let i = 0; i < 6; i++) {
      audio.unlockFromGesture();
      await audio.samplesReady();
    }
    expect(offline.mock.calls.length).toBeLessThanOrEqual(calls * 2);
    audio.dispose();
  });

  it('treats a 404 or an undecodable file as not loaded', async () => {
    serveAudio((url) => !url.includes('chip-'));
    const { audio, started, real } = await boot();
    const before = started();
    audio.play('chip');
    expect(real()).toHaveLength(0);
    expect(started()).toBeGreaterThan(before);
    audio.play('card');
    expect(real()).toHaveLength(1);
    audio.dispose();
  });

  it('loads each file once, however often sound is unlocked', async () => {
    const fetcher = serveAudio();
    const { audio } = await boot();
    audio.unlockFromGesture();
    audio.setMuted(false);
    await audio.samplesReady();
    const urls = fetcher.mock.calls.map(([url]) => url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toEqual(
      expect.arrayContaining([
        `${SFX}chip-1.mp3`, `${SFX}chip-2.mp3`, `${SFX}chip-3.mp3`, `${SFX}chips-stack.mp3`,
        `${SFX}card-1.mp3`, `${SFX}card-2.mp3`, `${SFX}card-3.mp3`,
        `${SFX}shuffle-1.mp3`, `${SFX}shuffle-2.mp3`,
        `${SFX}dice-1.mp3`, `${SFX}dice-2.mp3`, `${SFX}dice-3.mp3`,
        `${SFX}dice-tap-1.mp3`, `${SFX}dice-tap-2.mp3`,
        `${SFX}ambience-floor.mp3`,
        `${MUSIC}house-lounge.mp3`,
      ])
    );
    audio.dispose();
  });

  it('plays a random recording with a small pitch drift, routed through the SFX bus', async () => {
    serveAudio();
    const { audio, real } = await boot();
    const cases: Array<[SfxName, string, [number, number]]> = [
      ['chip', 'chip-', [0.94, 1.06]],
      ['card', 'card-', [0.96, 1.05]],
      ['shuffle', 'shuffle-', [0.98, 1.02]],
      ['dice', 'dice-', [0.94, 1.06]],
      ['diceTap', 'dice-tap-', [0.96, 1.04]],
    ];
    for (const [name, prefix, [low, high]] of cases) {
      const seen = new Set<string>();
      for (const roll of [0, 0.5, 0.999]) {
        const spy = vi.spyOn(Math, 'random').mockReturnValue(roll);
        const before = real().length;
        audio.play(name);
        spy.mockRestore();
        const played = real().slice(before);
        expect(played, name).toHaveLength(1);
        const source = played[0]!;
        expect(source.buffer!.url).toContain(`${SFX}${prefix}`);
        expect(source.playbackRate.value).toBeGreaterThanOrEqual(low);
        expect(source.playbackRate.value).toBeLessThanOrEqual(high);
        expect(source.started).toBe(1);
        seen.add(source.buffer!.url!);
      }
      expect(seen.size, name).toBeGreaterThan(1);
    }
    audio.dispose();
  });

  it('layers the chip stack and a chip cascade for an all-in', async () => {
    serveAudio();
    const { audio, real } = await boot();
    audio.play('allin');
    const urls = real().map((source) => source.buffer!.url!);
    expect(urls).toContain(`${SFX}chips-stack.mp3`);
    expect(urls.filter((url) => /chip-\d/.test(url)).length).toBeGreaterThan(4);
    audio.dispose();
  });

  it('leaves every synthesised cue alone, loaded or not, and honours the mutes', async () => {
    serveAudio();
    const { audio, started, real } = await boot();
    for (const name of ALL) {
      const before = started();
      audio.play(name);
      expect(started(), name).toBeGreaterThan(before);
    }
    audio.setSfxMuted(true);
    const sampled = real().length;
    audio.play('chip');
    expect(real()).toHaveLength(sampled);
    audio.dispose();
  });

  it('crossfades the synth out for each act’s distinct track and layers solo stems', async () => {
    serveAudio();
    const { audio, musicLoops, soloLoops } = await boot();
    // The house set: House Lounge replaces the synth as soon as it has decoded.
    expect(audio.getMusicTrack()).toBe(`${MUSIC}house-lounge.mp3`);
    const first = musicLoops()[0]!;
    expect(first.loop).toBe(true);
    expect(first.started).toBe(1);
    // Source -> fade -> (spatial low-pass), plus a send on to the hall reverb.
    expect(first.connections).toHaveLength(1);
    expect(audio.getBeatPhase().playing).toBe(true);

    audio.setStageShow(show(3, 'OPENING'));
    await audio.samplesReady();
    expect(audio.getMusicTrack()).toBe(`${MUSIC}golden-ballad.mp3`);
    // The old track is faded and told to stop, not cut.
    expect(first.stops.length).toBeGreaterThan(0);
    expect(first.stops[0]).toBeGreaterThan(1);
    const second = musicLoops().at(-1)!;
    expect(second).not.toBe(first);
    expect(second.buffer!.url).toBe(`${MUSIC}golden-ballad.mp3`);
    expect(soloLoops().at(-1)?.buffer!.url).toBe(`${MUSIC}golden-ballad-solo.mp3`);

    audio.setStageShow(show(1, 'SOLO'));
    await audio.samplesReady();
    expect(audio.getMusicTrack()).toBe(`${MUSIC}coffee-black.mp3`);
    expect(audio.getBeatPhase().bpm).toBe(TRACK_META[`${MUSIC}coffee-black.mp3`]!.bpm);
    // A recording carries no stem: the brass solo is the mix, not a clashing overlay.
    expect(soloLoops().filter((s) => s.stops.length === 0)).toHaveLength(0);

    // Quartet and trio each have their own distinct recordings.
    audio.setStageShow(show(0, 'OPENING'));
    await audio.samplesReady();
    expect(audio.getMusicTrack()).toBe(`${MUSIC}bar-jazz.mp3`);
    const quartetCount = musicLoops().length;
    audio.setStageShow(show(2, 'SOLO'));
    await audio.samplesReady();
    expect(musicLoops()).toHaveLength(quartetCount + 1);
    expect(audio.getMusicTrack()).toBe(`${MUSIC}acoustic-jazz.mp3`);
    audio.dispose();
  });

  it('keeps only the room at the interval, and brings the track back after it', async () => {
    serveAudio();
    const { ctx, audio, musicLoops, started } = await boot();
    audio.setStageShow(show(1, 'OPENING'));
    await audio.samplesReady();
    expect(audio.getMusicTrack()).toBe(`${MUSIC}coffee-black.mp3`);
    const playing = musicLoops().at(-1)!;

    audio.setStageShow(show(1, 'INTERMISSION'));
    expect(audio.getMusicTrack()).toBeNull();
    expect(playing.stops.length).toBeGreaterThan(0);
    expect(audio.getArrangement().resting).toBe(true);
    // The clock keeps running so performers stay in time, and the murmur is scheduled.
    const quiet = started();
    for (let i = 0; i < 40; i++) {
      ctx.currentTime += 0.2;
      vi.advanceTimersByTime(200);
    }
    expect(started()).toBeGreaterThan(quiet);
    expect(audio.getBeatPhase().playing).toBe(true);
    // Nothing new starts at the interval (House Lounge, then Coffee Black, have already played).
    expect(musicLoops()).toHaveLength(2);

    audio.setStageShow(show(1, 'ENCORE'));
    expect(audio.getMusicTrack()).toBe(`${MUSIC}coffee-black.mp3`);
    expect(musicLoops()).toHaveLength(3);
    audio.dispose();
  });

  it('stops the track cleanly on mute, keeps floor ambience independent of music mute, and starts afresh on unmute', async () => {
    serveAudio();
    const { audio, musicLoops, ambienceLoops } = await boot();
    const first = musicLoops()[0]!;
    const bed = ambienceLoops()[0]!;
    expect(bed).toBeDefined();

    audio.setMusicMuted(true);
    expect(audio.getMusicTrack()).toBeNull();
    expect(first.stops.length).toBeGreaterThan(0);
    // Floor ambience continues when only music is muted.
    expect(bed.stops).toHaveLength(0);
    vi.advanceTimersByTime(3000);
    audio.setMusicMuted(false);
    await audio.samplesReady();
    expect(audio.getMusicTrack()).toBe(`${MUSIC}house-lounge.mp3`);
    expect(musicLoops()).toHaveLength(2);
    expect(musicLoops()[1]!.started).toBe(1);
    // The first source stayed stopped: no ghost second voice.
    expect(first.started).toBe(1);

    audio.setMuted(true);
    expect(audio.getMusicTrack()).toBeNull();
    expect(musicLoops()[1]!.stops.length).toBeGreaterThan(0);
    expect(bed.stops.length).toBeGreaterThan(0);
    audio.setMuted(false);
    expect(musicLoops()).toHaveLength(3);
    audio.dispose();
    expect(audio.getMusicTrack()).toBeNull();
  });

  it('falls back to the synth band while a track has not decoded, then swaps it in', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const fetcher = vi.fn(async (url: string) => {
      if (url.includes('/music/')) await gate;
      return { ok: true, status: 200, arrayBuffer: async () => ({ url }) };
    });
    vi.stubGlobal('fetch', fetcher);
    const fake = context({ decode: true });
    const audio = createNoirAudio(() => fake.ctx as unknown as AudioContext);
    audio.unlockFromGesture();
    const before = fake.started();
    for (let i = 0; i < 40; i++) {
      fake.ctx.currentTime += 0.2;
      vi.advanceTimersByTime(200);
    }
    // Synth voices are playing while the file is still on its way.
    expect(fake.started()).toBeGreaterThan(before);
    expect(audio.getMusicTrack()).toBeNull();
    expect(audio.getBeatPhase().playing).toBe(true);

    release();
    await audio.samplesReady();
    expect(audio.getMusicTrack()).toBe(`${MUSIC}house-lounge.mp3`);
    audio.dispose();
  });

  it('drops decoded audio with a closed context and reloads on the next one', async () => {
    const fetcher = serveAudio();
    const first = context({ decode: true });
    const second = context({ decode: true });
    const contexts = [first, second];
    const audio = createNoirAudio(() => contexts.shift()!.ctx as unknown as AudioContext);
    audio.unlockFromGesture();
    await audio.samplesReady();
    const loaded = fetcher.mock.calls.length;
    expect(audio.getMusicTrack()).toBe(`${MUSIC}house-lounge.mp3`);

    first.ctx.state = 'closed';
    audio.unlockFromGesture();
    await audio.samplesReady();
    expect(fetcher.mock.calls.length).toBe(loaded * 2);
    // The new context has its own decoded buffers and its own recording playing.
    expect(second.real().length + second.loops().length).toBeGreaterThan(0);
    expect(audio.getMusicTrack()).toBe(`${MUSIC}house-lounge.mp3`);
    audio.dispose();
  });
});

describe('server resilience helpers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('gives up on a house that never answers', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('down'));
    vi.stubGlobal('fetch', fetcher);
    await expect(wakeServer('http://x', { attempts: 3, delayMs: 0 })).resolves.toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('proves the wallet is mine with the session token', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ bankroll: 2500, granted: 2500 }),
    });
    vi.stubGlobal('fetch', fetcher);
    await requestHouseReload('me', 'http://x', { sessionToken: 't' });
    expect(fetcher).toHaveBeenLastCalledWith('http://x/api/economy/me/reload', {
      method: 'POST',
      headers: { 'x-session-token': 't' },
    });
    await requestHouseReload('me', 'http://x');
    expect(fetcher).toHaveBeenLastCalledWith('http://x/api/economy/me/reload', { method: 'POST' });
  });
});
