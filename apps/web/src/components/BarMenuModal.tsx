'use client';

import { useState } from 'react';
import { BAR_DRINK_MENU } from '../lib/cosmetics';
import { BAR_MENU, vipTierInfo } from '../lib/progression';
import { BARKEEP_SAL_GOSSIP } from '../lib/storyArc';
import { useCasinoStore, casinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { GlassIcon } from './icons';
import { HousePanel } from './Modal';
import { freeSpot } from './show';
import { SipPips } from './StatusStrip';

/** What a glass costs me, after my VIP standing. Mirrors the house's rounding. */
export const barPrice = (cost: number, discountPct: number): number =>
  Math.max(1, Math.round((cost * (100 - discountPct)) / 100));

export function BarMenuModal() {
  const chips = useCasinoStore((s) => s.chips);
  const pending = useCasinoStore((s) => s.drinkPending);
  const drinks = useCasinoStore((s) => s.barDrinks);
  const myId = useCasinoStore((s) => s.lobby?.yourPlayerId);
  const glass = useCasinoStore((s) => s.myDrink);
  const vip = useCasinoStore((s) => s.vipTier);
  const atTable = useCasinoStore((s) => s.table !== null && s.table.mode !== 'slot');
  const onFoot = useCasinoStore((s) => s.table === null && s.pendingSit === null);
  const spot = useCasinoStore((s) => s.myLoungeSpotId);
  const [gossipIdx, setGossipIdx] = useState(0);
  const recent = drinks.slice(-4).reverse();
  const discount = vipTierInfo(vip).barDiscountPct;
  const held = glass ? BAR_DRINK_MENU[glass.drinkId] : undefined;

  return (
    <HousePanel title="The Velvet Bar" eyebrow={`Bankroll ${formatChips(chips)} chips`}>
      <div className="sal-gossip">
        <p>{BARKEEP_SAL_GOSSIP[gossipIdx % BARKEEP_SAL_GOSSIP.length]}</p>
        <button
          type="button"
          className="btn btn--small"
          onClick={() => setGossipIdx((n) => (n + 1) % BARKEEP_SAL_GOSSIP.length)}
        >
          Ask Sal
        </button>
      </div>
      {glass && held && (
        <div className="inhand" style={{ borderColor: held.auraColor }}>
          <div>
            <strong>{held.name}</strong>
            <span>{held.toastLine}</span>
          </div>
          <SipPips left={glass.sipsLeft} total={Math.max(held.sips, glass.sipsLeft)} />
          <button type="button" className="btn btn--small" onClick={() => casinoStore.getState().sipDrink()}>
            Sip
          </button>
          <button
            type="button"
            className="btn btn--small btn--strong"
            onClick={() => casinoStore.getState().toastGlass()}
          >
            Toast
          </button>
        </div>
      )}
      {discount > 0 && (
        <p className="fineprint">{`${vipTierInfo(vip).name} VIP: ${discount}% off every glass.`}</p>
      )}
      <ul className="menu">
        {BAR_MENU.map((drink) => {
          const price = barPrice(drink.cost, discount);
          return (
            <li key={drink.id} className="cocktail">
              <i
                aria-hidden
                className="drink"
                style={{ color: drink.color, boxShadow: `0 0 16px ${drink.auraColor}88` }}
              >
                <GlassIcon />
              </i>
              <div>
                <strong>{drink.name}</strong>
                <span>
                  {formatChips(price)} chips · {drink.note}
                </span>
                <span className="cocktail__meta">
                  <i className="swatch" style={{ background: drink.auraColor }} aria-hidden />
                  Aura · {drink.sips} sips · {Math.round(BAR_DRINK_MENU[drink.id].durationMs / 60_000)} min
                </span>
              </div>
              <div className="cocktail__actions">
                <button
                  type="button"
                  className="btn btn--small btn--primary"
                  disabled={pending !== null || chips < price}
                  onClick={() => casinoStore.getState().orderDrink(drink.id)}
                >
                  {pending === drink.id ? 'Pouring…' : 'Order Drink'}
                </button>
                <button
                  type="button"
                  className="btn btn--small"
                  disabled={pending !== null || chips < price}
                  title={`A glass for you and everyone ${atTable ? 'at the table' : 'nearby'}; priced per guest`}
                  onClick={() => casinoStore.getState().orderBarRound(drink.id)}
                >
                  {atTable ? 'Round for the Table' : 'Round for the Floor'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {onFoot && !spot && (
        <button
          type="button"
          className="btn btn--small"
          onClick={() => {
            const stool = freeSpot('bar-stool');
            if (!stool) return;
            casinoStore.getState().focusTable('zone:bar');
            casinoStore.getState().sitLounge(stool);
          }}
        >
          Take a bar stool
        </button>
      )}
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
