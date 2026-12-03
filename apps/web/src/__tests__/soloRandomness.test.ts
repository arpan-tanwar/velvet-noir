import { readFileSync } from 'node:fs';
import { createFairSeedCommitment } from '@velvet-noir/game-engines/web';
import { describe, expect, it, vi } from 'vitest';
import { webShuffle } from '../network/solo/rules';

describe('solo outcomes never come from Math.random', () => {
  it('seals seeds and shuffles with the platform CSPRNG', async () => {
    const weak = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Math.random used for an outcome');
    });
    const strong = vi.spyOn(globalThis.crypto, 'getRandomValues');
    const a = createFairSeedCommitment();
    const dealt = await webShuffle([{ seatIndex: 0, playerId: 'me', clientSeed: 'seed' }], 1);
    expect(strong).toHaveBeenCalledTimes(2);
    expect(dealt.serverSeed).not.toBe(a.serverSeed);
    expect(dealt.deck).toHaveLength(52);
    vi.restoreAllMocks();
    weak.mockRestore();
  });

  it('keeps Math.random out of every module that decides a result', () => {
    for (const file of ['../network/solo/rules.ts', '../network/solo/games.ts', '../network/solo/felt.ts']) {
      expect(readFileSync(new URL(file, import.meta.url), 'utf8')).not.toContain('Math.random');
    }
  });
});
