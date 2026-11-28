'use client';

import { useCallback, useRef, useState } from 'react';

/** Callback ref that tracks an element's rendered height, including wraps on resize. */
export function useElementHeight(fallback: number): [number, (node: HTMLElement | null) => void] {
  const [height, setHeight] = useState(fallback);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!node) return;
    observer.current = new ResizeObserver(() => setHeight(node.offsetHeight));
    observer.current.observe(node);
  }, []);
  return [height, ref];
}
