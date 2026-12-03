import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { canRenderWebGL, IntroCutscene, IntroStoryboard } from '../components/IntroCutscene';
import * as THREE from 'three';
import { INTRO_CUE_NAMES } from '../audio/noirAudio';
import {
  beatIndexAt,
  beatProgress,
  billAt,
  blipsBetween,
  CHAPTER_NUMERALS,
  CRATE,
  cuesBetween,
  CUTS,
  DOOR_Z,
  enterAfterIntro,
  INTRO_BEATS,
  INTRO_CUES,
  INTRO_SECONDS,
  INTRO_SEEN_KEY,
  LAMP_HEAD,
  LETTERS_PER_BLIP,
  LINE_DELAY,
  LINE_HOLD,
  LOOSE_BILLS,
  markIntroSeen,
  MOMENTS,
  RELEASE_POINT,
  revealedChars,
  shouldPlayIntro,
  speakerName,
  stageAt,
  typeRate,
} from '../components/introScript';
import { LobbyGate } from '../components/LobbyGate';
import { clampArmPose, createProxyRig, shoulderQuaternion, upperArmDirection } from '../three/characterModels';
import { INTRO_ARM_POSES, INTRO_PERFORMANCES, introFov } from '../three/IntroScene3D';

function memory(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('opening story script', () => {
  it('runs five contiguous chapters over about twenty-one seconds, four to five seconds each', () => {
    expect(INTRO_BEATS.map((b) => b.id)).toEqual(['alley', 'collected', 'ultimatum', 'last-stake', 'into-house']);
    expect(INTRO_BEATS.map((b) => b.title)).toEqual(['The Alley', 'Collected', 'The Ultimatum', 'Last Stake', 'Into the Velvet Noir']);
    expect(INTRO_BEATS[0]!.start).toBe(0);
    for (let i = 1; i < INTRO_BEATS.length; i++) expect(INTRO_BEATS[i]!.start).toBe(INTRO_BEATS[i - 1]!.end);
    expect(INTRO_BEATS.at(-1)!.end).toBe(INTRO_SECONDS);
    expect(INTRO_SECONDS).toBeGreaterThanOrEqual(21);
    expect(INTRO_SECONDS).toBeLessThanOrEqual(22);
    expect(INTRO_BEATS.map((b) => [b.start, b.end])).toEqual([
      [0, 4.2],
      [4.2, 9.0],
      [9.0, 13.5],
      [13.5, 18.0],
      [18.0, 21.5],
    ]);
    for (const beat of INTRO_BEATS) expect(beat.end - beat.start).toBeGreaterThanOrEqual(3.5);
    expect(CHAPTER_NUMERALS).toHaveLength(INTRO_BEATS.length);
  });

  it('tells the debt, the shakedown and the ledger run in five lines', () => {
    expect(INTRO_BEATS.map((b) => b.speaker)).toEqual(['collector', 'collector', 'collector', 'player', 'player']);
    expect(INTRO_BEATS[0]!.line).toBe('Twelve grand overdue. Six weeks late. Empty your coat—every last note on you.');
    expect(INTRO_BEATS[1]!.line).toBe('Barely covers half the vig. Everything else you’ve got sits sealed on our Velvet Ledger inside.');
    expect(INTRO_BEATS[2]!.line).toBe('The house fronts you 10,000 in chips and N$25. Win twelve grand on top of it by dawn.');
    expect(INTRO_BEATS[3]!.line).toBe('Last house stake on the book. One midnight run across nine games—clear the Velvet Ledger clean.');
    expect(INTRO_BEATS[4]!.line).toBe('Midnight starts now. Time to settle the ledger.');
    for (const beat of INTRO_BEATS) expect(beat.line).not.toMatch(/last money|lose it all/i);
  });

  it('names the speaker on the plate, with YOU for a blank alias', () => {
    expect(speakerName('collector', 'Velvet Fox')).toBe('THE COLLECTOR');
    expect(speakerName('player', 'Velvet Fox')).toBe('VELVET FOX');
    expect(speakerName('player', '   ')).toBe('YOU');
  });

  it('finds the beat on screen at any moment', () => {
    expect(beatIndexAt(-1)).toBe(0);
    expect(beatIndexAt(0)).toBe(0);
    expect(beatIndexAt(4.19)).toBe(0);
    expect(beatIndexAt(4.2)).toBe(1);
    expect(beatIndexAt(10)).toBe(2);
    expect(beatIndexAt(15)).toBe(3);
    expect(beatIndexAt(18)).toBe(4);
    expect(beatIndexAt(99)).toBe(4);
    expect(beatProgress(0, 2.1)).toBeCloseTo(0.5);
    expect(beatProgress(1, 2.1)).toBe(0);
    expect(beatProgress(4, 30)).toBe(1);
  });

  it('types every line out at a readable pace, with time left to read the end', () => {
    for (const beat of INTRO_BEATS) {
      expect(revealedChars(beat, beat.start)).toBe(0);
      expect(revealedChars(beat, beat.start + LINE_DELAY + 0.1)).toBeGreaterThan(0);
      // The whole line rests on screen for the hold before the cut.
      expect(revealedChars(beat, beat.end - LINE_HOLD + 0.01)).toBe(beat.line.length);
      expect(typeRate(beat)).toBeGreaterThanOrEqual(24);
      expect(typeRate(beat)).toBeLessThanOrEqual(34);
      // Monotonic: the text never shrinks.
      let last = 0;
      for (let t = beat.start; t < beat.end; t += 0.05) {
        const shown = revealedChars(beat, t);
        expect(shown).toBeGreaterThanOrEqual(last);
        last = shown;
      }
    }
  });

  it('murmurs one syllable for every third letter or digit, never on spaces or punctuation', () => {
    expect(LETTERS_PER_BLIP).toBe(3);
    expect(blipsBetween('abc def', 0, 7)).toBe(2);
    expect(blipsBetween('abc def', 0, 1)).toBe(1);
    expect(blipsBetween('abc def', 1, 4)).toBe(0);
    expect(blipsBetween('abc def', 4, 5)).toBe(1);
    expect(blipsBetween('—… ,.', 0, 6)).toBe(0);
    for (const beat of INTRO_BEATS) {
      const letters = beat.line.replace(/[^\p{L}\p{N}]/gu, '').length;
      // Swept frame by frame, as the strip reveals it.
      let total = 0;
      let shown = 0;
      let peak = 0;
      for (let t = beat.start; t <= beat.end; t += 1 / 60) {
        const next = revealedChars(beat, t);
        const blips = blipsBetween(beat.line, shown, next);
        total += blips;
        peak = Math.max(peak, blips);
        shown = next;
      }
      expect(total).toBe(Math.ceil(letters / 3));
      // At most one syllable a frame: the voice never stacks up into a buzz.
      expect(peak).toBeLessThanOrEqual(1);
    }
  });

  it('fires each sound cue exactly once as the clock sweeps through, in story order', () => {
    const fired: string[] = [];
    let last = 0;
    for (let t = 0; t <= INTRO_SECONDS; t += 1 / 30) {
      fired.push(...cuesBetween(last, t));
      last = t;
    }
    fired.push(...cuesBetween(last, INTRO_SECONDS));
    expect(fired).toEqual(INTRO_CUES.map(([, cue]) => cue));
    const at = (cue: string) => INTRO_CUES.find(([, c]) => c === cue)![0];
    expect(at('latchOpen')).toBeLessThan(INTRO_BEATS[1]!.start);
    expect(at('cashSnatch')).toBeGreaterThanOrEqual(MOMENTS.cashRelease);
    expect(at('chipsDrop')).toBeGreaterThan(at('cashSnatch'));
    expect(at('briefcaseSnap')).toBeGreaterThan(at('chipsDrop'));
    expect(at('briefcaseSnap')).toBeLessThan(INTRO_BEATS[2]!.start);
    expect(cuesBetween(INTRO_BEATS[3]!.start, INTRO_BEATS[4]!.start)).toEqual(expect.arrayContaining(['doorOpen', 'jazzSpill']));
    // Every cue the story uses is one the audio engine knows.
    for (const [, cue] of INTRO_CUES) expect(INTRO_CUE_NAMES).toContain(cue);
  });
});

describe('opening story choreography', () => {
  it('opens the case on the crate, takes the cash and the chips into it, then snaps it shut', () => {
    // Chapter 1: carried in, set down, opened.
    expect(stageAt(1).briefcase).toEqual({ carry: 1, lid: 0 });
    expect(stageAt(MOMENTS.caseDown[1]).briefcase.carry).toBe(0);
    expect(stageAt(4).briefcase.lid).toBe(1);
    // Chapter 2: the wad goes in, then the chips, then the lid comes down hard.
    expect(stageAt(MOMENTS.cashRelease - 0.01).wadDrop).toBe(0);
    expect(stageAt(MOMENTS.cashLand).wadDrop).toBe(1);
    expect(stageAt(MOMENTS.chipsRelease - 0.01).chipsDrop).toBe(0);
    expect(stageAt(MOMENTS.chipsLand).chipsDrop).toBe(1);
    expect(stageAt(MOMENTS.chipsLand).briefcase.lid).toBe(1);
    expect(stageAt(MOMENTS.caseShut[1]).briefcase.lid).toBe(0);
    // Lifted away by the handle, still shut, and carried off in chapter 3.
    expect(stageAt(MOMENTS.caseLift[1]).briefcase).toEqual({ carry: 1, lid: 0 });
    expect(stageAt(12).briefcase).toEqual({ carry: 1, lid: 0 });
  });

  it('shakes loose bills that flutter down: two into the case, the rest into the gutter', () => {
    expect(LOOSE_BILLS).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < LOOSE_BILLS; i++) {
      expect(billAt(i, MOMENTS.cashRelease - 0.05).visible).toBe(false);
      const falling = billAt(i, MOMENTS.cashRelease + 0.5);
      expect(falling.position[1]).toBeLessThanOrEqual(RELEASE_POINT[1] + 1e-6);
      const landed = billAt(i, MOMENTS.cashRelease + 3);
      // Lying flat once landed.
      expect(Math.abs(landed.rotation[0])).toBeLessThan(1e-6);
      expect(Math.abs(landed.rotation[2])).toBeLessThan(1e-6);
      for (let t = MOMENTS.cashRelease; t < INTRO_SECONDS; t += 0.1) {
        const b = billAt(i, t);
        for (const v of [...b.position, ...b.rotation]) expect(Number.isFinite(v)).toBe(true);
        expect(b.position[1]).toBeGreaterThan(0);
      }
    }
    const inCase = Array.from({ length: LOOSE_BILLS }, (_, i) => billAt(i, MOMENTS.caseShut[1] + 0.1).visible);
    expect(inCase.filter((v) => !v)).toHaveLength(2);
    expect(billAt(0, MOMENTS.cashRelease + 1).position[1]).toBeCloseTo(CRATE.top + 0.052, 2);
  });

  it('brings the creditors into the lamplight, then sends them off into the fog', () => {
    const start = stageAt(0.1);
    const set = stageAt(3);
    // They start in the dark, well away from the crate under the lamp.
    expect(Math.hypot(start.collector.x - CRATE.x, start.collector.z - CRATE.z)).toBeGreaterThan(2);
    expect(Math.hypot(set.collector.x - LAMP_HEAD[0], set.collector.z - LAMP_HEAD[2])).toBeLessThan(1.2);
    expect(stageAt(1).collector.walk).toBeGreaterThan(0.5);
    expect(set.collector.walk).toBe(0);
    // The collector faces the player across the crate; the player faces back.
    expect(set.collector.x).toBeLessThan(set.player.x);
    expect(Math.sin(set.player.yaw)).toBeGreaterThan(0.8); // facing -x
    expect(Math.sin(set.collector.yaw)).toBeLessThan(-0.8); // facing +x
    // Chapter 3: they walk out down the alley, and are gone by chapter 4.
    expect(stageAt(12).collector.walk).toBe(1);
    expect(stageAt(12).enforcer.walk).toBe(1);
    expect(stageAt(13.4).collector.z).toBeGreaterThan(4);
    expect(stageAt(13.4).enforcer.z).toBeGreaterThan(3.5);
    expect(stageAt(13.4).creditorsVisible).toBe(true);
    expect(stageAt(14).creditorsVisible).toBe(false);
  });

  it('keeps the last chip in hand from chapter 3 until it is pocketed in chapter 5', () => {
    expect(stageAt(MOMENTS.leftover[0] - 0.05).leftoverVisible).toBe(false);
    expect(stageAt(14).leftoverVisible).toBe(true);
    expect(stageAt(17.9).leftoverVisible).toBe(true);
    expect(stageAt(19).leftoverVisible).toBe(false);
  });

  it('cuts between deliberate shots, then tracks the player through the opening doors', () => {
    // Establishing: high and wide, pushing in.
    expect(stageAt(0).camera.position[1]).toBeGreaterThan(2);
    expect(stageAt(0).camera.position[2]).toBeGreaterThan(5);
    expect(stageAt(4.1).camera.position[2]).toBeLessThan(stageAt(0).camera.position[2] - 2);
    // A hard cut into the two-shot.
    const before = stageAt(4.19).camera.position;
    const after = stageAt(4.2).camera.position;
    expect(Math.hypot(before[0] - after[0], before[1] - after[1], before[2] - after[2])).toBeGreaterThan(0.5);
    // The reverse is low, from the doors' side of the action.
    expect(stageAt(9.5).camera.position[1]).toBeLessThan(0.9);
    expect(stageAt(9.5).camera.position[2]).toBeLessThan(stageAt(9.5).player.z);
    // The hero close-up is tighter than the establishing lens and in front of the player.
    expect(stageAt(14).camera.lens).toBeLessThan(1);
    expect(stageAt(14).camera.position[2]).toBeLessThan(stageAt(14).player.z);
    // It swings round behind them as the doors open, and keeps tracking behind.
    expect(stageAt(17.9).camera.position[2]).toBeGreaterThan(stageAt(17.9).player.z);
    expect(stageAt(20).camera.position[2]).toBeGreaterThan(stageAt(20).player.z);
    // The doors open in chapter 4, the player walks in during chapter 5.
    expect(stageAt(15).doorsOpen).toBe(0);
    expect(stageAt(17.2).doorsOpen).toBe(1);
    const end = stageAt(INTRO_SECONDS);
    expect(stageAt(17).player.walk).toBe(0);
    expect(end.player.walk).toBe(1);
    expect(end.player.z).toBeLessThan(DOOR_Z + 1.5);
    expect(end.doorGlow).toBeGreaterThan(stageAt(1).doorGlow);
    expect(stageAt(1).fade).toBe(0);
    expect(end.fade).toBe(1);
  });

  it('dips to black across each hard cut, and only there', () => {
    expect(CUTS).toEqual([4.2, 9.0, 13.5]);
    for (const at of CUTS) expect(stageAt(at).cut).toBeGreaterThan(0.85);
    for (const t of [2, 6.6, 11, 15.5, 18, 20]) expect(stageAt(t).cut).toBe(0);
  });

  it('widens the lens on an upright phone instead of cropping the cast', () => {
    expect(introFov(1280 / 544)).toBe(34);
    const phone = introFov(390 / 600);
    expect(phone).toBeGreaterThan(60);
    expect(phone).toBeLessThanOrEqual(85);
    // Horizontal coverage on the phone matches the 56 degree floor.
    const across = 2 * Math.atan(Math.tan((phone * Math.PI) / 360) * (390 / 600));
    expect((across * 180) / Math.PI).toBeCloseTo(56, 0);
  });

  it('keeps every mark finite across the whole story', () => {
    for (let t = 0; t <= INTRO_SECONDS; t += 0.05) {
      const s = stageAt(t);
      const values = [
        s.player.x, s.player.z, s.player.yaw, s.player.walk, s.collector.x, s.collector.z, s.collector.yaw,
        s.enforcer.x, s.enforcer.z, s.enforcer.yaw, ...s.camera.position, ...s.camera.look, s.camera.lens,
        s.briefcase.carry, s.briefcase.lid, s.wadDrop, s.chipsDrop, s.doorsOpen, s.doorGlow, s.lampKey, s.cut, s.fade,
      ];
      for (const v of values) expect(Number.isFinite(v)).toBe(true);
      // The camera never looks at itself.
      const [px, py, pz] = s.camera.position;
      const [lx, ly, lz] = s.camera.look;
      expect(Math.hypot(px - lx, py - ly, pz - lz)).toBeGreaterThan(0.3);
    }
  });
});

describe('opening story anatomy', () => {
  const OUT = 0.16; // the rig's built-in rest splay
  /** Upper arm direction in figure space for a posed shoulder, including the rest splay. */
  const upperArm = (shoulder: THREE.Object3D, side: -1 | 1) =>
    new THREE.Vector3(side * Math.sin(OUT), -Math.cos(OUT), 0).applyQuaternion(shoulder.quaternion);

  it('keeps every named arm pose inside human limits, with no arm lifted out sideways', () => {
    for (const [name, pose] of Object.entries(INTRO_ARM_POSES)) {
      expect(clampArmPose(pose), name).toEqual({ spread: 0, turn: 0, wrist: 0, palm: 0, ...pose });
      const side = name.endsWith('_L') ? -1 : 1;
      const joint = new THREE.Object3D();
      joint.quaternion.copy(shoulderQuaternion(pose, side));
      const dir = upperArm(joint, side);
      // Outward (sideways) reach of the upper arm stays well short of a T-pose.
      expect(dir.x * side, name).toBeLessThan(0.75);
      expect(upperArmDirection(shoulderQuaternion(pose, side)).length()).toBeCloseTo(1);
    }
  });

  it('never strikes a T-pose or bends an elbow backward, frame by frame, for the whole cast', () => {
    const rigs = { player: createProxyRig(), collector: createProxyRig(), enforcer: createProxyRig() };
    for (let t = 0; t <= INTRO_SECONDS; t += 0.05) {
      for (const [who, rig] of Object.entries(rigs) as Array<[keyof typeof rigs, ReturnType<typeof createProxyRig>]>) {
        // Each frame starts from rest, as the figure's own life does.
        for (const arm of rig.arms) for (const j of [arm.shoulder, arm.elbow, arm.hand]) j?.rotation.set(0, 0, 0);
        rig.body?.rotation.set(0, 0, 0);
        rig.head?.rotation.set(0, 0, 0);
        INTRO_PERFORMANCES[who](rig, t);
        rig.arms.forEach((arm, i) => {
          const side = i === 0 ? -1 : 1;
          const dir = upperArm(arm.shoulder!, side);
          const label = `${who} ${i ? 'right' : 'left'} arm at ${t.toFixed(2)}s`;
          expect(dir.x * side, label).toBeLessThan(0.75);
          // Never raised above the shoulder line sideways or behind.
          expect(dir.y > 0 && dir.z > -0.3, label).toBe(false);
          expect(arm.elbow!.rotation.x, label).toBeGreaterThanOrEqual(0);
        });
      }
    }
  });

  it('swings walking arms forward and back only, hanging close to the coat', () => {
    const rig = createProxyRig();
    const walker = Object.entries(INTRO_PERFORMANCES).find(([who]) => who === 'collector')![1];
    for (let t = 10.5; t < 13.4; t += 0.02) {
      for (const arm of rig.arms) for (const j of [arm.shoulder, arm.elbow, arm.hand]) j?.rotation.set(0, 0, 0);
      walker(rig, t);
      rig.arms.forEach((arm, i) => {
        const side = i === 0 ? -1 : 1;
        const dir = upperArm(arm.shoulder!, side);
        // Mostly down, a modest swing fore and aft, and no horizontal poke.
        expect(dir.y).toBeLessThan(-0.85);
        expect(Math.abs(dir.x)).toBeLessThan(0.35);
      });
    }
  });
});

describe('first-time entry', () => {
  it('plays once per device, then remembers', () => {
    const storage = memory();
    expect(shouldPlayIntro(storage, '')).toBe(true);
    markIntroSeen(storage);
    expect(storage.data.get(INTRO_SEEN_KEY)).toBe('1');
    expect(shouldPlayIntro(storage, '')).toBe(false);
  });

  it('never plays without storage, with broken storage, or on the smoke run', () => {
    expect(shouldPlayIntro(null, '')).toBe(false);
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(shouldPlayIntro(broken, '')).toBe(false);
    expect(() => markIntroSeen(broken)).not.toThrow();
    expect(shouldPlayIntro(memory(), '?smoke')).toBe(false);
    expect(shouldPlayIntro(memory(), '?room=ABC123&nointro')).toBe(false);
    expect(shouldPlayIntro(memory(), '?room=ABC123')).toBe(true);
  });

  it('holds the entry until the story ends the first time, and goes straight in after', () => {
    const storage = memory();
    const enter = vi.fn();
    let pending: (() => void) | null = null;
    const shown = enterAfterIntro(enter, (then) => (pending = then), storage, '');
    expect(shown).toBe(true);
    expect(enter).not.toHaveBeenCalled();
    // The cutscene finishing (or being skipped) marks it seen and runs the entry.
    markIntroSeen(storage);
    pending!();
    expect(enter).toHaveBeenCalledTimes(1);

    const show = vi.fn();
    expect(enterAfterIntro(enter, show, storage, '')).toBe(false);
    expect(show).not.toHaveBeenCalled();
    expect(enter).toHaveBeenCalledTimes(2);
  });
});

describe('opening story overlay', () => {
  it('has no WebGL on the server, so the storyboard stands in', () => {
    expect(canRenderWebGL()).toBe(false);
    const html = renderToStaticMarkup(
      h(IntroCutscene, { displayName: 'Velvet Fox', avatarPreset: 'widow', seed: 'vn-1', onDone: () => undefined })
    );
    expect(html).toContain('data-testid="intro-storyboard"');
    expect(html).not.toContain('<canvas');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Skip ›');
    expect(html).toContain('Sound');
    expect(html).toContain('THE COLLECTOR');
    expect(html).toContain('intro__speaker--collector');
    expect(html).toContain('The Alley');
    // The chapter card, the lens vignette and the cut dip over the picture.
    expect(html).toContain('intro__card');
    expect(html).toContain('Chapter I<');
    expect(html).toContain('intro__vignette');
    expect(html).toContain('intro__cut');
    // Five progress segments, one per chapter.
    expect(html.match(/class="intro__seg"/g)).toHaveLength(5);
  });

  it('draws the cast, the case and the cash in every beat of the storyboard', () => {
    for (let beat = 0; beat < INTRO_BEATS.length; beat++) {
      const html = renderToStaticMarkup(h(IntroStoryboard, { beat }));
      expect(html).toContain(`introboard--beat-${beat}`);
      expect(html).toContain('Velvet Noir');
      expect(html.match(/introboard__figure/g)).toHaveLength(3);
      expect(html).toContain('introboard__case');
      expect(html).toContain('introboard__cash');
      expect(html).toContain('introboard__chip');
    }
  });
});

describe('main menu', () => {
  it('shows the dossier, the likeness cards, consent and the story button', () => {
    const html = renderToStaticMarkup(h(LobbyGate));
    expect(html).toContain('gate__crest');
    expect(html).toContain('18+');
    expect(html).toContain('Zero real money · 9 Classic Games · Live Jazz Lounge · Dual Virtual Currencies');
    expect(html).toContain('Watch Opening Story');
    for (const preset of ['inspector', 'widow', 'broker', 'drifter']) expect(html).toContain(`>${preset}<`);
    expect(html).toContain('gate__age');
    expect(html).toContain('Public casino');
    expect(html).toContain('Solo House');
    // The story waits for a press: nothing plays on first paint.
    expect(html).not.toContain('class="intro"');
  });
});
