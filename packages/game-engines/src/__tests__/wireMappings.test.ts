import { describe, expect, it } from 'vitest';
import { RouletteBetType, TeenPattiVariant } from '@velvet-noir/shared-protocol';
import {
  createInitialRouletteTable,
  placeRouletteBet,
  ROULETTE_BET_KIND_NAMES,
  rouletteBetTypeFromName,
  rouletteBetTypeName,
  rouletteStakeOf,
  TEEN_PATTI_VARIANT_NAMES,
  teenPattiVariantFromName,
  teenPattiVariantName,
} from '../index';

describe('wire-format mappings', () => {
  it('round-trips every roulette bet kind and rejects unknown names', () => {
    for (const name of ROULETTE_BET_KIND_NAMES) {
      const t = rouletteBetTypeFromName(name);
      expect(t).not.toBeNull();
      expect(rouletteBetTypeName(t!)).toBe(name);
    }
    expect(rouletteBetTypeFromName('ROULETTE_BET_UNSPECIFIED')).toBeNull();
    expect(rouletteBetTypeFromName('toString')).toBeNull();
    expect(rouletteBetTypeFromName('FIVE_NUMBER')).toBeNull();
  });

  it('sums a player stake across multiple bets', () => {
    let t = createInitialRouletteTable({ tableId: 'rt' });
    for (const [type, nums, amt] of [
      [RouletteBetType.RED, [], 50],
      [RouletteBetType.STRAIGHT, [17], 20],
    ] as const) {
      const r = placeRouletteBet(t, 'p1', type, nums, amt);
      if (!r.ok) throw new Error(r.message);
      t = r.state;
    }
    expect(rouletteStakeOf(t, 'p1')).toBe(70);
    expect(rouletteStakeOf(t, 'p2')).toBe(0);
  });

  it('round-trips every Teen Patti variant id', () => {
    for (const name of TEEN_PATTI_VARIANT_NAMES) expect(teenPattiVariantName(teenPattiVariantFromName(name))).toBe(name);
    expect(teenPattiVariantFromName('999')).toBe(TeenPattiVariant.NINE_NINE_NINE);
    expect(teenPattiVariantFromName(undefined)).toBe(TeenPattiVariant.CLASSIC);
    expect(teenPattiVariantFromName('constructor')).toBe(TeenPattiVariant.CLASSIC);
  });
});
