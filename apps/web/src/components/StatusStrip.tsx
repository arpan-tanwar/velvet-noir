'use client';

/** The second row of the top bar: standing, experience, my glass and the band. */
import { formatVelvetCash, VELVET_CASH_TOOLTIP, type StageShowPhase } from '@velvet-noir/shared-events';
import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { BAR_DRINK_MENU } from '../lib/cosmetics';
import { vipTierInfo, xpProgress } from '../lib/progression';
import { getLedgerStanding } from '../lib/storyArc';
import { mySeat } from '../store/selectors';
import { uiStore, useUiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';
import { CrownIcon, GlassIcon, MusicIcon } from './icons';
import { useRevealed } from './reveal';
import { actBilling, startWatching } from './show';

/** The paid stamp lives in browser storage, so stamping it has to announce itself. */
export const ledgerStamp = createStore<{ revision: number }>(() => ({ revision: 0 }));

/** My ledger standing, wallet and table stack together. Reads only; never writes. */
export function useLedger() {
  useStore(ledgerStamp, (s) => s.revision);
  const playerId = useCasinoStore((s) => s.lobby?.yourPlayerId);
  const total = useRevealed(useCasinoStore((s) => s.chips + (mySeat(s)?.chips ?? 0)));
  return { playerId, total, ledger: getLedgerStanding(playerId, total) };
}

/** The ledger on narrow screens, where the top bar has no room for its pill. */
function LedgerPill() {
  const { ledger } = useLedger();
  return (
    <button
      type="button"
      className="chipstat ledgerpill"
      title={`Velvet Ledger · ${ledger.chapter.title}: ${formatChips(ledger.recovered)} of ${formatChips(ledger.goal)} recovered`}
      onClick={() => uiStore.getState().openPanel('missions')}
    >
      {ledger.paidInFull ? 'Dawn ✓' : `Ledger ${ledger.percent}%`}
    </button>
  );
}

export function XpMeter() {
  const xp = useCasinoStore((s) => s.xp);
  const level = useCasinoStore((s) => s.xpLevel);
  const toNext = useCasinoStore((s) => s.xpToNextLevel);
  const percent = Math.round(xpProgress(level, toNext) * 100);
  return (
    <div className="xp" title={`${formatChips(xp)} XP · ${formatChips(toNext)} to next level`}>
      <span>Level {level}</span>
      <div
        className="meter"
        role="progressbar"
        aria-label={`Experience toward level ${level + 1}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <i style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/**
 * Velvet Cash (N$), the earnable second currency, shown beside the chips. Opens the
 * Cashier, where it unlocks Collector Packs. Never real money.
 */
export function VelvetCashPill({ compact = false }: { compact?: boolean }) {
  const cash = useCasinoStore((s) => s.cashBalance);
  const label = formatVelvetCash(cash);
  return (
    <button
      type="button"
      className={`chipstat cashpill${compact ? ' cashpill--compact' : ''}`}
      title={`Velvet Cash ${label}. ${VELVET_CASH_TOOLTIP}`}
      aria-label={`Velvet Cash ${label}. ${VELVET_CASH_TOOLTIP} Opens the Cashier.`}
      onClick={() => uiStore.getState().openPanel('cashier')}
    >
      <i className="cashpill__mark" aria-hidden>
        N$
      </i>
      <span className="cashpill__amount">{cash.toLocaleString('en-US')}</span>
      {!compact && <span className="cashpill__unit">Velvet Cash</span>}
    </button>
  );
}

export function VipBadge({ onClick }: { onClick?: () => void }) {
  const tier = useCasinoStore((s) => s.vipTier);
  const info = vipTierInfo(tier);
  const body = (
    <>
      <i className="vipbadge__gem" style={{ background: info.color }} aria-hidden>
        <CrownIcon />
      </i>
      <span>{info.name} VIP</span>
    </>
  );
  return onClick ? (
    <button type="button" className="chipstat vipbadge" title="VIP Club" onClick={onClick}>
      {body}
    </button>
  ) : (
    <span className="chipstat vipbadge">{body}</span>
  );
}

export function SipPips({ left, total }: { left: number; total: number }) {
  return (
    <span className="pips" role="img" aria-label={`${left} of ${total} sips left`}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < left ? 'pips__on' : undefined} />
      ))}
    </span>
  );
}

function DrinkPill() {
  const drink = useCasinoStore((s) => s.myDrink);
  if (!drink) return null;
  const info = BAR_DRINK_MENU[drink.drinkId];
  if (!info) return null;
  return (
    <div className="chipstat drinkpill" role="group" aria-label={`Holding ${info.name}`}>
      <i className="drinkpill__glass" style={{ color: info.auraColor }} aria-hidden>
        <GlassIcon />
      </i>
      <span className="drinkpill__name">{info.name}</span>
      <SipPips left={drink.sipsLeft} total={Math.max(info.sips, drink.sipsLeft)} />
      <button type="button" className="mini" onClick={() => casinoStore.getState().sipDrink()}>
        Sip
      </button>
      <button type="button" className="mini" onClick={() => casinoStore.getState().toastGlass()}>
        Toast
      </button>
    </div>
  );
}

export const PHASE_LABEL: Record<StageShowPhase, string> = {
  OPENING: 'Opening',
  SOLO: 'Solo',
  ENCORE: 'Encore',
  INTERMISSION: 'Intermission',
};

function JazzTicker() {
  const show = useCasinoStore((s) => s.stageShow);
  const watching = useUiStore((s) => s.watchingShow);
  if (!show) return null;
  return (
    <div className="chipstat ticker">
      <button
        type="button"
        className="ticker__act"
        title="Open the playbill"
        onClick={() => uiStore.getState().openPanel('show')}
      >
        <MusicIcon />
        <span className="ticker__text">
          {actBilling(show)}
        </span>
        <em className={`phase phase--${show.phase.toLowerCase()}`}>{PHASE_LABEL[show.phase]}</em>
      </button>
      <button
        type="button"
        className="mini"
        onClick={() => {
          if (watching) uiStore.getState().openPanel('show');
          else startWatching();
        }}
      >
        {watching ? 'Watching' : 'Watch'}
      </button>
    </div>
  );
}

/** Fades whichever edge of a swipeable row still hides something. */
function useScrollFade() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const start = node.scrollLeft > 2;
      const end = node.scrollLeft + node.clientWidth < node.scrollWidth - 2;
      node.dataset.fade = start && end ? 'both' : start ? 'start' : end ? 'end' : 'none';
    };
    const sizes = new ResizeObserver(update);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(node);
      for (const child of node.children) sizes.observe(child);
      update();
    };
    const children = new MutationObserver(watch);
    children.observe(node, { childList: true });
    node.addEventListener('scroll', update, { passive: true });
    watch();
    return () => {
      sizes.disconnect();
      children.disconnect();
      node.removeEventListener('scroll', update);
    };
  }, []);
  return ref;
}

export function StatusStrip() {
  const ref = useScrollFade();
  return (
    <div className="statusstrip" aria-label="My standing" ref={ref}>
      <LedgerPill />
      <VipBadge onClick={() => uiStore.getState().openPanel('cashier')} />
      <XpMeter />
      <DrinkPill />
      <JazzTicker />
    </div>
  );
}
