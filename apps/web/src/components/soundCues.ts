/** Which sounds a change in the store calls for. Pure, so the mapping can be tested. */
import type { SfxName } from '../audio/noirAudio';
import { currentPrompt } from '../store/selectors';
import type { CasinoState } from '../store/types';
import { CLINK_AT, TOAST_SECONDS } from '../three/handsMotion';

export interface SoundCue {
  name: SfxName;
  delayMs: number;
}

/** Losses at these tables sting; tips, purchases and Hi-Lo busts (handled above) are excluded. */
const GAME_LOSS = /^(Baccarat|Noir Dice|Roulette|Pot settled|Round settled|Noir Slots)/;

/** Ticks that thin out as the wheel loses speed. */
export function wheelTickTimes(durationMs: number, count = 28): number[] {
  return Array.from({ length: count }, (_, i) => Math.round(durationMs * (i / count) ** 2.2));
}

const claimable = (s: CasinoState) => s.missions.filter((m) => m.completed && !m.claimed).length;
const claimed = (s: CasinoState) => s.missions.filter((m) => m.claimed).length;

export function soundCues(
  state: CasinoState,
  previous: CasinoState,
  /** How long an animation still has to run before results may be heard. */
  holdMs: number,
  wheelMs: number
): SoundCue[] {
  const cues: SoundCue[] = [];
  const play = (name: SfxName, delayMs = 0) => cues.push({ name, delayMs });
  const me = state.lobby?.yourPlayerId;

  if (state.slot.spinSerial > previous.slot.spinSerial) play('spin');

  const served = state.barDrinks.at(-1);
  if (served && served !== previous.barDrinks.at(-1) && served.playerId === me) play('drink');

  const toast = state.lastToast;
  if (
    toast &&
    toast !== previous.lastToast &&
    (toast.playerId === me || (state.table !== null && toast.tableId === state.table.tableId))
  ) {
    // Rings as the raised glasses meet.
    play('toast', TOAST_SECONDS * CLINK_AT * 1000);
  }

  const { roulette } = state;
  if (roulette.revealed && !previous.roulette.revealed && roulette.result) {
    // Only a net gain is a win; a small payout on a losing spin is not.
    const net = roulette.result.bets
      .filter((b) => b.playerId === me)
      .reduce((sum, b) => sum + b.payout - b.amount, 0);
    if (net > 0) play('win');
  }

  const moment = state.celebration;
  if (moment && moment !== previous.celebration) {
    if (moment.tier === 'jackpot') play('jackpot', holdMs);
    else if (moment.tier === 'level') play('levelup', holdMs);
    else if (moment.tier === 'big') {
      play('win', holdMs);
      play('applause', holdMs + 180);
    }
  }

  // Hi-Lo card deal, flip, cash-out and bust feedback.
  const hilo = state.hilo.round;
  const prevHilo = previous.hilo.round;
  if (hilo && hilo !== prevHilo) {
    const prevLen = prevHilo?.cards.length ?? 0;
    if (hilo.cards.length === 1 && prevLen !== 1) play('card');
    else if (hilo.cards.length > prevLen) play('cardFlip');
    if (hilo.status === 'cashed' && prevHilo?.status !== 'cashed') play('win');
    else if (hilo.status === 'lost' && prevHilo?.status !== 'lost') play('bust');
  }

  // The coup and the throw have no chip animation of their own to ring.
  for (const round of [
    [state.baccarat.result, previous.baccarat.result],
    [state.dice.result, previous.dice.result],
  ] as const) {
    if (round[0] && round[0] !== round[1] && round[0].netChipDelta > 0) play('win', holdMs);
  }

  const delta = state.lastBalanceDelta;
  if (
    delta &&
    delta !== previous.lastBalanceDelta &&
    delta.kind === 'loss' &&
    GAME_LOSS.test(delta.label)
  ) {
    play('lose', holdMs);
  }

  if (
    state.lobby &&
    previous.lobby &&
    previous.missions.length > 0 &&
    (claimable(state) > claimable(previous) || claimed(state) > claimed(previous))
  ) {
    play('mission');
  }

  const prompt = currentPrompt(state);
  if (prompt) {
    const before = currentPrompt(previous);
    if (!before || before.handId !== prompt.handId || before.expiresAtMs !== prompt.expiresAtMs) {
      play('turn');
    }
  }

  const effect = state.recentStageEffects.at(-1);
  if (
    effect?.kind === 'applause' &&
    !previous.recentStageEffects.some((e) => e.id === effect.id)
  ) {
    play('applause');
  }

  if (state.dice.rolling && !previous.dice.rolling) play('dice');

  if (state.dailyWheel.result && state.dailyWheel.result !== previous.dailyWheel.result) {
    for (const at of wheelTickTimes(wheelMs)) play('wheelTick', at);
  }

  const glass = state.myDrink;
  const was = previous.myDrink;
  if (
    was &&
    (glass
      ? glass.drinkId === was.drinkId && glass.sipsLeft < was.sipsLeft
      : // The last sip empties the glass; a lapsed or discarded one does not sound.
        was.sipsLeft === 1 && was.expiresAt > Date.now() && state.lobby !== null)
  ) {
    play('sip');
  }

  return cues;
}
