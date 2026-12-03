import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { parseGlbBuffer } from '../three/assetLoader';
import { CASINO_ASSET_MANIFEST, type CasinoAssetId } from '../three/assetManifest';
import {
  CHARACTER_CORE_BONES,
  CHARACTER_MODEL_KINDS,
  CHARACTER_MODEL_URLS,
  createCharacterInstance,
  createCharacterTemplate,
  createProxyRig,
  modelKindForLook,
  poseCharacter,
  type CharacterModelKind,
} from '../three/characterModels';
import { FIGURE_DIMS } from '../three/characterGeometry';
import { resolveLook } from '../three/NoirFigure';

const PUBLIC_DIR = path.resolve(__dirname, '../../public');

describe('3D GLB Asset Pipeline', () => {
  it('registers all required casino architecture, table, slot, and prop GLB assets', () => {
    const ids = Object.keys(CASINO_ASSET_MANIFEST) as CasinoAssetId[];
    expect(ids).toEqual(
      expect.arrayContaining([
        'casino-hall',
        'teen-patti-table',
        'poker-table',
        'blackjack-table',
        'slot-machine',
        'casino-stool',
        'chip-stack',
      ])
    );

    const manifestJson = JSON.parse(
      fs.readFileSync(path.join(PUBLIC_DIR, 'models/manifest.json'), 'utf8')
    );
    expect(Object.keys(manifestJson.assets)).toEqual(ids);
  });

  it('parses every generated .glb file cleanly via Three.js GLTFLoader', async () => {
    if (typeof self === 'undefined') vi.stubGlobal('self', globalThis);
    try {
      for (const entry of Object.values(CASINO_ASSET_MANIFEST)) {
        const diskPath = path.join(PUBLIC_DIR, entry.url.replace(/^\//, ''));
        expect(fs.existsSync(diskPath)).toBe(true);
        const buf = fs.readFileSync(diskPath);
        const gltf = await parseGlbBuffer(buf);

        let meshCount = 0;
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) meshCount += 1;
        });
        expect(meshCount).toBe(entry.meshes);
        if (entry.category !== 'architecture' && entry.category !== 'characters') {
          const images = (gltf.parser.json as { images?: unknown[] }).images ?? [];
          expect(images.length, entry.id).toBeGreaterThan(0);
        }
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

const loadCharacter = async (kind: CharacterModelKind) => {
  const disk = path.join(PUBLIC_DIR, CHARACTER_MODEL_URLS[kind].replace(/^\//, ''));
  return (await parseGlbBuffer(fs.readFileSync(disk))).scene;
};

const EXPECTED_MATERIALS: Record<CharacterModelKind, string[]> = {
  men_suit: ['Suit', 'White', 'Tie', 'Skin', 'Black', 'Hair', 'Eyebrows', 'Eye'],
  women_formal: ['LimeGreen', 'Skin', 'Gold', 'Red', 'Brown'],
  women_suit: ['Black', 'White', 'Skin', 'Hair_Blond', 'Hair_Brown', 'Brown'],
};

describe('rigged character models', () => {
  it.each(CHARACTER_MODEL_KINDS)('%s parses with skinned meshes, the core bones and its materials', async (kind) => {
    const scene = await loadCharacter(kind);
    const skinned: THREE.SkinnedMesh[] = [];
    const bones = new Set<string>();
    const materials = new Set<string>();
    scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
        const mesh = o as THREE.SkinnedMesh;
        skinned.push(mesh);
        materials.add((mesh.material as THREE.Material).name);
      }
      if ((o as THREE.Bone).isBone) bones.add(o.name);
    });
    expect(skinned.length).toBeGreaterThan(3);
    for (const mesh of skinned) {
      expect(mesh.geometry.getAttribute('skinIndex')).toBeDefined();
      expect(mesh.geometry.getAttribute('skinWeight')).toBeDefined();
    }
    for (const name of CHARACTER_CORE_BONES) expect(bones.has(name), name).toBe(true);
    expect([...materials].sort()).toEqual([...EXPECTED_MATERIALS[kind]].sort());
  });

  it('dresses each look in the right cut', () => {
    expect(modelKindForLook(resolveLook('inspector', false, 'a'))).toBe('men_suit');
    expect(modelKindForLook(resolveLook('singer', false, 'a'))).toBe('women_formal');
    expect(modelKindForLook(resolveLook('widow', false, 'a'))).toBe('women_formal');
    expect(modelKindForLook({ female: true, outfit: 'vest' })).toBe('women_suit');
  });

  it.each(CHARACTER_MODEL_KINDS)('%s stands, faces -z, hangs its arms and sits on a stool', async (kind) => {
    const scene = await loadCharacter(kind);
    const template = createCharacterTemplate(kind, scene);
    const look = resolveLook(kind === 'men_suit' ? 'inspector' : kind === 'women_formal' ? 'singer' : 'widow', false, 'test');
    const material = new THREE.MeshStandardMaterial({ vertexColors: true });
    const figure = new THREE.Group();
    const instance = createCharacterInstance(template, look, material);
    figure.add(instance.object);
    const rig = createProxyRig();
    const at = (name: string) => {
      figure.updateMatrixWorld(true);
      return instance.bones.get(name)!.getWorldPosition(new THREE.Vector3());
    };
    const skinnedBounds = (below = Infinity) => {
      figure.updateMatrixWorld(true);
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      const pos = instance.mesh.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 3) {
        instance.mesh.getVertexPosition(i, v).applyMatrix4(instance.mesh.matrixWorld);
        if (v.y < below) box.expandByPoint(v);
      }
      return box;
    };
    const colors = instance.mesh.geometry.getAttribute('color');
    expect(colors.count).toBe(instance.mesh.geometry.getAttribute('position').count);
    expect(instance.mesh.geometry.getAttribute('surface')).toBeDefined();

    // Standing at rest.
    rig.body!.position.set(0, FIGURE_DIMS.hipStand, 0);
    poseCharacter(instance, rig, false);
    const box = skinnedBounds();
    expect(box.min.y).toBeGreaterThan(-0.03);
    expect(box.min.y).toBeLessThan(0.03);
    expect(box.max.y).toBeGreaterThan(1.6);
    expect(box.max.y).toBeLessThan(1.8);
    // Arms at the sides, not a T-pose.
    expect(box.max.x - box.min.x).toBeLessThan(0.75);
    for (const s of ['L', 'R']) {
      expect(at(`Hand${s}`).y).toBeLessThan(at(`UpperArm${s}`).y - 0.3);
    }
    // Left is -x as the figure faces -z; the toes point to -z.
    expect(at('HandL').x).toBeLessThan(0);
    expect(at('HandR').x).toBeGreaterThan(0);
    const feet = skinnedBounds(0.12);
    expect(-feet.min.z).toBeGreaterThan(feet.max.z + 0.05);

    // Reaching forward: a shoulder turned +x swings the arm toward -z.
    rig.arms[1].shoulder!.rotation.set(Math.PI / 2, 0, 0);
    poseCharacter(instance, rig, false);
    expect(at('HandR').z).toBeLessThan(at('UpperArmR').z - 0.3);
    expect(Math.abs(at('HandR').y - at('UpperArmR').y)).toBeLessThan(0.12);
    // The hand socket carries the rig hand's frame.
    figure.updateMatrixWorld(true);
    const socketTurn = instance.sockets.handR.getWorldQuaternion(new THREE.Quaternion());
    const rigTurn = rig.arms[1].hand!.getWorldQuaternion(new THREE.Quaternion());
    expect(socketTurn.angleTo(rigTurn)).toBeLessThan(1e-3);
    expect(instance.sockets.handR.getWorldScale(new THREE.Vector3()).x).toBeCloseTo(1, 3);
    rig.arms[1].shoulder!.rotation.set(0, 0, 0);

    // Seated: thighs forward at stool height, shins down.
    rig.body!.position.set(0, FIGURE_DIMS.hipSeat, 0);
    for (const leg of rig.legs) {
      leg.hip!.rotation.set(Math.PI / 2 - 0.05, 0, 0);
      leg.knee!.rotation.set(-Math.PI / 2 + 0.12, 0, 0);
    }
    poseCharacter(instance, rig, true);
    for (const s of ['L', 'R']) {
      expect(Math.abs(at(`UpperLeg${s}`).y - FIGURE_DIMS.hipSeat)).toBeLessThan(0.02);
      expect(at(`LowerLeg${s}`).z).toBeLessThan(-0.35);
      expect(Math.abs(at(`LowerLeg${s}`).y - FIGURE_DIMS.hipSeat)).toBeLessThan(0.08);
      expect(at(`Foot${s}`).y).toBeLessThan(at(`LowerLeg${s}`).y - 0.35);
    }
    // The hat anchor sits in the head, above the shoulders.
    const crown = instance.sockets.head.getWorldPosition(new THREE.Vector3());
    expect(crown.y).toBeGreaterThan(at('Neck').y);

    instance.dispose();
  });
});

describe('NoirFigure on a rigged model', () => {
  it('dresses, poses and hangs hats and props on the model when it is loaded', async () => {
    const { createRoot, extend } = await import('@react-three/fiber');
    const { act, createElement: h, Fragment } = await import('react');
    const { primeCharacterTemplate, resetCharacterTemplates } = await import('../three/characterModels');
    const { NoirFigure } = await import('../three/NoirFigure');
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    for (const kind of CHARACTER_MODEL_KINDS) primeCharacterTemplate(kind, await loadCharacter(kind));

    extend(THREE as never);
    const gl = { render: vi.fn(), setSize: () => undefined, setPixelRatio: () => undefined, shadowMap: {}, domElement: {} };
    const root = createRoot({ width: 400, height: 300, style: {} } as unknown as HTMLCanvasElement);
    await root.configure({ gl: gl as never, frameloop: 'never', size: { width: 400, height: 300, top: 0, left: 0 }, events: undefined });
    let store!: ReturnType<typeof root.render>;
    await act(async () => {
      store = root.render(
        h(
          Fragment,
          null,
          h('group', { position: [0, 0, -3] }, h(NoirFigure, { preset: 'inspector', seed: 'hat' })),
          h(
            'group',
            { position: [2, 0, -3] },
            h(NoirFigure, {
              preset: 'dealer',
              seed: 'dealer',
              seated: true,
              cosmetics: { suit: 'onyx-tuxedo', cuffs: 'crimson-cuffs', watch: 'gold-chronograph', ring: 'emerald-signet' },
            })
          ),
          h(
            'group',
            { position: [-2, 0, -3] },
            h(NoirFigure, {
              preset: 'singer',
              seed: 'singer',
              animate: (rig) => rig.arms[1].shoulder?.rotation.set(1.25, 0, 0.12),
              rightHand: h('mesh', { name: 'test:mic' }),
            })
          )
        )
      );
    });
    await act(async () => store.getState().advance(1000, true));
    const scene = store.getState().scene;
    scene.updateMatrixWorld(true);

    const models: THREE.Object3D[] = [];
    scene.traverse((o) => o.name === 'figure:model' && models.push(o));
    expect(models).toHaveLength(3);
    // The fedora sits on the inspector's head socket, above the eyes.
    const hat = scene.getObjectByName('figure:hat')!;
    expect(hat.parent?.name).toBe('socket:head');
    expect(hat.getWorldPosition(new THREE.Vector3()).y).toBeGreaterThan(1.45);
    // Jewellery and the tuxedo on the seated dealer.
    for (const name of ['cosmetic:suit', 'cosmetic:cuffs', 'cosmetic:watch', 'cosmetic:ring']) {
      expect(scene.getObjectByName(name), name).toBeDefined();
    }
    // The singer's microphone hand is up and forward, toward her -z (world +z here is behind).
    const mic = scene.getObjectByName('test:mic')!;
    let socket = mic.parent;
    while (socket && !socket.name.startsWith('socket:')) socket = socket.parent;
    expect(socket?.name).toBe('socket:handR');
    const micAt = mic.getWorldPosition(new THREE.Vector3());
    expect(micAt.y).toBeGreaterThan(1.0);
    expect(micAt.z).toBeLessThan(-3.2);

    await act(async () => root.unmount());
    resetCharacterTemplates();
  });
});
