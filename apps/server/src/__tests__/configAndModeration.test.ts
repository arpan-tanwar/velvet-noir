import { afterEach, describe, expect, it } from 'vitest';
import { parseTrustProxy, startVelvetNoirServer } from '../index';
import { RECENT_CHAT_PER_ROOM } from '../socket/socketGateway';
import { silentLogger } from './helpers';

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (cleanups.length > 0) await cleanups.pop()!();
});

describe('TRUST_PROXY parsing', () => {
  it('treats 0 / false as zero hops, even in production', () => {
    expect(parseTrustProxy('0', true)).toBe(0);
    expect(parseTrustProxy('false', true)).toBe(0);
    expect(parseTrustProxy(' 0 ', false)).toBe(0);
  });
  it('accepts hop counts, maps "true" to one hop and defaults to one hop only in production', () => {
    expect(parseTrustProxy('2', false)).toBe(2);
    expect(parseTrustProxy('true', false)).toBe(1);
    expect(parseTrustProxy(undefined, true)).toBe(1);
    expect(parseTrustProxy(undefined, false)).toBeUndefined();
  });
  it('rejects anything else instead of silently becoming NaN', () => {
    expect(() => parseTrustProxy('yes', true)).toThrow(/TRUST_PROXY/);
    expect(() => parseTrustProxy('-1', true)).toThrow(/TRUST_PROXY/);
  });
});

describe('chat moderation cache', () => {
  it('keeps each room\'s reportable history: a busy room cannot evict another room\'s messages', async () => {
    const server = await startVelvetNoirServer({ port: 0, logger: silentLogger });
    cleanups.push(() => server.close());
    type Rec = { id: string; roomCode: string; playerId: string; message: string; ts: number; reporters: Set<string> };
    const gw = server.gateway as unknown as {
      rememberChat(rec: Rec): void;
      recentChatByRoom: Map<string, Map<string, Rec>>;
    };
    const rec = (roomCode: string, id: string): Rec => ({ id, roomCode, playerId: 'p', message: 'm', ts: 1, reporters: new Set() });
    gw.rememberChat(rec('QUIET1', 'quiet-msg'));
    for (let i = 0; i < 5_000; i++) gw.rememberChat(rec('BUSY01', `busy-${i}`));
    expect(gw.recentChatByRoom.get('QUIET1')?.has('quiet-msg')).toBe(true);
    expect(gw.recentChatByRoom.get('BUSY01')?.size).toBe(RECENT_CHAT_PER_ROOM);
    expect(gw.recentChatByRoom.get('BUSY01')?.has('busy-4999')).toBe(true);
  });
});
