'use client';

/** Punto Banco: five spots, one coup, and the bead road. */
import { BACCARAT_BANKER_STEP } from '@velvet-noir/game-engines/web';
import type {
  BaccaratBetKind,
  BaccaratCardView,
  BaccaratResultEvent,
} from '@velvet-noir/shared-events';
import { BACCARAT_LIMITS } from '../lib/progression';
import { ROOM_DEALERS } from '../lib/storyArc';
import { uiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { BetSpot, SlipActions, useBetSlip, useFloorLimits } from './BetBoard';
import { formatChips } from './format';
import { HousePanel } from './Modal';
import { useRevealed } from './reveal';

const SUIT: Record<BaccaratCardView['suit'], string> = {
  SPADES: '♠',
  HEARTS: '♥',
  DIAMONDS: '♦',
  CLUBS: '♣',
};

const SPOTS: ReadonlyArray<{ kind: BaccaratBetKind; label: string; odds: string; tone: string }> = [
  { kind: 'PLAYER_PAIR', label: 'P. Pair', odds: '11:1', tone: 'player' },
  { kind: 'PLAYER', label: 'Player', odds: '1:1', tone: 'player' },
  { kind: 'TIE', label: 'Tie', odds: '8:1', tone: 'tie' },
  { kind: 'BANKER', label: 'Banker', odds: '0.95:1 · by 20', tone: 'banker' },
  { kind: 'BANKER_PAIR', label: 'B. Pair', odds: '11:1', tone: 'banker' },
];

const BANKER_STEPS = { BANKER: BACCARAT_BANKER_STEP };

function Card3D({ card, order }: { card: BaccaratCardView; order: number }) {
  const red = card.suit === 'HEARTS' || card.suit === 'DIAMONDS';
  return (
    <span
      className={`card3d${red ? ' card3d--red' : ''}`}
      style={{ animationDelay: `${order * 220}ms` }}
      role="img"
      aria-label={`${card.rank} of ${card.suit.toLowerCase()}`}
    >
      <b>{card.rank}</b>
      <i>{SUIT[card.suit]}</i>
    </span>
  );
}

function Hand({
  name,
  cards,
  total,
  winner,
  start,
}: {
  name: string;
  cards: readonly BaccaratCardView[] | undefined;
  total: number | undefined;
  winner: boolean;
  start: number;
}) {
  return (
    <div className={`bachand${winner ? ' bachand--won' : ''}`}>
      <span className="bachand__name">{name}</span>
      <div className="bachand__cards">
        {cards ? (
          cards.map((card, i) => <Card3D key={i} card={card} order={start + i * 2} />)
        ) : (
          <>
            <span className="card3d card3d--back" aria-hidden />
            <span className="card3d card3d--back" aria-hidden />
          </>
        )}
      </div>
      <strong className="bachand__total">{total ?? '–'}</strong>
    </div>
  );
}

const BEAD: Record<BaccaratResultEvent['winner'], string> = { PLAYER: 'P', BANKER: 'B', TIE: 'T' };

export function BeadRoad({ history }: { history: readonly BaccaratResultEvent[] }) {
  return (
    <ol className="beads" aria-label="Recent results, oldest first">
      {history.length === 0 && <li className="beads__empty">No coups yet</li>}
      {[...history].reverse().map((round) => (
        <li
          key={round.roundId}
          className={`beads__bead beads__bead--${round.winner.toLowerCase()}`}
          title={`${round.winner.toLowerCase()} ${round.playerTotal}–${round.bankerTotal}`}
        >
          {BEAD[round.winner]}
        </li>
      ))}
    </ol>
  );
}

export function BaccaratHud() {
  const playing = useCasinoStore((s) => s.baccarat.playing);
  const result = useCasinoStore((s) => s.baccarat.result);
  const history = useRevealed(useCasinoStore((s) => s.baccarat.history));
  const settled = useRevealed(result);
  const connection = useCasinoStore((s) => s.connection);
  const bankroll = useRevealed(useCasinoStore((s) => s.chips));
  const limits = useFloorLimits(BACCARAT_LIMITS);
  const slip = useBetSlip<BaccaratBetKind>(limits, BANKER_STEPS);
  // Cards fly while the totals and the verdict wait for the last one.
  const done = result !== null && settled === result;
  const busy = playing || (result !== null && !done);
  const won = (kind: BaccaratBetKind) =>
    done && (result.winner === kind || (kind === 'PLAYER_PAIR' && result.playerPair) || (kind === 'BANKER_PAIR' && result.bankerPair));

  const lastBaccaratProof = useCasinoStore((s) => s.lastBaccaratProof);

  return (
    <HousePanel
      title="Baccarat"
      eyebrow={`Punto Banco with ${ROOM_DEALERS.baccarat.name} · ${formatChips(limits.minBet)}–${formatChips(limits.maxBet)} a spot · Bankroll ${formatChips(bankroll)}`}
      dock
      stage
    >
      <div className="felt felt--baccarat">
        <div className="bactable">
          <Hand
            key={`p-${result?.roundId ?? 'idle'}`}
            name="Player"
            cards={result?.playerCards}
            total={done ? result.playerTotal : undefined}
            winner={done && result.winner === 'PLAYER'}
            start={0}
          />
          <Hand
            key={`b-${result?.roundId ?? 'idle'}`}
            name="Banker"
            cards={result?.bankerCards}
            total={done ? result.bankerTotal : undefined}
            winner={done && result.winner === 'BANKER'}
            start={1}
          />
        </div>
        <p className="felt__verdict" role="status">
          {playing
            ? 'Dealing…'
            : done
              ? `${result.winner === 'TIE' ? 'Tie' : `${result.winner === 'PLAYER' ? 'Player' : 'Banker'} wins`}${result.isNatural ? ' · natural' : ''} · ${
                  result.netChipDelta > 0
                    ? `you win ${formatChips(result.netChipDelta)}`
                    : result.netChipDelta < 0
                      ? `you lose ${formatChips(-result.netChipDelta)}`
                      : 'stakes returned'
                }`
              : result
                ? 'Turning the cards…'
                : 'Pick a chip, tap a spot, then Deal'}
        </p>
        <div className="betspots betspots--baccarat" role="group" aria-label="Betting felt">
          {SPOTS.map((spot) => (
            <BetSpot
              key={spot.kind}
              label={spot.label}
              odds={spot.odds}
              tone={spot.tone}
              staked={slip.stakes[spot.kind] ?? 0}
              won={won(spot.kind)}
              disabled={busy}
              onAdd={() => slip.add(spot.kind)}
            />
          ))}
        </div>
      </div>

      <SlipActions
        slip={slip}
        busy={busy || connection !== 'online'}
        verb="Deal"
        busyVerb={connection !== 'online' ? 'Line down' : 'Dealing…'}
        onPlay={(bets) => casinoStore.getState().playBaccarat(bets)}
      />
      <div className="dockpanel__foot">
        <BeadRoad history={history} />
        {lastBaccaratProof && (
          <button
            type="button"
            className="btn btn--small"
            onClick={() => uiStore.getState().openPanel('fair')}
          >
            Fair Check
          </button>
        )}
      </div>
      <p className="fineprint">A tie returns Player and Banker stakes. Banker wins pay 0.95:1 (5% commission), so Banker is staked in steps of {BACCARAT_BANKER_STEP}.</p>
    </HousePanel>
  );
}
