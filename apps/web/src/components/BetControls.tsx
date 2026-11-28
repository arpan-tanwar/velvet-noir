'use client';

/* eslint-disable @next/next/no-img-element */
import { noirAudio } from '../audio/noirAudio';
import { CHIP_VALUES, SPRITE_MANIFEST } from '../canvas/spriteAtlas';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { formatChips } from './format';

export interface Preset {
  label: string;
  amount: number;
}

function Presets({ presets, disabled }: { presets: readonly Preset[]; disabled: boolean }) {
  const staged = useCasinoStore((s) => s.stagedBet);
  return (
    <div className="presets" role="group" aria-label="Quick bet sizes">
      {presets.map((preset) => (
        <button
          type="button"
          key={preset.label}
          aria-pressed={staged === preset.amount}
          disabled={disabled || preset.amount <= 0}
          title={formatChips(preset.amount)}
          onClick={() => {
            noirAudio.play('chip');
            casinoStore.getState().setStake(preset.amount);
          }}
        >
          {preset.label}
        </button>
      ))}
    </div>
  );
}

function ChipRow({ budget, disabled }: { budget: number; disabled: boolean }) {
  const staged = useCasinoStore((s) => s.stagedBet);
  return (
    <div className="chiprow" role="group" aria-label="Chip selector">
      {CHIP_VALUES.map((value, i) => (
        <button
          type="button"
          key={value}
          className="chiprow__chip"
          disabled={disabled || staged + value > budget}
          title={`${value} (key ${i + 1})`}
          aria-label={`Add ${value} chip (key ${i + 1})`}
          onClick={() => {
            noirAudio.play('chip');
            casinoStore.getState().addChip(value);
          }}
        >
          <img src={SPRITE_MANIFEST[`chip:${value}`].src} alt="" width={34} height={34} />
        </button>
      ))}
    </div>
  );
}

export function Stake({
  budget,
  disabled,
  presets,
  amount,
}: {
  budget: number;
  disabled: boolean;
  presets: readonly Preset[];
  amount: number;
}) {
  const staged = useCasinoStore((s) => s.stagedBet);
  return (
    <div className="stake">
      <ChipRow budget={budget} disabled={disabled} />
      <div className="stake__line">
        <Presets presets={presets} disabled={disabled} />
        <span className="stake__amount">
          Wager <strong>{formatChips(amount)}</strong>
        </span>
        <button
          type="button"
          className="link"
          disabled={staged === 0}
          onClick={() => casinoStore.getState().clearStake()}
        >
          Clear
        </button>
      </div>
    </div>
  );
}
