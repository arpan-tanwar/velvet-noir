import type { CardRankValue, CardSuitName, CardView } from '@velvet-noir/shared-events';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TableHud } from '../components/TableHud';
import { describeHand } from '../lib/handHelper';
import { uiStore } from '../store/uiStore';
import { casinoStore } from '../store/useCasinoStore';
import { lobbyState } from './fixtures3d';

const card = (rank: number, suit: CardSuitName = 'spades', faceUp = true): CardView => ({
  rank: rank as CardRankValue,
  suit,
  faceUp,
});

describe('hand helper', () => {
  it('names Teen Patti hands under the table variant', () => {
    const run = [card(9, 'hearts'), card(8, 'hearts'), card(7, 'hearts')];
    expect(describeHand({ game: 'teen-patti', holeCards: run })).toContain('Pure Sequence');
    const flush = [card(2, 'clubs'), card(9, 'clubs'), card(13, 'clubs')];
    expect(describeHand({ game: 'teen-patti', holeCards: flush })).toContain('Color (Flush)');
    expect(describeHand({ game: 'teen-patti', holeCards: flush, variant: 'MUFLIS' })).toContain('Muflis');
    expect(describeHand({ game: 'teen-patti', holeCards: flush, variant: 'HUKAM' })).toContain(
      'before Hukam wilds'
    );
  });

  it("reads Hold'em before and after the flop", () => {
    const pair = [card(12), card(12, 'hearts')];
    expect(describeHand({ game: 'poker', holeCards: pair })).toBe('Pocket Queens');
    const made = describeHand({
      game: 'poker',
      holeCards: [card(12), card(5, 'hearts')],
      communityCards: [card(12, 'clubs'), card(5, 'diamonds'), card(2)],
    });
    expect(made).toContain('Two Pair');
  });

  it('never reads cards it cannot see', () => {
    const blind = [card(2, 'spades', false), card(2, 'spades', false), card(2, 'spades', false)];
    expect(describeHand({ game: 'teen-patti', holeCards: blind })).toBeNull();
    expect(describeHand({ game: 'blackjack', holeCards: [card(10), card(9)] })).toBeNull();
  });

  describe('pill', () => {
    const initial = casinoStore.getState();
    afterEach(() => {
      vi.restoreAllMocks();
      casinoStore.setState(initial, true);
      uiStore.setState({ handHelper: false });
    });

    it('is off until asked, then shows the made hand', () => {
      vi.spyOn(casinoStore, 'getInitialState').mockImplementation(casinoStore.getState);
      vi.spyOn(uiStore, 'getInitialState').mockImplementation(uiStore.getState);
      casinoStore.setState({
        lobby: lobbyState(),
        table: { tableId: 'tp', mode: 'seated', seatIndex: 0 },
        snapshots: {
          tp: {
            tableId: 'tp',
            gameType: 'teen-patti',
            handId: 'h',
            phase: 'BETTING_LOOP',
            currentStake: 40,
            seats: [
              {
                seatIndex: 0,
                playerId: 'me',
                status: 'ACTIVE',
                isSeen: true,
                chips: 100,
                cards: [card(14), card(14, 'hearts'), card(14, 'clubs')],
              },
            ],
          } as never,
        },
      });
      const render = () => renderToStaticMarkup(h(TableHud, { rootRef: () => undefined }));
      expect(render()).toContain('Hand helper');
      expect(render()).not.toContain('Trail');
      uiStore.setState({ handHelper: true });
      expect(render()).toContain('Trail');
      expect(render()).toContain('Sit Out');
    });
  });
});
