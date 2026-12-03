'use client';

/* eslint-disable @next/next/no-img-element */
import { HOUSE_REGULARS } from '@velvet-noir/game-engines/web';
import { useEffect, useState } from 'react';
import { SPRITE_MANIFEST } from '../canvas/spriteAtlas';
import { fetchLeaderboard, LeaderboardRow, LeaderboardSort } from '../network/socketClient';
import { useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { HousePanel, Tabs } from './Modal';

const SORTS: ReadonlyArray<readonly [LeaderboardSort, string]> = [
  ['xp', 'By level'],
  ['bankroll', 'By bankroll'],
];

const token = (preset: string): string | undefined =>
  (SPRITE_MANIFEST as Record<string, { src: string }>)[`token:${preset}`]?.src;

export interface SelfRecord {
  displayName: string;
  avatarPreset: string;
  xpLevel: number;
  bankroll: number;
}

/**
 * The board carries no player ids, so a row is mine only when name and likeness match
 * and level (then bankroll) single it out. When two rows could equally be me, neither
 * is marked rather than guessing.
 */
export function selfRowIndex(rows: readonly LeaderboardRow[], me: SelfRecord): number {
  let found = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => row.displayName === me.displayName && row.avatarPreset === me.avatarPreset);
  for (const same of [
    (row: LeaderboardRow) => row.xpLevel === me.xpLevel,
    (row: LeaderboardRow) => row.bankroll === me.bankroll,
  ]) {
    if (found.length <= 1) break;
    const narrowed = found.filter(({ row }) => same(row));
    if (narrowed.length > 0) found = narrowed;
  }
  return found.length === 1 ? found[0]!.index : -1;
}

export function LeaderboardTable({
  rows,
  selfIndex = -1,
}: {
  rows: readonly LeaderboardRow[];
  selfIndex?: number;
}) {
  if (rows.length === 0) {
    return <p className="tablehud__proof">No names on the board yet.</p>;
  }
  return (
    <table className="leaderboard">
      <thead>
        <tr>
          <th>#</th>
          <th>Player</th>
          <th>Level</th>
          <th>Bankroll</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr
            key={`${row.rank}:${index}`}
            className={index === selfIndex ? 'leaderboard__me' : undefined}
          >
            <td>{row.rank}</td>
            <td>
              {token(row.avatarPreset) && (
                <img src={token(row.avatarPreset)} alt="" width={24} height={24} />
              )}
              <span>{row.displayName}</span>
              {index === selfIndex && <em className="leaderboard__you">you</em>}
            </td>
            <td>{row.xpLevel}</td>
            <td>{formatChips(row.bankroll)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function LeaderboardModal() {
  const displayName = useCasinoStore((s) => s.profile.displayName);
  const avatarPreset = useCasinoStore((s) => s.profile.avatarPreset);
  const xpLevel = useCasinoStore((s) => s.xpLevel);
  const bankroll = useCasinoStore((s) => s.chips);
  const solo = useCasinoStore((s) => s.isSoloMode);
  const [sortBy, setSortBy] = useState<LeaderboardSort>('xp');
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (solo) return;
    let alive = true;
    setRows(null);
    setFailed(false);
    void fetchLeaderboard(sortBy).then((entries) => {
      if (!alive) return;
      if (entries) setRows(entries);
      else setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [sortBy, attempt, solo]);

  const me = { displayName, avatarPreset, xpLevel, bankroll };

  if (solo) {
    return (
      <HousePanel title="High-Rollers Board" eyebrow="Solo House">
        <p className="tablehud__proof">
          Your standing in the Solo House ledger, beside the six named House Regulars working tonight’s tables.
        </p>
        <LeaderboardTable rows={[{ rank: 1, ...me }]} selfIndex={0} />
        <h3 className="panelsub">House Regulars Dossier</h3>
        <ul className="dossier-list">
          {HOUSE_REGULARS.map((reg) => (
            <li key={reg.slug} className="dossier-item">
              <div className="dossier-item__head">
                <strong>{reg.displayName}</strong>
                <span>{`${reg.profile.toLowerCase()} · Lv.${reg.xpLevel}`}</span>
              </div>
              <p>{reg.tagline}</p>
              <span className="fineprint">{reg.specialty}</span>
            </li>
          ))}
        </ul>
      </HousePanel>
    );
  }

  return (
    <HousePanel title="High-Rollers Board" eyebrow="The house leaderboard">
      <Tabs tabs={SORTS} value={sortBy} onChange={setSortBy} label="Sort the board" />
      {failed ? (
        <p className="gate__error" role="alert">
          The board is unreachable.{' '}
          <button type="button" className="link" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </p>
      ) : rows === null ? (
        <p className="tablehud__proof">Fetching the ledger…</p>
      ) : (
        <LeaderboardTable rows={rows} selfIndex={selfRowIndex(rows, me)} />
      )}
    </HousePanel>
  );
}
