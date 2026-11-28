'use client';

import { ROOM_TIERS, tierStatus } from '../lib/progression';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { HousePanel } from './Modal';

export function RoomElevatorModal() {
  const roomTier = useCasinoStore((s) => s.roomTier);
  const unlockedRooms = useCasinoStore((s) => s.unlockedRooms);
  const xpLevel = useCasinoStore((s) => s.xpLevel);
  const chips = useCasinoStore((s) => s.chips);
  const pending = useCasinoStore((s) => s.tierPending);
  const isPrivate = useCasinoStore((s) => s.lobby?.lobbyType === 'private');
  const seated = useCasinoStore((s) => s.table !== null || s.pendingSit !== null);

  return (
    <HousePanel title="Room Elevator" eyebrow={`Level ${xpLevel} · ${formatChips(chips)} chips`}>
      <ul className="floors">
        {/* Highest floor first, as on a lift panel. */}
        {[...ROOM_TIERS].reverse().map((tier) => {
          const status = tierStatus(tier, { roomTier, unlockedRooms, xpLevel, chips });
          const locked = status === 'level-locked' || status === 'bankroll-locked';
          return (
            <li
              key={tier.id}
              className={`floors__item${locked ? ' floors__item--locked' : ''}${
                status === 'current' ? ' floors__item--here' : ''
              }`}
            >
              <div>
                <strong>{tier.name}</strong>
                <span>{`Level ${tier.requiredLevel}`}</span>
                <span>
                  {tier.blurb}
                  {tier.minBankroll > 0 ? ` Bankroll ${formatChips(tier.minBankroll)}+.` : ''}
                </span>
              </div>
              <span className={`badge badge--${locked ? 'locked' : 'open'}`}>
                {status === 'current'
                  ? 'You are here'
                  : status === 'level-locked'
                    ? '🔒 Level'
                    : status === 'bankroll-locked'
                      ? '🔒 Bankroll'
                      : 'Unlocked'}
              </span>
              <button
                type="button"
                className="btn btn--small"
                disabled={status !== 'open' || pending !== null || isPrivate || seated}
                onClick={() => casinoStore.getState().enterRoomTier(tier.id)}
              >
                {pending === tier.id ? 'Riding…' : 'Ride'}
              </button>
            </li>
          );
        })}
      </ul>
      {(isPrivate || seated) && (
        <p className="tablehud__proof">
          {isPrivate
            ? 'Private rooms stay on their own floor.'
            : 'Stand up from the table before riding.'}
        </p>
      )}
    </HousePanel>
  );
}
