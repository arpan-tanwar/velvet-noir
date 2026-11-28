'use client';

/* eslint-disable @next/next/no-img-element */
import type { GameKind, TeenPattiVariantId } from '@velvet-noir/shared-events';
import { FormEvent, useEffect, useState } from 'react';
import { noirAudio } from '../audio/noirAudio';
import { GAME_LABEL } from '../canvas/floorLayout';
import { AVATAR_PRESETS, SPRITE_MANIFEST } from '../canvas/spriteAtlas';
import { ROOM_TIERS } from '../lib/progression';
import { SERVER_URL } from '../network/socketClient';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { SoundControl } from './SoundControl';

type Tab = 'public' | 'join' | 'create';

const TABS: Array<[Tab, string]> = [
  ['public', 'Public casino'],
  ['join', 'Join private room'],
  ['create', 'Create private room'],
];

const GAMES: GameKind[] = ['teen-patti', 'poker', 'blackjack', 'slots', 'roulette'];

export const TEEN_PATTI_VARIANTS: ReadonlyArray<[TeenPattiVariantId, string]> = [
  ['CLASSIC', 'Classic'],
  ['MUFLIS', 'Muflis (lowest hand wins)'],
  ['AK47', 'AK47 (A, K, 4, 7 wild)'],
  ['999', '999 (closest to nine-nine-nine)'],
  ['HUKAM', 'Hukam (house wild card)'],
];

export function LobbyGate() {
  const profile = useCasinoStore((s) => s.profile);
  const joining = useCasinoStore((s) => s.joining);
  const joinError = useCasinoStore((s) => s.joinError);
  const connection = useCasinoStore((s) => s.connection);

  const [tab, setTab] = useState<Tab>('public');
  const [roomCode, setRoomCode] = useState('');
  const [password, setPassword] = useState('');
  const [lobbyName, setLobbyName] = useState('The Back Room');
  const [startingStack, setStartingStack] = useState(5000);
  const [turnTimerSec, setTurnTimerSec] = useState(30);
  const [games, setGames] = useState<GameKind[]>(GAMES);
  const [variant, setVariant] = useState<TeenPattiVariantId>('CLASSIC');

  // Invite links arrive as /?room=CODE.
  useEffect(() => {
    const invite = new URLSearchParams(window.location.search).get('room');
    if (invite) {
      setRoomCode(invite.toUpperCase());
      setTab('join');
    }
  }, []);

  const name = profile.displayName.trim();
  const valid =
    name.length > 0 &&
    profile.playerId !== '' &&
    (tab === 'public' ||
      (tab === 'join' && roomCode.trim().length > 0) ||
      (tab === 'create' && lobbyName.trim().length > 0 && games.length > 0 && startingStack > 0));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Submitting is a user gesture, so the lounge band may start here.
    noirAudio.unlockFromGesture();
    if (!valid || joining) return;
    const store = casinoStore.getState();
    store.setProfile({ displayName: name });
    if (tab === 'public') {
      store.joinLobby({ lobbyType: 'public' });
    } else if (tab === 'join') {
      store.joinLobby({
        lobbyType: 'private',
        roomCode: roomCode.trim().toUpperCase(),
        password: password || undefined,
      });
    } else {
      store.createPrivateLobby({
        lobbyName: lobbyName.trim(),
        password: password || undefined,
        startingStack,
        turnTimerSec,
        allowedGames: games,
        ...(games.includes('teen-patti') ? { teenPattiVariant: variant } : {}),
      });
    }
  };

  return (
    <div className="gate">
      <div className="gate__sound">
        <SoundControl />
      </div>
      <form className="gate__file" onSubmit={submit}>
        <header className="gate__header">
          <h1 className="gate__title">Velvet Noir</h1>
          <p className="gate__sub">
            A closed-loop social casino. Velvet Chips are play points only — they hold no cash
            value and never leave the house.
          </p>
        </header>

        <label className="field">
          <span>Alias</span>
          <input
            value={profile.displayName}
            maxLength={20}
            placeholder="Name on the file"
            autoComplete="nickname"
            onChange={(e) => casinoStore.getState().setProfile({ displayName: e.target.value })}
          />
        </label>

        <fieldset className="avatars">
          <legend>Likeness</legend>
          {AVATAR_PRESETS.map((preset) => (
            <button
              type="button"
              key={preset}
              className="avatars__item"
              aria-pressed={profile.avatarPreset === preset}
              onClick={() => casinoStore.getState().setProfile({ avatarPreset: preset })}
            >
              <img src={SPRITE_MANIFEST[`token:${preset}`].src} alt="" width={48} height={48} />
              <span>{preset}</span>
            </button>
          ))}
        </fieldset>

        <div className="tabs" role="tablist">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'public' && (
          <>
            <p className="gate__note">
              Walk the floor in first person. Take an open stool, order at the Velvet Bar, linger by
              the jazz stage or work the machines.
            </p>
            <ol className="ladder" aria-label="Floors of the house">
              {ROOM_TIERS.map((tier) => (
                <li key={tier.id}>
                  <strong>{tier.name}</strong>
                  <span>Level {tier.requiredLevel}</span>
                </li>
              ))}
            </ol>
          </>
        )}

        {tab === 'join' && (
          <div className="grid2">
            <label className="field">
              <span>Invite code</span>
              <input
                value={roomCode}
                maxLength={12}
                placeholder="6-character code"
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                maxLength={64}
                placeholder="If the room has one"
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          </div>
        )}

        {tab === 'create' && (
          <>
            <div className="grid2">
              <label className="field">
                <span>Room name</span>
                <input
                  value={lobbyName}
                  maxLength={32}
                  onChange={(e) => setLobbyName(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Password (optional)</span>
                <input
                  type="password"
                  value={password}
                  maxLength={64}
                  autoComplete="new-password"
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Starting stack</span>
                <input
                  type="number"
                  min={500}
                  max={1_000_000}
                  step={500}
                  value={startingStack}
                  onChange={(e) => setStartingStack(Math.floor(Number(e.target.value)))}
                />
              </label>
              <label className="field">
                <span>Turn clock</span>
                <select
                  value={turnTimerSec}
                  onChange={(e) => setTurnTimerSec(Number(e.target.value))}
                >
                  {[15, 30, 60].map((s) => (
                    <option key={s} value={s}>
                      {s} seconds
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {games.includes('teen-patti') && (
              <label className="field">
                <span>Teen Patti variant</span>
                <select
                  value={variant}
                  onChange={(e) => setVariant(e.target.value as TeenPattiVariantId)}
                >
                  {TEEN_PATTI_VARIANTS.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <fieldset className="checks">
              <legend>Games on the floor</legend>
              {GAMES.map((game) => (
                <label key={game}>
                  <input
                    type="checkbox"
                    checked={games.includes(game)}
                    onChange={(e) =>
                      setGames((current) =>
                        e.target.checked
                          ? [...current, game]
                          : current.filter((g) => g !== game)
                      )
                    }
                  />
                  {GAME_LABEL[game]}
                </label>
              ))}
            </fieldset>
          </>
        )}

        {joinError && (
          <p className="gate__error" role="alert">
            Entry refused — {joinError}
          </p>
        )}
        {joining && connection === 'offline' && (
          <p className="gate__error" role="alert">
            No answer from {SERVER_URL}. Retrying…
          </p>
        )}

        <div className="gate__actions">
          <button type="submit" className="btn btn--primary" disabled={!valid || joining}>
            {joining
              ? 'Opening file…'
              : tab === 'create'
                ? 'Create room'
                : tab === 'join'
                  ? 'Enter room'
                  : 'Enter the floor'}
          </button>
          {joining && (
            <button type="button" className="btn" onClick={() => casinoStore.getState().leaveLobby()}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
