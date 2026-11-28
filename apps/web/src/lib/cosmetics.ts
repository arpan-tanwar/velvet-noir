/** The wardrobe catalogue: which slot each unlockable occupies. The server owns the unlocks. */
import type { BarDrinkId, CosmeticSlot, EquippedCosmetics } from '@velvet-noir/shared-events';

export interface CosmeticInfo {
  id: string;
  slot: CosmeticSlot;
  name: string;
  note: string;
}

export const COSMETICS: readonly CosmeticInfo[] = [
  { id: 'onyx-tuxedo', slot: 'suit', name: 'Onyx Tuxedo', note: 'Midnight wool with satin lapels.' },
  { id: 'crimson-cuffs', slot: 'cuffs', name: 'Crimson Cuffs', note: 'Crimson shirt cuffs, gold links.' },
  { id: 'gold-chronograph', slot: 'watch', name: 'Gold Chronograph', note: 'Worn on the left wrist.' },
  { id: 'emerald-signet', slot: 'ring', name: 'Emerald Signet', note: 'A green stone in a gold band.' },
  { id: 'champagne-flute', slot: 'prop', name: 'Champagne Flute', note: 'A glass of your own on the felt.' },
  { id: 'apex-crown-deck', slot: 'deck', name: 'Apex Crown Deck', note: 'Gold and crimson card backs.' },
];

export const SLOT_LABEL: Record<CosmeticSlot, string> = {
  suit: 'Suit',
  cuffs: 'Cuffs',
  watch: 'Watch',
  ring: 'Ring',
  prop: 'Table prop',
  deck: 'Card deck',
};

const BY_ID = new Map(COSMETICS.map((c) => [c.id, c]));

export const cosmeticInfo = (id: string): CosmeticInfo | undefined => BY_ID.get(id);

export const isEquipped = (equipped: EquippedCosmetics, id: string): boolean => {
  const info = BY_ID.get(id);
  return info !== undefined && equipped[info.slot] === id;
};

export type HeldDrink = BarDrinkId | 'champagne-flute';

/** What stands on the felt beside my stack: the drink I ordered, else my own flute. */
export function heldDrink(
  activeDrink: BarDrinkId | null | undefined,
  equipped: EquippedCosmetics
): HeldDrink | null {
  if (activeDrink) return activeDrink;
  return equipped.prop === 'champagne-flute' ? 'champagne-flute' : null;
}
