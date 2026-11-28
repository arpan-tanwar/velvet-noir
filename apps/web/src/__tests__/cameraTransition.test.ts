import { describe, expect, it } from 'vitest';
import {
  TRANSITION_MS,
  ViewTransition,
  cubicBezier,
  easeNoir,
  frameAtDepth,
  lerpCamera,
} from '../canvas/FirstPersonView';

describe('cubic-bezier easing', () => {
  it('pins endpoints, matches linear control points and is monotonic', () => {
    expect(easeNoir(0)).toBe(0);
    expect(easeNoir(1)).toBe(1);
    expect(easeNoir(0.5)).toBeCloseTo(0.5, 5);
    const linear = cubicBezier(1 / 3, 1 / 3, 2 / 3, 2 / 3);
    expect(linear(0.27)).toBeCloseTo(0.27, 5);
    let previous = 0;
    for (let t = 0; t <= 1; t += 0.01) {
      const value = easeNoir(t);
      expect(value).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = value;
    }
  });
});

describe('camera interpolation', () => {
  it('pans linearly and zooms geometrically', () => {
    const from = { x: 0, y: 100, zoom: 1 };
    const to = { x: 200, y: 300, zoom: 4 };
    expect(lerpCamera(from, to, 0)).toEqual(from);
    expect(lerpCamera(from, to, 1)).toEqual(to);
    expect(lerpCamera(from, to, 0.5)).toEqual({ x: 100, y: 200, zoom: 2 });
  });

  it('swaps layers behind a closed iris at the midpoint', () => {
    expect(frameAtDepth(0)).toMatchObject({ layer: 'floor', floorZoomMix: 0, iris: 1 });
    expect(frameAtDepth(0.4999).iris).toBeLessThan(0.001);
    expect(frameAtDepth(0.5)).toMatchObject({ layer: 'stage', floorZoomMix: 1, iris: 0 });
    expect(frameAtDepth(1)).toMatchObject({ layer: 'stage', iris: 1, stageScale: 1 });
  });
});

describe('ViewTransition', () => {
  it('takes 550ms to sit down and 550ms to stand up', () => {
    expect(TRANSITION_MS).toBe(550);
    const view = new ViewTransition();
    expect(view.sample(0)).toMatchObject({ depth: 0, settled: true });

    view.moveTo('FIRST_PERSON_TABLE', 1000);
    expect(view.target).toBe('FIRST_PERSON_TABLE');
    expect(view.sample(1000).depth).toBe(0);
    expect(view.sample(1275).depth).toBeCloseTo(0.5, 4);
    expect(view.sample(1549).settled).toBe(false);
    expect(view.sample(1550)).toMatchObject({ depth: 1, settled: true, layer: 'stage' });

    view.moveTo('ISOMETRIC_FLOOR', 2000);
    expect(view.sample(2275).depth).toBeCloseTo(0.5, 4);
    expect(view.sample(2550)).toMatchObject({ depth: 0, settled: true, layer: 'floor' });
  });

  it('reverses mid-flight without jumping', () => {
    const view = new ViewTransition();
    view.moveTo('FIRST_PERSON_TABLE', 0);
    const midway = view.sample(200).depth;
    view.moveTo('ISOMETRIC_FLOOR', 200);
    expect(view.sample(200).depth).toBeCloseTo(midway, 9);
    expect(view.sample(200 + TRANSITION_MS * midway).depth).toBeCloseTo(0, 9);
  });

  it('ignores repeated requests for the same target', () => {
    const view = new ViewTransition();
    view.moveTo('FIRST_PERSON_TABLE', 0);
    view.moveTo('FIRST_PERSON_TABLE', 300);
    expect(view.sample(TRANSITION_MS).depth).toBe(1);
  });
});
