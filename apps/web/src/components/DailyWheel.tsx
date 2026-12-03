'use client';

/** The Lucky Wheel: twelve segments, one free spin a day, the house's own landing angle. */
import { WHEEL_SEGMENT_ANGLE_DEG, WHEEL_SEGMENTS, WHEEL_TOTAL_WEIGHT } from '@velvet-noir/game-engines/web';
import type { DailyWheelResultEvent } from '@velvet-noir/shared-events';
import { useEffect, useRef, useState } from 'react';
import { vipTierInfo } from '../lib/progression';
import { ROOM_DEALERS } from '../lib/storyArc';
import { uiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { HousePanel } from './Modal';
import { useRevealed, WHEEL_SPIN_MS } from './reveal';
import { useNow } from './useNow';

const SHORT: Readonly<Record<string, string>> = {
  'xp-2x-30m': '2× XP',
  'xp-3x-15m': '3× XP',
  'spins-3': '3 Spins',
  'spins-5': '5 Spins',
  'chips-10000': 'JACKPOT',
};

const point = (angleDeg: number, radius: number): [number, number] => {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  const round = (n: number) => Math.round(n * 100) / 100;
  return [round(100 + radius * Math.cos(a)), round(100 + radius * Math.sin(a))];
};

/** The rotation that brings `landing` under the pointer, always turning forward. */
export function wheelRotation(current: number, landing: number, turns = 5): number {
  const wanted = (360 - (landing % 360) + 360) % 360;
  const at = ((current % 360) + 360) % 360;
  return current + turns * 360 + ((wanted - at + 360) % 360);
}

export function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

function WheelFace({ rotation, spinning }: { rotation: number; spinning: boolean }) {
  return (
    <div className="wheel">
      <i className="wheel__pointer" aria-hidden />
      <svg viewBox="0 0 200 200" role="img" aria-label="Lucky wheel with twelve prize segments">
        <circle cx="100" cy="100" r="99" fill="#17120a" stroke="#d4af37" strokeWidth="2" />
        <g
          className="wheel__rotor"
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: spinning
              ? `transform ${WHEEL_SPIN_MS - 150}ms cubic-bezier(0.12, 0.7, 0.1, 1)`
              : 'none',
          }}
        >
          {WHEEL_SEGMENTS.map((segment) => {
            const from = segment.index * WHEEL_SEGMENT_ANGLE_DEG;
            const to = from + WHEEL_SEGMENT_ANGLE_DEG;
            const [x1, y1] = point(from, 92);
            const [x2, y2] = point(to, 92);
            const mid = from + WHEEL_SEGMENT_ANGLE_DEG / 2;
            return (
              <g key={segment.id}>
                <path
                  d={`M100 100L${x1} ${y1}A92 92 0 0 1 ${x2} ${y2}Z`}
                  fill={segment.color}
                  stroke="#d4af37"
                  strokeWidth="0.6"
                />
                <text
                  x="100"
                  y="100"
                  transform={`rotate(${mid - 90} 100 100) translate(86 0)`}
                  textAnchor="end"
                  dominantBaseline="central"
                  className="wheel__label"
                >
                  {SHORT[segment.id] ?? formatChips(segment.chips)}
                </text>
              </g>
            );
          })}
          {WHEEL_SEGMENTS.map((segment) => {
            const [cx, cy] = point(segment.index * WHEEL_SEGMENT_ANGLE_DEG, 95.5);
            return <circle key={segment.id} cx={cx} cy={cy} r="1.8" fill="#f3dfa2" />;
          })}
        </g>
        <circle cx="100" cy="100" r="17" fill="#101017" stroke="#d4af37" strokeWidth="2.5" />
        <text x="100" y="100" textAnchor="middle" dominantBaseline="central" className="wheel__hub">
          VN
        </text>
      </svg>
    </div>
  );
}

export function prizeLine(result: DailyWheelResultEvent): string {
  if (result.kind === 'CHIPS') return `+${formatChips(result.chips)} Velvet Chips`;
  if (result.kind === 'FREE_SPINS') return `${result.freeSpins} free slot spins`;
  return `${result.xpMultiplier}× XP for ${Math.round(result.xpBoostDurationMs / 60_000)} minutes`;
}

export function DailyWheel() {
  const wheel = useCasinoStore((s) => s.dailyWheel);
  const streak = useRevealed(useCasinoStore((s) => s.dailyStreak));
  const vip = useCasinoStore((s) => s.vipTier);
  const result = wheel.result;
  const revealed = useRevealed(result);
  const now = useNow(true, 1000);
  // A result already played out is shown at rest, not spun again.
  const fresh = (r: DailyWheelResultEvent | null) => r !== null && Date.now() - r.ts < WHEEL_SPIN_MS;
  const [motion, setMotion] = useState(() => ({
    rotation: result && !fresh(result) ? wheelRotation(0, result.landingAngleDeg, 0) : 0,
    spinning: false,
  }));
  const played = useRef<number | null>(result && !fresh(result) ? result.ts : null);

  useEffect(() => {
    if (!result || played.current === result.ts) return;
    // One frame at rest first, so the transition has somewhere to start.
    const frame = requestAnimationFrame(() => {
      played.current = result.ts;
      setMotion((m) => ({
        rotation: wheelRotation(m.rotation, result.landingAngleDeg),
        spinning: true,
      }));
    });
    return () => cancelAnimationFrame(frame);
  }, [result]);

  const clock = Math.max(now, Date.now());
  const waitMs = wheel.nextSpinAvailableAt - clock;
  const turning = wheel.spinning || (result !== null && revealed !== result);
  const ready = !turning && waitMs <= 0;
  const bonus = vipTierInfo(vip).wheelBonusPct;
  const lit = streak === 0 ? 0 : ((streak - 1) % 7) + 1;

  const lastProof = useCasinoStore((s) => s.lastWheelProof);

  return (
    <div className="dailywheel">
      <WheelFace rotation={motion.rotation} spinning={motion.spinning} />
      <div className="dailywheel__side">
        <p className="dailywheel__prize" role="status">
          {turning ? 'The wheel is turning…' : revealed ? prizeLine(revealed) : 'One free spin every day'}
        </p>
        <button
          type="button"
          className="btn btn--primary btn--lead"
          disabled={!ready}
          onClick={() => casinoStore.getState().spinDailyWheel()}
        >
          {turning ? 'Spinning…' : ready ? 'Spin the Wheel' : `Next spin in ${countdown(waitMs)}`}
        </button>
        <div className="streak">
          <span>
            Daily streak <strong>{streak}</strong>
          </span>
          <ol aria-label={`${lit} of 7 days this week`}>
            {Array.from({ length: 7 }, (_, i) => (
              <li key={i} className={i < lit ? 'streak__on' : undefined}>
                {i + 1}
              </li>
            ))}
          </ol>
        </div>
        <p className="fineprint">
          {bonus > 0
            ? `Your VIP standing adds ${bonus}% to chip prizes.`
            : 'VIP standing adds a bonus to chip prizes.'}{' '}
          The spin is free; nothing here costs real money.
        </p>
        <div className="dockpanel__foot">
          <details className="odds">
            <summary>Prize odds</summary>
            <ul>
              {WHEEL_SEGMENTS.map((s) => (
                <li key={s.id}>
                  <span>{s.label}</span>
                  <span>{((s.weight / WHEEL_TOTAL_WEIGHT) * 100).toFixed(1)}%</span>
                </li>
              ))}
            </ul>
          </details>
          {lastProof && (
            <button
              type="button"
              className="btn btn--small"
              onClick={() => uiStore.getState().openPanel('fair')}
            >
              Fair Check
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Bottom-docked controls used when standing in front of the 3D Lucky Wheel Kiosk. */
export function WheelDock() {
  const wheel = useCasinoStore((s) => s.dailyWheel);
  const streak = useRevealed(useCasinoStore((s) => s.dailyStreak));
  const vip = useCasinoStore((s) => s.vipTier);
  const lastProof = useCasinoStore((s) => s.lastWheelProof);
  const result = wheel.result;
  const revealed = useRevealed(result);
  const now = useNow(true, 1000);
  const clock = Math.max(now, Date.now());
  const waitMs = wheel.nextSpinAvailableAt - clock;
  const turning = wheel.spinning || (result !== null && revealed !== result);
  const ready = !turning && waitMs <= 0;
  const bonus = vipTierInfo(vip).wheelBonusPct;
  const lit = streak === 0 ? 0 : ((streak - 1) % 7) + 1;

  return (
    <HousePanel
      title="Daily Lucky Wheel"
      eyebrow={`Hosted by ${ROOM_DEALERS.wheel.name} · Streak ${streak} day${streak === 1 ? '' : 's'}${bonus > 0 ? ` · +${bonus}% VIP bonus` : ''}`}
      dock
    >
      <div className="wheeldock">
        <p className="dailywheel__prize" role="status">
          {turning ? 'The wheel is turning…' : revealed ? prizeLine(revealed) : 'One free spin every day · up to 10,000 chips'}
        </p>
        <div className="wheeldock__row">
          <div className="streak">
            <span>
              Daily streak <strong>{streak}</strong>
            </span>
            <ol aria-label={`${lit} of 7 days this week`}>
              {Array.from({ length: 7 }, (_, i) => (
                <li key={i} className={i < lit ? 'streak__on' : undefined}>
                  {i + 1}
                </li>
              ))}
            </ol>
          </div>
          <div className="wheeldock__actions">
            {lastProof && (
              <button
                type="button"
                className="btn btn--small"
                onClick={() => uiStore.getState().openPanel('fair')}
              >
                Fair Check
              </button>
            )}
            <button
              type="button"
              className="btn btn--small"
              onClick={() => uiStore.getState().openPanel('cashier')}
            >
              Boutique
            </button>
            <button
              type="button"
              className="btn btn--primary btn--lead"
              disabled={!ready}
              onClick={() => casinoStore.getState().spinDailyWheel()}
            >
              {turning ? 'Spinning…' : ready ? 'Spin the Wheel' : `Next spin in ${countdown(waitMs)}`}
            </button>
          </div>
        </div>
      </div>
    </HousePanel>
  );
}
