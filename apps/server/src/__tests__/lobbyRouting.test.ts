import { describe, expect, it } from 'vitest';
import type { CreatePrivateLobbyPayload } from '@velvet-noir/shared-events';
import { hashLobbyPassword, verifyLobbyPassword } from '../state/lobbyManager';
import { tableIdFor } from '../state/tableManager';
import { createHarness } from './helpers';

const privatePayload = (over: Partial<CreatePrivateLobbyPayload> = {}): CreatePrivateLobbyPayload => ({
  playerId: 'host',
  displayName: 'Host',
  avatarPreset: 'fedora',
  lobbyName: 'Midnight Game',
  password: 'opensesame',
  startingStack: 5_000,
  turnTimerSec: 15,
  allowedGames: ['poker', 'teen-patti'],
  ...over,
});

describe('public casino floor shard routing', () => {
  it('routes players onto PUBLIC-1 with auto-created floor tables for every game', async () => {
    const h = await createHarness();
    const r = await h.join('p1');
    expect(r.roomCode).toBe('PUBLIC-1');
    const state = (await h.lobbyManager.buildLobbyState('PUBLIC-1', 'p1'))!;
    expect(state.lobbyType).toBe('public');
    expect(state.hostPlayerId).toBeNull();
    expect(state.yourChips).toBe(10_000);
    expect(state.freeSpinsRemaining).toBe(3);
    expect(state.tables.map((t) => t.gameType).sort()).toEqual(['blackjack', 'poker', 'roulette', 'slots', 'teen-patti']);
    expect(state.tables.map((t) => t.tableId)).toContain('PUBLIC-1:roulette-1');
    expect(state.tables.map((t) => t.tableId)).toContain('PUBLIC-1:poker-1');
    expect(state.players.map((p) => p.playerId)).toEqual(['p1']);
  });

  it('spills over into a new shard when full and honours an explicit PUBLIC-n code with space', async () => {
    const h = await createHarness({ lobby: { publicShardCapacity: 2 } });
    expect((await h.join('a')).roomCode).toBe('PUBLIC-1');
    expect((await h.join('b')).roomCode).toBe('PUBLIC-1');
    expect((await h.join('c')).roomCode).toBe('PUBLIC-2');
    expect(h.tableManager.tableSummaries('PUBLIC-2')).toHaveLength(5);
    // PUBLIC-1 is full, so an explicit request for it routes elsewhere
    expect((await h.join('d', 'public', { roomCode: 'PUBLIC-1' })).roomCode).toBe('PUBLIC-2');
    await h.lobbyManager.leaveLobby('a', 'PUBLIC-1');
    expect((await h.join('e', 'public', { roomCode: 'public-1' })).roomCode).toBe('PUBLIC-1');
    expect(h.lobbyManager.listPublicLobbies().map((l) => [l.roomCode, l.playerCount])).toEqual([
      ['PUBLIC-1', 2],
      ['PUBLIC-2', 2],
    ]);
  });

  it('keeps a global wallet across shards (no refill on rejoin)', async () => {
    const h = await createHarness({ lobby: { publicShardCapacity: 1 } });
    await h.join('p1');
    await h.sit('p1', 'poker', 0, 2_000);
    expect(await h.wallet('p1')).toBe(8_000);
    await h.lobbyManager.leaveLobby('p1', 'PUBLIC-1');
    await h.tableManager.idle();
    expect(await h.wallet('p1')).toBe(10_000); // buy-in returned on leave
    await h.join('p1');
    expect(await h.wallet('p1')).toBe(10_000);
  });

  it('switching lobbies leaves seats in the previous lobby', async () => {
    const h = await createHarness();
    await h.join('p1');
    await h.sit('p1', 'teen-patti', 0, 500);
    const created = await h.lobbyManager.createPrivateLobby(privatePayload({ playerId: 'p1', password: '' }));
    if (!created.ok) throw new Error(created.message);
    const r = await h.join('p1', 'private', { roomCode: created.value.roomCode });
    expect(r.previousRoomCode).toBe('PUBLIC-1');
    await h.tableManager.idle();
    expect(h.table('teen-patti').isSeated('p1')).toBe(false);
    expect(h.lobbyManager.floorPlayers('PUBLIC-1')).toHaveLength(0);
    expect(await h.wallet('p1')).toBe(10_000);
  });
});

describe('private lobbies', () => {
  it('creates an invite-code lobby with custom stack, timer and allowed games', async () => {
    const h = await createHarness();
    const created = await h.lobbyManager.createPrivateLobby(privatePayload());
    if (!created.ok) throw new Error(created.message);
    const code = created.value.roomCode;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);

    const r = await h.join('host', 'private', { roomCode: code }); // host needs no password
    expect(r.roomCode).toBe(code);
    const state = (await h.lobbyManager.buildLobbyState(code, 'host'))!;
    expect(state).toMatchObject({ lobbyType: 'private', isHost: true, hostPlayerId: 'host', lobbyName: 'Midnight Game' });
    expect(state.yourChips).toBe(5_000); // private stack, independent of the global wallet
    expect(state.tables.map((t) => t.gameType).sort()).toEqual(['poker', 'teen-patti']);
    expect(h.tableManager.getTable(tableIdFor(code, 'blackjack'))).toBeUndefined();
    expect(await h.wallet('host')).toBe(0); // never touched the global wallet

    // Private buy-in limits scale with the starting stack; turn timer comes from the lobby.
    await h.sit('host', 'poker', 0, 5_000, code);
    await h.join('guest', 'private', { roomCode: code, password: 'opensesame' });
    await h.sit('guest', 'poker', 1, 5_000, code);
    const poker = h.table('poker', code);
    expect(poker.maxBuyIn).toBe(5_000);
    poker.deal('host', { tableId: tableIdFor(code, 'poker') });
    expect(poker.snapshotFor('host').turnExpiresAtMs - h.scheduler.now()).toBe(15_000);
  });

  it('enforces room codes and passwords (host and current members exempt)', async () => {
    const h = await createHarness();
    const created = await h.lobbyManager.createPrivateLobby(privatePayload());
    if (!created.ok) throw new Error(created.message);
    const code = created.value.roomCode;
    const join = (playerId: string, extra: { roomCode?: string; password?: string }) =>
      h.lobbyManager.joinLobby({ playerId, displayName: playerId, avatarPreset: 'x', lobbyType: 'private', ...extra });

    expect(await join('g', {})).toMatchObject({ ok: false, code: 'ROOM_NOT_FOUND' });
    expect(await join('g', { roomCode: 'ZZZZZZ', password: 'opensesame' })).toMatchObject({ ok: false, code: 'ROOM_NOT_FOUND' });
    expect(await join('g', { roomCode: 'PUBLIC-1' })).toMatchObject({ ok: false, code: 'ROOM_NOT_FOUND' });
    expect(await join('g', { roomCode: code })).toMatchObject({ ok: false, code: 'INVALID_PASSWORD' });
    expect(await join('g', { roomCode: code, password: 'OPENSESAME' })).toMatchObject({ ok: false, code: 'INVALID_PASSWORD' });
    expect(h.lobbyManager.floorPlayers(code)).toHaveLength(0);

    expect(await join('g', { roomCode: code.toLowerCase(), password: 'opensesame' })).toMatchObject({ ok: true });
    // Rejoin (e.g. reconnect) as an existing member does not need the password again
    expect(await join('g', { roomCode: code })).toMatchObject({ ok: true, value: { rejoined: true } });
    expect(await join('host', { roomCode: code })).toMatchObject({ ok: true });
  });

  it('never routes a public join into a private lobby', async () => {
    const h = await createHarness();
    const created = await h.lobbyManager.createPrivateLobby(privatePayload());
    if (!created.ok) throw new Error(created.message);
    const r = await h.join('sneaky', 'public', { roomCode: created.value.roomCode });
    expect(r.roomCode).toBe('PUBLIC-1');
    expect(h.lobbyManager.floorPlayers(created.value.roomCode)).toHaveLength(0);
  });

  it('validates private lobby settings', async () => {
    const h = await createHarness();
    const create = (over: Partial<CreatePrivateLobbyPayload>) => h.lobbyManager.createPrivateLobby(privatePayload(over));
    expect(await create({ startingStack: 10 })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await create({ startingStack: 2.5 })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await create({ turnTimerSec: 1 })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await create({ turnTimerSec: 600 })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await create({ allowedGames: [] })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await create({ allowedGames: ['craps' as never] })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await create({ teenPattiVariant: 'JOKER' as never })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await create({ lobbyName: '   ' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await create({ password: 'x'.repeat(65) })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('accepts roulette as an allowed private-lobby game', async () => {
    const h = await createHarness();
    const created = await h.lobbyManager.createPrivateLobby(privatePayload({ allowedGames: ['roulette', 'poker'] }));
    if (!created.ok) throw new Error(created.message);
    const code = created.value.roomCode;
    expect(h.lobbyManager.getLobby(code)?.allowedGames).toEqual(['poker', 'roulette']);
    const summaries = h.tableManager.tableSummaries(code);
    expect(summaries.map((t) => t.gameType).sort()).toEqual(['poker', 'roulette']);
    expect(summaries.find((t) => t.gameType === 'roulette')).toMatchObject({
      tableId: `${code}:roulette-1`,
      phase: 'BETTING',
      maxSeats: 8,
      minBet: 10,
    });
    expect(h.tableManager.getRouletteTable(`${code}:roulette-1`)?.descriptor.walletScope).toBe(code);
  });

  it('stores only a salted scrypt hash of the password', async () => {
    const h = await createHarness();
    const created = await h.lobbyManager.createPrivateLobby(privatePayload());
    if (!created.ok) throw new Error(created.message);
    const stored = (await h.store.getLobby(created.value.roomCode))!;
    expect(stored.passwordHash).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    expect(JSON.stringify(stored)).not.toContain('opensesame');
    expect(verifyLobbyPassword('opensesame', stored.passwordHash!)).toBe(true);
    expect(verifyLobbyPassword('nope', stored.passwordHash!)).toBe(false);
    expect(hashLobbyPassword('same')).not.toBe(hashLobbyPassword('same'));
    expect(h.lobbyManager.lookupPrivateLobby(created.value.roomCode)).toMatchObject({ hasPassword: true, startingStack: 5_000 });
  });

  it('tears down an empty private lobby after the idle TTL, returning table chips first', async () => {
    const h = await createHarness({ lobby: { privateLobbyIdleTtlMs: 60_000 } });
    const created = await h.lobbyManager.createPrivateLobby(privatePayload({ password: '' }));
    if (!created.ok) throw new Error(created.message);
    const code = created.value.roomCode;
    await h.join('host', 'private', { roomCode: code });
    await h.lobbyManager.leaveLobby('host', code);
    h.scheduler.advance(59_999);
    expect(h.lobbyManager.getLobby(code)).toBeDefined();
    h.scheduler.advance(1);
    await h.tableManager.idle();
    await new Promise((r) => setImmediate(r));
    expect(h.lobbyManager.getLobby(code)).toBeUndefined();
    expect(await h.store.getLobby(code)).toBeNull();
    expect(h.tableManager.tableSummaries(code)).toEqual([]);
  });
});
