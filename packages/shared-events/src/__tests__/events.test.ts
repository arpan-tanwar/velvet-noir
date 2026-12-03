import { describe, expect, it } from 'vitest';
import { SOCKET_EVENTS } from '../events';
import { CASINO_GAME_KINDS } from '../types';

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

describe('Track 1A event contract', () => {
  it('adds the social / new-game / shop / VIP events with stable wire names', () => {
    expect(SOCKET_EVENTS).toMatchObject({
      TABLE_REBUY: 'table_rebuy',
      ROULETTE_CLEAR_BETS: 'roulette_clear_bets',
      ROULETTE_UNDO_BET: 'roulette_undo_bet',
      ROULETTE_REBET: 'roulette_rebet',
      ORDER_BAR_ROUND: 'order_bar_round',
      BAR_ROUND_SERVED: 'bar_round_served',
      SIP_DRINK: 'sip_drink',
      DRINK_SIPPED: 'drink_sipped',
      SIT_LOUNGE: 'sit_lounge',
      LEAVE_LOUNGE: 'leave_lounge',
      STAGE_SHOW_STATE: 'stage_show_state',
      STAGE_TIP: 'stage_tip',
      STAGE_TIPPED: 'stage_tipped',
      STAGE_APPLAUD: 'stage_applaud',
      STAGE_APPLAUDED: 'stage_applauded',
      BACCARAT_PLAY: 'baccarat_play',
      BACCARAT_RESULT: 'baccarat_result',
      DICE_PLAY: 'dice_play',
      DICE_RESULT: 'dice_result',
      DAILY_WHEEL_SPIN: 'daily_wheel_spin',
      DAILY_WHEEL_RESULT: 'daily_wheel_result',
      SHOP_BUY_COSMETIC: 'shop_buy_cosmetic',
      COSMETIC_PURCHASED: 'cosmetic_purchased',
      VIP_UPGRADE: 'vip_upgrade',
      CLAIM_MISSION: 'claim_mission',
      MISSION_CLAIMED: 'mission_claimed',
    });
  });

  it('keeps legacy event names unchanged', () => {
    expect(SOCKET_EVENTS.ORDER_BAR_DRINK).toBe('order_bar_drink');
    expect(SOCKET_EVENTS.ROULETTE_BET).toBe('roulette_bet');
    expect(SOCKET_EVENTS.TIP_DEALER).toBe('tip_dealer');
    expect(SOCKET_EVENTS.ACTION_REJECTED).toBe('action_rejected');
  });
});

describe('game kinds', () => {
  it('CasinoGameKind includes baccarat and dice', () => {
    expect(CASINO_GAME_KINDS).toEqual(expect.arrayContaining(['baccarat', 'dice', 'roulette']));
  });
});

describe('Wave 4A shared show + store/account contract', () => {
  it('exports the curated four-act jazz lineup', async () => {
    const { JAZZ_SHOW_ACTS } = await import('../index');
    expect(JAZZ_SHOW_ACTS).toHaveLength(4);
    expect(new Set(JAZZ_SHOW_ACTS.map((a) => a.actId)).size).toBe(4);
    for (const act of JAZZ_SHOW_ACTS) {
      expect(act.title.length).toBeGreaterThan(0);
      expect(act.artist.length).toBeGreaterThan(0);
      expect(act.genre.length).toBeGreaterThan(0);
      expect(act.bpm).toBeGreaterThan(40);
      expect(['piano', 'sax', 'bass']).toContain(act.soloInstrument);
      expect(act.moodColor).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(JAZZ_SHOW_ACTS[0]!.actId).toBe('velvet-midnight-quartet');
  });

  it('adds store + account wire names without disturbing existing ones', () => {
    expect(SOCKET_EVENTS).toMatchObject({
      STORE_PURCHASE: 'store_purchase',
      STORE_PURCHASED: 'store_purchased',
      ACCOUNT_LINK: 'account_link',
      ACCOUNT_LINKED: 'account_linked',
      ACCOUNT_RECOVER: 'account_recover',
      ACCOUNT_RECOVERED: 'account_recovered',
      JOIN_LOBBY: 'join_lobby',
      DICE_PLAY: 'dice_play',
    });
  });
});
