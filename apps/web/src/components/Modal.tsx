'use client';

import { KeyboardEvent, ReactNode, RefObject, useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { uiStore } from '../store/uiStore';
import { CloseIcon } from './icons';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open traps, oldest first: only the one on top answers Tab. */
const trapStack: symbol[] = [];

/**
 * Keeps Tab cycling inside `ref` while `active`, moves focus in if nothing inside has it,
 * and hands focus back to whatever opened the surface when it goes. The surface needs a
 * `tabIndex` of -1 so it can hold focus itself.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active = true): void {
  // Read during render: by the time effects run, an `autoFocus` child has already taken over.
  const opener = useRef<HTMLElement | null>(null);
  const wasActive = useRef(false);
  if (active !== wasActive.current) {
    wasActive.current = active;
    if (active && typeof document !== 'undefined') {
      opener.current = document.activeElement as HTMLElement | null;
    }
  }

  useEffect(() => {
    if (!active) return;
    const token = Symbol('focus-trap');
    trapStack.push(token);
    const previous = opener.current;
    if (ref.current && !ref.current.contains(document.activeElement)) ref.current.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const node = ref.current;
      if (event.key !== 'Tab' || !node || trapStack[trapStack.length - 1] !== token) return;
      const focusables = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => (el.offsetParent !== null && el.tabIndex >= 0) || el === document.activeElement
      );
      if (focusables.length === 0) {
        event.preventDefault();
        node.focus();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const current = document.activeElement;
      // A true modal also reclaims focus that has strayed behind it.
      const strayed = node.getAttribute('aria-modal') === 'true' && !node.contains(current);
      if (event.shiftKey && (strayed || current === first || current === node)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (strayed || current === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      trapStack.splice(trapStack.indexOf(token), 1);
      if (previous && document.contains(previous) && typeof previous.focus === 'function') {
        previous.focus();
      }
    };
  }, [active, ref]);
}

/** Live `matchMedia`; false on the server and wherever it is missing. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (changed: () => void) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener?.('change', changed);
      return () => list?.removeEventListener?.('change', changed);
    },
    [query]
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(query).matches ?? false,
    () => false
  );
}

/** Shared shell for the house panels: focus moves in, Escape or the backdrop closes. */
export function HousePanel({
  title,
  eyebrow,
  side = false,
  dock = false,
  stage = false,
  size = 'wide',
  children,
}: {
  title: string;
  eyebrow: string;
  side?: boolean;
  /** Bottom-docked unblurred tray leaving the 3D scene clear above. */
  dock?: boolean;
  /** A docked tray that stands aside so the camera can frame the table beside it. */
  stage?: boolean;
  size?: 'wide' | 'xl';
  children: ReactNode;
}) {
  const card = useRef<HTMLElement>(null);
  useFocusTrap(card);
  useEffect(() => {
    const node = card.current;
    if (!stage || !node || typeof ResizeObserver === 'undefined') return;
    const report = () => {
      const box = node.getBoundingClientRect();
      // A narrow column on the right, or otherwise a sheet along the bottom.
      const aside = box.width < window.innerWidth * 0.55;
      uiStore.setState({
        trayInset: aside
          ? { right: window.innerWidth - box.left, bottom: 0 }
          : { right: 0, bottom: window.innerHeight - box.top },
      });
    };
    const observer = new ResizeObserver(report);
    observer.observe(node);
    window.addEventListener('resize', report);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', report);
      uiStore.setState({ trayInset: null });
    };
  }, [stage]);
  const close = () => uiStore.getState().closePanel();
  const wrapper = dock ? `dockpanel${stage ? ' dockpanel--stage' : ''}` : side ? 'drawer' : 'modal';
  const surface = dock
    ? 'dockpanel__card'
    : side
      ? 'drawer__card'
      : `modal__card modal__card--${size}`;
  return (
    <div
      className={wrapper}
      onClick={(e) => !dock && e.target === e.currentTarget && close()}
    >
      <section
        ref={card}
        tabIndex={-1}
        className={surface}
        role="dialog"
        aria-modal={!side && !dock}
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

/** A row of tabs with arrow-key movement. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: ReadonlyArray<readonly [T, string]>;
  value: T;
  onChange: (next: T) => void;
  label: string;
}) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = tabs.findIndex(([key]) => key === value);
    const next = (index + step + tabs.length) % tabs.length;
    onChange(tabs[next]![0]);
    (event.currentTarget.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="tabs tabs--scroll" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map(([key, text]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={value === key}
          tabIndex={value === key ? 0 : -1}
          onClick={() => onChange(key)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
