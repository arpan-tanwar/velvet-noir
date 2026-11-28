'use client';

/** One card table: model, lamp, felt, dealer, seated players, cards and chips. */
import type { CardView, SeatState, TableSummary } from '@velvet-noir/shared-events';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';
import { noirAudio } from '../audio/noirAudio';
import { GAME_LABEL } from '../canvas/floorLayout';
import { formatChips } from '../components/format';
import { heldDrink } from '../lib/cosmetics';
import { canPeek, myHoleCards, mySeat, padSeats } from '../store/selectors';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { useCasinoModel } from './assetLoader';
import type { CasinoAssetId } from './assetManifest';
import { chipBreakdown } from './chipAnimation';
import { gold as goldMaterial, MAT } from './materials';
import {
  CARD_W,
  Card3D,
  CRIMSON,
  GOLD,
  NoirFigure,
  PeekCard,
  Plate,
  SpeechBubble,
  Spot,
} from './primitives';
import { RoomMood } from './roomMood';
import { BankerLamp, ChipPile, DealerKit, FeltMarkings, LAMP_Y, SeatDrinks, TableChips } from './TableProps';
import { CardBackSkin, cardBackSkin, LabelLine } from './textures';
import { CardGame, SeatSpot, TABLE_SHAPES, TablePlacement } from './world/layout';

const MODEL: Record<CardGame, CasinoAssetId> = {
  'teen-patti': 'teen-patti-table',
  poker: 'poker-table',
  blackjack: 'blackjack-table',
};

function TableModel({ game, mood }: { game: CardGame; mood: RoomMood }) {
  const model = useCasinoModel(MODEL[game]);
  const felt = useMemo(
    () => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.02 }),
    []
  );
  const trim = goldMaterial(mood.accent);
  felt.color.set(game === 'blackjack' ? '#0b4d3a' : mood.felt);
  useEffect(() => {
    model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if (/Felt/.test(node.name)) node.material = felt;
      else if (/Gold|ChipRack/.test(node.name)) node.material = trim;
    });
    return () => felt.dispose();
  }, [model, felt, trim]);
  return <primitive object={model} />;
}

function occupantLines(seat: SeatState): LabelLine[] {
  const lines: LabelLine[] = [{ text: seat.displayName || 'Guest', size: 34, serif: true }];
  if (seat.isBot) {
    lines.push({ text: '[HOUSE REGULAR]', color: GOLD, size: 24 });
    if (seat.botProfile) lines.push({ text: seat.botProfile, color: '#ff6a5e', size: 24 });
  }
  const state =
    seat.status === 'FOLDED'
      ? 'PACKED'
      : seat.status === 'DISCONNECTED'
        ? 'LINE LOST'
        : (seat.lastAction?.replace(/_/g, ' ') ?? '');
  const chips = seat.chips > 0 ? formatChips(seat.chips) : '';
  const detail = [chips, state].filter(Boolean).join(' · ');
  if (detail) lines.push({ text: detail, color: '#b9b4ab', size: 22 });
  return lines;
}

/** Rotates the whole row of a seat's cards so their top points at the table centre. */
function SeatCards({
  spot,
  cards,
  own,
  skin,
  onPeek,
}: {
  spot: SeatSpot;
  cards: readonly CardView[];
  own: boolean;
  skin: CardBackSkin;
  onPeek?: () => void;
}) {
  const scale = own ? 1.3 : 0.9;
  const gap = CARD_W * scale * (own ? 1.08 : 0.7);
  return (
    <group position={[spot.cards.x, spot.cards.y + 0.004, spot.cards.z]} rotation={[0, spot.angle, 0]}>
      {cards.map((card, i) => {
        const position: [number, number, number] = [
          (i - (cards.length - 1) / 2) * gap,
          i * 0.002 + (own ? 0.07 : 0),
          0,
        ];
        return own ? (
          <PeekCard
            key={i}
            card={card}
            position={position}
            tilt={0.5}
            scale={scale}
            skin={skin}
            onPeek={card.faceUp ? undefined : onPeek}
          />
        ) : (
          <Card3D key={i} card={card} position={position} scale={scale} skin={skin} />
        );
      })}
    </group>
  );
}

const DEALER_BUTTON = new THREE.CylinderGeometry(0.06, 0.06, 0.02, 24);
const TURN_RING = new THREE.RingGeometry(0.14, 0.17, 32);
const TURN_MATERIAL = new THREE.MeshBasicMaterial({ color: GOLD, toneMapped: false });

/** Gold ring that pulses beneath whoever is to act. */
function TurnRing({ position }: { position: [number, number, number] }) {
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    mesh.current?.scale.setScalar(1 + Math.sin(clock.elapsedTime * 5) * 0.08);
  });
  return (
    <mesh
      ref={mesh}
      geometry={TURN_RING}
      material={TURN_MATERIAL}
      position={position}
      rotation={[-Math.PI / 2, 0, 0]}
    />
  );
}

export function TableZone({
  placement,
  summary,
  mood,
}: {
  placement: TablePlacement;
  summary: TableSummary;
  mood: RoomMood;
}) {
  const { tableId, feltY, x, z } = placement;
  // Roulette has its own zone; only card tables are routed here.
  const game = placement.gameType as CardGame;
  const snapshot = useCasinoStore((s) => s.snapshots[tableId]);
  const players = useCasinoStore((s) => s.lobby?.players);
  const disconnected = useCasinoStore((s) => s.disconnected);
  const mode = useCasinoStore((s) => (s.table?.tableId === tableId ? s.table.mode : null));
  const mySeatIndex = useCasinoStore((s) =>
    s.table?.tableId === tableId ? s.table.seatIndex : null
  );
  const myId = useCasinoStore((s) => s.lobby?.yourPlayerId);
  const myCards = useCasinoStore(
    useShallow((s) => (s.table?.tableId === tableId ? myHoleCards(s) : []))
  );

  const myCosmetics = useCasinoStore((s) => s.equippedCosmetics);
  const bubbles = useCasinoStore((s) => s.bubbles);
  const peekable = useCasinoStore((s) => s.table?.tableId === tableId && canPeek(s));
  const holdingDrink = useCasinoStore(
    (s) =>
      s.table?.tableId === tableId &&
      heldDrink(mySeat(s)?.activeDrink ?? s.myDrink, s.equippedCosmetics) !== null
  );
  const mySkin = cardBackSkin(myCosmetics.deck);
  const dealerBubble = bubbles[`dealer:${tableId}`];

  const active = mode !== null;
  // Off-screen tables are not streamed, so lobby occupancy is the truth for them.
  const seats = padSeats(
    active ? (snapshot ?? null) : null,
    placement.seats.length,
    players ?? [],
    tableId,
    disconnected
  );
  const live = active ? snapshot : undefined;
  const community = live?.communityCards ?? [];
  const dealerCards = live?.dealerCards ?? [];
  const pot = live?.pot ?? summary.pot;
  const potChips = chipBreakdown(pot, 18);

  const cardCount =
    community.length +
    dealerCards.length +
    seats.reduce(
      (n, s) => n + (s.blackjackHands?.reduce((m, h) => m + h.cards.length, 0) ?? s.cards.length),
      0
    );
  const previousCards = useRef(cardCount);
  useEffect(() => {
    if (active && cardCount > previousCards.current) noirAudio.play('card');
    previousCards.current = cardCount;
  }, [active, cardCount]);

  // Extra tables of the same game skip shadows to keep the light budget fixed.
  const primary = z === TABLE_SHAPES[placement.gameType].anchor.z;
  const occupiedSeats = placement.seats
    // My own glass, when I hold one, is drawn with my hands.
    .filter((spot) => !(holdingDrink && mode === 'seated' && spot.seatIndex === mySeatIndex))
    .filter((spot) => seats[spot.seatIndex].playerId !== null)
    .map((spot) => spot.seatIndex);

  const piles: ChipPile[] = [];
  if (active) {
    for (const spot of placement.seats) {
      const seat = seats[spot.seatIndex];
      if (seat.playerId === null || seat.chips <= 0) continue;
      const { x: sx, z: sz } = spot.stack;
      const dx = Math.cos(spot.angle) * 0.115;
      const dz = -Math.sin(spot.angle) * 0.115;
      piles.push(
        { x: sx, y: feltY, z: sz, chips: [10, 25, 100, 500, 1000] },
        { x: sx + dx, y: feltY, z: sz + dz, chips: chipBreakdown(seat.chips, 6) }
      );
    }
  }
  for (const column of [0, 1, 2]) {
    const chips = potChips.filter((_, i) => i % 3 === column);
    if (chips.length) {
      piles.push({ x: placement.pot.x + (column - 1) * 0.115, y: feltY, z: placement.pot.z + 0.1, chips });
    }
  }

  return (
    <group>
      <group position={[x, 0, z]}>
        <TableModel game={game} mood={mood} />
      </group>
      <FeltMarkings table={placement} />
      <DealerKit table={placement} accent={mood.accent} />
      <SeatDrinks table={placement} seats={occupiedSeats} />
      <TableChips piles={piles} />
      <BankerLamp x={x} z={z} length={placement.rx * 0.9} accent={mood.accent} />
      <Spot
        position={[x, 4.9, z + 0.2]}
        target={[x, feltY, z]}
        coneFrom={[x, LAMP_Y, z]}
        color={mood.spot}
        intensity={active ? 38 : 55}
        angle={0.62}
        radius={placement.rx * 1.15}
        shadows={primary}
        coneOpacity={active ? 0.03 : 0.085}
      />

      {!active && (
        <Plate
          lines={[
            { text: placement.label, color: GOLD, size: 36, serif: true },
            {
              text: `${GAME_LABEL[placement.gameType]} · ${summary.occupiedSeats}/${summary.maxSeats} seated`,
              color: '#b9b4ab',
              size: 22,
            },
          ]}
          position={[x, 2.5, z]}
          width={1.35}
        />
      )}

      {/* Dealer behind the table. */}
      <group position={[placement.dealer.x, 0, placement.dealer.z]} rotation={[0, Math.PI, 0]}>
        <NoirFigure preset="inspector" />
      </group>
      {dealerBubble && (
        <SpeechBubble
          key={dealerBubble.id}
          text={dealerBubble.text}
          position={[placement.dealer.x, 2.1, placement.dealer.z]}
          width={0.7}
        />
      )}

      {placement.seats.map((spot) => {
        const seat = seats[spot.seatIndex];
        const mine = mode === 'seated' && spot.seatIndex === mySeatIndex;
        const occupied = seat.playerId !== null && seat.playerId !== myId;
        const hands = seat.blackjackHands?.length ? seat.blackjackHands : null;
        const cards = mine && !hands ? myCards : (hands?.flatMap((h) => h.cards) ?? seat.cards);
        const worn =
          seat.equippedCosmetics ??
          players?.find((p) => p.playerId === seat.playerId)?.equippedCosmetics;
        const bubble = seat.playerId && !mine ? bubbles[seat.playerId] : undefined;
        return (
          <group key={spot.seatIndex}>
            {occupied && (
              <group position={[spot.x, 0, spot.z]} rotation={[0, spot.yaw, 0]}>
                <NoirFigure
                  preset={seat.avatarPreset}
                  bot={seat.isBot}
                  seated
                  dimmed={seat.status === 'FOLDED' || seat.status === 'DISCONNECTED'}
                  phase={spot.seatIndex}
                  cosmetics={worn}
                />
              </group>
            )}
            {occupied && (
              <Plate
                lines={occupantLines(seat)}
                position={[spot.x, (active ? 1.88 : 1.98) + (spot.seatIndex % 2) * 0.08, spot.z]}
                width={active ? 0.5 : 0.64}
                border={snapshot?.activeSeatIndex === spot.seatIndex && active ? '#fff2b8' : undefined}
              />
            )}
            {bubble && (
              <SpeechBubble
                key={bubble.id}
                text={bubble.text}
                position={[spot.x, active ? 2.05 : 2.2, spot.z]}
                width={active ? 0.6 : 0.8}
              />
            )}
            {active && cards.length > 0 && (
              <SeatCards
                spot={spot}
                cards={cards}
                own={mine}
                skin={mine ? mySkin : cardBackSkin(worn?.deck)}
                onPeek={
                  mine && peekable
                    ? () => casinoStore.getState().playerAction('PEEK')
                    : undefined
                }
              />
            )}
            {active && live?.activeSeatIndex === spot.seatIndex && (
              <TurnRing position={[spot.stack.x, feltY + 0.006, spot.stack.z]} />
            )}
            {active && live?.dealerSeatIndex === spot.seatIndex && (
              <mesh
                geometry={DEALER_BUTTON}
                material={MAT.ivory}
                position={[spot.cards.x * 0.8 + x * 0.2, feltY + 0.012, spot.cards.z * 0.8 + z * 0.2]}
              />
            )}
          </group>
        );
      })}

      {community.map((card, i) => (
        <Card3D
          key={i}
          card={card}
          position={[x + (i - 2) * CARD_W * 1.35, feltY + 0.006, z - 0.12]}
          scale={1.2}
          skin={mySkin}
        />
      ))}
      {dealerCards.map((card, i) => (
        <Card3D
          key={i}
          card={card}
          position={[
            x + (i - (dealerCards.length - 1) / 2) * CARD_W * 1.65,
            feltY + 0.045 + i * 0.002,
            z - 0.38,
          ]}
          tilt={0.45}
          scale={1.55}
          skin={mySkin}
        />
      ))}

      {active && pot > 0 && (
        <Plate
          lines={[
            {
              text: `${placement.gameType === 'blackjack' ? 'BETS' : 'POT'} ${formatChips(pot)}`,
              color: GOLD,
              size: 34,
            },
          ]}
          position={[x, feltY + 0.06, z + 0.4]}
          width={0.36}
        />
      )}
      {active && live?.dealerTotal !== undefined && dealerCards.length > 0 && (
        <Plate
          lines={[{ text: `DEALER ${live.dealerTotal}`, color: CRIMSON, size: 30 }]}
          position={[x + 0.62, feltY + 0.2, z - 0.4]}
          width={0.4}
        />
      )}
    </group>
  );
}
