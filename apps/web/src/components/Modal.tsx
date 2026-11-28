'use client';

import { ReactNode, useEffect, useRef } from 'react';
import { uiStore } from '../store/uiStore';
import { CloseIcon } from './icons';

/** Shared shell for the house panels: focus moves in, Escape or the backdrop closes. */
export function HousePanel({
  title,
  eyebrow,
  side = false,
  children,
}: {
  title: string;
  eyebrow: string;
  side?: boolean;
  children: ReactNode;
}) {
  const card = useRef<HTMLElement>(null);
  useEffect(() => card.current?.focus(), []);
  const close = () => uiStore.getState().closePanel();
  return (
    <div
      className={side ? 'drawer' : 'modal'}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <section
        ref={card}
        tabIndex={-1}
        className={side ? 'drawer__card' : 'modal__card modal__card--wide'}
        role="dialog"
        aria-modal={!side}
        aria-label={title}
      >
        <header className="panelhead">
          <div>
            <p className="eyebrow">{eyebrow}</p>
            <h2>{title}</h2>
          </div>
          <button type="button" className="iconbtn" aria-label="Close" onClick={close}>
            <CloseIcon />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
