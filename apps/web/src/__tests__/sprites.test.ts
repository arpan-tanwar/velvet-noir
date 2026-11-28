import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AVATAR_PRESETS,
  CARD_RANKS,
  CARD_SUITS,
  CHIP_VALUES,
  SLOT_SYMBOLS,
  SPRITE_MANIFEST,
  chipSpriteKey,
  resolveAvatarPreset,
  tableSpriteKey,
} from '../canvas/spriteAtlas';

const publicDir = join(dirname(fileURLToPath(import.meta.url)), '../../public');

describe('sprite atlas', () => {
  it('points every manifest entry at an SVG on disk with matching dimensions', () => {
    for (const [key, sprite] of Object.entries(SPRITE_MANIFEST)) {
      const file = join(publicDir, sprite.src);
      expect(existsSync(file), `${key} -> ${sprite.src}`).toBe(true);
      const svg = readFileSync(file, 'utf8');
      expect(svg.startsWith('<svg '), key).toBe(true);
      expect(svg).toContain(`width="${sprite.width}" height="${sprite.height}"`);
      expect(svg).not.toContain('undefined');
      expect(svg).not.toContain('NaN');
    }
  });

  it('covers cards, chips, tables, avatars and reel symbols', () => {
    const keys = [
      'card:back',
      'card:face',
      ...CARD_SUITS.map((s) => `suit:${s}`),
      ...CARD_RANKS.flatMap((r) => [`rank:${r}:ink`, `rank:${r}:red`]),
      ...CHIP_VALUES.map((v) => `chip:${v}`),
      ...(['teen-patti', 'poker', 'blackjack', 'slots'] as const).map(tableSpriteKey),
      ...AVATAR_PRESETS.flatMap((p) => [`avatar:${p}`, `token:${p}`]),
      ...SLOT_SYMBOLS.map((s) => `slot:${s}`),
    ];
    for (const key of keys) expect(SPRITE_MANIFEST[key], key).toBeDefined();
  });

  it('has no orphaned sprite files', () => {
    const referenced = new Set(Object.values(SPRITE_MANIFEST).map((s) => s.src));
    const onDisk = readdirSync(join(publicDir, 'sprites'), { recursive: true })
      .map(String)
      .filter((f) => f.endsWith('.svg'))
      .map((f) => `/sprites/${f}`);
    expect(onDisk.filter((f) => !referenced.has(f))).toEqual([]);
  });

  it('resolves lookups deterministically', () => {
    expect(chipSpriteKey(1)).toBe('chip:10');
    expect(chipSpriteKey(99)).toBe('chip:25');
    expect(chipSpriteKey(50_000)).toBe('chip:1000');
    expect(resolveAvatarPreset('widow')).toBe('widow');
    expect(resolveAvatarPreset('mystery')).toBe(resolveAvatarPreset('mystery'));
    expect(AVATAR_PRESETS).toContain(resolveAvatarPreset('mystery'));
    expect(resolveAvatarPreset('mystery', true)).toBe('regular');
  });
});
