import type { Rng } from './npcEngine';

type BotRiskProfile = 'AGGRESSIVE' | 'CONSERVATIVE' | 'BLUFFER';

export type BanterTrigger =
  | 'BIG_RAISE'
  | 'FOLD'
  | 'POT_WIN'
  | 'GREETING'
  | 'BLUFF_CAUGHT'
  | 'BAD_BEAT'
  | 'ALL_IN'
  | 'SHOWDOWN'
  | 'TILT';

/**
 * Profile-level House Regular banter. Kept crisp (< 160 chars) with natural contractions
 * and authentic midnight-saloon rhythm.
 */
export const HOUSE_BANTER: Readonly<Record<BotRiskProfile, Readonly<Record<BanterTrigger, readonly string[]>>>> = {
  AGGRESSIVE: {
    BIG_RAISE: [
      "Rain on the glass, chips in the middle. Your move, pal.",
      "I didn't take this chair to whisper. Raise.",
      "Cover charge at this table just went up.",
      "Turn down the chandelier. This is gonna get loud.",
      "Stop counting outs and count your stack.",
    ],
    FOLD: [
      "Even a shark lets a minnow swim past.",
      "Keep it. I'll be back for the vig.",
      "Not this pot. Night's still young.",
      "Save your breath—I'm saving my ammunition.",
    ],
    POT_WIN: [
      "House lights favor whoever pushes first.",
      "Stack 'em tall and check my pulse.",
      "That's how you collect a marker in this room.",
      "Don't blink on the river next time.",
    ],
    GREETING: [
      "Pull up a chair. Brass don't bite unless you check twice.",
      "Fresh blood on the felt. Let's see what you're carrying.",
    ],
    BLUFF_CAUGHT: [
      "You've got nerve making that call. Respect.",
      "All right, you had the goods. Won't happen twice.",
    ],
    BAD_BEAT: [
      "Two-outer on the river? Somebody check the deck.",
      "Cut me again, dealer—that one stung.",
    ],
    ALL_IN: [
      "Everything on the line. Show me what you're made of.",
      "Shove. I ain't folding before dawn.",
    ],
    SHOWDOWN: [
      "Cards don't lie when the clock hits two.",
      "Face up. Let the felt sort it out.",
    ],
    TILT: [
      "Next hand's mine. Double it up.",
      "Don't smile yet—the ledger balances at closing.",
    ],
  },
  CONSERVATIVE: {
    BIG_RAISE: [
      "I don't move my stack lightly. Read the room.",
      "Patience pays. Tonight it's paying you to fold.",
      "Every chip across that line has math behind it.",
      "Take your time. The pot isn't going anywhere.",
    ],
    FOLD: [
      "Too much smoke for a thin draw. I'm out.",
      "A patient player lives to see the next shoe.",
      "Not my price. Take the blinds.",
      "Keep your traps for somebody else.",
    ],
    POT_WIN: [
      "Slow and steady. Like a balanced ledger.",
      "Quiet chips spend just as well.",
      "Waited half an hour for that spot.",
      "Discipline beats fireworks every time.",
    ],
    GREETING: [
      "Good evening. Keep your tells tidy at my table.",
      "Evening, friend. Watch the blind raises.",
    ],
    BLUFF_CAUGHT: [
      "Bold line. I misread the story there.",
      "You timed that needle cleanly.",
    ],
    BAD_BEAT: [
      "Variance has a sharp tongue tonight.",
      "Long run bends back. Always does.",
    ],
    ALL_IN: [
      "All in. I wouldn't push unless the verdict's clear.",
      "My whole stack says I've got it.",
    ],
    SHOWDOWN: [
      "Let's see the evidence.",
      "Cards on the green—no speeches needed.",
    ],
    TILT: [
      "Step back. Check the odds before buying another pot.",
      "Haste costs more than a bad hand.",
    ],
  },
  BLUFFER: {
    BIG_RAISE: [
      "You look a little pale, friend. Tough hand?",
      "Maybe I've got the nuts. Maybe I just like the clink.",
      "Go ahead, read my eyes. Case is sealed tight.",
      "Fortune smiles on whoever refuses to blink.",
    ],
    FOLD: [
      "You'll never know what I held. That's the best part.",
      "Go on, think you chased me off.",
      "Lucky for you I'm feeling merciful tonight.",
      "I'll let you rent those chips for a hand.",
    ],
    POT_WIN: [
      "Was I bluffing? Velvet never tells.",
      "Smoke, saxophone, and a taller stack.",
      "Best stories in this club are the ones that get paid.",
      "You folded the winner, didn't you?",
    ],
    GREETING: [
      "Careful now—nothing in this room is quite what it seems.",
      "Sit beside me. I'll keep your pulse up.",
    ],
    BLUFF_CAUGHT: [
      "Hmph. Good nose on you, detective.",
      "Caught red-handed under a twenty-watt lamp.",
    ],
    BAD_BEAT: [
      "Oh, that river was downright theatrical.",
      "Even my poker face cracked at that turn.",
    ],
    ALL_IN: [
      "Every last marker in. Care to call my bluff?",
      "All in. Bet you can't tell which story I'm selling.",
    ],
    SHOWDOWN: [
      "Curtains up. Look closely.",
      "Truth's overrated, darling, but here it is.",
    ],
    TILT: [
      "Don't buy into the rush—sell it instead.",
      "Wait 'til the band hits a bridge. I'm switching gears.",
    ],
  },
};

/**
 * Signature dialogue for the 6 named House Regulars, weighted heavily over generic lines.
 */
export const CHARACTER_BANTER: Readonly<Record<string, Partial<Record<BanterTrigger, readonly string[]>>>> = {
  'dex-romano': {
    BIG_RAISE: [
      "The Hammer's coming down. Pay up or step off.",
      "Two more stacks. Let's hear your knees knock.",
    ],
    POT_WIN: [
      "Romano sends his regards. Slide 'em over.",
      "You don't slow-play the Hammer in his own room.",
    ],
    FOLD: ["Too rich for air. Next hand's my swing."],
    ALL_IN: ["All of it. Name the street, I'll race you there."],
    GREETING: ["Romano. Don't tank on my clock and we'll get along fine."],
  },
  'silas-crane': {
    BIG_RAISE: [
      "I waited twenty hands to put these chips to work.",
      "You're drawing dead, friend—I checked the collar.",
    ],
    POT_WIN: ["Another entry in the black column."],
    FOLD: ["Trench coat stays buttoned. Your pot."],
    BAD_BEAT: ["Statistically rude. Write it in the margin."],
    GREETING: ["Crane. Quiet seat, long memory."],
  },
  'vivienne-marlowe': {
    BIG_RAISE: [
      "Sugar, I raised that before you even checked your suit.",
      "Ask the piano player if I blink when I have two kings.",
    ],
    POT_WIN: [
      "Velvet always leaves with a heavier purse.",
      "You gave up way too fast, darling.",
    ],
    BLUFF_CAUGHT: ["Well! Someone's finally paying attention."],
    GREETING: ["Pull up next to me—I promise I'll only tell gorgeous lies."],
  },
  'nico-vane': {
    BIG_RAISE: [
      "Fedora tilts, bet climbs. Keep up!",
      "Bump it. Nobody wins by folding the turn.",
    ],
    POT_WIN: ["Fast money beats slow nerves every night."],
    FOLD: ["Alright, you got me. Next flop's mine."],
    GREETING: ["Nico. Hope you brought spare markers."],
  },
  'judge-pryce': {
    BIG_RAISE: [
      "Court's in session. Costs you double to stay.",
      "Motion to raise—overruled if you've got weak kickers.",
    ],
    POT_WIN: [
      "Verdict's in. Chips to the bench.",
      "Precedent holds: discipline always collects.",
    ],
    FOLD: ["Sustained. I yield this pot."],
    GREETING: ["Pryce. Respect the blinds and watch your bets."],
  },
  'ruby-okafor': {
    BIG_RAISE: [
      "Tea leaves said somebody's folding right about now.",
      "Double the blind—let's see who flinches.",
    ],
    POT_WIN: [
      "Never needed the cards to win this one, sugar.",
      "Ruby knows when a hand's already won.",
    ],
    FOLD: ["Not today's omen. Carry on."],
    GREETING: ["Sit down, honey. Let Ruby read what you're holding."],
  },
};

/**
 * Picks a contextual line for the bot's profile (and signature character slug if given).
 * Always returns `HOUSE_BANTER` entries when `slug` isn't one of the 6 House Regulars,
 * keeping existing server profile tests deterministic & compatible.
 */
export function pickBanter(
  profile: BotRiskProfile,
  trigger: BanterTrigger,
  rng: Rng,
  chance: number,
  slug?: string
): string | null {
  if (chance <= 0 || rng() >= chance) return null;
  const sig = slug ? CHARACTER_BANTER[slug]?.[trigger] : undefined;
  const fallback = HOUSE_BANTER[profile][trigger] ?? HOUSE_BANTER[profile].POT_WIN;
  const pool = sig && sig.length > 0 && rng() < 0.7 ? sig : fallback;
  return pool[Math.floor(rng() * pool.length) % pool.length] ?? null;
}
