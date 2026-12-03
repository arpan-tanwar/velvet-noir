'use client';

import type { CardView, SeatClientSeedView } from '@velvet-noir/shared-events';
import { FormEvent, useState } from 'react';
import { checkFairness, FairCheckResult } from '../lib/fairCheck';
import { activeSnapshot } from '../store/selectors';
import type { CasinoState, FairProof } from '../store/types';
import { casinoStore } from '../store/useCasinoStore';
import { HousePanel, Tabs } from './Modal';

export interface FairEvidence {
  /** Where the numbers came from, in words. */
  source: string;
  serverSeedHash: string;
  /** Empty until the house reveals it. */
  serverSeed: string;
  nonce: number;
  clientSeeds: string;
  structuredSeeds?: SeatClientSeedView[];
  deckOrder?: CardView[];
  gameKind?: 'baccarat' | 'dice' | 'wheel' | 'roulette' | 'slots' | 'hilo';
  expectedOutcome?: string;
  preCommitted?: boolean;
  /** A dealt card-table round (Hold'em, Teen Patti, Blackjack). */
  cardTable?: boolean;
}

type ProofSource = 'table' | 'baccarat' | 'dice' | 'wheel' | 'hilo';

function proofToEvidence(
  label: string,
  proof: FairProof | null,
  sealedHash?: string,
  gameKind?: 'baccarat' | 'dice' | 'wheel' | 'roulette' | 'slots',
  expectedOutcome?: string
): FairEvidence {
  if (!proof) {
    return {
      source: sealedHash ? `${label} · sealed until round ends` : `Play ${label} to verify a seed`,
      serverSeedHash: sealedHash ?? '',
      serverSeed: '',
      nonce: 0,
      clientSeeds: '',
      gameKind,
      preCommitted: Boolean(sealedHash),
    };
  }
  const hasCommit = Boolean(proof.committedHash);
  return {
    source: `${label} · Round ${proof.roundId}`,
    serverSeedHash: proof.committedHash ?? proof.serverSeedHash,
    serverSeed: proof.serverSeed,
    nonce: proof.nonce ?? 0,
    clientSeeds: proof.clientSeed,
    gameKind,
    expectedOutcome,
    preCommitted: hasCommit,
  };
}

/** The freshest checkable record for whatever I am playing. */
export function fairEvidence(state: CasinoState, kind: ProofSource = 'table'): FairEvidence {
  const roomPrefix = state.lobby?.roomCode ? `${state.lobby.roomCode}:` : '';
  const commitHash = (key: string) =>
    state.fairCommitments[key]?.serverSeedHash ??
    state.fairCommitments[`${roomPrefix}${key}`]?.serverSeedHash;
  const bacOut = state.baccarat.result
    ? `${state.baccarat.result.winner} (${state.baccarat.result.playerTotal}-${state.baccarat.result.bankerTotal})`
    : undefined;
  const diceOut = state.dice.result
    ? `${state.dice.result.dice[0]}+${state.dice.result.dice[1]}=${state.dice.result.sum}`
    : undefined;
  const wheelOut = state.dailyWheel.result?.segmentId;
  if (kind === 'baccarat') {
    return proofToEvidence('Baccarat', state.lastBaccaratProof, commitHash('baccarat-1'), 'baccarat', bacOut);
  }
  if (kind === 'dice') {
    return proofToEvidence('Noir Dice', state.lastDiceProof, commitHash('dice-1'), 'dice', diceOut);
  }
  if (kind === 'wheel') {
    return proofToEvidence('Daily Lucky Wheel', state.lastWheelProof, commitHash('wheel-1'), 'wheel', wheelOut);
  }
  if (kind === 'hilo') {
    const r = state.hilo.round;
    if (r && r.serverSeed) {
      const sym: Record<string, string> = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' };
      const face = (n: number) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[n] ?? String(n));
      return {
        source: `Hi-Lo Ladder · Nonce ${r.nonce}`,
        serverSeedHash: r.serverSeedHash,
        serverSeed: r.serverSeed,
        nonce: r.nonce,
        clientSeeds: r.clientSeed,
        deckOrder: r.cards.map((c) => ({ rank: c.rank as CardView['rank'], suit: c.suit, faceUp: true })),
        gameKind: 'hilo',
        expectedOutcome: r.cards.map((c) => `${face(c.rank)}${sym[c.suit] ?? ''}`).join(' → '),
        preCommitted: Boolean(commitHash('hilo-1') ?? r.serverSeedHash),
      };
    }
    return {
      source: 'Finish or cash out a Hi-Lo ladder round to verify its revealed seed',
      serverSeedHash: r?.serverSeedHash ?? commitHash('hilo-1') ?? '',
      serverSeed: '',
      nonce: r?.nonce ?? 0,
      clientSeeds: r?.clientSeed ?? '',
      gameKind: 'hilo',
      preCommitted: Boolean(r?.serverSeedHash ?? commitHash('hilo-1')),
    };
  }
  const mode = state.table?.mode;
  const empty: FairEvidence = { source: '', serverSeed: '', serverSeedHash: '', nonce: 0, clientSeeds: '' };
  if (mode === 'slot') {
    const result = state.slot.revealed ? state.slot.result : null;
    if (result && state.lastSlotProof?.roundId === result.spinId) {
      return proofToEvidence('Noir Slots', state.lastSlotProof, commitHash(result.machineId), 'slots', result.reels.join('|'));
    }
    return result
      ? {
          ...empty,
          source: `Slots · ${result.spinId}`,
          serverSeed: result.serverSeed,
          serverSeedHash: result.serverSeedHash,
          nonce: result.nonce ?? 0,
          clientSeeds: result.clientSeed ?? '',
          gameKind: 'slots',
          expectedOutcome: result.reels.join('|'),
          preCommitted: Boolean(commitHash(result.machineId)),
        }
      : {
          ...empty,
          source: 'Spin once to receive a revealed seed',
          serverSeedHash: state.table?.tableId ? (commitHash(state.table.tableId) ?? '') : '',
          preCommitted: true,
        };
  }
  if (mode === 'roulette') {
    const result = state.roulette.revealed ? state.roulette.result : null;
    if (result && state.lastRouletteProof?.roundId === result.roundId) {
      return proofToEvidence(
        'European Roulette',
        state.lastRouletteProof,
        activeSnapshot(state)?.serverSeedHash,
        'roulette',
        String(result.winningNumber)
      );
    }
    return result
      ? {
          ...empty,
          source: `Roulette · ${result.roundId}`,
          serverSeed: result.serverSeed,
          serverSeedHash: result.serverSeedHash,
          nonce: result.nonce ?? 0,
          clientSeeds:
            result.seatClientSeeds
              ?.map((c) => `${c.seatIndex}:${c.playerId}:${c.clientSeed}`)
              .join('\n') ?? '',
          gameKind: 'roulette',
          expectedOutcome: String(result.winningNumber),
          preCommitted: true,
        }
      : {
          ...empty,
          source: 'The wheel is sealed until it stops',
          serverSeedHash: activeSnapshot(state)?.serverSeedHash ?? '',
          preCommitted: true,
        };
  }
  const proven =
    state.provenHand && state.provenHand.tableId === state.table?.tableId ? state.provenHand : null;
  if (proven) {
    const mySeed = state.clientSeeds[proven.tableId];
    const seat = state.table?.seatIndex;
    const allSeeds =
      proven.seatClientSeeds && proven.seatClientSeeds.length > 0
        ? proven.seatClientSeeds.map((s) => `${s.seatIndex}:${s.playerId}:${s.clientSeed}`).join('\n')
        : mySeed && seat !== null && seat !== undefined
          ? `${seat}:${state.lobby?.yourPlayerId ?? ''}:${mySeed}`
          : '';
    return {
      source: `Hand ${proven.handId}`,
      serverSeed: proven.serverSeed,
      serverSeedHash: proven.serverSeedHash,
      nonce: proven.nonce,
      deckOrder: proven.deckOrder,
      clientSeeds: allSeeds,
      ...(proven.seatClientSeeds?.length ? { structuredSeeds: proven.seatClientSeeds } : {}),
      cardTable: true,
      preCommitted: proven.sealedBeforeSeeds,
    };
  }
  if (state.lastBaccaratProof) return proofToEvidence('Baccarat', state.lastBaccaratProof, commitHash('baccarat-1'), 'baccarat', bacOut);
  if (state.lastDiceProof) return proofToEvidence('Noir Dice', state.lastDiceProof, commitHash('dice-1'), 'dice', diceOut);
  if (state.lastWheelProof) return proofToEvidence('Daily Lucky Wheel', state.lastWheelProof, commitHash('wheel-1'), 'wheel', wheelOut);
  return {
    ...empty,
    source: 'The current deck is sealed until the hand ends',
    serverSeedHash:
      state.seedCommitment?.serverSeedHash ?? activeSnapshot(state)?.serverSeedHash ?? '',
    preCommitted: true,
  };
}

/** What a matching hash proves, worded for where the hash came from. */
export function commitmentVerdict(result: FairCheckResult, cardTable: boolean): string {
  if (!result.commitment) return 'Commitment mismatch: this seed does not produce the sealed hash.';
  if (cardTable) {
    return result.preCommitted === false
      ? 'Hash matches the commitment sent when the cards were dealt. You joined after this round was sealed, so this browser cannot show the hash was published before the client seeds.'
      : "Hash matches the commitment this browser received before the round, before any of its client seeds were accepted.";
  }
  return result.preCommitted === false
    ? 'Seed hash matches the revealed round packet (no earlier commitment was received for this round).'
    : 'Commitment matches: the server seed was sealed before the round.';
}

function Verdict({ result, cardTable }: { result: FairCheckResult; cardTable: boolean }) {
  return (
    <div className="fairresult" role="status">
      <p className={result.commitment ? 'fairresult--pass' : 'fairresult--fail'}>
        {commitmentVerdict(result, cardTable)}
      </p>
      <p>
        Recomputed <code>{result.recomputedHash}</code>
      </p>
      {result.outcome !== undefined && result.outcome !== null ? (
        <p className={result.outcome ? 'fairresult--pass' : 'fairresult--fail'}>
          {result.outcome
            ? `Outcome replay matches (${result.outcomeSummary}).`
            : `Outcome replay differed (${result.outcomeSummary}).`}
        </p>
      ) : result.deck === null ? (
        <p>
          {result.outcomeSummary
            ? `Replayed outcome: ${result.outcomeSummary} (no expected outcome supplied to compare).`
            : 'Commitment verified. Full deck replay requires every seated client seed and revealed 52-card or 312-card shoe.'}
        </p>
      ) : (
        <p className={result.deck ? 'fairresult--pass' : 'fairresult--fail'}>
          {result.deck
            ? 'Deck replay matches card for card: the deck is exactly the shuffle of this server seed with every listed client seed and nonce.'
            : 'Deck replay differs. Check that every seated client seed is listed.'}
        </p>
      )}
    </div>
  );
}

const PROOF_TABS: ReadonlyArray<readonly [ProofSource, string]> = [
  ['table', 'Table / Slots'],
  ['baccarat', 'Baccarat'],
  ['dice', 'Noir Dice'],
  ['hilo', 'Hi-Lo'],
  ['wheel', 'Lucky Wheel'],
];

export function FairVerifierModal() {
  const initialKind: ProofSource = (() => {
    const s = casinoStore.getState();
    if (s.table) return 'table';
    if (s.hilo.round?.serverSeed) return 'hilo';
    if (s.lastBaccaratProof && (!s.lastDiceProof || (s.lastBaccaratProof.nonce ?? 0) >= (s.lastDiceProof.nonce ?? 0))) return 'baccarat';
    if (s.lastDiceProof) return 'dice';
    if (s.lastWheelProof) return 'wheel';
    return 'table';
  })();
  const [sourceKind, setSourceKind] = useState<ProofSource>(initialKind);
  const [evidence, setEvidence] = useState(() => fairEvidence(casinoStore.getState(), initialKind));
  const [serverSeed, setServerSeed] = useState(evidence.serverSeed);
  const [serverSeedHash, setHash] = useState(evidence.serverSeedHash);
  const [nonce, setNonce] = useState(String(evidence.nonce));
  const [clientSeeds, setClientSeeds] = useState(evidence.clientSeeds);
  const [result, setResult] = useState<FairCheckResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const switchSource = (next: ProofSource) => {
    setSourceKind(next);
    const ev = fairEvidence(casinoStore.getState(), next);
    setEvidence(ev);
    setServerSeed(ev.serverSeed);
    setHash(ev.serverSeedHash);
    setNonce(String(ev.nonce));
    setClientSeeds(ev.clientSeeds);
    setResult(null);
    setError('');
  };

  const verify = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);
    const parsedNonce = nonce.trim() === '' ? evidence.nonce : Number(nonce);
    try {
      setResult(
        await checkFairness({
          serverSeed,
          serverSeedHash,
          nonce: Number.isFinite(parsedNonce) ? parsedNonce : evidence.nonce,
          clientSeeds,
          ...(evidence.structuredSeeds && clientSeeds === evidence.clientSeeds
            ? { structuredSeeds: evidence.structuredSeeds }
            : {}),
          deckOrder: evidence.deckOrder,
          gameKind: evidence.gameKind,
          clientSeed: clientSeeds,
          expectedOutcome: evidence.expectedOutcome,
          ...(evidence.preCommitted !== undefined ? { preCommitted: evidence.preCommitted } : {}),
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    }
    setBusy(false);
  };

  return (
    <HousePanel title="Fair Verifier" eyebrow="Provably fair · checked in your browser">
      <Tabs tabs={PROOF_TABS} value={sourceKind} onChange={switchSource} label="Game proof source" />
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
        {(evidence.deckOrder || evidence.gameKind) && (
          <>
            <label className="field">
              <span>Nonce</span>
              <input
                type="number"
                min={0}
                value={nonce}
                onChange={(e) => setNonce(e.target.value)}
              />
            </label>
            <label className="field">
              <span>
                {evidence.deckOrder || evidence.gameKind === 'roulette'
                  ? 'Client seeds, one seat:player:seed per line'
                  : 'Client seed (for round replay)'}
              </span>
              <textarea
                rows={evidence.deckOrder || evidence.gameKind === 'roulette' ? 3 : 1}
                value={clientSeeds}
                onChange={(e) => setClientSeeds(e.target.value)}
                spellCheck={false}
              />
            </label>
          </>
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
        {result && <Verdict result={result} cardTable={Boolean(evidence.cardTable)} />}
      </form>
    </HousePanel>
  );
}
