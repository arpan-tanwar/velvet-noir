'use client';

import type { MissionProgressView } from '@velvet-noir/shared-events';
import { noirAudio } from '../audio/noirAudio';
import { markLedgerPaid } from '../lib/storyArc';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { HousePanel } from './Modal';
import { ledgerStamp, useLedger, XpMeter } from './StatusStrip';
import { useNow } from './useNow';

const pretty = (id: string) => id.replace(/[-_]/g, ' ');

/** The house keys its rotating contracts `daily:<date>:<id>`. */
export const isDailyMission = (mission: Pick<MissionProgressView, 'id'>): boolean =>
  mission.id.startsWith('daily:');

export function missionPercent(mission: MissionProgressView): number {
  if (mission.completed) return 100;
  if (mission.target <= 0) return 0;
  return Math.round(Math.min(1, Math.max(0, mission.current / mission.target)) * 100);
}

const rank = (m: MissionProgressView) => (m.claimed ? 2 : m.completed ? 0 : 1);

function Mission({ mission }: { mission: MissionProgressView }) {
  const percent = missionPercent(mission);
  const claimable = mission.completed && !mission.claimed;
  return (
    <li
      className={`mission${mission.completed ? ' mission--done' : ''}${claimable ? ' mission--claimable' : ''}${mission.claimed ? ' mission--paid' : ''}`}
    >
      <div className="mission__head">
        <strong>{mission.title}</strong>
        <em>{mission.claimed ? 'Paid' : mission.completed ? 'Complete' : `${percent}%`}</em>
      </div>
      <p>{mission.description}</p>
      <div
        className="meter"
        role="progressbar"
        aria-label={mission.title}
        aria-valuemin={0}
        aria-valuemax={mission.target}
        aria-valuenow={Math.min(mission.current, mission.target)}
      >
        <i style={{ width: `${percent}%` }} />
      </div>
      <div className="mission__foot">
        <span>
          {formatChips(Math.min(mission.current, mission.target))} of {formatChips(mission.target)}
        </span>
        <span className="reward">{`+${formatChips(mission.rewardChips)} chips`}</span>
        {mission.rewardXp > 0 && <span className="reward">{`+${formatChips(mission.rewardXp)} XP`}</span>}
        {mission.rewardUnlock && <span className="reward">{pretty(mission.rewardUnlock)}</span>}
      </div>
      {claimable && (
        <button
          type="button"
          className="btn btn--small btn--primary"
          onClick={() => casinoStore.getState().claimMission(mission.id)}
        >
          Claim Reward
        </button>
      )}
    </li>
  );
}

function Section({ title, note, missions }: { title: string; note: string; missions: MissionProgressView[] }) {
  return (
    <section className="missiongroup">
      <header>
        <h3 className="panelsub">{title}</h3>
        <span>{note}</span>
      </header>
      <ul className="missions">
        {missions.map((m) => (
          <Mission key={m.id} mission={m} />
        ))}
      </ul>
    </section>
  );
}

export function MissionsDrawer() {
  const missions = useCasinoStore((s) => s.missions);
  const solo = useCasinoStore((s) => s.isSoloMode);
  const { playerId, total, ledger } = useLedger();
  const payCollector = () => {
    markLedgerPaid(playerId, total);
    ledgerStamp.setState((s) => ({ revision: s.revision + 1 }));
    noirAudio.play('applause');
    casinoStore.getState().pushNotice('Velvet Ledger stamped PAID IN FULL before dawn!');
  };
  const now = useNow(true, 60_000);
  const ordered = [...missions].sort((a, b) => rank(a) - rank(b));
  const daily = ordered.filter(isDailyMission);
  const career = ordered.filter((m) => !isDailyMission(m));
  const midnight = new Date(now).setUTCHours(24, 0, 0, 0);
  const hours = Math.max(1, Math.ceil((midnight - now) / 3_600_000));

  return (
    <HousePanel title="Missions" eyebrow="The house ledger" side>
      <div className="storycard" aria-label="The Velvet Ledger story campaign">
        <div className="storycard__head">
          <strong>{`Velvet Ledger · ${ledger.chapter.title}`}</strong>
          <em>{ledger.paidInFull ? 'PAID ✓' : `${ledger.chapter.clock} AM`}</em>
        </div>
        <p>{ledger.chapter.dispatch}</p>
        <div
          className="meter"
          role="progressbar"
          aria-label="Marker debt recovered by dawn"
          aria-valuemin={0}
          aria-valuemax={ledger.goal}
          aria-valuenow={ledger.recovered}
        >
          <i style={{ width: `${ledger.percent}%` }} />
        </div>
        <div className="storycard__foot">
          <span>{`${formatChips(ledger.recovered)} of ${formatChips(ledger.goal)} recovered`}</span>
          <span>{`${ledger.percent}%`}</span>
        </div>
        {ledger.canSettle && !ledger.paidInFull && (
          <button type="button" className="btn btn--small btn--primary" onClick={payCollector}>
            Pay Collector (Settle 12K Ledger)
          </button>
        )}
      </div>
      <div className="ledger">
        <XpMeter />
        {ordered.length > 0 && (
          <span>{`${ordered.filter((m) => m.completed).length} of ${ordered.length} complete`}</span>
        )}
      </div>
      {ordered.length === 0 && (
        <p className="tablehud__proof">No missions on file yet. The house posts them as you play.</p>
      )}
      {daily.length > 0 && (
        <Section title="Daily contracts" note={`Fresh in about ${hours}h`} missions={daily} />
      )}
      {career.length > 0 && <Section title="Career" note="One time only" missions={career} />}
      {solo && daily.length === 0 && ordered.length > 0 && (
        <p className="fineprint">Daily contracts are posted on the multiplayer floor.</p>
      )}
    </HousePanel>
  );
}
