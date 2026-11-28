import { describe, expect, it } from 'vitest';
import { SOCKET_EVENTS } from '../events';

describe('shared-events contract', () => {
  it('defines unique Socket.io event names for C2S and S2C flows', () => {
    const values = Object.values(SOCKET_EVENTS);
    expect(new Set(values).size).toBe(values.length);
    expect(SOCKET_EVENTS.JOIN_LOBBY).toBe('join_lobby');
    expect(SOCKET_EVENTS.ENTER_ROOM_TIER).toBe('enter_room_tier');
    expect(SOCKET_EVENTS.PLACE_BET).toBe('place_bet');
    expect(SOCKET_EVENTS.DEAL_CARDS).toBe('deal_cards');
    expect(SOCKET_EVENTS.PLAYER_ACTION).toBe('player_action');
    expect(SOCKET_EVENTS.SLOT_SPIN).toBe('slot_spin');
    expect(SOCKET_EVENTS.TABLE_CHIP_EVENT).toBe('table_chip_event');
    expect(SOCKET_EVENTS.PROGRESSION_UPDATED).toBe('progression_updated');
  });
});
