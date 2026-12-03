'use client';

/** Slides physical chips from a seat to the pot (and back to winners) on the felt. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { noirAudio } from '../audio/noirAudio';
import type { CasinoState } from '../store/types';
import { casinoStore } from '../store/useCasinoStore';
import {
  ChipFlight,
  flightPosition,
  latestSeq,
  newEvents,
  planChipFlights,
} from './chipAnimation';
import { chipGeometry, chipMaterial } from './primitives';
import { TablePlacement } from './world/layout';

export const POOL_SIZE = 64;
/** Chips rest briefly where they land before the static stacks take over. */
const LINGER_MS = 260;

export function createChipDirector(
  tables: () => readonly TablePlacement[],
  initial: CasinoState,
  /** `seatIndex` is the seat that bet, or the seat being paid. */
  onFlights: (tableId: string, kind: 'bet' | 'award', seatIndex: number) => void = () => undefined
) {
  let lastSeq = latestSeq(initial.recentChipEvents);
  let lastSettlement = initial.settlement;
  let flights: ChipFlight[] = [];

  return {
    consume(state: CasinoState, nowMs: number) {
      for (const event of newEvents(state.recentChipEvents, lastSeq)) {
        lastSeq = event.seq;
        const table = tables().find((t) => t.tableId === event.tableId);
        const seat = table?.seats[event.seatIndex];
        if (!table || !seat || event.amount <= 0) continue;
        flights.push(
          ...planChipFlights(`e${event.seq}`, seat.stack, table.pot, event.amount, nowMs)
        );
        onFlights(table.tableId, 'bet', event.seatIndex);
      }
      const settlement = state.settlement;
      if (settlement && settlement !== lastSettlement) {
        const table = tables().find((t) => t.tableId === settlement.tableId);
        for (const award of table ? settlement.awards : []) {
          for (const index of award.winnerSeats) {
            const seat = table!.seats[index];
            if (!seat) continue;
            flights.push(
              ...planChipFlights(
                `s${settlement.handId}:${award.potIndex}:${index}`,
                table!.pot,
                seat.stack,
                award.amount / award.winnerSeats.length,
                nowMs + 300,
                'award'
              )
            );
            onFlights(table!.tableId, 'award', index);
          }
        }
      }
      lastSettlement = settlement;
    },
    /** Flights still in the air; finished ones are dropped. */
    active(nowMs: number): ChipFlight[] {
      // Only build a new list when something has actually landed.
      if (flights.some((f) => nowMs >= f.startMs + f.durationMs + LINGER_MS)) {
        flights = flights.filter((f) => nowMs < f.startMs + f.durationMs + LINGER_MS);
      }
      return flights;
    },
  };
}

/** True when `seatIndex` at `tableId` is the local player's own chair. */
export function isMySeat(state: CasinoState, tableId: string, seatIndex: number): boolean {
  const me = state.lobby?.yourPlayerId;
  if (state.table?.tableId === tableId && state.table.mode === 'seated' && state.table.seatIndex === seatIndex) {
    return true;
  }
  const seat = state.snapshots[tableId]?.seats?.find((s) => s.seatIndex === seatIndex);
  return Boolean(me && seat?.playerId === me);
}

export function ChipAnimator3D({ tables }: { tables: readonly TablePlacement[] }) {
  const group = useRef<THREE.Group>(null);
  const tablesRef = useRef(tables);
  tablesRef.current = tables;
  const director = useRef<ReturnType<typeof createChipDirector> | null>(null);

  useEffect(() => {
    const created = createChipDirector(
      () => tablesRef.current,
      casinoStore.getState(),
      (tableId, kind, seatIndex) => {
        const state = casinoStore.getState();
        if (state.table?.tableId !== tableId) return;
        if (kind === 'bet') {
          noirAudio.play('chip');
          return;
        }
        // The win jingle is mine alone: never for chips sliding to an opponent.
        if (isMySeat(state, tableId, seatIndex)) noirAudio.play('win');
        else noirAudio.play('chip');
      }
    );
    director.current = created;
    return casinoStore.subscribe((state) => created.consume(state, performance.now()));
  }, []);

  useFrame(() => {
    const meshes = group.current?.children as THREE.Mesh[] | undefined;
    if (!meshes || !director.current) return;
    const now = performance.now();
    const flights = director.current.active(now);
    let used = 0;
    for (let i = 0; i < flights.length && used < meshes.length; i++) {
      const flight = flights[i];
      if (now < flight.startMs) continue;
      const mesh = meshes[used++];
      const p = flightPosition(flight, now);
      mesh.visible = true;
      mesh.material = chipMaterial(flight.value);
      mesh.position.set(p.x, p.y, p.z);
      // A little tumble in the air, flat on landing.
      mesh.rotation.set(Math.sin(Math.PI * p.progress) * 0.5, p.progress * 5, 0);
    }
    for (let i = used; i < meshes.length; i++) meshes[i].visible = false;
  });

  return (
    <group ref={group}>
      {Array.from({ length: POOL_SIZE }, (_, i) => (
        <mesh key={i} geometry={chipGeometry} material={chipMaterial(100)} visible={false} castShadow />
      ))}
    </group>
  );
}
