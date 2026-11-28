/* eslint-disable @next/next/no-img-element */
import type { CardView } from '@velvet-noir/shared-events';
import { SPRITE_MANIFEST, isRedSuit, rankLabel } from '../canvas/spriteAtlas';

export function MiniCard({ card }: { card: CardView }) {
  if (!card.faceUp) {
    return (
      <img className="minicard" src={SPRITE_MANIFEST['card:back'].src} alt="Face-down card" />
    );
  }
  const tone = isRedSuit(card.suit) ? 'red' : 'ink';
  return (
    <span className="minicard minicard--face" title={`${rankLabel(card.rank)} of ${card.suit}`}>
      <img src={SPRITE_MANIFEST[`rank:${card.rank}:${tone}`].src} alt={rankLabel(card.rank)} />
      <img src={SPRITE_MANIFEST[`suit:${card.suit}`].src} alt={card.suit} />
    </span>
  );
}
