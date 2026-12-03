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
import { totalXpForLevel, vipTierForXp, vipTierInfo } from '../lib/progression';
import { canPeek, myHoleCards, mySeat, padSeats } from '../store/selectors';
import { casinoStore, useCasinoStore } from '../store/useCasinoStore';
import { useCasinoModel } from './assetLoader';
import type { CasinoAssetId } from './assetManifest';
import { poseArm } from './characterModels';
import { chipBreakdown } from './chipAnimation';
import { Burst, BurstHandle } from './effects';
import { gold as goldMaterial, MAT } from './materials';
import {
  CARD_W,
  Card3D,
  CRIMSON,
  FigureAnimator,
  FigureReaction,
  GOLD,
  NoirFigure,
  PeekCard,
  Plate,
  SpeechBubble,
  Spot,
} from './primitives';
import { RoomMood } from './roomMood';
import {
  BankerLamp,
  ChipPile,
  DealerKit,
  FeltMarkings,
  LAMP_Y,
  SeatDrinks,
  shoePosition,
  TableChips,
} from './TableProps';
import { CardBackSkin, cardBackSkin, feltNormalTexture, LabelLine } from './textures';
import { seatedEye } from './world/camera';
import { CardGame, SeatSpot, TablePlacement } from './world/layout';

const MODEL: Record<CardGame, CasinoAssetId> = {
  'teen-patti': 'teen-patti-table',
  poker: 'poker-table',
  blackjack: 'blackjack-table',
};

function TableModel({ game, mood }: { game: CardGame; mood: RoomMood }) {
  const model = useCasinoModel(MODEL[game]);
  const felt = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        roughness: 0.9,
        metalness: 0.02,
        normalMap: feltNormalTexture(),
        normalScale: new THREE.Vector2(0.35, 0.35),
      }),
    []
  );
  const trim = goldMaterial(mood.accent);
  useEffect(() => {
    felt.color.set(game === 'blackjack' ? '#0b4d3a' : mood.felt);
  }, [felt, game, mood.felt]);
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

function occupantLines(seat: SeatState, vipLabel?: string): LabelLine[] {
  const lines: LabelLine[] = [{ text: seat.displayName || 'Guest', size: 34, serif: true }];
  if (seat.isBot) {
    lines.push({ text: '[HOUSE REGULAR]', color: GOLD, size: 24 });
    if (seat.botProfile) lines.push({ text: seat.botProfile, color: '#ff6a5e', size: 24 });
  } else if (vipLabel) {
    lines.push({ text: vipLabel, color: GOLD, size: 22 });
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

/** My cards rest a touch toward my side of the printed spot, clear of the board. */
const OWN_CARD_PULL = 0.07;

/** Rotates the whole row of a seat's cards so their top points at the table centre. */
function SeatCards({
  handId,
  spot,
  cards,
  own,
  skin,
  onPeek,
  dealFrom,
}: {
  handId: string;
  spot: SeatSpot;
  cards: readonly CardView[];
  own: boolean;
  skin: CardBackSkin;
  onPeek?: () => void;
  /** Set on the render where new cards arrive, so only those fly in. */
  dealFrom?: [number, number, number];
}) {
  // My own cards stay small and nearly flat, so the board behind them stays readable.
  const scale = 0.9;
  const gap = CARD_W * scale * (own ? 1.08 : 0.7);
  return (
    <group position={[spot.cards.x, spot.cards.y + 0.004, spot.cards.z]} rotation={[0, spot.angle, 0]}>
      {cards.map((card, i) => {
        const position: [number, number, number] = [
          (i - (cards.length - 1) / 2) * gap,
          i * 0.002 + (own ? 0.012 : 0),
          own ? OWN_CARD_PULL : 0,
        ];
        const cardKey = `${handId}:${i}`;
        return own ? (
          <PeekCard
            key={cardKey}
            card={card}
            position={position}
            tilt={0.14}
            scale={scale}
            skin={skin}
            onPeek={card.faceUp ? undefined : onPeek}
            dealFrom={dealFrom}
            dealDelay={i * 0.12 + spot.seatIndex * 0.05}
          />
        ) : (
          <Card3D
            key={cardKey}
            card={card}
            position={position}
            scale={scale}
            skin={skin}
            dealFrom={dealFrom}
            dealDelay={i * 0.12 + spot.seatIndex * 0.05}
          />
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

type SeatMemory = { playerId: string | null; chips: number; totalBet: number; status: string; busts: number };

/**
 * Wins and losses read off successive snapshots: when the pot is paid out a seat
 * whose stack grew won and a seat that had chips in and gained nothing lost; a
 * fold or a bust is a loss on the spot.
 */
export function seatReactions(
  previous: { pot: number; seats: readonly SeatMemory[] } | null,
  pot: number,
  seats: readonly SeatMemory[],
  now: number,
  out: Map<number, FigureReaction>
) {
  if (!previous) return;
  const settled = previous.pot > 0 && pot < previous.pot * 0.5;
  seats.forEach((seat, i) => {
    const before = previous.seats[i];
    if (!seat.playerId || !before || before.playerId !== seat.playerId) return;
    if (seat.status === 'FOLDED' && before.status !== 'FOLDED') out.set(i, { kind: 'lose', at: now });
    else if (seat.busts > before.busts) out.set(i, { kind: 'lose', at: now });
    else if (settled && seat.chips > before.chips) out.set(i, { kind: 'win', at: now });
    else if (settled && before.totalBet > 0 && seat.status !== 'FOLDED') out.set(i, { kind: 'lose', at: now });
  });
}

const memoryOf = (seat: SeatState): SeatMemory => ({
  playerId: seat.playerId,
  chips: seat.chips,
  totalBet: seat.totalBet + (seat.blackjackHands?.reduce((n, h) => n + h.bet, 0) ?? 0),
  status: seat.status,
  busts: seat.blackjackHands?.filter((h) => h.isBusted).length ?? 0,
});

/**
 * Where an opponent's plate floats while I am seated at the table. My eye is low, so
 * a plate over a head close beside me lands up under the Chat button and the top
 * bar: plates sit just over the hats, but never more than a few degrees above my
 * eye line, and a plate held down by that is drawn in toward the felt so it does
 * not cover the face beneath it.
 */
export function seatedPlateSpot(
  placement: TablePlacement,
  mySeatIndex: number,
  spot: SeatSpot
): [number, number, number] {
  const eye = seatedEye(placement, mySeatIndex);
  const base = 1.57 + (spot.seatIndex % 2) * 0.04;
  const dx = spot.x - eye.x;
  const dz = spot.z - eye.z;
  const reach = Math.hypot(dx, dz);
  // How far round from straight ahead (the table centre) the seat is: a neighbour
  // well off to the side sits at the edge of the frame, under the corner buttons,
  // so its plate is held at my eye line; across the table a little rise is fine.
  const ahead = Math.hypot(placement.x - eye.x, placement.z - eye.z) || 1;
  const aside = Math.acos(
    Math.min(1, Math.max(-1, (dx * (placement.x - eye.x) + dz * (placement.z - eye.z)) / ((reach || 1) * ahead)))
  );
  const cap = eye.y + reach * Math.tan(aside > 0.5 ? 0 : 0.1);
  if (base <= cap) return [spot.x, base, spot.z];
  const pull = Math.min(0.45, (base - cap) * 3);
  return [spot.x + (placement.x - spot.x) * pull, cap, spot.z + (placement.z - spot.z) * pull];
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
  const seatedHere = mode === 'seated';
  // Seated at another table, this one is background: its name plates would only
  // land among my corner buttons.
  const seatedElsewhere = useCasinoStore((s) => s.table?.mode === 'seated' && s.table.tableId !== tableId);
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

  // Reactions are worked out during render, once per new snapshot.
  const reactionState = useRef({
    snapshot: undefined as unknown,
    previous: null as { pot: number; seats: SeatMemory[] } | null,
    reactions: new Map<number, FigureReaction>(),
  });
  if (live && reactionState.current.snapshot !== live) {
    const r = reactionState.current;
    const memory = { pot, seats: seats.map(memoryOf) };
    seatReactions(r.previous, pot, memory.seats, performance.now() / 1000, r.reactions);
    r.snapshot = live;
    r.previous = memory;
  }
  const reactions = reactionState.current.reactions;

  const cardCount =
    community.length +
    dealerCards.length +
    seats.reduce(
      (n, s) => n + (s.blackjackHands?.reduce((m, h) => m + h.cards.length, 0) ?? s.cards.length),
      0
    );
  const previousCards = useRef(cardCount);
  // Read during render: true only on the render where new cards land on the felt.
  const growing = active && cardCount > previousCards.current;
  const shoe = useMemo(() => shoePosition(placement), [placement]);
  const dealFrom = growing ? shoe : undefined;
  const gesture = useRef({ at: -10 });
  const burst = useRef<BurstHandle>(null);
  const settlement = useCasinoStore((s) =>
    s.settlement?.tableId === tableId ? s.settlement : null
  );
  const lastWinHand = useRef<string | null>(null);
  useEffect(() => {
    if (!settlement || settlement.handId === lastWinHand.current) return;
    lastWinHand.current = settlement.handId;
    const total = settlement.awards.reduce((sum, a) => sum + a.amount, 0);
    if (total > 0 && !settlement.wonByFold) {
      burst.current?.fire('sparkle', [GOLD, '#fff3c4', CRIMSON], total >= 1500 ? 90 : 48);
    }
  }, [settlement]);
  useEffect(() => {
    if (active && cardCount > previousCards.current) {
      gesture.current.at = performance.now() / 1000;
    }
    previousCards.current = cardCount;
  }, [active, cardCount]);

  /** The croupier reaches toward the shoe and sweeps a card out across the felt. */
  const dealerAnimate = useMemo<FigureAnimator>(() => {
    // Turned to face the table, the dealer's own left hand is on world +x.
    const dealing = shoe[0] > x ? 0 : 1;
    return (rig, time) => {
      const since = performance.now() / 1000 - gesture.current.at;
      const g = since < 0 || since > 0.75 ? 0 : Math.sin(Math.PI * Math.min(1, since / 0.75));
      rig.arms.forEach((arm, i) => {
        const side = i === 0 ? -1 : 1;
        if (i !== dealing) {
          poseArm(arm, side, { raise: 0.55, spread: 0.12, bend: 0.9 });
          return;
        }
        // Idle: a slow riffle of the fingers on the rail; dealing: reach and sweep.
        poseArm(arm, side, {
          raise: 0.55 + 0.85 * g,
          spread: 0.12 * (1 - g),
          bend: 0.9 - 0.75 * g,
          wrist: g > 0 ? -0.4 * g : Math.sin(time * 3.1) * 0.15,
        });
      });
      if (rig.body) rig.body.rotation.x = -0.1 * g;
    };
  }, [shoe, x]);

  // Extra tables of the same game skip shadows to keep the light budget fixed.
  const primary = placement.primary;
  const occupiedSeats = placement.seats
    // My own glass, when I hold one, is drawn with my hands.
    .filter((spot) => !(holdingDrink && mode === 'seated' && spot.seatIndex === mySeatIndex))
    .filter((spot) => {
      const seat = seats[spot.seatIndex];
      if (!seat.playerId) return false;
      const worn = seat.equippedCosmetics ?? players?.find((p) => p.playerId === seat.playerId)?.equippedCosmetics;
      const floorDrink = players?.find((p) => p.playerId === seat.playerId)?.heldDrinkId;
      return Boolean(seat.activeDrink || floorDrink || worn?.prop === 'champagne-flute');
    })
    .map((spot) => spot.seatIndex);

  const piles: ChipPile[] = [];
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
      <Burst handle={burst} position={[placement.pot.x, feltY + 0.32, placement.pot.z]} spread={0.85} capacity={90} />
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
          position={[x, 2.55, z]}
          width={1.75}
        />
      )}

      {/* Dealer behind the table. */}
      <group position={[placement.dealer.x, 0, placement.dealer.z]} rotation={[0, Math.PI, 0]}>
        <NoirFigure preset="dealer" seed={placement.tableId} animate={dealerAnimate} />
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
                  seed={seat.playerId ?? undefined}
                  cosmetics={worn}
                  reaction={reactions.get(spot.seatIndex)}
                />
              </group>
            )}
            {occupied && (() => {
              const p = players?.find((pl) => pl.playerId === seat.playerId);
              const vip = !seat.isBot && p?.xpLevel !== undefined ? vipTierInfo(vipTierForXp(totalXpForLevel(p.xpLevel))) : null;
              const vipText = vip && vip.id !== 'bronze' ? `♛ ${vip.name.toUpperCase()} VIP` : undefined;
              return (
                <Plate
                  visible={!seatedElsewhere}
                  lines={occupantLines(seat, vipText)}
                  position={
                    seatedHere
                      ? seatedPlateSpot(placement, mySeatIndex ?? 0, spot)
                      : [spot.x, (active ? 1.88 : 1.98) + (spot.seatIndex % 2) * 0.08, spot.z]
                  }
                  width={seatedHere ? 0.44 : active ? 0.5 : 0.64}
                  border={snapshot?.activeSeatIndex === spot.seatIndex && active ? '#fff2b8' : undefined}
                />
              );
            })()}
            {bubble && (
              <SpeechBubble
                key={bubble.id}
                text={bubble.text}
                position={[spot.x, seatedHere ? 1.74 : active ? 2.05 : 2.2, spot.z]}
                width={seatedHere ? 0.52 : active ? 0.6 : 0.8}
              />
            )}
            {active && cards.length > 0 && (
              <SeatCards
                handId={live?.handId ?? 'h'}
                spot={spot}
                cards={cards}
                own={mine}
                skin={mine ? mySkin : cardBackSkin(worn?.deck)}
                onPeek={
                  mine && peekable
                    ? () => casinoStore.getState().playerAction('PEEK')
                    : undefined
                }
                dealFrom={dealFrom}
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
          key={`${live?.handId ?? 'h'}:c:${i}`}
          card={card}
          position={[x + (i - 2) * CARD_W * 1.72, feltY + 0.006, z - 0.12]}
          // Leaned toward the seats: laid flat, the low eye line cannot read them.
          tilt={0.38}
          scale={1.6}
          skin={mySkin}
          dealFrom={dealFrom}
          dealDelay={i * 0.1}
        />
      ))}
      {dealerCards.map((card, i) => (
        <Card3D
          key={`${live?.handId ?? 'h'}:d:${i}`}
          card={card}
          position={[
            x + (i - (dealerCards.length - 1) / 2) * CARD_W * 1.65,
            feltY + 0.045 + i * 0.002,
            z - 0.38,
          ]}
          tilt={0.45}
          scale={1.55}
          skin={mySkin}
          dealFrom={dealFrom}
          dealDelay={i * 0.1}
        />
      ))}

      {active && live?.hukamWildCard && (
        <group>
          <Card3D
            key={`${live?.handId ?? 'h'}:hukam`}
            card={{ ...live.hukamWildCard, faceUp: true }}
            position={[placement.pot.x - 0.44, feltY + 0.008, placement.pot.z + 0.04]}
            scale={1.55}
            skin={mySkin}
            dealFrom={dealFrom}
            dealDelay={0.05}
          />
          <Plate
            lines={[{ text: 'HUKAM WILD', color: GOLD, size: 26 }]}
            position={[placement.pot.x - 0.44, feltY + 0.035, placement.pot.z - 0.14]}
            width={0.32}
          />
        </group>
      )}
      {active && pot > 0 && (
        <Plate
          lines={[
            {
              text: `${placement.gameType === 'blackjack' ? 'BETS' : 'POT'} ${formatChips(pot)}`,
              color: GOLD,
              size: 34,
            },
          ]}
          // Beside the pot, clear of the crest printed on the felt; once a board is
          // out, past its last card so the river is never hidden behind the plaque.
          position={[
            placement.pot.x + (community.length > 0 ? 1.08 : 0.46),
            feltY + (community.length > 0 ? 0.11 : 0.03),
            community.length > 0 ? z - 0.12 : placement.pot.z + 0.08,
          ]}
          width={0.3}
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
