'use client';

import dynamic from 'next/dynamic';
import { Component, ReactNode } from 'react';
import { WalkHud } from './WalkHud';

// WebGL and window only exist in the browser.
const CasinoScene3D = dynamic(() => import('../three/CasinoScene3D'), {
  ssr: false,
  loading: () => <p className="stage__status">Raising the lights…</p>,
});

/** A lost or missing WebGL context must not take the HUD down with it. */
class StageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p className="stage__status" role="alert">
        The 3D floor could not start (WebGL unavailable). Use the table directory and the buttons
        below to play.
      </p>
    ) : (
      this.props.children
    );
  }
}

export function CasinoStage({ insetBottom, insetTop }: { insetBottom: number; insetTop: number }) {
  return (
    <div className="stage">
      <StageBoundary>
        <CasinoScene3D insetBottom={insetBottom} insetTop={insetTop} />
      </StageBoundary>
      <WalkHud />
    </div>
  );
}
