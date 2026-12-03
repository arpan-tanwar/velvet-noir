/** A small engraved drawing of each piece, tinted by its materials. */
import type { CosmeticSlot } from '@velvet-noir/shared-events';

/** [body, accent] */
const TINT: Readonly<Record<string, readonly [string, string]>> = {
  'crimson-cuffs': ['#a8182b', '#d4af37'],
  'silver-knot-cuffs': ['#aeb4bd', '#eef1f5'],
  'black-diamond-cuffs': ['#17171d', '#9aa6ff'],
  'gold-chronograph': ['#c79c2c', '#fbeab0'],
  'brass-pocket-watch': ['#9a7436', '#e2c58a'],
  'obsidian-tourbillon': ['#17171f', '#d4af37'],
  'emerald-signet': ['#c79c2c', '#2fbf71'],
  'ruby-pinky-ring': ['#c98d7a', '#c4143a'],
  'noir-sapphire-band': ['#3a3a46', '#2f5fd0'],
  'champagne-flute': ['#e8d9a0', '#f7edc4'],
  'havana-cigar': ['#6b4226', '#c4281f'],
  'ivory-cigarette-holder': ['#ece2c6', '#d4af37'],
  'onyx-tuxedo': ['#15151b', '#d4af37'],
  'pinstripe-charcoal-suit': ['#3a3d45', '#c9ced8'],
  'midnight-velvet-dinner-jacket': ['#1c2a63', '#8fa0ff'],
  'apex-crown-deck': ['#c79c2c', '#7a1020'],
  'red-velvet-deck': ['#8d1424', '#e8c66a'],
  'gilded-noir-deck': ['#0f0f14', '#e8c66a'],
};

function Shape({ slot, body, accent }: { slot: CosmeticSlot; body: string; accent: string }) {
  switch (slot) {
    case 'suit':
      return (
        <>
          <path d="M18 14l10-5 4 6 4-6 10 5 6 42H12z" fill={body} stroke={accent} strokeWidth="1.2" />
          <path d="M28 9l4 22 4-22" fill="#f4f0ea" />
          <path d="M28 9l-5 16 9 8 9-8-5-16-4 22z" fill={body} stroke={accent} strokeWidth="1" />
          <path d="M26 11l6 3 6-3v6l-6-3-6 3z" fill={accent} />
          <circle cx="32" cy="42" r="1.8" fill={accent} />
          <circle cx="32" cy="49" r="1.8" fill={accent} />
        </>
      );
    case 'cuffs':
      return (
        <>
          <circle cx="23" cy="37" r="12" fill={body} stroke={accent} strokeWidth="2" />
          <circle cx="43" cy="27" r="12" fill={body} stroke={accent} strokeWidth="2" />
          <path d="M23 31l5 6-5 6-5-6zM43 21l5 6-5 6-5-6z" fill={accent} />
          <path d="M30 33l6-3" stroke={accent} strokeWidth="2.5" />
        </>
      );
    case 'watch':
      return (
        <>
          <path d="M24 6h16l-2 14H26zM26 44h12l2 14H24z" fill={body} opacity="0.7" />
          <circle cx="32" cy="32" r="16" fill={body} stroke={accent} strokeWidth="2.5" />
          <circle cx="32" cy="32" r="11" fill="#0d0d13" />
          <path d="M32 24v8l6 4" stroke={accent} strokeWidth="2" fill="none" />
          <path d="M48 30h3v4h-3z" fill={accent} />
        </>
      );
    case 'ring':
      return (
        <>
          <circle cx="32" cy="40" r="15" fill="none" stroke={body} strokeWidth="6" />
          <path d="M22 22l5-9h10l5 9-10 9z" fill={accent} stroke="#f4f0ea" strokeWidth="1" />
          <path d="M22 22h20M27 13l5 18 5-18" stroke="#f4f0ea" strokeWidth="0.7" fill="none" />
        </>
      );
    case 'deck':
      return (
        <>
          <rect x="22" y="8" width="28" height="42" rx="4" fill={body} stroke={accent} transform="rotate(9 36 29)" />
          <rect x="15" y="13" width="28" height="42" rx="4" fill={body} stroke={accent} strokeWidth="1.5" />
          <rect x="19" y="17" width="20" height="34" rx="2" fill="none" stroke={accent} strokeWidth="0.8" />
          <path d="M29 25l7 9-7 9-7-9z" fill={accent} />
        </>
      );
    default:
      return (
        <>
          <path d="M14 44l34-22 4 6-34 22z" fill={body} />
          <path d="M40 27l4-3 4 6-4 3z" fill={accent} />
          <path d="M50 20c-4-4 4-6 0-11M55 24c-4-4 4-6 0-11" stroke="#cfcad8" strokeWidth="1.2" fill="none" />
        </>
      );
  }
}

export function CosmeticArt({ id, slot }: { id: string; slot: CosmeticSlot }) {
  const [body, accent] = TINT[id] ?? ['#3a3a46', '#d4af37'];
  return (
    <svg className="cosmeticart" viewBox="0 0 64 64" aria-hidden focusable="false">
      {id === 'champagne-flute' ? (
        <>
          <path d="M24 8h16c0 16-3 26-8 26s-8-10-8-26z" fill={body} opacity="0.85" stroke={accent} />
          <path d="M32 34v18M23 54h18" stroke={accent} strokeWidth="2" fill="none" />
          <circle cx="29" cy="20" r="1.4" fill="#fff" />
          <circle cx="34" cy="25" r="1" fill="#fff" />
        </>
      ) : (
        <Shape slot={slot} body={body} accent={accent} />
      )}
    </svg>
  );
}
