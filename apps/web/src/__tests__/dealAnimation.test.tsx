import ReactThreeTestRenderer from '@react-three/test-renderer';
import { useRef } from 'react';
import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { useDealIn, type Vec3Tuple } from '../three/primitives';

const REST: Vec3Tuple = [1, 0.8, 1];
const SHOE: Vec3Tuple = [0, 1, 0];

function Probe({ from, delay = 0 }: { from?: Vec3Tuple; delay?: number }) {
  const outer = useRef<THREE.Group>(null);
  const flipper = useRef<THREE.Group>(null);
  useDealIn(outer, flipper, REST, 0, false, from, delay);
  return (
    <group ref={outer} position={REST}>
      <group ref={flipper} />
    </group>
  );
}

describe('card deal animation', () => {
  // The table passes `from` only on the render where the card is dealt.
  it.each([0, 0.3])('lands on the felt when re-rendered mid-flight (delay %s)', async (delay) => {
    const renderer = await ReactThreeTestRenderer.create(<Probe from={SHOE} delay={delay} />);
    await ReactThreeTestRenderer.act(() => renderer.advanceFrames(2, 0.05));
    await renderer.update(<Probe delay={delay} />);
    await ReactThreeTestRenderer.act(() => renderer.advanceFrames(40, 0.05));
    const card = renderer.scene.children[0].instance as THREE.Group;
    expect(card.position.toArray()).toEqual(REST);
    expect(card.visible).toBe(true);
    await renderer.unmount();
  });
});
