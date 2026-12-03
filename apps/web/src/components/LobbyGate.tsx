'use client';

/* eslint-disable @next/next/no-img-element */
import type { GameKind, TeenPattiVariantId } from '@velvet-noir/shared-events';
import { FormEvent, useEffect, useState } from 'react';
import { noirAudio } from '../audio/noirAudio';
import { GAME_LABEL } from '../canvas/floorLayout';
import { AVATAR_PRESETS, SPRITE_MANIFEST } from '../canvas/spriteAtlas';
import { wakeServer, multiplayerConfigured } from '../network/socketClient';
import { uiStore, useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { DiceIcon } from './icons';
import { endGuest, isGuestCard, randomAlias, startGuest } from './identity';
import { IntroCutscene } from './IntroCutscene';
import { enterAfterIntro, INTRO_SEEN_KEY } from './introScript';
import { SoundControl } from './SoundControl';

type Tab = 'public' | 'join' | 'create';
type House = 'checking' | 'online' | 'offline';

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

const GUIDE: ReadonlyArray<[title: string, text: string]> = [
  ['Walk & Explore', 'Move with WASD or the thumb pads. Look at anything and press E.'],
  ['Grab Drinks & Shows', 'Order at the Velvet Bar, take a show seat and tip the band.'],
  ['Play 9 Casino Games', 'Teen Patti, Hold’em, Blackjack, Roulette, Slots, Baccarat, Noir Dice, Hi-Lo & Lucky Wheel.'],
];

const LIKENESS: Record<string, string> = {
  inspector: 'Grey felt, sharp eyes',
  widow: 'Pillbox hat, colder stare',
  broker: 'Navy pinstripe, gold band',
  drifter: 'Flat cap, three-day stubble',
};

const HIGHLIGHTS: ReadonlyArray<[title: string, text: string]> = [
  ['Play Solo House', 'Every table, dealt right here in your browser.'],
  ['Enter Multiplayer Floor', 'The public casino or a private room with friends.'],
];

const HOUSE_LINE: Record<House, string> = {
  checking: 'Checking the velvet ropes…',
  online: 'The multiplayer floor is open.',
  offline: 'Solo House is open: every game, played right here in your browser.',
};

function QuickGuide() {
  const seen = useUiStore((s) => s.tutorialSeen);
  // Saved choices are read after mount, so nothing flashes for a returning guest.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || seen) return null;
  return (
    <section className="guide" aria-label="Quick guide">
      <ol>
        {GUIDE.map(([title, text], i) => (
          <li key={title}>
            <i aria-hidden>{i + 1}</i>
            <strong>{title}</strong>
            <span>{text}</span>
          </li>
        ))}
      </ol>
      <button type="button" className="link" onClick={() => uiStore.getState().setTutorialSeen(true)}>
        Skip guide
      </button>
    </section>
  );
}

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
  const [house, setHouse] = useState<House>('checking');
  const [knock, setKnock] = useState(0);
  const [guest, setGuest] = useState(false);
  const [recoverOpen, setRecoverOpen] = useState(false);
  const [recoverInput, setRecoverInput] = useState('');
  const [recoverPin, setRecoverPin] = useState('');
  const [recoverBusy, setRecoverBusy] = useState(false);
  const [recoverMsg, setRecoverMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [legalOpen, setLegalOpen] = useState(false);
  const [ageOk, setAgeOk] = useState(false);
  /** The opening story on screen, and what to do once it ends (null for a replay). */
  const [intro, setIntro] = useState<{ then: (() => void) | null } | null>(null);
  const [introSeen, setIntroSeen] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem('vn.age18') === '1') setAgeOk(true);
      setIntroSeen(window.localStorage.getItem(INTRO_SEEN_KEY) === '1');
    } catch {
      // Storage disabled.
    }
  }, []);

  // Invite links arrive as /?room=CODE.
  useEffect(() => {
    const invite = new URLSearchParams(window.location.search).get('room');
    if (invite) {
      setRoomCode(invite.toUpperCase());
      setTab('join');
    }
  }, []);

  // A sleeping server is woken quietly while the player picks a name.
  useEffect(() => {
    let alive = true;
    const stop = new AbortController();
    if (!multiplayerConfigured()) {
      setHouse('offline');
      return;
    }
    setHouse('checking');
    void wakeServer(undefined, { signal: stop.signal }).then((awake) => {
      if (alive) setHouse(awake ? 'online' : 'offline');
    });
    return () => {
      alive = false;
      // Leaving the gate (into the solo house, say) ends the knocking.
      stop.abort();
    };
  }, [knock]);

  useEffect(() => setGuest(isGuestCard(profile.playerId)), [profile.playerId]);

  const name = profile.displayName.trim();
  const ready = name.length > 0 && profile.playerId !== '' && ageOk;
  const valid =
    ready &&
    (tab === 'public' ||
      (tab === 'join' && roomCode.trim().length > 0) ||
      (tab === 'create' && lobbyName.trim().length > 0 && games.length > 0 && startingStack > 0));

  /** The first entry on this device plays the opening story first; the entry waits for it. */
  const afterIntro = (enter: () => void) => {
    enterAfterIntro(enter, (then) => setIntro({ then }));
  };

  const endIntro = () => {
    const then = intro?.then ?? null;
    setIntro(null);
    setIntroSeen(true);
    then?.();
  };

  const enterSolo = () => {
    // A press is a user gesture, so the lounge band may start here.
    noirAudio.unlockFromGesture();
    const card = { playerId: profile.playerId, displayName: name, avatarPreset: profile.avatarPreset };
    afterIntro(() => casinoStore.getState().enterSoloHouse(card));
  };

  const replayIntro = () => {
    noirAudio.unlockFromGesture();
    setIntro({ then: null });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    noirAudio.unlockFromGesture();
    if (!valid || joining || house !== 'online') return;
    // Everything the entry needs is captured now, so the story can play in between.
    const code = roomCode.trim().toUpperCase();
    const secret = password || undefined;
    const room = {
      lobbyName: lobbyName.trim(),
      password: secret,
      startingStack,
      turnTimerSec,
      allowedGames: games,
      ...(games.includes('teen-patti') ? { teenPattiVariant: variant } : {}),
    };
    const which = tab;
    afterIntro(() => {
      const store = casinoStore.getState();
      store.setProfile({ displayName: name });
      if (which === 'public') store.joinLobby({ lobbyType: 'public' });
      else if (which === 'join') store.joinLobby({ lobbyType: 'private', roomCode: code, password: secret });
      else store.createPrivateLobby(room);
    });
  };

  const switchCard = () => {
    const fallback = { displayName: randomAlias(), avatarPreset: profile.avatarPreset || AVATAR_PRESETS[0] };
    const { isGuest, ...card } = guest ? endGuest(fallback) : startGuest(fallback);
    casinoStore.getState().setProfile(card);
    setGuest(isGuest);
  };

  const doRecover = async () => {
    if (!recoverInput.trim()) return;
    setRecoverBusy(true);
    setRecoverMsg(null);
    const res = await casinoStore.getState().recoverAccount(recoverInput.trim(), recoverPin.trim() || undefined);
    setRecoverBusy(false);
    if (!res.ok) {
      setRecoverMsg({ ok: false, text: res.error ?? 'Could not recover account' });
      return;
    }
    setRecoverMsg({ ok: true, text: 'Member card restored. Welcome back.' });
    setRecoverPin('');
  };

  const storyLabel = introSeen ? 'Replay Intro' : 'Watch Opening Story';

  return (
    <>
      <div className="gate">
        <div className="gate__topbar">
          <button type="button" className="gate__story" onClick={replayIntro}>
            <PlayGlyph />
            <span>{storyLabel}</span>
          </button>
          <div className="gate__sound">
            <SoundControl />
          </div>
        </div>
        <div className="gate__layout">
          <header className="gate__crest">
            <p className="gate__eyebrow">A Midnight Social Casino</p>
            <h1 className="gate__title">
              Velvet <span>Noir</span>
            </h1>
            <div className="gate__rule" aria-hidden>
              <i />
              <b />
              <i />
            </div>
            <p className="gate__badge">
              <b>18+</b> Virtual Social Casino
            </p>
            <p className="gate__tagline">
              Zero real money · 9 Classic Games · Live Jazz Lounge · Dual Virtual Currencies
            </p>
            <ul className="gate__highlights">
              {HIGHLIGHTS.map(([title, text]) => (
                <li key={title}>
                  <strong>{title}</strong>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
            <p className="gate__sub">
              Velvet Chips are play points only. They hold no cash value and never leave the house.
            </p>
          </header>
          <form className="gate__file" onSubmit={submit}>
            <p className="gate__filehead">
              <span>Guest dossier</span>
              <span>No. {profile.playerId ? profile.playerId.slice(-4).toUpperCase() : '----'}</span>
            </p>

            <QuickGuide />

            <div className="alias">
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
              <button
                type="button"
                className="btn alias__dice"
                aria-label="Roll a new alias"
                title="Roll a new alias"
                onClick={() => casinoStore.getState().setProfile({ displayName: randomAlias() })}
              >
                <DiceIcon />
              </button>
            </div>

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
                  <span className="avatars__name">{preset}</span>
                  <small className="avatars__note">{LIKENESS[preset]}</small>
                </button>
              ))}
            </fieldset>

            {house !== 'offline' && (
              <section className="gate__floor" aria-label="Multiplayer floor">
                <div className="tabs gate__tabs" role="tablist">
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
              </section>
            )}

            {joinError && (
              <p className="gate__error" role="alert">
                Entry refused — {joinError}
              </p>
            )}
            {joining && connection === 'offline' && (
              <p className="gate__error" role="alert">
                The floor is not answering. Still trying…
              </p>
            )}

            <p className={`gate__house gate__house--${house}`} role="status">
              <i aria-hidden />
              <span>{HOUSE_LINE[house]}</span>
              {house === 'offline' && multiplayerConfigured() && (
                <button type="button" className="link" onClick={() => setKnock((n) => n + 1)}>
                  Look for multiplayer
                </button>
              )}
            </p>

            <label className="gate__age">
              <input
                type="checkbox"
                checked={ageOk}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setAgeOk(checked);
                  try {
                    window.localStorage.setItem('vn.age18', checked ? '1' : '0');
                  } catch {
                    // ignore
                  }
                }}
              />
              <span>I confirm I am 18+ and agree to the Terms &amp; Virtual Play Policy.</span>
            </label>

            <div className="gate__actions">
              {house !== 'offline' && (
                <button type="submit" className="btn btn--primary gate__play" disabled={!valid || joining || house !== 'online'}>
                  {joining
                    ? 'Opening file…'
                    : tab === 'create'
                      ? 'Create room'
                      : tab === 'join'
                        ? 'Enter room'
                        : 'Enter Casino'}
                </button>
              )}
              {joining && (
                <button type="button" className="btn" onClick={() => casinoStore.getState().leaveLobby()}>
                  Cancel
                </button>
              )}
              <button
                type="button"
                className={house === 'offline' ? 'btn btn--primary gate__play gate__solo' : 'btn gate__solo'}
                disabled={!ready}
                onClick={enterSolo}
              >
                {house === 'offline' ? 'Enter Solo House' : 'Play Solo House (Offline)'}
              </button>
            </div>

            <p className="gate__card">
              <span>{guest ? 'Guest card, for this tab only.' : 'Your progress is kept on this device.'}</span>
              <span className="gate__cardlinks">
                <button type="button" className="link" onClick={() => setRecoverOpen((v) => !v)}>
                  {recoverOpen ? 'Hide recovery' : 'Recover account'}
                </button>
                <button type="button" className="link" onClick={() => setLegalOpen((v) => !v)}>
                  Terms &amp; Fair Play
                </button>
                <button type="button" className="link" disabled={joining} onClick={switchCard}>
                  {guest ? 'Return to my card' : 'New Guest'}
                </button>
              </span>
            </p>

            {recoverOpen && (
              <div className="gate__recover">
                <div className="grid2">
                  <label className="field">
                    <span>Handle or Recovery Code</span>
                    <input
                      value={recoverInput}
                      placeholder="@handle or VN7Q-..."
                      onChange={(e) => setRecoverInput(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>PIN (if using handle)</span>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      value={recoverPin}
                      placeholder="4–8 digits"
                      onChange={(e) => setRecoverPin(e.target.value)}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  className="btn btn--small btn--primary"
                  disabled={recoverBusy || !recoverInput.trim()}
                  onClick={() => void doRecover()}
                >
                  {recoverBusy ? 'Checking…' : 'Restore Member Card'}
                </button>
                {recoverMsg && (
                  <p className={recoverMsg.ok ? 'fineprint' : 'gate__error'} role="status">
                    {recoverMsg.text}
                  </p>
                )}
              </div>
            )}

            {legalOpen && (
              <div className="gate__legal">
                <p className="fineprint">
                  18+ Virtual Social Casino. Velvet Chips have no cash value and cannot be exchanged or withdrawn.
                  Results use SHA-256 pre-committed seeds verifiable in-browser. Locally saved Solo progress lives in browser storage; link a handle for server account recovery.
                </p>
              </div>
            )}
          </form>
        </div>
      </div>
      {intro && (
        <IntroCutscene
          displayName={name}
          avatarPreset={profile.avatarPreset}
          seed={profile.playerId}
          onDone={endIntro}
        />
      )}
    </>
  );
}

function PlayGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
      <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M6.4 5.2 L11 8 L6.4 10.8 Z" fill="currentColor" />
    </svg>
  );
}
