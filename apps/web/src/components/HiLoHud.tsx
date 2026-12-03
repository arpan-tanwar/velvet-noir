'use client';

/** Hi-Lo Ladder: call the next card, climb, and take the pot before you miss. */
import {
  HILO_LIMITS,
  HILO_MAX_RUNGS,
  hiLoCards,
  verifyFairSeedCommitment,
} from '@velvet-noir/game-engines/web';
import type { HiLoStateEvent } from '@velvet-noir/shared-events';
import { useEffect, useState } from 'react';
import { ROOM_DEALERS } from '../lib/storyArc';
import { uiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { ChipPicker, useFloorLimits } from './BetBoard';
import { formatChips } from './format';
import { HousePanel, useMediaQuery } from './Modal';

const SUIT = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' } as const;
const FACE: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const face = (rank: number) => FACE[rank] ?? String(rank);

/** Replays the finished round from the revealed seed. */
export function hiLoVerified(round: HiLoStateEvent): boolean {
  if (!round.serverSeed || !verifyFairSeedCommitment(round.serverSeed, round.serverSeedHash)) return false;
  const replay = hiLoCards(round.serverSeed, round.clientSeed, round.nonce, round.cards.length);
  return replay.every((c, i) => c.rank === round.cards[i]!.rank && c.suit === round.cards[i]!.suit);
}

function Card({ card }: { card: HiLoStateEvent['cards'][number] }) {
  const red = card.suit === 'hearts' || card.suit === 'diamonds';
  return (
    <span
      className={`card3d${red ? ' card3d--red' : ''}`}
      role="img"
      aria-label={`${face(card.rank)} of ${card.suit}`}
    >
      <b>{face(card.rank)}</b>
      <i>{SUIT[card.suit]}</i>
    </span>
  );
}

export function HiLoHud() {
  const { round, pending } = useCasinoStore((s) => s.hilo);
  const chips = useCasinoStore((s) => s.chips);
  const online = useCasinoStore((s) => s.connection === 'online');
  const touch = useMediaQuery('(pointer: coarse)');
  const limits = useFloorLimits(HILO_LIMITS);
  const stakes = [1, 5, 25, 100].map((n) => n * limits.minBet).filter((n) => n <= limits.maxBet);
  const [stake, setStake] = useState(limits.minBet);
  const open = round?.status === 'playing' ? round : null;
  const busy = pending || !online;
  const play = casinoStore.getState().playHiLo;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const k = event.key.toLowerCase();
      if (open?.offers && !busy) {
        if (k === 'h') play('higher');
        else if (k === 'l') play('lower');
        else if (k === 'c' && open.rungs > 0) play('cashout');
      } else if (!busy && (k === ' ' || k === 'enter') && stake <= chips && stake >= limits.minBet) {
        event.preventDefault();
        play('start', stake);
      }
      if (k === 'v' && round?.serverSeed) uiStore.getState().openPanel('fair');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, play, stake, chips, limits.minBet, round?.serverSeed]);

  return (
    <HousePanel
      title="Hi-Lo Ladder"
      eyebrow={`Ladder kept by ${ROOM_DEALERS.hilo.name} · ${formatChips(limits.minBet)}–${formatChips(limits.maxBet)} · Bankroll ${formatChips(chips)}`}
      dock
      stage
    >
      <div className="felt hilo">
        <div className="hilo__cards">
          {round ? (
            round.cards.slice(-5).map((card, i) => <Card key={`${round.nonce}-${round.cards.length}-${i}`} card={card} />)
          ) : (
            <span className="card3d card3d--back" aria-hidden />
          )}
        </div>
        <p className="felt__verdict" role="status">
          {!round
            ? 'Stake, then call the next card higher or lower'
            : round.status === 'playing'
              ? `Rung ${round.rungs} of ${HILO_MAX_RUNGS} · ${
                  round.rungs ? `pot ${formatChips(round.pot)}` : `${formatChips(round.stake)} staked`
                }`
              : round.status === 'lost'
                ? `Missed. ${formatChips(round.stake)} lost`
                : `Cashed ${formatChips(round.pot)} after ${round.rungs} rung${round.rungs === 1 ? '' : 's'}`}
        </p>
      </div>

      {open?.offers ? (
        <div className="hilo__calls">
          {(['higher', 'lower'] as const).map((guess) => {
            const offer = open.offers![guess];
            return (
              <button
                type="button"
                key={guess}
                className="btn btn--strong hilo__call"
                disabled={busy}
                onClick={() => play(guess)}
              >
                <strong>
                  {guess === 'higher' ? '▲ Higher' : '▼ Lower'}
                  {offer.orSame ? ' or same' : ''}
                </strong>
                <span>
                  {Math.round((offer.ways / 13) * 100)}% · pot {formatChips(offer.pot)}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            className="btn btn--primary btn--lead hilo__cash"
            disabled={busy || open.rungs === 0}
            onClick={() => play('cashout')}
          >
            {open.rungs ? `Cash out ${formatChips(open.pot)}` : 'Climb a rung to cash out'}
          </button>
        </div>
      ) : (
        <div className="slipbar">
          <ChipPicker values={stakes} value={stake} onPick={setStake} />
          <span className="slipbar__total">
            Stake <strong>{formatChips(stake)}</strong>
          </span>
          <div className="slipbar__actions">
            <button
              type="button"
              className="btn btn--primary btn--lead"
              disabled={busy || stake > chips || stake < limits.minBet}
              onClick={() => play('start', stake)}
            >
              {pending ? 'Dealing…' : 'Deal'}
            </button>
          </div>
        </div>
      )}

      <p className="fineprint">
        {round?.serverSeed
          ? hiLoVerified(round)
            ? 'Verified: these cards match the seed sealed before your stake.'
            : 'These cards do not match the sealed seed.'
          : `Every card is fixed by a seed sealed before you stake, and revealed when the round ends. ${
              touch ? 'Tap Higher or Lower, and cash out between rungs.' : 'Keys: H higher · L lower · C cash out.'
            }`}
        {round?.serverSeed && (
          <>
            {' '}
            <button type="button" className="link" onClick={() => uiStore.getState().openPanel('fair')}>
              Verify Fair
            </button>
          </>
        )}
      </p>
      {round && <p className="fineprint hilo__hash">Seed hash {round.serverSeedHash.slice(0, 16)}…</p>}
    </HousePanel>
  );
}
