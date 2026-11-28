'use client';

import { BAR_MENU } from '../lib/progression';
import { useCasinoStore, casinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { GlassIcon } from './icons';
import { HousePanel } from './Modal';

export function BarMenuModal() {
  const chips = useCasinoStore((s) => s.chips);
  const pending = useCasinoStore((s) => s.drinkPending);
  const drinks = useCasinoStore((s) => s.barDrinks);
  const myId = useCasinoStore((s) => s.lobby?.yourPlayerId);
  const recent = drinks.slice(-4).reverse();

  return (
    <HousePanel title="The Velvet Bar" eyebrow={`Bankroll ${formatChips(chips)} chips`}>
      <ul className="menu">
        {BAR_MENU.map((drink) => (
          <li key={drink.id}>
            <i aria-hidden className="drink" style={{ color: drink.color }}>
              <GlassIcon />
            </i>
            <div>
              <strong>{drink.name}</strong>
              <span>
                {formatChips(drink.cost)} chips · {drink.note}
              </span>
            </div>
            <button
              type="button"
              className="btn btn--small btn--primary"
              disabled={pending !== null || chips < drink.cost}
              onClick={() => casinoStore.getState().orderDrink(drink.id)}
            >
              {pending === drink.id ? 'Pouring…' : 'Order'}
            </button>
          </li>
        ))}
      </ul>
      {recent.length > 0 && (
        <ul className="log" aria-live="polite">
          {recent.map((d) => (
            <li key={`${d.playerId}:${d.ts}:${d.drinkId}`}>
              {d.playerId === myId ? 'You' : d.displayName} · {d.drinkName} · {formatChips(d.cost)}
            </li>
          ))}
        </ul>
      )}
    </HousePanel>
  );
}
