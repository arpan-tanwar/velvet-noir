'use client';

import type { CardView } from '@velvet-noir/shared-events';
import { FormEvent, useState } from 'react';
import { checkFairness, FairCheckResult } from '../lib/fairCheck';
import { activeSnapshot } from '../store/selectors';
import type { CasinoState } from '../store/types';
import { casinoStore } from '../store/useCasinoStore';
import { HousePanel } from './Modal';

export interface FairEvidence {
  /** Where the numbers came from, in words. */
  source: string;
  serverSeedHash: string;
  /** Empty until the house reveals it. */
  serverSeed: string;
  nonce: number;
  clientSeeds: string;
  deckOrder?: CardView[];
}

/** The freshest checkable record for whatever I am playing. */
export function fairEvidence(state: CasinoState): FairEvidence {
  const mode = state.table?.mode;
  const empty = { serverSeed: '', serverSeedHash: '', nonce: 0, clientSeeds: '' };
  if (mode === 'slot') {
    const result = state.slot.revealed ? state.slot.result : null;
    return result
      ? { ...empty, source: 'Your last spin', serverSeed: result.serverSeed, serverSeedHash: result.serverSeedHash }
      : { ...empty, source: 'Spin once to receive a seed' };
  }
  if (mode === 'roulette') {
    const result = state.roulette.revealed ? state.roulette.result : null;
    return result
      ? { ...empty, source: 'The last wheel spin', serverSeed: result.serverSeed, serverSeedHash: result.serverSeedHash }
      : {
          ...empty,
          source: 'The wheel is sealed until it stops',
          serverSeedHash: activeSnapshot(state)?.serverSeedHash ?? '',
        };
  }
  const proven =
    state.provenHand && state.provenHand.tableId === state.table?.tableId ? state.provenHand : null;
  if (proven) {
    const mySeed = state.clientSeeds[proven.tableId];
    const seat = state.table?.seatIndex;
    return {
      source: `Hand ${proven.handId}`,
      serverSeed: proven.serverSeed,
      serverSeedHash: proven.serverSeedHash,
      nonce: proven.nonce,
      deckOrder: proven.deckOrder,
      // Only my own seed is known here; the others must be pasted in.
      clientSeeds:
        mySeed && seat !== null && seat !== undefined
          ? `${seat}:${state.lobby?.yourPlayerId ?? ''}:${mySeed}`
          : '',
    };
  }
  return {
    ...empty,
    source: 'The current deck is sealed until the hand ends',
    serverSeedHash:
      state.seedCommitment?.serverSeedHash ?? activeSnapshot(state)?.serverSeedHash ?? '',
  };
}

function Verdict({ result }: { result: FairCheckResult }) {
  return (
    <div className="fairresult" role="status">
      <p className={result.commitment ? 'fairresult--pass' : 'fairresult--fail'}>
        {result.commitment
          ? 'Commitment matches: the seed is the one sealed beforehand.'
          : 'Commitment mismatch: this seed does not produce the sealed hash.'}
      </p>
      <p>
        Recomputed <code>{result.recomputedHash}</code>
      </p>
      {result.deck === null ? (
        <p>Deck order not replayed: that needs every seated client seed and the revealed deck.</p>
      ) : (
        <p className={result.deck ? 'fairresult--pass' : 'fairresult--fail'}>
          {result.deck
            ? 'Deck replay matches card for card.'
            : 'Deck replay differs. Check that every seated client seed is listed.'}
        </p>
      )}
    </div>
  );
}

export function FairVerifierModal() {
  // A snapshot taken on opening, so a new hand cannot rewrite the form mid-check.
  const [evidence] = useState(() => fairEvidence(casinoStore.getState()));
  const [serverSeed, setServerSeed] = useState(evidence.serverSeed);
  const [serverSeedHash, setHash] = useState(evidence.serverSeedHash);
  const [clientSeeds, setClientSeeds] = useState(evidence.clientSeeds);
  const [result, setResult] = useState<FairCheckResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const verify = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult(
        await checkFairness({
          serverSeed,
          serverSeedHash,
          nonce: evidence.nonce,
          clientSeeds,
          deckOrder: evidence.deckOrder,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    }
    setBusy(false);
  };

  return (
    <HousePanel title="Fair Verifier" eyebrow="Provably fair · checked in your browser">
      <form className="fairform" onSubmit={verify}>
        <p className="tablehud__proof">{evidence.source}</p>
        <label className="field">
          <span>Sealed hash (SHA-256)</span>
          <input value={serverSeedHash} onChange={(e) => setHash(e.target.value)} spellCheck={false} />
        </label>
        <label className="field">
          <span>Revealed server seed</span>
          <input value={serverSeed} onChange={(e) => setServerSeed(e.target.value)} spellCheck={false} />
        </label>
        {evidence.deckOrder && (
          <label className="field">
            <span>Client seeds, one seat:player:seed per line</span>
            <textarea
              rows={3}
              value={clientSeeds}
              onChange={(e) => setClientSeeds(e.target.value)}
              spellCheck={false}
            />
          </label>
        )}
        <div className="modal__actions">
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || !serverSeed.trim() || !serverSeedHash.trim()}
          >
            {busy ? 'Checking…' : 'Verify'}
          </button>
        </div>
        {error && (
          <p className="gate__error" role="alert">
            {error}
          </p>
        )}
        {result && <Verdict result={result} />}
      </form>
    </HousePanel>
  );
}
