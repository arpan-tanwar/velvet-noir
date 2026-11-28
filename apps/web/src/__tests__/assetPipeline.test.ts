import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { parseGlbBuffer } from '../three/assetLoader';
import { CASINO_ASSET_MANIFEST, type CasinoAssetId } from '../three/assetManifest';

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
    }
  });
});
