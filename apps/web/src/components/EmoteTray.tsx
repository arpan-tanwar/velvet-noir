'use client';

import { casinoStore } from '../store/useCasinoStore';

// Codes must be space-free to pass server validation.
export const EMOTES: ReadonlyArray<readonly [code: string, label: string]> = [
  ['APPLAUSE', 'Applause'],
  ['GASP', 'Gasp'],
  ['CHEERS', 'Cheers'],
  ['NICE_HAND', 'Nice hand'],
];

export function EmoteTray({ onSent, className = 'popover emotes' }: { onSent?: () => void; className?: string }) {
  return (
    <div className={className} role="group" aria-label="Emotes">
      {EMOTES.map(([code, label]) => (
        <button
          type="button"
          key={code}
          className="btn btn--small"
          onClick={() => {
            casinoStore.getState().sendEmote(code);
            onSent?.();
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
