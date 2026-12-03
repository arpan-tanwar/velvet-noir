'use client';

import { useRef } from 'react';
import { useStore } from 'zustand';
import { useUiStore } from '../store/uiStore';
import { useCasinoStore } from '../store/useCasinoStore';
import { cancelLeave, confirmLeave, isMidHand, leaveStore } from './leave';
import { useFocusTrap } from './Modal';

export function LeaveConfirm() {
  const open = useUiStore((s) => s.confirmLeaveOpen);
  return open ? <LeaveDialog /> : null;
}

function LeaveDialog() {
  const card = useRef<HTMLElement>(null);
  useFocusTrap(card);
  const intent = useStore(leaveStore, (s) => s.intent);
  const midHand = useCasinoStore(isMidHand);
  const solo = useCasinoStore((s) => s.isSoloMode);
  const table = intent === 'table';

  return (
    <div className="modal modal--confirm" onClick={(e) => e.target === e.currentTarget && cancelLeave()}>
      <section
        ref={card}
        tabIndex={-1}
        className="modal__card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="leave-title"
      >
        <p className="eyebrow">{midHand ? 'A hand is in play' : 'Before you go'}</p>
        <h2 id="leave-title">{table ? 'Stand up now?' : 'Leave the casino?'}</h2>
        <p>
          {midHand
            ? solo
              ? 'Standing up calls off your Solo hand and returns unspent live bets to your wallet.'
              : 'Leaving mid-hand folds your cards. Chips already in the pot stay in play.'
            : solo
              ? 'Your Solo House ledger is saved in this browser.'
              : 'Your player card stays on this device for next time.'}
        </p>
        <div className="modal__actions">
          <button type="button" className="btn btn--primary" autoFocus onClick={cancelLeave}>
            Stay
          </button>
          <button type="button" className="btn btn--danger" onClick={confirmLeave}>
            {table ? 'Stand up' : 'Leave'}
          </button>
        </div>
      </section>
    </div>
  );
}
