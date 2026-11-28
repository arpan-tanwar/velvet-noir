import type { BotRiskProfile } from '@velvet-noir/shared-events';
import type { Rng } from './npcEngine';

export type BanterTrigger = 'BIG_RAISE' | 'FOLD' | 'POT_WIN';

/**
 * House Regular one-liners: atmospheric noir chatter tailored to each risk profile.
 * Kept short (well under the 160-char chat limit) and never about real money.
 */
export const HOUSE_BANTER: Readonly<Record<BotRiskProfile, Readonly<Record<BanterTrigger, readonly string[]>>>> = {
  AGGRESSIVE: {
    BIG_RAISE: [
      'Rain on the window, chips in the middle. Your move, friend.',
      'I did not come down here to whisper. Raise.',
      'Price of a ticket just went up.',
      'Somebody turn the lights down. This is going to get loud.',
    ],
    FOLD: [
      'Even a shark lets one swim by.',
      'Fine. Keep it. I will be back for the interest.',
      'Not this one. The night is long.',
    ],
    POT_WIN: [
      'Told you. The house lights favor the bold.',
      'Stack them high and call me a cab.',
      'That is how you collect a debt in this town.',
    ],
  },
  CONSERVATIVE: {
    BIG_RAISE: [
      'I do not raise often. Draw your own conclusions.',
      'Patience pays. Tonight it pays you to fold.',
      'Every chip I push has a reason.',
    ],
    FOLD: [
      'Smoke and mirrors. I will sit this one out.',
      'A careful man lives to play the next hand.',
      'Not my kind of trouble.',
    ],
    POT_WIN: [
      'Slow and steady. Like a ledger at midnight.',
      'Quiet money is still money.',
      'I waited all night for that one.',
    ],
  },
  BLUFFER: {
    BIG_RAISE: [
      'You look nervous, detective. Should you be?',
      'Maybe I have it. Maybe I just like the sound of chips.',
      'Go ahead, read my face. It is a closed case.',
      'Fortune favors the one who never blinks.',
    ],
    FOLD: [
      'You will never know what I had. That is the fun part.',
      'Let them think they scared me off.',
      'Lucky for you, I am feeling generous.',
    ],
    POT_WIN: [
      'Was I bluffing? A lady never tells.',
      'Smoke, mirrors, and a full stack.',
      'The best lies are the ones that get paid.',
    ],
  },
};

/** Picks a line for the profile/trigger (null when the RNG roll says stay quiet). */
export function pickBanter(profile: BotRiskProfile, trigger: BanterTrigger, rng: Rng, chance: number): string | null {
  if (chance <= 0 || rng() >= chance) return null;
  const lines = HOUSE_BANTER[profile][trigger];
  return lines[Math.floor(rng() * lines.length) % lines.length] ?? null;
}
