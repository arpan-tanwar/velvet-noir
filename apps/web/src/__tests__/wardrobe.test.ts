import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WardrobeModal } from '../components/WardrobeModal';
import { heldDrink, isEquipped } from '../lib/cosmetics';
import { casinoStore, createCasinoStore } from '../store/useCasinoStore';
import { curlCorner } from '../three/cardCurl';
import { drinkSpot, toastLift, TOAST_SECONDS, visibleFloorY } from '../three/handsMotion';
import { cardBackSkin } from '../three/textures';
import { layoutTables } from '../three/world/layout';
import { fakeSocket, lobbyState, TABLES } from './fixtures3d';

function joined() {
  const net = fakeSocket();
  const store = createCasinoStore(() => net.socket);
  store.getState().setProfile({ playerId: 'me', displayName: 'Me' });
  store.getState().joinLobby({ lobbyType: 'public' });
  net.receive(
    'lobby_state',
    lobbyState({ unlockedCosmetics: ['gold-chronograph'], equippedCosmetics: {} })
  );
  net.receive('connect', undefined);
  return { net, store };
}

describe('wardrobe', () => {
  const initial = casinoStore.getState();
  afterEach(() => {
    vi.restoreAllMocks();
    casinoStore.setState(initial, true);
  });

  it('equips and unequips once the house agrees', () => {
    const { net, store } = joined();
    store.getState().equipCosmetic('watch', 'gold-chronograph');
    expect(net.last('equip_cosmetic').payload).toEqual({ slot: 'watch', itemId: 'gold-chronograph' });
    expect(store.getState().equippedCosmetics).toEqual({});
    net.last('equip_cosmetic').ack!({ event: 'equip_cosmetic', seq: 1, serverTs: 1 });
    expect(isEquipped(store.getState().equippedCosmetics, 'gold-chronograph')).toBe(true);

    store.getState().equipCosmetic('watch', null);
    net.last('equip_cosmetic').ack!({ event: 'equip_cosmetic', seq: 2, serverTs: 2 });
    expect(store.getState().equippedCosmetics).toEqual({});
  });

  it('keeps the wardrobe unchanged on refusal', () => {
    const { net, store } = joined();
    store.getState().equipCosmetic('deck', 'apex-crown-deck');
    net.last('equip_cosmetic').ack!({ event: 'equip_cosmetic', code: 'INVALID_ACTION', message: 'Locked' });
    expect(store.getState().equippedCosmetics).toEqual({});
  });

  it('dresses whoever the house says changed', () => {
    const { net, store } = joined();
    net.receive('cosmetics_equipped', { playerId: 'me', equippedCosmetics: { ring: 'emerald-signet' } });
    expect(store.getState().equippedCosmetics).toEqual({ ring: 'emerald-signet' });
    expect(store.getState().lobby!.players[0].equippedCosmetics).toEqual({ ring: 'emerald-signet' });
    net.receive('cosmetics_equipped', { playerId: 'other', equippedCosmetics: { suit: 'onyx-tuxedo' } });
    expect(store.getState().equippedCosmetics).toEqual({ ring: 'emerald-signet' });
  });

  it('lists every piece, with buttons only on the owned ones', () => {
    vi.spyOn(casinoStore, 'getInitialState').mockImplementation(casinoStore.getState);
    casinoStore.setState({
      unlockedCosmetics: ['gold-chronograph', 'crimson-cuffs'],
      equippedCosmetics: { watch: 'gold-chronograph' },
    });
    const html = renderToStaticMarkup(h(WardrobeModal));
    for (const name of ['Onyx Tuxedo', 'Crimson Cuffs', 'Gold Chronograph', 'Emerald Signet', 'Apex Crown Deck']) {
      expect(html).toContain(name);
    }
    expect(html.match(/>Equip</g)).toHaveLength(1);
    expect(html.match(/>Unequip</g)).toHaveLength(1);
    expect(html).toContain('Locked');
  });

  it('picks the drink and the card back from what is worn', () => {
    expect(heldDrink(null, {})).toBeNull();
    expect(heldDrink(null, { prop: 'champagne-flute' })).toBe('champagne-flute');
    expect(heldDrink('velvet-negroni', { prop: 'champagne-flute' })).toBe('velvet-negroni');
    expect(cardBackSkin('apex-crown-deck')).toBe('apex-crown');
    expect(cardBackSkin(undefined)).toBe('house');
  });
});

describe('hands and cards', () => {
  it('raises the glass, clinks and sets it down again', () => {
    expect(toastLift(0)).toBe(0);
    expect(toastLift(TOAST_SECONDS * 0.45)).toBeCloseTo(1, 1);
    expect(toastLift(TOAST_SECONDS * 0.52)).toBeLessThan(1);
    expect(toastLift(TOAST_SECONDS)).toBe(0);
  });

  it('keeps the hands above the HUD and the glass on the felt', () => {
    const bare = visibleFloorY(0.6, 62, 0, 800);
    expect(visibleFloorY(0.6, 62, 200, 800)).toBeGreaterThan(bare);
    expect(bare).toBeCloseTo(-0.6 * Math.tan((31 * Math.PI) / 180), 6);
    const table = layoutTables(TABLES)[0];
    const spot = drinkSpot(table, 0);
    expect(spot.y).toBe(table.feltY);
    expect(Math.hypot(spot.x - table.x, spot.z - table.z)).toBeLessThan(table.rx);
  });

  it('curls only the near right corner and never drifts', () => {
    const flat = Float32Array.from(
      new THREE.PlaneGeometry(0.17, 0.245, 10, 14).getAttribute('position').array
    );
    const out = Float32Array.from(flat);
    curlCorner(flat, out, 0.17, 0.245, 1);
    const lifts = Array.from({ length: out.length / 3 }, (_, i) => ({
      x: flat[i * 3],
      y: flat[i * 3 + 1],
      z: out[i * 3 + 2],
    }));
    const at = (x: number, y: number) =>
      lifts.find((p) => Math.abs(p.x - x) < 1e-4 && Math.abs(p.y - y) < 1e-4)!.z;
    expect(at(0.085, -0.1225)).toBeGreaterThan(0.1);
    expect(at(-0.085, 0.1225)).toBe(0);
    curlCorner(flat, out, 0.17, 0.245, 0);
    expect(Array.from(out)).toEqual(Array.from(flat));
  });
});
