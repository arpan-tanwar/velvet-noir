/** Thin-line icons drawn to match the gold hairlines of the HUD. */
import { ReactNode } from 'react';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const LiftIcon = () => (
  <Icon>
    <path d="M8 10l4-5 4 5M8 14l4 5 4-5" />
  </Icon>
);

export const MissionIcon = () => (
  <Icon>
    <path d="M12 3l2.3 5 5.4.6-4 3.7 1.1 5.4L12 15l-4.8 2.7 1.1-5.4-4-3.7 5.4-.6z" />
    <path d="M8 21h8" />
  </Icon>
);

export const GlassIcon = () => (
  <Icon>
    <path d="M4 5h16l-8 9zM12 14v6M8 20h8" />
  </Icon>
);

export const SoundIcon = ({ muted }: { muted: boolean }) => (
  <Icon>
    <path d="M4 10v4h3.5l4.5 4V6L7.5 10z" />
    {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11" />}
  </Icon>
);

export const ExitIcon = () => (
  <Icon>
    <path d="M14 4H6v16h8M11 12h10M18 9l3 3-3 3" />
  </Icon>
);

export const ListIcon = () => (
  <Icon>
    <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
  </Icon>
);

export const EmoteIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M8.5 14.5a4.5 4.5 0 007 0M9 9.5h.01M15 9.5h.01" />
  </Icon>
);

export const ShieldIcon = () => (
  <Icon>
    <path d="M12 3l8 3v5c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10V6z" />
  </Icon>
);

export const CloseIcon = () => (
  <Icon>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);

export const CrownIcon = () => (
  <Icon>
    <path d="M4 18l-1-11 5 4 4-6 4 6 5-4-1 11zM5 21h14" />
  </Icon>
);

export const HangerIcon = () => (
  <Icon>
    <path d="M12 9V7.5a2 2 0 10-2-2M12 9l9 7v2H3v-2z" />
  </Icon>
);

export const CashierIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v5M12 16v5M3 12h5M16 12h5" />
  </Icon>
);

export const WheelIcon = () => (
  <Icon>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 5v16M4 13h16M6.3 7.3l11.4 11.4M17.7 7.3L6.3 18.7M10 2h4l-2 3z" />
  </Icon>
);

export const MusicIcon = () => (
  <Icon>
    <path d="M9 18V5l11-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="17" cy="16" r="3" />
  </Icon>
);

export const BookIcon = () => (
  <Icon>
    <path d="M12 6c-2-1.5-5-2-8-1.5V19c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5C17 4 14 4.5 12 6zM12 6v14" />
  </Icon>
);

export const DiceIcon = () => (
  <Icon>
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M8.5 8.5h.01M15.5 15.5h.01M12 12h.01M15.5 8.5h.01M8.5 15.5h.01" />
  </Icon>
);
