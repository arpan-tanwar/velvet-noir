'use client';

/** Noir Dice: two bones, seven ways to back them. */
import type { DiceBetKind, DiceResultEvent } from '@velvet-noir/shared-events';
import { DICE_LIMITS } from '../lib/progression';
import { ROOM_DEALERS } from '../lib/storyArc';
import { uiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { BetSpot, SlipActions, useBetSlip, useFloorLimits } from './BetBoard';
import { formatChips } from './format';
import { HousePanel } from './Modal';
import { useRevealed } from './reveal';

const SPOTS: ReadonlyArray<{ kind: DiceBetKind; label: string; odds: string; tone: string }> = [
  { kind: 'UNDER_7', label: 'Under 7', odds: '1.25:1', tone: 'player' },
  { kind: 'LUCKY_7', label: 'Lucky 7', odds: '4.6:1', tone: 'tie' },
  { kind: 'OVER_7', label: 'Over 7', odds: '1.25:1', tone: 'banker' },
  { kind: 'DOUBLES', label: 'Doubles', odds: '4.7:1', tone: 'plain' },
  { kind: 'FIELD', label: 'Field 3·4·9·10·11', odds: '1:1, 2 & 12 pay 2:1', tone: 'plain' },
  { kind: 'SNAKE_EYES', label: 'Snake Eyes', odds: '33:1', tone: 'long' },
  { kind: 'BOXCARS', label: 'Boxcars', odds: '33:1', tone: 'long' },
];

/** Which cells of a 3×3 face carry a pip. */
const PIPS: Record<number, readonly number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function Die({ value, tumbling }: { value: number; tumbling: boolean }) {
  return (
    <span
      className={`die${tumbling ? ' die--tumbling' : ''}`}
      role="img"
      aria-label={tumbling ? 'Die rolling' : `Die showing ${value}`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={!tumbling && PIPS[value]?.includes(i) ? 'die__pip' : undefined} />
      ))}
    </span>
  );
}

export function DiceHistory({ history }: { history: readonly DiceResultEvent[] }) {
  return (
    <ol className="beads" aria-label="Recent totals, newest first">
      {history.length === 0 && <li className="beads__empty">No throws yet</li>}
      {history.slice(0, 16).map((round) => (
        <li
          key={round.roundId}
          className={`beads__bead beads__bead--${round.sum < 7 ? 'player' : round.sum > 7 ? 'banker' : 'tie'}`}
          title={`${round.dice[0]} and ${round.dice[1]}`}
        >
          {round.sum}
        </li>
      ))}
    </ol>
  );
}

export function DiceHud() {
  const rolling = useCasinoStore((s) => s.dice.rolling);
  const result = useCasinoStore((s) => s.dice.result);
  const history = useRevealed(useCasinoStore((s) => s.dice.history));
  const settled = useRevealed(result);
  const connection = useCasinoStore((s) => s.connection);
  const bankroll = useRevealed(useCasinoStore((s) => s.chips));
  const limits = useFloorLimits(DICE_LIMITS);
  const slip = useBetSlip<DiceBetKind>(limits);
  const done = result !== null && settled === result;
  const tumbling = rolling || (result !== null && !done);
  const shown = result?.dice ?? [3, 4];

  const lastDiceProof = useCasinoStore((s) => s.lastDiceProof);

  return (
    <HousePanel
      title="Noir Dice"
      eyebrow={`${ROOM_DEALERS.dice.name} on the box · ${formatChips(limits.minBet)}–${formatChips(limits.maxBet)} a spot · Bankroll ${formatChips(bankroll)}`}
      dock
      stage
    >
      <div className="felt felt--dice">
        <div className="dicetray">
          <Die value={shown[0]!} tumbling={tumbling} />
          <Die value={shown[1]!} tumbling={tumbling} />
          {done ? (
            <strong className="dicetray__sum" aria-label={`Total ${result.sum}`}>
              {result.sum}
            </strong>
          ) : (
            <strong className="dicetray__sum dicetray__sum--idle">{tumbling ? 'Rolling' : 'Total'}</strong>
          )}
        </div>
        <p className="felt__verdict" role="status">
          {tumbling
            ? 'The bones are rolling…'
            : done
              ? `${result.dice[0]} + ${result.dice[1]} = ${result.sum}${result.isDoubles ? ' · doubles' : ''} · ${
                  result.netChipDelta > 0
                    ? `you win ${formatChips(result.netChipDelta)}`
                    : result.netChipDelta < 0
                      ? `you lose ${formatChips(-result.netChipDelta)}`
                      : 'even'
                }`
              : 'Pick a chip, tap the board, then Roll'}
        </p>
        <div className="betspots betspots--dice" role="group" aria-label="Betting board">
          {SPOTS.map((spot) => (
            <BetSpot
              key={spot.kind}
              label={spot.label}
              odds={spot.odds}
              tone={spot.tone}
              staked={slip.stakes[spot.kind] ?? 0}
              won={done && result.bets.some((b) => b.type === spot.kind && b.won)}
              disabled={tumbling}
              onAdd={() => slip.add(spot.kind)}
            />
          ))}
        </div>
      </div>

      <SlipActions
        slip={slip}
        busy={tumbling || connection !== 'online'}
        verb="Roll"
        busyVerb={connection !== 'online' ? 'Line down' : 'Rolling…'}
        onPlay={(bets) => casinoStore.getState().playDice(bets)}
      />
      <div className="dockpanel__foot">
        <DiceHistory history={history} />
        {lastDiceProof && (
          <button
            type="button"
            className="btn btn--small"
            onClick={() => uiStore.getState().openPanel('fair')}
          >
            Fair Check
          </button>
        )}
      </div>
    </HousePanel>
  );
}
