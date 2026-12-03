'use client';

/** The jazz playbill: who is on, who is clapping, and what is in the tip jar. */
import type { StageSoloInstrument } from '@velvet-noir/shared-events';
import { uiStore, useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { HousePanel } from './Modal';
import { startWatching, stopWatching } from './show';
import { PHASE_LABEL } from './StatusStrip';
import { useNow } from './useNow';

export const SHOW_TIPS = [25, 100, 500] as const;

const INSTRUMENT: Record<StageSoloInstrument, string> = {
  piano: 'Piano',
  sax: 'Saxophone',
  bass: 'Upright bass',
};

const clock = (ms: number): string => {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export function ShowModal() {
  const show = useCasinoStore((s) => s.stageShow);
  const effects = useCasinoStore((s) => s.recentStageEffects);
  const chips = useCasinoStore((s) => s.chips);
  const watching = useUiStore((s) => s.watchingShow);
  const now = useNow(show !== null, 1000);

  if (!show) {
    return (
      <HousePanel title="The Jazz Stage" eyebrow="Playbill">
        <p className="fineprint">The band is still tuning up. The playbill posts when they strike up.</p>
      </HousePanel>
    );
  }
  const intermission = show.phase === 'INTERMISSION';
  const recent = effects.slice(-5).reverse();

  return (
    <HousePanel title="The Jazz Stage" eyebrow="Tonight's playbill">
      <div className={`playbill playbill--${show.phase.toLowerCase()}`}>
        <span className={`phase phase--${show.phase.toLowerCase()}`}>
          {PHASE_LABEL[show.phase]}
        </span>
        <h3>{show.title}</h3>
        <p className="playbill__artist">{show.artist}</p>
        <p className="playbill__meta">
          {show.genre} · {show.bpm} BPM
          {show.endsAt > now ? ` · act ends in ${clock(show.endsAt - Math.max(now, Date.now()))}` : ''}
        </p>
        <ul className="spotlights" aria-label="Spotlight">
          {(Object.keys(INSTRUMENT) as StageSoloInstrument[]).map((instrument) => (
            <li
              key={instrument}
              className={!intermission && show.soloInstrument === instrument ? 'spotlights__on' : undefined}
              aria-current={!intermission && show.soloInstrument === instrument ? 'true' : undefined}
            >
              {INSTRUMENT[instrument]}
            </li>
          ))}
        </ul>
      </div>

      <dl className="showstats">
        <div>
          <dt>Applause</dt>
          <dd>{formatChips(show.applauseCount)}</dd>
        </div>
        <div>
          <dt>Tip jar</dt>
          <dd>{formatChips(show.totalTips)}</dd>
        </div>
        <div>
          <dt>Top tipper</dt>
          <dd>{show.topTipperName ?? '—'}</dd>
        </div>
      </dl>

      <div className="modal__actions">
        <button
          type="button"
          className={watching ? 'btn' : 'btn btn--primary'}
          aria-pressed={watching}
          onClick={() => {
            if (watching) return stopWatching();
            startWatching();
            // The seat is the point: get the playbill out of the way of the stage.
            uiStore.getState().closePanel();
          }}
        >
          {watching ? 'Leave the show seat' : 'Take a Show Seat'}
        </button>
        <button
          type="button"
          className="btn btn--strong"
          disabled={intermission}
          onClick={() => casinoStore.getState().applaudStage()}
        >
          👏 Applaud
        </button>
      </div>

      <div className="tiprow" role="group" aria-label="Tip the band">
        <span>Tip the Band</span>
        {SHOW_TIPS.map((amount) => (
          <button
            type="button"
            key={amount}
            className="btn btn--small"
            disabled={intermission || amount > chips}
            onClick={() => casinoStore.getState().tipStage(amount)}
          >
            {formatChips(amount)}
          </button>
        ))}
      </div>
      {intermission && <p className="fineprint">The band is on a break. Back in a moment.</p>}

      {recent.length > 0 && (
        <ul className="log" aria-live="polite">
          {recent.map((effect) => (
            <li key={effect.id}>
              {effect.displayName}{' '}
              {effect.kind === 'tip' ? `tipped ${formatChips(effect.amount ?? 0)}` : 'applauded'}
            </li>
          ))}
        </ul>
      )}
    </HousePanel>
  );
}
