'use client';

import type { MissionProgressView } from '@velvet-noir/shared-events';
import { useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { HousePanel } from './Modal';
import { XpMeter } from './TopHud';
import { WardrobeList } from './WardrobeModal';

const pretty = (id: string) => id.replace(/[-_]/g, ' ');

export function missionPercent(mission: MissionProgressView): number {
  if (mission.completed) return 100;
  if (mission.target <= 0) return 0;
  return Math.round(Math.min(1, Math.max(0, mission.current / mission.target)) * 100);
}

function Mission({ mission }: { mission: MissionProgressView }) {
  const percent = missionPercent(mission);
  return (
    <li className={mission.completed ? 'mission mission--done' : 'mission'}>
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
        <span className="reward">{`+${formatChips(mission.rewardXp)} XP`}</span>
        {mission.rewardUnlock && <span className="reward">{pretty(mission.rewardUnlock)}</span>}
      </div>
    </li>
  );
}

export function MissionsDrawer() {
  const missions = useCasinoStore((s) => s.missions);
  const ordered = [...missions].sort((a, b) => Number(a.completed) - Number(b.completed));

  return (
    <HousePanel title="Missions" eyebrow="The house ledger" side>
      <div className="ledger">
        <XpMeter />
        {ordered.length > 0 && (
          <span>{`${ordered.filter((m) => m.completed).length} of ${ordered.length} complete`}</span>
        )}
      </div>
      {ordered.length === 0 ? (
        <p className="tablehud__proof">No missions on file yet. The house posts them as you play.</p>
      ) : (
        <ul className="missions">
          {ordered.map((m) => (
            <Mission key={m.id} mission={m} />
          ))}
        </ul>
      )}
      <h3 className="panelsub">Wardrobe</h3>
      <WardrobeList />
    </HousePanel>
  );
}
