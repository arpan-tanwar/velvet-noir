import { describe, expect, it } from 'vitest';
import * as v from '../socket/validation';

const ok = <T>(r: v.Parsed<T>): T => {
  if (!r.ok) throw new Error(r.message);
  return r.value;
};
const bad = (r: v.Parsed<unknown>) => expect(r.ok).toBe(false);

describe('validators for the new socket payloads', () => {
  it('parseEquipCosmetic', () => {
    expect(ok(v.parseEquipCosmetic({ slot: 'cuffs', itemId: 'crimson-cuffs' }))).toEqual({ slot: 'cuffs', itemId: 'crimson-cuffs' });
    expect(ok(v.parseEquipCosmetic({ slot: 'deck', itemId: null }))).toEqual({ slot: 'deck', itemId: null });
    bad(v.parseEquipCosmetic({ slot: 'hat', itemId: 'x' }));
    bad(v.parseEquipCosmetic({ slot: 'cuffs' }));
    bad(v.parseEquipCosmetic({ slot: 'cuffs', itemId: '<script>' }));
    bad(v.parseEquipCosmetic({ slot: 'cuffs', itemId: 'x'.repeat(49) }));
    bad(v.parseEquipCosmetic(null));
  });

  it('parseRouletteBet', () => {
    expect(ok(v.parseRouletteBet({ tableId: 'PUBLIC-1:roulette-1', betType: 'SPLIT', numbers: [5, 2], amount: 50 }))).toEqual({
      tableId: 'PUBLIC-1:roulette-1',
      betType: 'SPLIT',
      numbers: [2, 5],
      amount: 50,
    });
    expect(ok(v.parseRouletteBet({ tableId: 't', betType: 'RED', amount: 10, clientSeed: 'abc' }))).toMatchObject({ numbers: [], clientSeed: 'abc' });
    bad(v.parseRouletteBet({ tableId: 't', betType: 'RED', numbers: [1], amount: 10 }));
    bad(v.parseRouletteBet({ tableId: 't', betType: 'STRAIGHT', numbers: [], amount: 10 }));
    bad(v.parseRouletteBet({ tableId: 't', betType: 'STRAIGHT', numbers: [37], amount: 10 }));
    bad(v.parseRouletteBet({ tableId: 't', betType: 'STRAIGHT', numbers: [1.5], amount: 10 }));
    bad(v.parseRouletteBet({ tableId: 't', betType: 'CORNER', numbers: [1, 1, 2, 4], amount: 10 }));
    bad(v.parseRouletteBet({ tableId: 't', betType: 'BASKET', numbers: [], amount: 10 }));
    bad(v.parseRouletteBet({ tableId: 't', betType: 'RED', amount: 0 }));
    bad(v.parseRouletteBet({ tableId: 't', betType: 'RED', amount: 10, numbers: 'nope' }));
    bad(v.parseRouletteBet({ tableId: 't', betType: 'RED', amount: 10, clientSeed: 'x'.repeat(65) }));
  });

  it('parseRouletteSpin', () => {
    expect(ok(v.parseRouletteSpin({ tableId: 't' }))).toEqual({ tableId: 't' });
    expect(ok(v.parseRouletteSpin({ tableId: 't', clientSeed: 's' }))).toEqual({ tableId: 't', clientSeed: 's' });
    bad(v.parseRouletteSpin({}));
  });

  it('parseTableChat sanitises and bounds the message', () => {
    expect(ok(v.parseTableChat({ roomCode: 'public-1', message: '  hello\n\tthere​  ' }))).toEqual({
      roomCode: 'PUBLIC-1',
      message: 'hello there',
    });
    expect(ok(v.parseTableChat({ roomCode: 'PUBLIC-1', tableId: 'PUBLIC-1:poker-1', message: 'gl' }))).toMatchObject({
      tableId: 'PUBLIC-1:poker-1',
    });
    expect(ok(v.parseTableChat({ roomCode: 'PUBLIC-1', message: 'x'.repeat(160) })).message).toHaveLength(160);
    bad(v.parseTableChat({ roomCode: 'PUBLIC-1', message: 'x'.repeat(161) }));
    bad(v.parseTableChat({ roomCode: 'PUBLIC-1', message: '   \u0000 ‮ ' }));
    bad(v.parseTableChat({ roomCode: 'PUBLIC-1', message: 42 }));
    bad(v.parseTableChat({ roomCode: 'bad code!', message: 'hi' }));
    expect(v.sanitizeChatMessage('a‮b')).toBe('a b');
  });

  it('parseToastGlass / parseTipDealer / parseToggleSitOut / parseQueueForSeat', () => {
    expect(ok(v.parseToastGlass({ roomCode: 'PUBLIC-1' }))).toEqual({ roomCode: 'PUBLIC-1' });
    expect(ok(v.parseToastGlass({ roomCode: 'PUBLIC-1', tableId: 'PUBLIC-1:poker-1' }))).toMatchObject({ tableId: 'PUBLIC-1:poker-1' });
    bad(v.parseToastGlass({}));

    expect(ok(v.parseTipDealer({ tableId: 't', amount: 1 }))).toEqual({ tableId: 't', amount: 1 });
    expect(ok(v.parseTipDealer({ tableId: 't', amount: 1000 }))).toEqual({ tableId: 't', amount: 1000 });
    bad(v.parseTipDealer({ tableId: 't', amount: 0 }));
    bad(v.parseTipDealer({ tableId: 't', amount: 1001 }));
    bad(v.parseTipDealer({ tableId: 't', amount: 2.5 }));

    expect(ok(v.parseToggleSitOut({ tableId: 't', sitOut: true }))).toEqual({ tableId: 't', sitOut: true });
    bad(v.parseToggleSitOut({ tableId: 't', sitOut: 'yes' }));
    expect(ok(v.parseQueueForSeat({ tableId: 't', join: false }))).toEqual({ tableId: 't', join: false });
    bad(v.parseQueueForSeat({ tableId: 't' }));
  });

  it('parseCreatePrivateLobby accepts roulette and a Teen Patti variant', () => {
    const base = {
      playerId: 'host',
      displayName: 'Host',
      avatarPreset: 'fedora',
      lobbyName: 'Room',
      startingStack: 5000,
      turnTimerSec: 15,
      allowedGames: ['roulette', 'teen-patti'],
    };
    expect(ok(v.parseCreatePrivateLobby({ ...base, teenPattiVariant: '999' }))).toMatchObject({
      allowedGames: ['roulette', 'teen-patti'],
      teenPattiVariant: '999',
    });
    expect(ok(v.parseCreatePrivateLobby(base)).teenPattiVariant).toBeUndefined();
    bad(v.parseCreatePrivateLobby({ ...base, teenPattiVariant: 'JOKER' }));
    bad(v.parseCreatePrivateLobby({ ...base, allowedGames: ['craps'] }));
  });
});
