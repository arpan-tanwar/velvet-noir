/**
 * Mounts the real 3D hall against a stub renderer (no WebGL), with the real GLB
 * models, then steps frames. Catches runtime errors and guards the draw budget.
 */
import { readFileSync } from 'node:fs';
import { createRoot, extend } from '@react-three/fiber';
import type { RoomTierId } from '@velvet-noir/shared-events';
import { act, createElement as h, Fragment } from 'react';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const models = new Map<string, THREE.Object3D>();

vi.mock('@react-three/drei', () => {
  const useGLTF = (url: string) => ({ scene: models.get(url)! });
  useGLTF.preload = () => undefined;
  return { useGLTF, Environment: () => null, Lightformer: () => null };
});

/** A 2D context that accepts every call, enough for the procedural textures. */
function stubContext(): unknown {
  const target: Record<string | symbol, unknown> = {};
  return new Proxy(target, {
    get: (store, key) =>
      key in store ? store[key] : () => ({ addColorStop: () => undefined }),
  });
}

let treeFor: (tier: RoomTierId) => ReturnType<typeof h>;

async function mountHall() {
  const { CASINO_ASSET_MANIFEST, parseGlbBuffer } = await import('../three/assetLoader');
  for (const entry of Object.values(CASINO_ASSET_MANIFEST)) {
    const bytes = readFileSync(new URL(`../../public${entry.url}`, import.meta.url));
    models.set(entry.url, (await parseGlbBuffer(bytes)).scene);
  }

  const { Architecture } = await import('../three/Architecture');
  const { Ceiling } = await import('../three/Ceiling');
  const { Lounge } = await import('../three/Lounge');
  const { Stools } = await import('../three/CasinoScene3D');
  const { TableZone } = await import('../three/TableZone');
  const { SlotRow } = await import('../three/SlotRow');
  const { VelvetBar } = await import('../three/VelvetBar');
  const { JazzStage } = await import('../three/JazzStage');
  const { roomMood } = await import('../three/roomMood');
  const { layoutSlots, layoutTables } = await import('../three/world/layout');
  const { TABLES, summary } = await import('./fixtures3d');
  const { RouletteZone } = await import('../three/RouletteZone');
  const { LeaderboardKiosk } = await import('../three/LeaderboardKiosk');
  const { BaccaratZone } = await import('../three/BaccaratZone');
  const { DiceZone } = await import('../three/DiceZone');
  const { WheelKiosk } = await import('../three/WheelKiosk');

  // <Canvas> does this itself; a bare root has to be told about three.
  extend(THREE as never);
  const tables = layoutTables(TABLES);
  const rouletteSummary = summary('rl', 'roulette', 8);
  const roulette = layoutTables([rouletteSummary])[0];

  const gl = {
    render: vi.fn(),
    setSize: () => undefined,
    setPixelRatio: () => undefined,
    shadowMap: {},
    domElement: {},
  };
  const canvas = { width: 800, height: 600, style: {} } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await root.configure({
    gl: gl as never,
    frameloop: 'never',
    size: { width: 800, height: 600, top: 0, left: 0 },
    events: undefined,
  });

  treeFor = (tier) => {
    const mood = roomMood(tier);
    return h(
    Fragment,
    null,
    h(Architecture, { mood }),
    h(Ceiling, { mood }),
    h(Lounge, { mood }),
    h(Stools, { tables }),
    ...tables.map((placement) =>
      h(TableZone, {
        key: placement.tableId,
        placement,
        summary: TABLES.find((t) => t.tableId === placement.tableId)!,
        mood,
      })
    ),
    h(SlotRow, { slots: layoutSlots(TABLES), mood }),
    h(VelvetBar, { mood }),
    h(JazzStage, { mood }),
    h(RouletteZone, { placement: roulette, summary: rouletteSummary, mood }),
    h(LeaderboardKiosk, { mood }),
    h(BaccaratZone, { mood }),
    h(DiceZone, { mood }),
    h(WheelKiosk, { mood })
    );
  };
  let store!: ReturnType<typeof root.render>;
  await act(async () => {
    store = root.render(treeFor('bronze-floor'));
  });
  return { root, store };
}

describe('3D hall', () => {
  let hall: Awaited<ReturnType<typeof mountHall>>;

  beforeAll(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => stubContext() }),
    });
    hall = await mountHall();
    await act(async () => {
      for (let frame = 1; frame <= 5; frame++) hall.store.getState().advance(frame * 16, true);
    });
  }, 25_000);

  afterAll(async () => {
    await act(async () => hall.root.unmount());
    vi.unstubAllGlobals();
  });

  const objects = () => {
    const found: THREE.Object3D[] = [];
    hall.store.getState().scene.traverse((node) => found.push(node));
    return found;
  };

  /** Instanced meshes whose transforms were never written. */
  const unfilled = () =>
    objects().filter(
      (o) =>
        o instanceof THREE.InstancedMesh &&
        o.count > 0 &&
        o.instanceMatrix.array
          .slice(0, o.count * 16)
          .every((v, i) => v === (i % 16 % 5 === 0 ? 1 : 0))
    );

  it('keeps the light and shadow budget small', () => {
    const lights = objects().filter(
      (o): o is THREE.SpotLight | THREE.PointLight =>
        o instanceof THREE.SpotLight || o instanceof THREE.PointLight
    );
    // One more spot than the card hall: the roulette lamp.
    expect(lights.length).toBeLessThanOrEqual(10);
    expect(lights.filter((l) => l.castShadow)).toHaveLength(3);
  });

  it('draws the repeated scenery through instancing, with sane transforms', () => {
    const instanced = objects().filter(
      (o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh
    );
    const instances = instanced.reduce((n, mesh) => n + mesh.count, 0);
    expect(instances).toBeGreaterThan(1500);
    for (const mesh of instanced) {
      const used = Array.from(mesh.instanceMatrix.array.slice(0, mesh.count * 16));
      expect(used.every(Number.isFinite)).toBe(true);
    }
    const drawn = objects().filter((o) => o instanceof THREE.Mesh).length;
    // Mesh objects approximate draw calls; instancing keeps this far below the instance count.
    expect(drawn).toBeLessThan(700);
    expect(unfilled()).toHaveLength(0);
  });

  it('builds the wheel with its pockets, rotor and ball', () => {
    const named = (name: string) => objects().filter((o) => o.name === name);
    expect(named('roulette:rotor')).toHaveLength(1);
    expect(named('roulette:ball')).toHaveLength(1);
    expect(named('kiosk:leaderboard')).toHaveLength(1);
    expect(named('zone:baccarat')).toHaveLength(1);
    expect(named('zone:dice')).toHaveLength(1);
    expect(named('dice:0')).toHaveLength(1);
    expect(named('zone:wheel')).toHaveLength(1);
    expect(named('wheel:disc')).toHaveLength(1);
    expect(named('stage:marquee')).toHaveLength(1);
    // The model's static turret makes way for the spinning one.
    expect(named('WheelGoldTurret').map((o) => o.visible)).toEqual([false]);
  });

  it('dresses my seated hands, glass and jewellery inside the view', async () => {
    const { casinoStore } = await import('../store/useCasinoStore');
    const { FirstPersonHands3D } = await import('../three/FirstPersonHands3D');
    const { seatedPose } = await import('../three/world/camera');
    const { layoutTables } = await import('../three/world/layout');
    const { TABLES } = await import('./fixtures3d');
    const tables = layoutTables(TABLES);
    const before = casinoStore.getState();
    casinoStore.setState({
      table: { tableId: 'tp', mode: 'seated', seatIndex: 0 },
      myDrink: { drinkId: 'velvet-negroni', sipsLeft: 4, expiresAt: Date.now() + 60_000 },
      equippedCosmetics: {
        suit: 'onyx-tuxedo',
        cuffs: 'crimson-cuffs',
        watch: 'gold-chronograph',
        ring: 'emerald-signet',
      },
    });

    const camera = hall.store.getState().camera as THREE.PerspectiveCamera;
    const pose = seatedPose(tables[0], 0);
    camera.position.set(pose.x, pose.y, pose.z);
    camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ');
    camera.fov = 62;
    camera.aspect = 800 / 600;
    camera.updateProjectionMatrix();

    await act(async () => {
      hall.root.render(h(FirstPersonHands3D, { tables, insetBottom: 150 }));
    });
    await act(async () => hall.store.getState().advance(300, true));
    const scene = hall.store.getState().scene;
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);

    for (const name of ['cosmetic:suit', 'cosmetic:cuffs', 'cosmetic:watch', 'cosmetic:ring']) {
      expect(scene.getObjectByName(name), name).toBeDefined();
    }
    expect(scene.getObjectByName('drink:velvet-negroni')).toBeDefined();

    // Both wrists sit low in the frame, clear of the HUD strip and of the table top.
    const covered = 1 - 150 / 600;
    for (const name of ['cosmetic:watch', 'cosmetic:ring']) {
      const point = scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
      expect(point.y).toBeGreaterThan(tables[0].feltY);
      const seen = point.project(camera);
      expect(Math.abs(seen.x)).toBeLessThan(0.9);
      expect(seen.y).toBeLessThan(-0.25);
      expect(seen.y).toBeGreaterThan(-covered);
    }
    // The glass is held in my right hand, inside the view.
    const held = scene.getObjectByName('hands:drink')!;
    let parent = held.parent;
    while (parent && parent.name !== 'hands') parent = parent.parent;
    expect(parent?.name).toBe('hands');
    const glass = held.getWorldPosition(new THREE.Vector3()).project(camera);
    expect(Math.abs(glass.x)).toBeLessThan(1);
    expect(Math.abs(glass.y)).toBeLessThan(covered);

    await act(async () => casinoStore.setState(before, true));
  });

  it('gives each floor its own architecture and refills every instance', async () => {
    const shells: Array<[RoomTierId, string]> = [
      ['bronze-floor', 'architecture:parlour'],
      ['onyx-lounge', 'architecture:mezzanine'],
      ['apex-penthouse', 'architecture:penthouse'],
    ];
    for (const [tier, shell] of shells) {
      await act(async () => {
        hall.root.render(treeFor(tier));
      });
      await act(async () => hall.store.getState().advance(200, true));
      const built = objects()
        .map((o) => o.name)
        .filter((name) => name.startsWith('architecture:'));
      expect(built).toEqual([shell]);
      expect(unfilled()).toHaveLength(0);
      const lights = objects().filter(
        (o) => o instanceof THREE.SpotLight || o instanceof THREE.PointLight
      );
      expect(lights.length).toBeLessThanOrEqual(10);
    }
    const windows = objects().filter((o) => o.name === 'penthouse:window');
    expect(windows).toHaveLength(4);
    expect(objects().filter((o) => o.name === 'penthouse:skylight')).toHaveLength(1);
  });
});
