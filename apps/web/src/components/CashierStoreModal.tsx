'use client';

/**
 * Cashier, VIP Club and the Velvet Boutique. There is no real money anywhere: Velvet Chips
 * are play points, and Collector Packs are unlocked with earned Velvet Cash (N$).
 */
import {
  formatVelvetCash,
  VELVET_CASH_RULES,
  VELVET_CASH_TOOLTIP,
  type CosmeticRarity,
  type CosmeticSlot,
  type StoreBundleDefinition,
} from '@velvet-noir/shared-events';
import { FormEvent, useState } from 'react';
import { checkCredentials } from '../lib/account';
import { checkCosmeticPurchase, CosmeticInfo, COSMETICS, isEquipped, SLOT_LABEL } from '../lib/cosmetics';
import { requestAccountDelete } from '../network/socketClient';
import {
  HOUSE_RELOAD_RULES,
  MISSION_CATALOG,
  nextVipTier,
  STORE_BUNDLES,
  VIP_PASS_PRICES,
  VIP_TIERS,
  higherVipTier,
  vipTierInfo,
} from '../lib/progression';
import { claimableMissions } from '../store/selectors';
import { uiStore } from '../store/uiStore';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { CosmeticArt } from './CosmeticArt';
import { DailyWheel } from './DailyWheel';
import { formatChips } from './format';
import { forgetCard } from './identity';
import { HousePanel, Tabs } from './Modal';
import { useRevealed } from './reveal';
import { VipBadge, XpMeter } from './StatusStrip';

export type CashierTab = 'bankroll' | 'wheel' | 'boutique';

const TABS: ReadonlyArray<readonly [CashierTab, string]> = [
  ['bankroll', 'Bankroll & Vault'],
  ['wheel', 'Daily Lucky Wheel'],
  ['boutique', 'Velvet Boutique'],
];

const RARITIES: ReadonlyArray<CosmeticRarity | 'all'> = ['all', 'common', 'rare', 'epic', 'legendary'];
const SLOTS: ReadonlyArray<CosmeticSlot | 'all'> = ['all', 'suit', 'cuffs', 'watch', 'ring', 'prop', 'deck'];
const RARITY_RANK: Record<CosmeticRarity, number> = { common: 0, rare: 1, epic: 2, legendary: 3 };

/** A second press before any large sum leaves the wallet. */
function ConfirmButton({
  label,
  confirm,
  disabled,
  title,
  onConfirm,
}: {
  label: string;
  confirm: string;
  disabled?: boolean;
  title?: string;
  onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      className={`btn btn--small ${armed ? 'btn--strong' : 'btn--primary'}`}
      disabled={disabled}
      title={title}
      onBlur={() => setArmed(false)}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          return;
        }
        setArmed(false);
        onConfirm();
      }}
    >
      {armed ? confirm : label}
    </button>
  );
}

function AccountSaveCard() {
  const handle = useCasinoStore((s) => s.accountHandle);
  const solo = useCasinoStore((s) => s.isSoloMode);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [recovery, setRecovery] = useState('');
  const [copied, setCopied] = useState(false);

  const link = async (event: FormEvent) => {
    event.preventDefault();
    const issue = checkCredentials(name, pin);
    if (issue) {
      setErr(issue);
      return;
    }
    setBusy(true);
    setErr('');
    const res = await casinoStore.getState().linkAccount(name, pin);
    setBusy(false);
    if (!res.ok) {
      setErr(res.error ?? 'Could not link account');
      return;
    }
    if (res.recoveryCode) setRecovery(res.recoveryCode);
    setPin('');
  };

  return (
    <section className="accountcard" aria-label="Account and cloud recovery">
      <div>
        <h3>Account &amp; Recovery</h3>
        <p className="fineprint">
          {handle
            ? `Linked to @${handle}. ${solo ? 'Solo save stays in this browser.' : 'Recoverable across devices with your handle & PIN.'}`
            : 'Link a handle and 4–8 digit PIN so you can recover your bankroll, VIP standing and cosmetics on another device.'}
        </p>
      </div>
      {recovery && (
        <div className="recoverybox" role="status">
          <span>One-time recovery code (save this now):</span>
          <code>{recovery}</code>
          <button
            type="button"
            className="btn btn--small"
            onClick={() => {
              void navigator.clipboard?.writeText(recovery);
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
      {!handle && (
        <form className="accountcard__form" onSubmit={link}>
          <input
            value={name}
            maxLength={24}
            placeholder="Handle (e.g. velvet_fox)"
            aria-label="Account handle"
            onChange={(e) => setName(e.target.value)}
          />
          <input
            type="password"
            inputMode="numeric"
            value={pin}
            maxLength={8}
            placeholder="4–8 digit PIN"
            aria-label="4 to 8 digit PIN"
            onChange={(e) => setPin(e.target.value)}
          />
          <button type="submit" className="btn btn--small btn--primary" disabled={busy}>
            {busy ? 'Linking…' : 'Link Account'}
          </button>
        </form>
      )}
      {err && <p className="gate__error" role="alert">{err}</p>}
    </section>
  );
}

/** Two deliberate presses, with what is erased and what is kept spelled out beforehand. */
function DeleteAccountCard() {
  const solo = useCasinoStore((s) => s.isSoloMode);
  const profile = useCasinoStore((s) => s.profile);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const erase = async () => {
    setBusy(true);
    setErr('');
    if (!solo) {
      const res = await requestAccountDelete(profile.playerId, profile.sessionToken);
      if (!res.ok) {
        setBusy(false);
        setErr(res.error);
        return;
      }
    }
    // Leave first so nothing writes the card or the ledger back.
    casinoStore.getState().leaveLobby();
    forgetCard(profile.playerId, { soloSave: solo });
    window.location.reload();
  };

  if (!open) {
    return (
      <button type="button" className="link" onClick={() => setOpen(true)}>
        {solo ? 'Erase Solo House data' : 'Delete account'}
      </button>
    );
  }
  return (
    <section className="accountcard" aria-label="Delete account">
      <p className="fineprint">
        {solo
          ? 'This erases the Solo House bankroll, progress and member card kept in this browser. It does not touch a multiplayer account. It cannot be undone.'
          : 'This permanently erases your bankroll, Velvet Cash, XP, missions, Collector Packs, cosmetics, handle and PIN. Chat reports are kept for safety. It cannot be undone.'}
      </p>
      <div className="modal__actions">
        <button type="button" className="btn btn--small btn--danger" disabled={busy} onClick={() => void erase()}>
          {busy ? 'Erasing…' : 'Erase permanently'}
        </button>
        <button type="button" className="btn btn--small" disabled={busy} onClick={() => setOpen(false)}>
          Keep it
        </button>
      </div>
      {err && <p className="gate__error" role="alert">{err}</p>}
    </section>
  );
}

/** How Velvet Cash is earned (the same rules the house pays by). */
function VelvetCashTips() {
  const r = VELVET_CASH_RULES;
  return (
    <section className="cashtips" aria-label="How to earn Velvet Cash">
      <h4>How to earn Velvet Cash</h4>
      <ul>
        <li>
          <strong>Win a hand, round or spin</strong>
          <span>
            {formatVelvetCash(r.winBase)}, {formatVelvetCash(r.bigWin)} for {r.bigWinThreshold}+ chips,{' '}
            {formatVelvetCash(r.jackpot)} for {r.jackpotThreshold}+ or a jackpot
          </span>
        </li>
        <li>
          <strong>Level up</strong>
          <span>{formatVelvetCash(r.levelUp)} for every level</span>
        </li>
        <li>
          <strong>Claim a mission</strong>
          <span>{formatVelvetCash(r.missionClaim)} each</span>
        </li>
        <li>
          <strong>Spin the daily wheel</strong>
          <span>
            {formatVelvetCash(r.wheelMin)}–{formatVelvetCash(r.wheelMax)}, more on a streak
          </span>
        </li>
      </ul>
    </section>
  );
}

function BundleCard({ bundle, cash }: { bundle: StoreBundleDefinition; cash: number }) {
  const storePending = useCasinoStore((s) => s.storePending);
  const owned = useCasinoStore(
    (s) =>
      bundle.cosmeticIds.every((id) => s.unlockedCosmetics.includes(id)) &&
      higherVipTier(s.vipPassTier, bundle.vipTierGrant) === s.vipPassTier
  );
  const [error, setError] = useState('');
  const short = Math.max(0, bundle.priceCash - cash);
  const price = formatVelvetCash(bundle.priceCash);
  const unlock = async () => {
    setError('');
    const res = await casinoStore.getState().purchaseStoreBundle(bundle.id);
    if (!res.ok) setError(res.error ?? 'The cashier could not unlock that pack');
  };

  return (
    <section className={`offer offer--bundle${owned ? ' offer--owned' : ''}`}>
      <span className="bundle__badge">{owned ? 'Owned' : bundle.badge}</span>
      <h3>{bundle.name}</h3>
      <p>{bundle.description}</p>
      <p className="fineprint">
        +{formatChips(bundle.bonusChips)} chips · {vipTierInfo(bundle.vipTierGrant).name} VIP ·{' '}
        {bundle.cosmeticIds.length} pieces
      </p>
      <p className="bundle__price" title={VELVET_CASH_TOOLTIP}>
        {price} <span>Velvet Cash</span>
      </p>
      {owned ? (
        <button type="button" className="btn btn--small" disabled>
          Owned
        </button>
      ) : short > 0 ? (
        <>
          <button type="button" className="btn btn--small" disabled title={VELVET_CASH_TOOLTIP}>
            Unlock for {price}
          </button>
          <span className="bundle__short">Earn {formatVelvetCash(short)} more to unlock</span>
        </>
      ) : (
        <ConfirmButton
          label={storePending === bundle.id ? 'Unlocking…' : `Unlock for ${price}`}
          confirm={`Spend ${price}?`}
          disabled={storePending !== null}
          title={`Unlock ${bundle.name} with ${price} Velvet Cash`}
          onConfirm={() => void unlock()}
        />
      )}
      {error && (
        <p className="gate__error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function BankrollTab() {
  const chips = useRevealed(useCasinoStore((s) => s.chips));
  const walletChips = useRevealed(useCasinoStore((s) => s.walletChips));
  const lobbyType = useCasinoStore((s) => s.lobby?.lobbyType);
  const vip = useCasinoStore((s) => s.vipTier);
  const xp = useCasinoStore((s) => s.xp);
  const solo = useCasinoStore((s) => s.isSoloMode);
  const cash = useRevealed(useCasinoStore((s) => s.cashBalance));
  const ready = useCasinoStore((s) => claimableMissions(s).length);
  const freeSpins = useCasinoStore((s) => s.freeSpinsRemaining);
  const mine = vipTierInfo(vip);
  const rank = VIP_TIERS.findIndex((t) => t.id === mine.id);
  const upcoming = VIP_TIERS[rank + 1];
  const byXp = nextVipTier(xp);
  const publicRoom = lobbyType === 'public';
  const wallet = publicRoom ? chips : walletChips;
  const eligible = publicRoom && chips < HOUSE_RELOAD_RULES.threshold;

  return (
    <div className="cashier">
      <div className="vault">
        <div>
          <span className="eyebrow">{publicRoom ? 'Your bankroll' : 'Room wallet'}</span>
          <strong className="vault__chips">{formatChips(chips)}</strong>
          <span className="eyebrow">Velvet Chips · play points, no cash value</span>
        </div>
        <div className="vault__cash" title={VELVET_CASH_TOOLTIP}>
          <span className="eyebrow">Velvet Cash</span>
          <strong className="vault__chips vault__chips--cash">{formatVelvetCash(cash)}</strong>
          <span className="eyebrow">Earned in play · unlocks Collector Packs · no real money</span>
        </div>
        <div className="vault__standing">
          <VipBadge />
          <XpMeter />
          {solo && <span className="eyebrow">Solo House ledger, saved in this browser</span>}
        </div>
      </div>

      <div className="cards3">
        <section className="offer">
          <h3>House Reload</h3>
          <p>
            Fall below {formatChips(HOUSE_RELOAD_RULES.threshold)} and the house tops you up to{' '}
            {formatChips(HOUSE_RELOAD_RULES.target)}, free.
          </p>
          <button
            type="button"
            className="btn btn--small btn--primary"
            disabled={!eligible}
            onClick={() => void casinoStore.getState().reloadChips()}
          >
            {eligible ? 'Reload now' : publicRoom ? 'Not needed yet' : 'Public floors only'}
          </button>
        </section>
        <section className="offer">
          <h3>Lucky Wheel</h3>
          <p>
            One free spin a day for up to 10,000 chips.
            {freeSpins > 0 ? ` ${freeSpins} free slot spins waiting.` : ''}
          </p>
          <button
            type="button"
            className="btn btn--small"
            onClick={() => uiStore.getState().openPanel('wheel')}
          >
            Open the wheel
          </button>
        </section>
        <section className="offer">
          <h3>Mission Rewards</h3>
          <p>{ready > 0 ? `${ready} reward${ready > 1 ? 's' : ''} ready to claim.` : 'Finish missions for chips, XP and rare pieces.'}</p>
          <button
            type="button"
            className={ready > 0 ? 'btn btn--small btn--primary' : 'btn btn--small'}
            onClick={() => uiStore.getState().openPanel('missions')}
          >
            {ready > 0 ? 'Claim' : 'View missions'}
          </button>
        </section>
      </div>

      <h3 className="panelsub">VIP Club</h3>
      <p className="fineprint">
        Standing is earned free with XP
        {byXp ? ` (${formatChips(byXp.xpNeeded)} XP to ${byXp.tier.name})` : ''}, or bought one pass at
        a time with Velvet Chips.
      </p>
      <ul className="viptiers">
        {VIP_TIERS.map((tier, i) => (
          <li
            key={tier.id}
            className={`viptier${tier.id === mine.id ? ' viptier--mine' : ''}`}
            style={{ borderTopColor: tier.color }}
          >
            <strong>{tier.name}</strong>
            <ul>
              <li>Wheel +{tier.wheelBonusPct}%</li>
              <li>Bar −{tier.barDiscountPct}%</li>
              <li>+{tier.bonusDailyFreeSpins} free spins daily</li>
            </ul>
            {tier.id === mine.id ? (
              <em>Your standing</em>
            ) : i < rank ? (
              <em>Held</em>
            ) : tier.id === upcoming?.id ? (
              <ConfirmButton
                label={`Pass · ${formatChips(VIP_PASS_PRICES[tier.id])}`}
                confirm={`Confirm ${formatChips(VIP_PASS_PRICES[tier.id])}`}
                disabled={wallet < VIP_PASS_PRICES[tier.id]}
                title={`Upgrade to ${tier.name}`}
                onConfirm={() => casinoStore.getState().upgradeVip(tier.id)}
              />
            ) : (
              <em>{formatChips(tier.minXp)} XP</em>
            )}
          </li>
        ))}
      </ul>

      <h3 className="panelsub">Collector Packs</h3>
      <p className="fineprint">
        Unlocked with Velvet Cash you earn at the tables. Nothing here costs real money, and
        neither Velvet Chips nor Velvet Cash can be bought, sold or cashed out.
      </p>
      <VelvetCashTips />
      <div className="cards3">
        {STORE_BUNDLES.map((b) => (
          <BundleCard key={b.id} bundle={b} cash={cash} />
        ))}
      </div>

      <AccountSaveCard />
      <DeleteAccountCard />
    </div>
  );
}

const missionFor = (itemId: string): string =>
  MISSION_CATALOG.find((m) => m.rewardUnlock === itemId)?.title ?? 'a house mission';

function ShopItem({ item }: { item: CosmeticInfo }) {
  const owned = useCasinoStore((s) => s.unlockedCosmetics.includes(item.id));
  const worn = useCasinoStore((s) => isEquipped(s.equippedCosmetics, item.id));
  const chips = useCasinoStore((s) => s.chips);
  const walletChips = useCasinoStore((s) => s.walletChips);
  const level = useCasinoStore((s) => s.xpLevel);
  const publicRoom = useCasinoStore((s) => s.lobby?.lobbyType !== 'private');
  const spendable = publicRoom ? chips : walletChips;
  const check = checkCosmeticPurchase(
    {
      bankroll: spendable,
      xpLevel: level,
    },
    item.id
  );

  return (
    <li className={`shopitem shopitem--${item.rarity}`}>
      <div className="shopitem__art">
        <CosmeticArt id={item.id} slot={item.slot} />
        <span className="shopitem__rarity">{item.rarity}</span>
      </div>
      <strong>{item.name}</strong>
      <span className="shopitem__slot">{SLOT_LABEL[item.slot]}</span>
      <p>{item.note}</p>
      <div className="shopitem__foot">
        <span className="shopitem__price">
          {item.price > 0 ? `${formatChips(item.price)} chips` : 'Mission reward'}
        </span>
        {owned ? (
          <button
            type="button"
            className={worn ? 'btn btn--small' : 'btn btn--small btn--primary'}
            aria-pressed={worn}
            onClick={() => casinoStore.getState().equipCosmetic(item.slot, worn ? null : item.id)}
          >
            {worn ? 'Worn · remove' : 'Wear'}
          </button>
        ) : item.price <= 0 ? (
          <button
            type="button"
            className="btn btn--small"
            title={`Earned from ${missionFor(item.id)}`}
            onClick={() => uiStore.getState().openPanel('missions')}
          >
            Earn it
          </button>
        ) : !check.allowed && check.code === 'LEVEL_TOO_LOW' ? (
          <span className="shopitem__lock">🔒 Level {item.minLevel}</span>
        ) : !check.allowed ? (
          <span className="shopitem__lock">Need {formatChips(item.price - spendable)} more</span>
        ) : (
          <ConfirmButton
            label="Buy"
            confirm="Confirm"
            title={`Buy ${item.name} for ${formatChips(item.price)} chips and wear it`}
            onConfirm={() => casinoStore.getState().buyCosmetic(item.id, true)}
          />
        )}
      </div>
    </li>
  );
}

function BoutiqueTab() {
  const chips = useRevealed(useCasinoStore((s) => s.chips));
  const walletChips = useRevealed(useCasinoStore((s) => s.walletChips));
  const publicRoom = useCasinoStore((s) => s.lobby?.lobbyType !== 'private');
  const wallet = publicRoom ? chips : walletChips;
  const owned = useCasinoStore((s) => s.unlockedCosmetics.length);
  const [rarity, setRarity] = useState<CosmeticRarity | 'all'>('all');
  const [slot, setSlot] = useState<CosmeticSlot | 'all'>('all');
  const items = COSMETICS.filter(
    (c) => (rarity === 'all' || c.rarity === rarity) && (slot === 'all' || c.slot === slot)
  ).sort((a, b) => RARITY_RANK[a.rarity] - RARITY_RANK[b.rarity] || a.price - b.price);

  return (
    <div className="boutique">
      <p className="boutique__summary">
        <span>
          Wallet <strong>{formatChips(wallet)}</strong> chips
        </span>
        <span>
          {owned} of {COSMETICS.length} pieces owned
        </span>
      </p>
      <div className="filters" role="group" aria-label="Filter by rarity">
        {RARITIES.map((r) => (
          <button
            type="button"
            key={r}
            className={`filter filter--${r}`}
            aria-pressed={rarity === r}
            onClick={() => setRarity(r)}
          >
            {r === 'all' ? 'All rarities' : r}
          </button>
        ))}
      </div>
      <div className="filters" role="group" aria-label="Filter by slot">
        {SLOTS.map((s) => (
          <button
            type="button"
            key={s}
            className="filter"
            aria-pressed={slot === s}
            onClick={() => setSlot(s)}
          >
            {s === 'all' ? 'Everything' : SLOT_LABEL[s]}
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <p className="fineprint">Nothing on this shelf. Try another filter.</p>
      ) : (
        <ul className="shop">
          {items.map((item) => (
            <ShopItem key={item.id} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function CashierStoreModal({ initialTab = 'bankroll' }: { initialTab?: CashierTab }) {
  const [tab, setTab] = useState<CashierTab>(initialTab);
  return (
    <HousePanel title="Cashier & Velvet Boutique" eyebrow="Virtual currencies only · no real money" size="xl">
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Cashier sections" />
      <div role="tabpanel">
        {tab === 'bankroll' && <BankrollTab />}
        {tab === 'wheel' && <DailyWheel />}
        {tab === 'boutique' && <BoutiqueTab />}
      </div>
    </HousePanel>
  );
}
