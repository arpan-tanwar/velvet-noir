/**
 * Browser-safe mirror of the house's cosmetic catalogue and bar menu
 * (`packages/db/src/progression.ts`). The DB package is never imported at runtime;
 * `houseParity.test.ts` fails if the two drift apart. The server owns the unlocks.
 */
import type {
  BarDrinkId,
  CosmeticCatalogItem,
  CosmeticRarity,
  CosmeticSlot,
  EquippedCosmetics,
} from '@velvet-noir/shared-events';

// ---------------------------------------------------------------------------
// Velvet Bar
// ---------------------------------------------------------------------------

export interface BarDrinkDefinition {
  id: BarDrinkId;
  name: string;
  cost: number;
  xp: number;
  sips: number;
  durationMs: number;
  toastLine: string;
  auraColor: string;
}

const MINUTE_MS = 60_000;

/** How the house turns a drink's price into XP: 1 per 25 chips, between 1 and 15. */
export const BAR_XP_RULES = { chipsPerXp: 25, minXp: 1, maxXp: 15 } as const;

export function computeBarDrinkXp(cost: number): number {
  const safe = Number.isFinite(cost) ? Math.max(0, cost) : 0;
  return Math.max(
    BAR_XP_RULES.minXp,
    Math.min(BAR_XP_RULES.maxXp, Math.floor(safe / BAR_XP_RULES.chipsPerXp))
  );
}

const drink = (
  id: BarDrinkId,
  name: string,
  cost: number,
  sips: number,
  minutes: number,
  toastLine: string,
  auraColor: string
): BarDrinkDefinition => ({
  id,
  name,
  cost,
  xp: computeBarDrinkXp(cost),
  sips,
  durationMs: minutes * MINUTE_MS,
  toastLine,
  auraColor,
});

export const BAR_DRINK_MENU: Readonly<Record<BarDrinkId, BarDrinkDefinition>> = {
  'velvet-negroni': drink('velvet-negroni', 'Velvet Negroni', 50, 4, 8, 'Bitter, red and dangerous — just like the house edge.', '#b3263c'),
  'onyx-espresso': drink('onyx-espresso', 'Onyx Espresso Martini', 25, 3, 5, 'Black as the midnight shift. Stay sharp.', '#3b2a20'),
  'gold-champagne': drink('gold-champagne', 'Gold Leaf Champagne', 150, 5, 10, 'To fortune — may she stay till closing.', '#d4af37'),
  'crimson-old-fashioned': drink('crimson-old-fashioned', 'Crimson Old Fashioned', 75, 4, 9, 'Old money, older secrets.', '#8b1e1e'),
  'midnight-absinthe': drink('midnight-absinthe', 'Midnight Absinthe', 200, 3, 6, 'The green fairy deals the last hand.', '#3fbf7f'),
};

export const isBarDrinkId = (value: unknown): value is BarDrinkId =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(BAR_DRINK_MENU, value);

// ---------------------------------------------------------------------------
// Cosmetics
// ---------------------------------------------------------------------------

export type CosmeticDefinition = CosmeticCatalogItem;

const item = (
  id: string,
  name: string,
  slot: CosmeticSlot,
  rarity: CosmeticRarity,
  price: number,
  minLevel: number,
  description: string
): CosmeticDefinition => ({ id, name, slot, rarity, price, minLevel, description });

/** `price: 0` means unlock-only (a mission reward), never sold in the shop. */
export const COSMETIC_CATALOG: Readonly<Record<string, CosmeticDefinition>> = {
  'crimson-cuffs': item('crimson-cuffs', 'Crimson Cufflinks', 'cuffs', 'rare', 0, 1, 'Blood-red enamel cufflinks earned the hard way.'),
  'gold-chronograph': item('gold-chronograph', 'Gold Chronograph', 'watch', 'epic', 0, 1, 'A gold chronograph that never misses the last call.'),
  'champagne-flute': item('champagne-flute', 'Champagne Flute', 'prop', 'rare', 0, 1, 'A crystal flute for celebrating a well-played river.'),
  'emerald-signet': item('emerald-signet', 'Emerald Signet Ring', 'ring', 'epic', 0, 1, 'An emerald signet that seals deals and secrets.'),
  'onyx-tuxedo': item('onyx-tuxedo', 'Onyx Tuxedo', 'suit', 'epic', 0, 1, 'Midnight-black tuxedo cut for the Onyx Lounge.'),
  'apex-crown-deck': item('apex-crown-deck', 'Apex Crown Deck', 'deck', 'legendary', 0, 1, 'Gilded crown-back cards reserved for penthouse legends.'),

  'pinstripe-charcoal-suit': item('pinstripe-charcoal-suit', 'Charcoal Pinstripe Suit', 'suit', 'common', 2_500, 1, 'Double-breasted charcoal wool with chalk pinstripes — the detective classic.'),
  'midnight-velvet-dinner-jacket': item('midnight-velvet-dinner-jacket', 'Midnight Velvet Dinner Jacket', 'suit', 'legendary', 75_000, 20, 'Deep blue crushed velvet with silk peak lapels. Heads turn; dealers sweat.'),
  'silver-knot-cuffs': item('silver-knot-cuffs', 'Silver Knot Cufflinks', 'cuffs', 'common', 1_500, 1, 'Braided sterling silk-knot cufflinks for a quiet, confident shuffle.'),
  'black-diamond-cuffs': item('black-diamond-cuffs', 'Black Diamond Cufflinks', 'cuffs', 'epic', 25_000, 10, 'Pavé black diamonds that catch the low light on every raise.'),
  'brass-pocket-watch': item('brass-pocket-watch', 'Brass Pocket Watch', 'watch', 'rare', 6_000, 3, 'A hand-wound brass pocket watch with a cracked, storied crystal.'),
  'obsidian-tourbillon': item('obsidian-tourbillon', 'Obsidian Tourbillon', 'watch', 'legendary', 90_000, 25, 'Skeletonised tourbillon in an obsidian case — time bends for high rollers.'),
  'ruby-pinky-ring': item('ruby-pinky-ring', 'Ruby Pinky Ring', 'ring', 'rare', 8_000, 5, 'A pigeon-blood ruby set in rose gold. Tap it twice for luck.'),
  'noir-sapphire-band': item('noir-sapphire-band', 'Noir Sapphire Band', 'ring', 'epic', 30_000, 12, 'Midnight sapphires channel-set in blackened platinum.'),
  'havana-cigar': item('havana-cigar', 'Hand-Rolled Havana', 'prop', 'common', 2_000, 1, 'A slow-burning Havana with a perfect ash. Smoke rings sold separately.'),
  'ivory-cigarette-holder': item('ivory-cigarette-holder', 'Faux-Ivory Cigarette Holder', 'prop', 'rare', 7_500, 4, 'A long art-deco holder for punctuating devastating table talk.'),
  'red-velvet-deck': item('red-velvet-deck', 'Red Velvet Deck', 'deck', 'rare', 5_000, 2, 'Crimson flocked card backs with a gold Velvet Noir monogram.'),
  'gilded-noir-deck': item('gilded-noir-deck', 'Gilded Noir Deck', 'deck', 'legendary', 60_000, 18, 'Matte-black cards edged in 24k gilt that shimmer on every deal.'),
};

/** Shop inventory, cheapest first. */
export const SHOP_COSMETICS: readonly CosmeticDefinition[] = Object.values(COSMETIC_CATALOG)
  .filter((c) => c.price > 0)
  .sort((a, b) => a.price - b.price);

export type CosmeticPurchaseCheck =
  | { allowed: true; item: CosmeticDefinition }
  | {
      allowed: false;
      code: 'UNKNOWN_ITEM' | 'NOT_FOR_SALE' | 'ALREADY_OWNED' | 'LEVEL_TOO_LOW' | 'INSUFFICIENT_CHIPS';
      reason: string;
    };

export function checkCosmeticPurchase(
  user: { bankroll: number; xpLevel: number; unlockedCosmetics?: readonly string[] },
  itemId: string
): CosmeticPurchaseCheck {
  const found = Object.prototype.hasOwnProperty.call(COSMETIC_CATALOG, itemId)
    ? COSMETIC_CATALOG[itemId]
    : undefined;
  if (!found) return { allowed: false, code: 'UNKNOWN_ITEM', reason: `Unknown cosmetic ${itemId}` };
  if (found.price <= 0) {
    return { allowed: false, code: 'NOT_FOR_SALE', reason: `${found.name} cannot be bought` };
  }
  if (user.unlockedCosmetics?.includes(itemId)) {
    return { allowed: false, code: 'ALREADY_OWNED', reason: `You already own ${found.name}` };
  }
  if (user.xpLevel < found.minLevel) {
    return {
      allowed: false,
      code: 'LEVEL_TOO_LOW',
      reason: `${found.name} requires Level ${found.minLevel}`,
    };
  }
  if (user.bankroll < found.price) {
    return {
      allowed: false,
      code: 'INSUFFICIENT_CHIPS',
      reason: `${found.name} costs ${found.price.toLocaleString()} chips`,
    };
  }
  return { allowed: true, item: found };
}

// ---------------------------------------------------------------------------
// Wardrobe view
// ---------------------------------------------------------------------------

export interface CosmeticInfo {
  id: string;
  slot: CosmeticSlot;
  name: string;
  note: string;
  rarity: CosmeticRarity;
  price: number;
  minLevel: number;
}

/** The wardrobe keeps its own shorter wording for the original mission pieces. */
const WARDROBE_COPY: Readonly<Record<string, { name: string; note: string }>> = {
  'onyx-tuxedo': { name: 'Onyx Tuxedo', note: 'Midnight wool with satin lapels.' },
  'crimson-cuffs': { name: 'Crimson Cuffs', note: 'Crimson shirt cuffs, gold links.' },
  'gold-chronograph': { name: 'Gold Chronograph', note: 'Worn on the left wrist.' },
  'emerald-signet': { name: 'Emerald Signet', note: 'A green stone in a gold band.' },
  'champagne-flute': { name: 'Champagne Flute', note: 'A glass of your own on the felt.' },
  'apex-crown-deck': { name: 'Apex Crown Deck', note: 'Gold and crimson card backs.' },
};

/** Every piece: mission rewards first, then the shop by price. */
export const COSMETICS: readonly CosmeticInfo[] = [
  ...Object.keys(WARDROBE_COPY).map((id) => COSMETIC_CATALOG[id]!),
  ...SHOP_COSMETICS,
].map((c) => ({
  id: c.id,
  slot: c.slot,
  name: WARDROBE_COPY[c.id]?.name ?? c.name,
  note: WARDROBE_COPY[c.id]?.note ?? c.description,
  rarity: c.rarity,
  price: c.price,
  minLevel: c.minLevel,
}));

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

// ---------------------------------------------------------------------------
// Materials, for the 3D renderers
// ---------------------------------------------------------------------------

export type CosmeticMaterial =
  | 'fabric'
  | 'velvet'
  | 'metal'
  | 'gemstone'
  | 'crystal'
  | 'leaf'
  | 'ivory'
  | 'card';

export interface CosmeticStyle {
  /** The body of the piece (CSS hex). Unique across the catalogue. */
  primary: string;
  /** Links, trim, stone setting or card-back emblem. */
  accent: string;
  material: CosmeticMaterial;
  /** PBR parameters, 0..1. */
  metalness: number;
  roughness: number;
  /** Glow for gemstones, embers and gilt; absent when the piece does not shine on its own. */
  emissive?: string;
  /** Surface motif a renderer may draw. */
  pattern: string;
}

const style = (
  primary: string,
  accent: string,
  material: CosmeticMaterial,
  metalness: number,
  roughness: number,
  pattern: string,
  emissive?: string
): CosmeticStyle => ({
  primary,
  accent,
  material,
  metalness,
  roughness,
  pattern,
  ...(emissive ? { emissive } : {}),
});

/** One entry per catalogue piece. */
export const COSMETIC_STYLES: Readonly<Record<string, CosmeticStyle>> = {
  'onyx-tuxedo': style('#15151b', '#d4af37', 'fabric', 0.05, 0.7, 'satin-lapel'),
  'pinstripe-charcoal-suit': style('#3a3d45', '#c9ced8', 'fabric', 0.02, 0.85, 'pinstripe'),
  'midnight-velvet-dinner-jacket': style('#1c2a63', '#8fa0ff', 'velvet', 0.1, 0.95, 'crushed-velvet'),
  'crimson-cuffs': style('#a8182b', '#d4af37', 'metal', 0.55, 0.3, 'enamel'),
  'silver-knot-cuffs': style('#aeb4bd', '#eef1f5', 'metal', 0.95, 0.25, 'knot'),
  'black-diamond-cuffs': style('#232838', '#9aa6ff', 'gemstone', 0.7, 0.08, 'pave', '#2a2f5c'),
  'gold-chronograph': style('#c79c2c', '#fbeab0', 'metal', 1, 0.22, 'chronograph-dial'),
  'brass-pocket-watch': style('#9a7436', '#e2c58a', 'metal', 0.85, 0.45, 'fob-chain'),
  'obsidian-tourbillon': style('#0d0d14', '#c9a227', 'metal', 0.8, 0.15, 'skeleton-dial', '#3a2c08'),
  'emerald-signet': style('#b58a22', '#2fbf71', 'gemstone', 0.9, 0.18, 'signet', '#0d4a2a'),
  'ruby-pinky-ring': style('#c98d7a', '#c4143a', 'gemstone', 0.9, 0.16, 'solitaire', '#4a0714'),
  'noir-sapphire-band': style('#3a3a46', '#2f5fd0', 'gemstone', 0.92, 0.14, 'channel-set', '#0c1f52'),
  'champagne-flute': style('#e8d9a0', '#f7edc4', 'crystal', 0.1, 0.04, 'bubbles'),
  'havana-cigar': style('#6b4226', '#c4281f', 'leaf', 0, 0.9, 'banded-wrapper', '#7a2a08'),
  'ivory-cigarette-holder': style('#ece2c6', '#b8963a', 'ivory', 0.05, 0.4, 'art-deco'),
  'red-velvet-deck': style('#8d1424', '#e8c66a', 'card', 0.1, 0.8, 'monogram-flock'),
  'gilded-noir-deck': style('#0f0f14', '#f0d27a', 'card', 0.45, 0.35, 'gilt-edge', '#2c2108'),
  'apex-crown-deck': style('#7a1020', '#d4a72c', 'card', 0.5, 0.3, 'crown-back', '#33210a'),
};

export const cosmeticStyle = (id: string | undefined): CosmeticStyle | undefined =>
  id !== undefined && Object.prototype.hasOwnProperty.call(COSMETIC_STYLES, id)
    ? COSMETIC_STYLES[id]
    : undefined;

export type HeldProp = 'champagne-flute' | 'havana-cigar' | 'ivory-cigarette-holder';

/** The worn table prop, whether or not it holds a drink. */
export function heldProp(equipped: EquippedCosmetics): HeldProp | null {
  const id = equipped.prop;
  return id === 'champagne-flute' || id === 'havana-cigar' || id === 'ivory-cigarette-holder'
    ? id
    : null;
}

export type HeldDrink = BarDrinkId | 'champagne-flute';

/** What stands on the felt beside my stack: the drink I ordered, else my own flute. */
export function heldDrink(
  activeDrink: BarDrinkId | { drinkId: BarDrinkId } | null | undefined,
  equipped: EquippedCosmetics
): HeldDrink | null {
  if (activeDrink) return typeof activeDrink === 'string' ? activeDrink : activeDrink.drinkId;
  return equipped.prop === 'champagne-flute' ? 'champagne-flute' : null;
}
