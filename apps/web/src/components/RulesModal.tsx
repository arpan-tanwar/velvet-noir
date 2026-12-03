'use client';

/** The house rules, one tab a game. Figures mirror the engines in `packages/game-engines`. */
import { HILO_MAX_MULTIPLE, HILO_MAX_RUNGS } from '@velvet-noir/game-engines/web';
import { DEFAULT_STARTING_CASH, formatVelvetCash, VELVET_CASH_RULES } from '@velvet-noir/shared-events';
import { ReactNode, useState } from 'react';
import { casinoStore } from '../store/useCasinoStore';
import { activeTableSummary } from '../store/selectors';
import { HousePanel, Tabs } from './Modal';
import { Paytable } from './SlotControls';

export type RulesTab =
  | 'teen-patti'
  | 'poker'
  | 'blackjack'
  | 'roulette'
  | 'baccarat'
  | 'dice'
  | 'hilo'
  | 'slots'
  | 'fair'
  | 'terms'
  | 'credits';

const TABS: ReadonlyArray<readonly [RulesTab, string]> = [
  ['teen-patti', 'Teen Patti'],
  ['poker', "Hold'em"],
  ['blackjack', 'Blackjack'],
  ['roulette', 'Roulette'],
  ['baccarat', 'Baccarat'],
  ['dice', 'Noir Dice'],
  ['hilo', 'Hi-Lo'],
  ['slots', 'Slots'],
  ['fair', 'Fair Play'],
  ['terms', 'Terms & 18+'],
  ['credits', 'Credits & Licenses'],
];

interface CreditEntry {
  work: string;
  creator: string;
  source: string;
  license: string;
  licenseUrl: string;
  files: string;
}

/** Mirrors `public/CREDITS.md`. */
const CREDITS: ReadonlyArray<{ heading: string; entries: readonly CreditEntry[] }> = [
  {
    heading: '3D characters',
    entries: [
      {
        work: 'Modular Men & Modular Women',
        creator: 'Quaternius',
        source: 'https://quaternius.com',
        license: 'CC0 1.0 (public domain)',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        files: 'men_suit.glb, women_suit.glb, women_formal.glb',
      },
    ],
  },
  {
    heading: 'Casino sound effects',
    entries: [
      {
        work: 'Casino Audio',
        creator: 'Kenney',
        source: 'https://kenney.nl/assets/casino-audio',
        license: 'CC0 1.0 (public domain)',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        files: 'chips, cards, shuffles and dice',
      },
    ],
  },
  {
    heading: 'Noir jazz (OpenGameArt)',
    entries: [
      {
        work: '“Coffee Black”',
        creator: 'GrimFrenzy',
        source: 'https://opengameart.org/content/coffee-black',
        license: 'CC BY 3.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
        files: 'coffee-black.mp3',
      },
      {
        work: '“Bar Jazz Piano (Fingersnap)”',
        creator: 'VViard',
        source: 'https://opengameart.org/content/bar-jazz-piano-song-fingersnap',
        license: 'CC BY 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        files: 'bar-jazz.mp3',
      },
      {
        work: '“In a Sentimental Mood (Acoustic Jazz)”',
        creator: 'Joe Reynolds (Professorlamp)',
        source: 'https://opengameart.org/content/acoustic-jazz',
        license: 'CC BY 3.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
        files: 'acoustic-jazz.mp3',
      },
    ],
  },
];

const rows = (list: ReadonlyArray<readonly [string, string]>) => (
  <dl className="ruleslist">
    {list.map(([term, text]) => (
      <div key={term}>
        <dt>{term}</dt>
        <dd>{text}</dd>
      </div>
    ))}
  </dl>
);

export const RULES_PAGES: Record<RulesTab, () => ReactNode> = {
  'teen-patti': () => (
    <>
      <p>
        Three cards each. Everyone posts the boot, then bets or packs. Play blind (without looking)
        for up to four turns, or peek and play seen at twice the stake. With two players left either
        may call a Show; a seen player may ask the seen player before them for a Sideshow, and loses
        it on a tie.
      </p>
      <h4>Hand ranks, best first</h4>
      <p>Trail · Pure Sequence · Sequence · Colour · Pair · High Card. A-K-Q is the top run, A-2-3 next.</p>
      <h4>Five variants</h4>
      {rows([
        ['Classic', 'The ranks above.'],
        ['Muflis', 'Lowball: the weakest classic hand wins.'],
        ['AK47', 'Every Ace, King, 4 and 7 is wild.'],
        ['999', 'Closest to 9-9-9 wins. Ace counts 1; 10, J, Q and K count 0.'],
        ['Hukam', 'A card turned from the deck names the wild rank for the hand.'],
      ])}
    </>
  ),
  poker: () => (
    <>
      <p>
        No-limit Texas Hold’em. Two private cards, five shared. Betting runs preflop, flop, turn and
        river, with small and big blinds posted to open. Make the best five cards from seven.
      </p>
      {rows([
        ['Actions', 'Check, call, bet, raise, all-in or fold.'],
        ['Side pots', 'An all-in player competes only for the chips they could cover.'],
        ['Ranks', 'Straight flush, quads, full house, flush, straight, trips, two pair, pair, high card.'],
      ])}
    </>
  ),
  blackjack: () => (
    <>
      <p>Beat the dealer without passing 21. Six decks; the dealer stands on soft 17.</p>
      {rows([
        ['Blackjack', 'A natural 21 pays 3:2; half chips round in your favour.'],
        ['Double', 'Double the bet and take exactly one more card.'],
        ['Split', 'Split a pair into up to three hands. Split Aces take one card each.'],
        ['Surrender', 'Give up your first two cards and take back half the bet, when offered.'],
        ['Insurance', 'Offered against a dealer Ace; pays 2:1 if the dealer has blackjack.'],
      ])}
    </>
  ),
  roulette: () => (
    <>
      <p>European single-zero wheel: numbers 0 to 36. Lay chips, then call the spin.</p>
      {rows([
        ['Straight (one number)', '35:1'],
        ['Split (two adjacent)', '17:1'],
        ['Street (three-number row)', '11:1'],
        ['Corner (four-number block)', '8:1'],
        ['Dozen or column', '2:1'],
        ['Red, black, odd, even, 1–18, 19–36', '1:1'],
        ['Zero', 'Outside bets lose when zero lands.'],
        ['Tools', 'Undo, clear, rebet your last spin, or double the layout before the spin.'],
      ])}
    </>
  ),
  baccarat: () => (
    <>
      <p>
        Punto Banco from an eight-deck shoe. Closest to nine wins; tens and face cards count zero and
        only the last digit scores. Third cards follow the fixed tableau.
      </p>
      {rows([
        ['Player', '1:1'],
        ['Banker', '0.95:1 (5% commission), staked in steps of 20'],
        ['Tie', '8:1. Player and Banker stakes are returned on a tie.'],
        ['Player or Banker pair', '11:1'],
      ])}
    </>
  ),
  dice: () => (
    <>
      <p>Two six-sided dice, one throw per round.</p>
      {rows([
        ['Under 7 / Over 7', '1.25:1'],
        ['Lucky 7', '4.6:1'],
        ['Doubles', '4.7:1'],
        ['Field', '3, 4, 9, 10, 11 pay 1:1; 2 and 12 pay 2:1; 5 to 8 lose.'],
        ['Snake Eyes (1+1) / Boxcars (6+6)', '33:1'],
      ])}
      <p>Odds show winnings; your stake comes back on top.</p>
    </>
  ),
  hilo: () => (
    <>
      <p>
        Stake, then guess whether the next card is higher or lower. Each right call climbs a rung and
        grows the pot; one wrong call loses it. Cash out after any rung.
      </p>
      {rows([
        ['Cards', 'An endless deck, ace high. Suits do not matter.'],
        ['Same rank', 'Wins when the button says "or same". On a 2 "Higher" must beat it, on an ace "Lower" must.'],
        ['Pays', 'Each button shows the exact whole chips that rung takes the pot to: stake × 0.97 ÷ your chance of getting there, rounded down.'],
        ['Top', `${HILO_MAX_RUNGS} rungs or ${HILO_MAX_MULTIPLE}× the stake pays out by itself.`],
        ['Leaving', 'Leaving the multiplayer floor cashes the pot, or returns the stake if you have not climbed. The Solo House keeps the round open for you.'],
        ['Fairness', 'The seed is sealed (its hash published) before you stake and revealed when the round ends.'],
      ])}
    </>
  ),
  slots: () => (
    <>
      <p>Three reels, one payline. Payouts are shown for a 100 chip bet and scale with your stake.</p>
      <Paytable bet={100} />
      <p>Free spins arrive daily and from the Lucky Wheel. Auto-spin stops on a jackpot.</p>
    </>
  ),
  fair: () => (
    <>
      <p>
        Before a round the house publishes the SHA-256 hash of its secret seed. At the card tables
        (Hold&apos;em, Teen Patti, Blackjack) the hash for the next round goes out as soon as that
        seed exists, before any client seed for the round is accepted. The deck is shuffled from
        the house seed, every seated player&apos;s client seed and the round number. After the
        round the house reveals its seed.
      </p>
      <p>
        Press the Fair badge to check, in your own browser, that the revealed seed matches the hash
        you were sent before the round and that it reproduces the dealt deck card for card. This
        proves the deck was not changed after the seeds were locked; it cannot prove anything about
        rounds you did not see sealed. Control characters in a client seed (such as a pasted line
        break) are replaced with a space.
      </p>
      <h4>Velvet Chips, Velvet Cash &amp; Collector Packs</h4>
      <p>
        Velvet Noir is an 18+ virtual social casino with no real money anywhere. Velvet Chips and
        Velvet Cash (N$) have zero cash value and cannot be bought, cashed out, redeemed or withdrawn.
        Collector Packs are unlocked only with Velvet Cash earned in play. Luck here says nothing about
        luck with real stakes.
      </p>
    </>
  ),
  terms: () => (
    <>
      <h4>Terms of Service &amp; 18+ Social Play</h4>
      <p>
        Velvet Noir is open strictly to adults aged 18 and older. It is a free social game: there is no
        real-money wagering, no real-money purchases, and no prizes or payouts of any kind. Disruptive
        behavior may result in moderation action.
      </p>
      <h4>The two house currencies</h4>
      {rows([
        [
          'Velvet Chips',
          'Play points wagered at the tables, bar, stage and boutique. 100% virtual and closed-loop: they cannot be bought with real money, sold, transferred for value, cashed out or redeemed.',
        ],
        [
          'Velvet Cash (N$)',
          `A second virtual currency earned only by playing: ${formatVelvetCash(VELVET_CASH_RULES.winBase)} to ${formatVelvetCash(VELVET_CASH_RULES.jackpot)} per winning hand, ${formatVelvetCash(VELVET_CASH_RULES.levelUp)} per level, ${formatVelvetCash(VELVET_CASH_RULES.missionClaim)} per mission claimed and ${formatVelvetCash(VELVET_CASH_RULES.wheelMin)} to ${formatVelvetCash(VELVET_CASH_RULES.wheelMax)} from the daily wheel. Every member starts with ${formatVelvetCash(DEFAULT_STARTING_CASH)}. It has zero real-money value and can never be bought, sold or cashed out.`,
        ],
        [
          'Collector Packs',
          'VIP passes, cosmetics and bonus Velvet Chips unlocked in the Cashier with earned Velvet Cash only. No card, no payment processor, no real money.',
        ],
        ['VIP & daily wheel', 'VIP standing, wheel prizes and mission rewards are virtual entertainment only.'],
      ])}
      <h4>Privacy Policy &amp; Data</h4>
      {rows([
        ['Member Card & Storage', 'Your guest alias, 18+ acknowledgement and Solo House save stay in local browser storage.'],
        ['Account Credentials', 'Linked handles store salted scrypt PIN hashes and SHA-256 single-use recovery hashes; raw secrets are never kept.'],
        ['Payments', 'None. Velvet Noir never asks for, receives or stores any card or payment details.'],
        ['Deleting your account', 'Cashier › Bankroll & Vault › Delete account erases your profile, progress, Velvet Chips, Velvet Cash and Collector Packs. Chat moderation reports are kept for safety.'],
        ['Safety & Moderation', 'Mute hides a player locally with undo controls; Report submits the message to house moderation.'],
      ])}
    </>
  ),
  credits: () => (
    <>
      <p>
        Velvet Noir&apos;s characters, casino sounds and late-night jazz include free, openly licensed work.
        Thank you to these creators.
      </p>
      {CREDITS.map((group) => (
        <section key={group.heading} className="credits">
          <h4>{group.heading}</h4>
          <ul className="credits__list">
            {group.entries.map((c) => (
              <li key={c.work}>
                <strong>{c.work}</strong>
                <span>
                  by{' '}
                  <a href={c.source} target="_blank" rel="noreferrer noopener">
                    {c.creator}
                  </a>{' '}
                  ·{' '}
                  <a href={c.licenseUrl} target="_blank" rel="noreferrer noopener">
                    {c.license}
                  </a>
                </span>
                <small>{c.files}</small>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="fineprint">
        Changes made: SFX were transcoded to mono 96 kbps MP3; jazz tracks were trimmed,
        loudness-normalized, faded, transcoded to 96 kbps stereo MP3, and looped during stage
        playback. Full list: <a href="/CREDITS.md">CREDITS.md</a>.
      </p>
    </>
  ),
};

export function RulesModal() {
  // Opens on the game I am sitting at.
  const [tab, setTab] = useState<RulesTab>(
    () => activeTableSummary(casinoStore.getState())?.gameType ?? 'teen-patti'
  );
  return (
    <HousePanel title="Rules & Guide" eyebrow="House rules" size="xl">
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Games" />
      <div className="rules" role="tabpanel">
        {RULES_PAGES[tab]()}
      </div>
    </HousePanel>
  );
}
