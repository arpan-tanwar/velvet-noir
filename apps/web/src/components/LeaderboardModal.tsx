'use client';

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from 'react';
import { SPRITE_MANIFEST } from '../canvas/spriteAtlas';
import { fetchLeaderboard, LeaderboardRow, LeaderboardSort } from '../network/socketClient';
import { useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { HousePanel } from './Modal';

const SORTS: ReadonlyArray<[LeaderboardSort, string]> = [
  ['xp', 'By level'],
  ['bankroll', 'By bankroll'],
];

const token = (preset: string): string | undefined =>
  (SPRITE_MANIFEST as Record<string, { src: string }>)[`token:${preset}`]?.src;

export function LeaderboardTable({
  rows,
  myName,
}: {
  rows: readonly LeaderboardRow[];
  myName?: string;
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
        {rows.map((row) => (
          <tr key={row.rank} className={row.displayName === myName ? 'leaderboard__me' : undefined}>
            <td>{row.rank}</td>
            <td>
              {token(row.avatarPreset) && (
                <img src={token(row.avatarPreset)} alt="" width={24} height={24} />
              )}
              <span>{row.displayName}</span>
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
  const myName = useCasinoStore((s) => s.profile.displayName);
  const [sortBy, setSortBy] = useState<LeaderboardSort>('xp');
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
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
  }, [sortBy, attempt]);

  return (
    <HousePanel title="High-Rollers Board" eyebrow="The house leaderboard">
      <div className="tabs" role="tablist">
        {SORTS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={sortBy === key}
            onClick={() => setSortBy(key)}
          >
            {label}
          </button>
        ))}
      </div>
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
        <LeaderboardTable rows={rows} myName={myName} />
      )}
    </HousePanel>
  );
}
