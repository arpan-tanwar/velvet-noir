'use client';

import { COSMETICS, cosmeticInfo, isEquipped, SLOT_LABEL } from '../lib/cosmetics';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { HousePanel } from './Modal';

const pretty = (id: string) => id.replace(/[-_]/g, ' ');

/** Every catalogue piece, with Equip / Unequip on the ones I own. */
export function WardrobeList() {
  const unlocked = useCasinoStore((s) => s.unlockedCosmetics);
  const equipped = useCasinoStore((s) => s.equippedCosmetics);
  // Anything the house grants that this build does not know is still listed.
  const unknown = unlocked.filter((id) => !cosmeticInfo(id));

  return (
    <ul className="wardrobe">
      {COSMETICS.map((item) => {
        const owned = unlocked.includes(item.id);
        const worn = isEquipped(equipped, item.id);
        return (
          <li key={item.id} className={owned ? 'wardrobe__item' : 'wardrobe__item wardrobe__item--locked'}>
            <div>
              <strong>{item.name}</strong>
              <span>
                {SLOT_LABEL[item.slot]} · {item.note}
              </span>
            </div>
            {owned ? (
              <button
                type="button"
                className={worn ? 'btn btn--small' : 'btn btn--small btn--primary'}
                aria-pressed={worn}
                onClick={() =>
                  casinoStore.getState().equipCosmetic(item.slot, worn ? null : item.id)
                }
              >
                {worn ? 'Unequip' : 'Equip'}
              </button>
            ) : (
              <em>Locked</em>
            )}
          </li>
        );
      })}
      {unknown.map((id) => (
        <li key={id} className="wardrobe__item">
          <div>
            <strong>{pretty(id)}</strong>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function WardrobeModal() {
  return (
    <HousePanel title="Dressing Room" eyebrow="Wardrobe" side>
      <p className="tablehud__proof">
        Pieces are earned from house missions. What you wear shows on your hands and to the room.
      </p>
      <WardrobeList />
    </HousePanel>
  );
}
