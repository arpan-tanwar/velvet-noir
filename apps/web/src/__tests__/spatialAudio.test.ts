import { describe, expect, it, vi } from 'vitest';
import { createNoirAudio, spatialMix } from '../audio/noirAudio';
import { joystickVector, takeLook, touchInput } from '../three/touchInput';
import { BAR, SPAWN, STAGE } from '../three/world/layout';

function spyContext() {
  const gains: Array<{ value: number; targets: number[] }> = [];
  const param = () => {
    const p = {
      value: 0,
      targets: [] as number[],
      setValueAtTime: () => undefined,
      exponentialRampToValueAtTime: () => undefined,
      setTargetAtTime: (v: number) => void p.targets.push(v),
    };
    return p;
  };
  let sources = 0;
  const node = () => {
    const gain = param();
    gains.push(gain);
    return {
      connect: () => undefined,
      disconnect: () => undefined,
      start: () => void sources++,
      stop: () => undefined,
      gain,
      frequency: param(),
      detune: param(),
      Q: param(),
      delayTime: param(),
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    };
  };
  const ctx = {
    currentTime: 0,
    sampleRate: 800,
    state: 'running',
    destination: {},
    resume: () => Promise.resolve(),
    close: () => Promise.resolve(),
    createGain: node,
    createOscillator: node,
    createBiquadFilter: node,
    createBufferSource: node,
    createConvolver: node,
    createDynamicsCompressor: node,
    createDelay: node,
    createBuffer: (_c: number, length: number) => {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
  };
  return { ctx, gains, started: () => sources };
}

describe('spatial attenuation', () => {
  it('warms the band near the stage and softens it across the hall', () => {
    const near = spatialMix(STAGE.x, STAGE.z + 2);
    const far = spatialMix(15, 12);
    expect(near.music).toBeGreaterThan(far.music);
    expect(near.brightness).toBeGreaterThan(far.brightness * 3);
    expect(far.music).toBeGreaterThan(0.3);
    expect(spatialMix(STAGE.x, STAGE.z + 2, true).music).toBeLessThan(near.music);
  });

  it('fades the bar ambience in only close to the counter', () => {
    expect(spatialMix(BAR.x - 1.4, BAR.z + 3).bar).toBeCloseTo(1, 5);
    expect(spatialMix(BAR.x - 6, BAR.z).bar).toBeGreaterThan(0);
    expect(spatialMix(BAR.x - 6, BAR.z).bar).toBeLessThan(0.5);
    expect(spatialMix(STAGE.x, STAGE.z).bar).toBe(0);
    expect(spatialMix(SPAWN.x, SPAWN.z).bar).toBe(0);
  });

  it('is safe before the first gesture and then steers the live graph', () => {
    vi.useFakeTimers();
    const { ctx, gains, started } = spyContext();
    const audio = createNoirAudio(() => ctx as unknown as AudioContext);
    audio.setListenerPose(BAR.x - 1, BAR.z, false);
    expect(gains).toHaveLength(0);
    audio.unlockFromGesture();
    const want = spatialMix(STAGE.x, STAGE.z);
    audio.setListenerPose(STAGE.x, STAGE.z, false);
    expect(gains.some((g) => g.targets.includes(want.music))).toBe(true);
    for (const name of ['toast', 'wheel', 'spin'] as const) {
      const before = started();
      audio.play(name);
      expect(started()).toBeGreaterThan(before);
    }
    audio.dispose();
    vi.useRealTimers();
  });
});

describe('touch input', () => {
  it('maps the stick to walking, with a dead zone and a clamped knob', () => {
    expect(joystickVector(0, -50, 50)).toMatchObject({ forward: 1, strafe: 0 });
    expect(joystickVector(2, 2, 50)).toMatchObject({ forward: 0, strafe: 0 });
    const far = joystickVector(300, 0, 50);
    expect(far).toMatchObject({ strafe: 1, knobX: 50, knobY: 0 });
  });

  it('hands each look drag to exactly one frame', () => {
    touchInput.lookX = 12;
    touchInput.lookY = -4;
    expect(takeLook()).toEqual({ x: 12, y: -4 });
    expect(takeLook()).toEqual({ x: 0, y: 0 });
  });
});
