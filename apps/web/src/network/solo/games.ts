/** Blackjack, Hold'em and Teen Patti as the solo house deals them. */
import {
  decideBlackjack,
  decideBlackjackBet,
  decideHoldem,
  decideTeenPatti,
  decideTeenPattiSideshow,
  evaluateHoldem7Cards,
  evaluateTeenPattiVariantHand,
} from '@velvet-noir/game-engines/web';
import type {
  BlackjackHandView,
  CardView,
  PlayerActionPayload,
  PotAwardView,
  ShowdownHandView,
  TableActionKind,
  TableSnapshotEvent,
  TeenPattiVariantId,
} from '@velvet-noir/shared-events';
import { TeenPattiVariant } from '@velvet-noir/shared-protocol';
import { toProtoCard } from '../../lib/handHelper';
import { refuse, SoloFelt, type Refusal, type Seat } from './felt';
import { blackjackValue, layerPots } from './rules';

const isRefusal = (value: Seat | Refusal): value is Refusal => 'code' in value;

// ===========================================================================
// Blackjack: dealer stands on all 17s, blackjack pays 3:2.
// ===========================================================================

const MAX_SPLIT_HANDS = 3;
const cardWorth = (card: CardView) => (card.rank === 14 ? 11 : Math.min(10, card.rank));

export class BlackjackFelt extends SoloFelt {
  private dealerCards: CardView[] = [];
  private holeShown = false;

  protected potTotal(): number {
    return this.seats.reduce((sum, s) => sum + s.hands.reduce((n, h) => n + h.bet, 0), 0);
  }

  protected botStack(): number {
    return this.config.minBet * 100;
  }

  /** Hands still alive, plus insurance while the dealer has yet to peek. */
  protected unsettledStake(seat: Seat): number {
    if (this.phase === 'IDLE' || this.phase === 'POT_SETTLEMENT') return 0;
    if (seat.hands.length === 0) return seat.roundBet;
    const riding = seat.hands
      .filter((h) => !h.surrendered && blackjackValue(h.cards).total <= 21)
      .reduce((sum, h) => sum + h.bet, 0);
    return riding + (this.phase === 'INSURANCE' ? seat.insuranceBet : 0);
  }

  placeBet(amount: number): Refusal | null {
    const seat = this.heroSeat();
    if (!seat) return refuse('NOT_SEATED', 'Only seated players can bet');
    if (seat.sittingOut) return refuse('INVALID_STATE', 'You are sitting out');
    if (this.phase === 'POT_SETTLEMENT') this.reset();
    if (this.phase !== 'IDLE' && this.phase !== 'BETTING') {
      return refuse('INVALID_STATE', 'Bets are closed');
    }
    if (!Number.isInteger(amount) || amount < this.config.minBet || amount > this.config.maxBet) {
      return refuse('INVALID_INPUT', `Table limits ${this.config.minBet}–${this.config.maxBet}`);
    }
    const extra = amount - seat.roundBet;
    if (extra > seat.chips) return refuse('INSUFFICIENT_CHIPS', 'Not enough chips on the table');
    const opening = this.phase === 'IDLE';
    seat.chips -= extra;
    seat.roundBet = amount;
    if (opening) {
      this.cancel('deal');
      this.phase = 'BETTING';
      this.after('deal', 12_000, () => void this.start());
    }
    this.chip(seat, extra, 'BET');
    this.broadcast();
    return null;
  }

  protected canStart(): Refusal | null {
    const hero = this.heroSeat();
    return hero && !hero.sittingOut && hero.roundBet <= 0
      ? refuse('INVALID_STATE', 'Place a bet before dealing')
      : null;
  }

  protected scheduleIdle(): void {
    // The felt waits for my wager; it only deals itself when I am not in the game.
    const hero = this.heroSeat();
    if (!hero || hero.sittingOut) super.scheduleIdle();
  }

  protected openRound(): void {
    for (const seat of this.occupied()) {
      if (seat.profile) {
        const bet = decideBlackjackBet(
          { chips: seat.chips, minBet: this.config.minBet, maxBet: this.config.maxBet },
          seat.profile,
          this.host.rng
        );
        if (bet > 0) {
          seat.chips -= bet;
          seat.roundBet = bet;
          this.chip(seat, bet, 'BET');
        }
      }
      if (seat.roundBet <= 0) continue;
      seat.inHand = true;
      seat.totalBet = seat.roundBet;
      seat.isSeen = true;
      seat.hands = [
        {
          cards: [],
          bet: seat.roundBet,
          stood: false,
          doubled: false,
          fromSplit: false,
          splitAces: false,
          surrendered: false,
          payout: 0,
        },
      ];
      seat.roundBet = 0;
    }
  }

  protected deal(): void {
    const players = this.seats.filter((s) => s.inHand);
    this.dealerCards = [];
    this.holeShown = false;
    for (let round = 0; round < 2; round++) {
      for (const seat of players) seat.hands[0]!.cards.push(this.draw());
      this.dealerCards.push(this.draw(round === 0));
    }
    this.emitDealt();
    if (this.dealerCards[0]!.rank === 14) {
      this.phase = 'INSURANCE';
      this.nextInsurance();
      return;
    }
    this.phase = 'BETTING_LOOP';
    // A ten up: the dealer peeks for a natural before anyone acts.
    if (blackjackValue(this.dealerCards).total === 21) this.finish();
    else this.nextHand();
  }

  private nextInsurance(): void {
    const seat = this.seats.find((s) => s.inHand && !s.insuranceDecided);
    if (seat) {
      this.beginTurn(seat.seatIndex);
      return;
    }
    this.phase = 'BETTING_LOOP';
    if (blackjackValue(this.dealerCards).total === 21) this.finish();
    else this.nextHand();
  }

  private playable(seat: Seat, index: number): boolean {
    const hand = seat.hands[index];
    return Boolean(
      hand && !hand.stood && !hand.doubled && blackjackValue(hand.cards).total < 21
    );
  }

  /** First unfinished hand in seat order, else the dealer plays. */
  private nextHand(): void {
    for (const seat of this.seats) {
      for (let i = 0; i < seat.hands.length; i++) {
        if (!this.playable(seat, i)) continue;
        seat.activeHand = i;
        this.beginTurn(seat.seatIndex);
        return;
      }
    }
    this.playDealer();
  }

  protected validActions(seat: Seat) {
    const { minBet, maxBet } = this.config;
    if (this.phase === 'INSURANCE') {
      const cost = Math.floor((seat.hands[0]?.bet ?? 0) / 2);
      const actions: TableActionKind[] =
        cost > 0 && seat.chips >= cost
          ? ['BJ_INSURANCE', 'BJ_DECLINE_INSURANCE']
          : ['BJ_DECLINE_INSURANCE'];
      return { actions, minBet, maxBet };
    }
    const hand = seat.hands[seat.activeHand];
    const actions: TableActionKind[] = ['BJ_HIT', 'BJ_STAND'];
    if (hand && hand.cards.length === 2) {
      if (seat.hands.length === 1 && !hand.fromSplit) actions.push('BJ_SURRENDER');
      if (seat.chips >= hand.bet) {
        actions.push('BJ_DOUBLE');
        if (
          seat.hands.length < MAX_SPLIT_HANDS &&
          !hand.splitAces &&
          cardWorth(hand.cards[0]!) === cardWorth(hand.cards[1]!)
        ) {
          actions.push('BJ_SPLIT');
        }
      }
    }
    return { actions, minBet, maxBet };
  }

  action(payload: PlayerActionPayload): Refusal | null {
    const seat = this.heroToAct(payload.handId);
    if (isRefusal(seat)) return seat;
    return this.apply(seat, payload.action);
  }

  private apply(seat: Seat, action: TableActionKind): Refusal | null {
    if (!this.validActions(seat).actions.includes(action)) {
      return refuse('INVALID_ACTION', `${action} is not available`);
    }
    this.cancel('turn');
    seat.lastAction = action.replace('BJ_', '');
    if (this.phase === 'INSURANCE') {
      if (action === 'BJ_INSURANCE') {
        const cost = Math.floor(seat.hands[0]!.bet / 2);
        seat.chips -= cost;
        seat.insuranceBet = cost;
        seat.totalBet += cost;
        this.chip(seat, cost, action);
      }
      seat.insuranceDecided = true;
      this.nextInsurance();
      return null;
    }
    const hand = seat.hands[seat.activeHand]!;
    if (action === 'BJ_HIT') {
      hand.cards.push(this.draw());
      if (blackjackValue(hand.cards).total >= 21) hand.stood = true;
    } else if (action === 'BJ_STAND') {
      hand.stood = true;
    } else if (action === 'BJ_SURRENDER') {
      hand.surrendered = true;
      hand.stood = true;
      hand.payout = Math.ceil(hand.bet / 2);
      seat.chips += hand.payout;
    } else if (action === 'BJ_DOUBLE') {
      const stake = hand.bet;
      seat.chips -= stake;
      seat.totalBet += stake;
      hand.bet += stake;
      hand.doubled = true;
      hand.stood = true;
      hand.cards.push(this.draw());
      this.chip(seat, stake, action);
    } else if (action === 'BJ_SPLIT') {
      const aces = hand.cards[0]!.rank === 14;
      seat.chips -= hand.bet;
      seat.totalBet += hand.bet;
      const moved = hand.cards.pop()!;
      hand.fromSplit = true;
      hand.cards.push(this.draw());
      const second = { ...hand, cards: [moved, this.draw()] };
      for (const h of [hand, second]) {
        // Split aces take exactly one card each.
        h.splitAces = aces;
        h.stood = aces || blackjackValue(h.cards).total === 21;
      }
      seat.hands.splice(seat.activeHand + 1, 0, second);
      this.chip(seat, hand.bet, action);
    }
    this.nextHand();
    return null;
  }

  protected autoAct(seat: Seat): void {
    this.apply(seat, this.phase === 'INSURANCE' ? 'BJ_DECLINE_INSURANCE' : 'BJ_STAND');
  }

  protected botAct(seat: Seat): void {
    const hand = seat.hands[seat.activeHand];
    const valid = this.validActions(seat).actions;
    const decision = decideBlackjack(
      {
        validActions: valid,
        hand: hand?.cards ?? [],
        dealerUp: this.dealerCards[0] ?? null,
        chips: seat.chips,
        bet: hand?.bet ?? 0,
        insurancePhase: this.phase === 'INSURANCE',
      },
      seat.profile ?? 'CONSERVATIVE',
      this.host.rng
    );
    const refusal = this.apply(seat, decision.action);
    if (refusal) this.autoAct(seat);
  }

  protected surrenderSeat(seat: Seat): boolean {
    // Leaving mid-round stands every hand; the chair clears after settlement.
    seat.insuranceDecided = true;
    for (const hand of seat.hands) hand.stood = true;
    if (this.activeSeat === seat.seatIndex) {
      this.cancel('turn');
      if (this.phase === 'INSURANCE') this.nextInsurance();
      else this.nextHand();
    }
    return false;
  }

  private playDealer(): void {
    this.phase = 'DEALER_TURN';
    this.activeSeat = -1;
    this.holeShown = true;
    this.broadcast();
    this.after('step', 900, () => {
      const contested = this.seats.some((s) =>
        s.hands.some((h) => !h.surrendered && blackjackValue(h.cards).total <= 21)
      );
      while (contested && blackjackValue(this.dealerCards).total < 17) {
        this.dealerCards.push(this.draw());
      }
      this.finish();
    });
  }

  private finish(): void {
    this.holeShown = true;
    this.dealerCards = this.dealerCards.map((c) => ({ ...c, faceUp: true }));
    const dealer = blackjackValue(this.dealerCards).total;
    const dealerNatural = this.dealerCards.length === 2 && dealer === 21;
    const awards: PotAwardView[] = [];
    const showdownHands: ShowdownHandView[] = [];
    let outcome: { won: boolean; net: number } | null = null;

    for (const seat of this.seats) {
      if (!seat.inHand) continue;
      let returned = 0;
      const award = (amount: number, winningRankName: string) => {
        returned += amount;
        awards.push({
          potIndex: awards.length,
          amount,
          winnerSeats: [seat.seatIndex],
          winningRankName,
        });
      };
      if (seat.insuranceBet > 0 && dealerNatural) {
        seat.chips += seat.insuranceBet * 3;
        award(seat.insuranceBet * 3, 'Insurance 2:1');
      }
      for (const hand of seat.hands) {
        const total = blackjackValue(hand.cards).total;
        const natural = !hand.fromSplit && hand.cards.length === 2 && total === 21;
        const category = natural ? 'Blackjack' : total > 21 ? `Bust (${total})` : `${total}`;
        showdownHands.push({
          seatIndex: seat.seatIndex,
          playerId: seat.playerId!,
          cards: hand.cards,
          category,
          score: total,
        });
        // Half the stake already came back when the hand was given up.
        if (hand.surrendered) {
          award(hand.payout, 'Surrender');
          continue;
        }
        let payout = 0;
        if (total <= 21) {
          if (natural && !dealerNatural) payout = hand.bet + Math.ceil((hand.bet * 3) / 2);
          else if (dealerNatural) payout = natural ? hand.bet : 0;
          else if (dealer > 21 || total > dealer) payout = hand.bet * 2;
          else if (total === dealer) payout = hand.bet;
        }
        hand.payout = payout;
        seat.chips += payout;
        if (payout > 0) {
          award(
            payout,
            payout === hand.bet ? 'Push' : natural ? 'Blackjack 3:2' : `Win (${category})`
          );
        }
      }
      if (this.isHero(seat)) {
        const net = returned - seat.totalBet;
        outcome = { won: net > 0, net };
      }
    }
    showdownHands.push({
      seatIndex: -1,
      playerId: 'dealer',
      cards: this.dealerCards,
      category: dealerNatural ? 'Blackjack' : dealer > 21 ? `Bust (${dealer})` : `${dealer}`,
      score: dealer,
    });
    this.settle({ wonByFold: false, awards, showdownHands, outcome });
  }

  protected resetGame(): void {
    this.dealerCards = [];
    this.holeShown = false;
  }

  protected blackjackViews(seat: Seat): BlackjackHandView[] {
    return seat.hands.map((h, handIndex) => {
      const { total, soft } = blackjackValue(h.cards);
      return {
        handIndex,
        cards: h.cards.map((c) => ({ ...c, faceUp: true })),
        bestTotal: total,
        isSoft: soft,
        isBlackjack: !h.fromSplit && h.cards.length === 2 && total === 21,
        isBusted: total > 21,
        isStood: h.stood,
        isDoubled: h.doubled,
        bet: h.bet,
        payout: h.payout,
      };
    });
  }

  protected snapshotExtras(): Partial<TableSnapshotEvent> {
    const visible = this.holeShown ? this.dealerCards : this.dealerCards.slice(0, 1);
    return {
      dealerCards: this.dealerCards.map((c, i) =>
        i === 1 && !this.holeShown
          ? { suit: 'spades', rank: 2, faceUp: false }
          : { ...c, faceUp: true }
      ),
      dealerTotal: blackjackValue(visible).total,
      insuranceOffered: this.phase === 'INSURANCE',
    };
  }
}

// ===========================================================================
// Shared pot-game flow
// ===========================================================================

abstract class PotFelt extends SoloFelt {
  protected shown = false;
  protected abstract readonly holeCards: number;
  protected abstract score(cards: readonly CardView[]): { score: number; category: string };

  protected potTotal(): number {
    return this.seats.reduce((sum, s) => sum + s.totalBet, 0);
  }

  private ready(): Seat[] {
    return this.occupied().filter((s) => !s.sittingOut && s.chips > 0);
  }

  protected canStart(): Refusal | null {
    return this.ready().length < 2
      ? refuse('INVALID_STATE', 'The table needs two players with chips')
      : null;
  }

  protected seatPlayers(): Seat[] {
    const players = this.ready();
    for (const seat of players) seat.inHand = true;
    return players;
  }

  protected dealHoles(): void {
    for (let round = 0; round < this.holeCards; round++) {
      for (const seat of this.seats) if (seat.inHand) seat.cards.push(this.draw(false));
    }
    this.emitDealt();
  }

  /** The next seat clockwise from `from` that passes `test`. */
  protected nextSeat(from: number, test: (seat: Seat) => boolean): Seat | null {
    const n = this.seats.length;
    for (let step = 1; step <= n; step++) {
      const seat = this.seats[(((from + step) % n) + n) % n]!;
      if (test(seat)) return seat;
    }
    return null;
  }

  protected live(): Seat[] {
    return this.seats.filter((s) => s.inHand && !s.folded);
  }

  protected able(seat: Seat): boolean {
    return seat.inHand && !seat.folded && seat.chips > 0;
  }

  protected commit(seat: Seat, amount: number, action: TableActionKind | 'ANTE' | 'BLIND'): number {
    const paid = Math.max(0, Math.min(amount, seat.chips));
    seat.chips -= paid;
    seat.roundBet += paid;
    seat.totalBet += paid;
    this.chip(seat, paid, action);
    return paid;
  }

  protected showsAtShowdown(): boolean {
    return this.shown;
  }

  protected surrenderSeat(seat: Seat): boolean {
    const wasActing = this.activeSeat === seat.seatIndex;
    seat.folded = true;
    seat.lastAction = 'FOLD';
    if (!this.isHandInProgress() || this.phase === 'DEAL_CARDS') return true;
    const lastStanding = this.live().length === 1;
    if (wasActing || lastStanding) {
      this.cancel('turn');
      this.advance(seat.seatIndex);
    } else {
      this.broadcast();
    }
    return true;
  }

  protected abstract advance(from: number): void;

  /** Pays every pot layer; `loses` breaks ties against one seat (a called show). */
  protected finishPot(loses?: number): void {
    const live = this.live();
    this.shown = live.length > 1;
    const heroSeat = this.heroSeat();
    const heroPlayed = Boolean(heroSeat?.inHand);
    const heroStake = heroSeat?.totalBet ?? 0;
    let heroReturned = 0;
    const evaluated = new Map(
      this.shown ? live.map((s) => [s.seatIndex, this.score(s.cards)] as const) : []
    );
    const contributions = this.seats
      .filter((s) => s.totalBet > 0)
      .map((s) => ({ seatIndex: s.seatIndex, totalBet: s.totalBet, live: s.inHand && !s.folded }));
    const awards: PotAwardView[] = [];
    const uncalled = (seatIndex: number) =>
      contributions.filter((c) => c.totalBet >= this.seats[seatIndex]!.totalBet).length === 1;

    for (const pot of layerPots(contributions)) {
      const best = Math.max(...pot.eligible.map((i) => evaluated.get(i)?.score ?? 0));
      let winners = pot.eligible.filter((i) => (evaluated.get(i)?.score ?? 0) === best);
      if (winners.length > 1 && loses !== undefined) winners = winners.filter((i) => i !== loses);
      const share = Math.floor(pot.amount / winners.length);
      winners.forEach((i, n) => {
        const paid = share + (n === 0 ? pot.amount - share * winners.length : 0);
        this.seats[i]!.chips += paid;
        if (heroSeat?.seatIndex === i) heroReturned += paid;
      });
      // A layer only one player paid into is their own money coming back, not a win.
      if (live.length > 1 && pot.eligible.length === 1 && uncalled(winners[0]!)) continue;
      awards.push({
        potIndex: awards.length,
        amount: pot.amount,
        winnerSeats: winners,
        winningRankName: evaluated.get(winners[0]!)?.category ?? 'Uncontested',
      });
    }

    const showdownHands: ShowdownHandView[] = this.shown
      ? live.map((s) => ({
          seatIndex: s.seatIndex,
          playerId: s.playerId!,
          cards: s.cards.map((c) => ({ ...c, faceUp: true })),
          category: evaluated.get(s.seatIndex)!.category,
          score: evaluated.get(s.seatIndex)!.score,
        }))
      : [];
    const net = heroReturned - heroStake;
    this.settle({
      wonByFold: !this.shown,
      awards,
      showdownHands,
      outcome: heroPlayed ? { won: net > 0, net } : null,
    });
  }

  protected resetGame(): void {
    this.shown = false;
  }
}

// ===========================================================================
// Texas Hold'em
// ===========================================================================

export class HoldemFelt extends PotFelt {
  protected readonly holeCards = 2;
  private board: CardView[] = [];
  private currentBet = 0;
  private minRaise = 0;

  private get bigBlind(): number {
    return this.config.minBet;
  }

  protected score(cards: readonly CardView[]) {
    const hand = evaluateHoldem7Cards([...cards, ...this.board].map(toProtoCard));
    return { score: hand.score, category: hand.categoryLabel };
  }

  protected deal(): void {
    const players = this.seatPlayers();
    this.board = [];
    this.dealer = this.nextSeat(this.dealer, (s) => s.inHand)!.seatIndex;
    const headsUp = players.length === 2;
    const small = headsUp
      ? this.seats[this.dealer]!
      : this.nextSeat(this.dealer, (s) => s.inHand)!;
    const big = this.nextSeat(small.seatIndex, (s) => s.inHand)!;
    this.phase = 'BETTING_LOOP';
    this.commit(small, Math.floor(this.bigBlind / 2), 'BLIND');
    this.commit(big, this.bigBlind, 'BLIND');
    this.currentBet = this.bigBlind;
    this.minRaise = this.bigBlind;
    this.dealHoles();
    this.advance(big.seatIndex);
  }

  protected validActions(seat: Seat) {
    const toCall = Math.max(0, this.currentBet - seat.roundBet);
    const maxTotal = seat.roundBet + seat.chips;
    const actions: TableActionKind[] = ['FOLD', toCall === 0 ? 'CHECK' : 'CALL'];
    if (this.currentBet === 0 && seat.chips > 0) actions.push('BET');
    if (this.currentBet > 0 && seat.chips > toCall && !seat.acted) actions.push('RAISE');
    if (seat.chips > 0 && (!seat.acted || seat.chips <= toCall)) actions.push('ALL_IN');
    const minTarget = this.currentBet === 0 ? this.bigBlind : this.currentBet + this.minRaise;
    return { actions, minBet: Math.min(minTarget, maxTotal), maxBet: maxTotal };
  }

  action(payload: PlayerActionPayload): Refusal | null {
    const seat = this.heroToAct(payload.handId);
    if (isRefusal(seat)) return seat;
    return this.apply(seat, payload.action, payload.amount);
  }

  private apply(seat: Seat, action: TableActionKind, amount?: number): Refusal | null {
    const { actions, minBet, maxBet } = this.validActions(seat);
    if (!actions.includes(action)) return refuse('INVALID_ACTION', `${action} is not available`);
    let target = seat.roundBet;
    if (action === 'CALL') target = Math.min(this.currentBet, maxBet);
    if (action === 'ALL_IN') target = maxBet;
    if (action === 'BET' || action === 'RAISE') {
      target = Math.floor(amount ?? minBet);
      if (target < minBet || target > maxBet) {
        return refuse('INVALID_INPUT', `Raise to between ${minBet} and ${maxBet}`);
      }
    }
    this.cancel('turn');
    if (action === 'FOLD') {
      seat.folded = true;
      seat.lastAction = 'FOLD';
    } else {
      this.commit(seat, target - seat.roundBet, action);
      if (seat.roundBet > this.currentBet) {
        const raise = seat.roundBet - this.currentBet;
        // Only a full raise reopens the betting to those who already acted.
        if (raise >= this.minRaise) {
          this.minRaise = raise;
          for (const other of this.seats) other.acted = false;
        }
        this.currentBet = seat.roundBet;
      }
      seat.lastAction =
        action === 'CHECK' ? 'CHECK' : `${action.replace('_', ' ')} ${seat.roundBet}`;
    }
    seat.acted = true;
    this.advance(seat.seatIndex);
    return null;
  }

  protected advance(from: number): void {
    if (this.live().length === 1) {
      this.finishPot();
      return;
    }
    const pending = (s: Seat) => this.able(s) && (!s.acted || s.roundBet < this.currentBet);
    const next = this.nextSeat(from, pending);
    const actors = this.seats.filter((s) => this.able(s));
    // A lone stack with nothing left to call has nobody to bet against.
    if (!next || (actors.length === 1 && actors[0]!.roundBet >= this.currentBet)) {
      this.nextStreet();
      return;
    }
    this.beginTurn(next.seatIndex);
  }

  private nextStreet(): void {
    this.activeSeat = -1;
    if (this.board.length >= 5) {
      this.finishPot();
      return;
    }
    for (const seat of this.seats) {
      seat.roundBet = 0;
      seat.acted = false;
    }
    this.currentBet = 0;
    this.minRaise = this.bigBlind;
    const cards = this.board.length === 0 ? 3 : 1;
    for (let i = 0; i < cards; i++) this.board.push(this.draw());
    this.broadcast();
    this.after('step', 900, () => {
      if (this.seats.filter((s) => this.able(s)).length <= 1) this.nextStreet();
      else this.beginTurn(this.nextSeat(this.dealer, (s) => this.able(s))!.seatIndex);
    });
  }

  protected autoAct(seat: Seat): void {
    this.apply(seat, this.validActions(seat).actions.includes('CHECK') ? 'CHECK' : 'FOLD');
  }

  protected botAct(seat: Seat): void {
    const { actions, minBet, maxBet } = this.validActions(seat);
    const opponents = Math.max(1, this.live().filter((s) => s.seatIndex !== seat.seatIndex).length);
    const n = this.seats.length || 1;
    const distFromDealer = (seat.seatIndex - this.dealer + n) % n;
    const inPosition = distFromDealer === 0 || distFromDealer >= Math.ceil(n / 2);
    const decision = decideHoldem(
      {
        validActions: actions,
        hole: seat.cards,
        board: this.board,
        pot: this.potTotal(),
        toCall: Math.max(0, Math.min(seat.chips, this.currentBet - seat.roundBet)),
        chips: seat.chips,
        roundBet: seat.roundBet,
        minBet,
        maxBet,
        bigBlind: this.bigBlind,
        opponents,
        inPosition,
      },
      seat.profile ?? 'CONSERVATIVE',
      this.host.rng
    );
    const refusal = this.apply(seat, decision.action, decision.amount);
    if (refusal) {
      this.autoAct(seat);
      return;
    }
    if (decision.action === 'FOLD') {
      this.host.banter?.(this.config.tableId, seat, 'FOLD');
    } else if (
      decision.action === 'ALL_IN' ||
      ((decision.action === 'BET' || decision.action === 'RAISE') &&
        (decision.amount ?? 0) >= Math.max(minBet * 2, this.potTotal() * 0.5))
    ) {
      this.host.banter?.(
        this.config.tableId,
        seat,
        decision.action === 'ALL_IN' ? 'ALL_IN' : 'BIG_RAISE'
      );
    }
  }

  protected communityCards(): CardView[] {
    return this.board.map((c) => ({ ...c }));
  }

  protected resetGame(): void {
    super.resetGame();
    this.board = [];
    this.currentBet = 0;
  }

  protected snapshotExtras(): Partial<TableSnapshotEvent> {
    const street = ({ 0: 'PREFLOP', 3: 'FLOP', 4: 'TURN', 5: 'RIVER' } as const)[
      this.board.length as 0 | 3 | 4 | 5
    ];
    return { currentStake: this.currentBet, ...(street ? { street } : {}) };
  }
}

// ===========================================================================
// Teen Patti (classic)
// ===========================================================================

const MAX_BLIND_TURNS = 4;

const TP_VARIANT: Record<TeenPattiVariantId, TeenPattiVariant> = {
  CLASSIC: TeenPattiVariant.CLASSIC,
  MUFLIS: TeenPattiVariant.MUFLIS,
  AK47: TeenPattiVariant.AK47,
  '999': TeenPattiVariant.NINE_NINE_NINE,
  HUKAM: TeenPattiVariant.HUKAM,
};

export class TeenPattiFelt extends PotFelt {
  protected readonly holeCards = 3;
  private stake = 0;
  private lastCallGiven = false;
  private sideshow: { requester: number; target: number } | null = null;
  private hukamWildCard: CardView | null = null;

  private get variant(): TeenPattiVariantId {
    return this.config.teenPattiVariant ?? 'CLASSIC';
  }
  private get boot(): number {
    return this.config.minBet;
  }
  private get stakeCap(): number {
    return this.boot * 64;
  }
  private get potLimit(): number {
    return this.boot * 1024;
  }

  protected score(cards: readonly CardView[]) {
    const hand = evaluateTeenPattiVariantHand(cards.map(toProtoCard), {
      variant: TP_VARIANT[this.variant],
      hukamRank: this.hukamWildCard?.rank,
    });
    return { score: hand.score, category: hand.categoryLabel };
  }

  protected deal(): void {
    this.seatPlayers();
    this.dealer = this.nextSeat(this.dealer, (s) => s.inHand)!.seatIndex;
    this.stake = this.boot;
    this.lastCallGiven = false;
    this.sideshow = null;
    this.phase = 'BETTING_LOOP';
    for (const seat of this.seats) {
      if (!seat.inHand) continue;
      this.commit(seat, this.boot, 'ANTE');
      seat.roundBet = 0;
    }
    this.dealHoles();
    this.hukamWildCard = this.variant === 'HUKAM' ? this.draw(true) : null;
    this.advance(this.dealer);
  }

  private previousActive(from: number): Seat | null {
    const n = this.seats.length;
    for (let step = 1; step < n; step++) {
      const seat = this.seats[(from - step + n) % n]!;
      if (this.able(seat)) return seat;
    }
    return null;
  }

  protected validActions(seat: Seat) {
    const raised = Math.min(this.stakeCap, this.stake * 2);
    const live = this.live().length;
    const actions: TableActionKind[] = ['FOLD'];
    if (!seat.isSeen) {
      actions.push('PEEK');
      if (seat.blindTurns < MAX_BLIND_TURNS) {
        actions.push('CALL_BLIND');
        if (this.stake < this.stakeCap && seat.chips >= raised) actions.push('RAISE_BLIND');
      }
    } else {
      actions.push('CHAAL');
      if (this.stake < this.stakeCap && seat.chips >= raised * 2) actions.push('RAISE_CHAAL');
      const prev = this.previousActive(seat.seatIndex);
      if (live > 2 && prev?.isSeen && prev !== seat) actions.push('REQUEST_SIDESHOW');
    }
    if (live === 2) actions.push('SHOW');
    return {
      actions,
      minBet: seat.isSeen ? this.stake * 2 : this.stake,
      maxBet: seat.isSeen ? raised * 2 : raised,
    };
  }

  action(payload: PlayerActionPayload): Refusal | null {
    const mine = this.heroSeat();
    // Looking at my cards is allowed out of turn.
    if (payload.action === 'PEEK') {
      if (!mine?.inHand || mine.folded || this.phase !== 'BETTING_LOOP') {
        return refuse('INVALID_ACTION', 'Nothing to look at');
      }
      mine.isSeen = true;
      this.broadcast();
      this.promptHero();
      return null;
    }
    if (this.phase === 'SIDESHOW_PENDING') return refuse('INVALID_STATE', 'A sideshow is pending');
    const seat = this.heroToAct(payload.handId);
    if (isRefusal(seat)) return seat;
    return this.apply(seat, payload.action);
  }

  private apply(seat: Seat, action: TableActionKind): Refusal | null {
    if (!this.validActions(seat).actions.includes(action)) {
      return refuse('INVALID_ACTION', `${action} is not available`);
    }
    const raised = Math.min(this.stakeCap, this.stake * 2);
    const multiple = seat.isSeen ? 2 : 1;
    this.cancel('turn');

    if (action === 'FOLD') {
      seat.folded = true;
      seat.lastAction = 'FOLD';
    } else if (action === 'SHOW') {
      this.commit(seat, this.stake * multiple, action);
      seat.lastAction = 'SHOW';
      this.finishPot(seat.seatIndex);
      return null;
    } else if (action === 'REQUEST_SIDESHOW') {
      this.commit(seat, this.stake * 2, action);
      seat.lastAction = 'SIDESHOW';
      this.askSideshow(seat);
      return null;
    } else {
      if (action === 'RAISE_BLIND' || action === 'RAISE_CHAAL') this.stake = raised;
      const paid = this.commit(seat, this.stake * multiple, action);
      if (!seat.isSeen) seat.blindTurns += 1;
      const word = action.startsWith('RAISE') ? 'RAISE' : seat.isSeen ? 'CHAAL' : 'BLIND';
      seat.lastAction = `${word} ${paid}`;
    }
    this.advance(seat.seatIndex);
    return null;
  }

  protected advance(from: number): void {
    const live = this.live();
    if (live.length === 1 || this.potTotal() >= this.potLimit) {
      this.finishPot();
      return;
    }
    const actors = live.filter((s) => s.chips > 0);
    if (actors.length <= 1) {
      // The last stack standing gets one call against the all-ins, then cards up.
      if (actors.length === 1 && !this.lastCallGiven && actors[0]!.seatIndex !== from) {
        this.lastCallGiven = true;
        this.beginTurn(actors[0]!.seatIndex);
      } else {
        this.finishPot();
      }
      return;
    }
    this.beginTurn(this.nextSeat(from, (s) => this.able(s))!.seatIndex);
  }

  private askSideshow(requester: Seat): void {
    const target = this.previousActive(requester.seatIndex)!;
    this.sideshow = { requester: requester.seatIndex, target: target.seatIndex };
    this.phase = 'SIDESHOW_PENDING';
    this.broadcast();
    if (this.isHero(target)) {
      this.host.emit('sideshow_prompt', {
        tableId: this.config.tableId,
        handId: this.handId,
        requesterSeat: requester.seatIndex,
        targetSeat: target.seatIndex,
        expiresAtMs: this.host.now() + 20_000,
      });
      this.after('turn', 20_000, () => this.resolveSideshow(false));
    } else {
      this.after('turn', 1100, () =>
        this.resolveSideshow(
          decideTeenPattiSideshow(
            {
              cards: target.cards.map((c) => ({ ...c, faceUp: true })),
              isSeen: target.isSeen,
              variant: this.variant,
              hukamWildCard: this.hukamWildCard,
            },
            target.profile ?? 'CONSERVATIVE',
            this.host.rng
          )
        )
      );
    }
  }

  respondSideshow(accept: boolean): Refusal | null {
    const hero = this.heroSeat();
    if (!hero || this.sideshow?.target !== hero.seatIndex) {
      return refuse('NOT_YOUR_TURN', 'No sideshow is waiting on you');
    }
    this.cancel('turn');
    this.resolveSideshow(accept);
    return null;
  }

  private resolveSideshow(accepted: boolean): void {
    const pending = this.sideshow;
    if (!pending) return;
    this.sideshow = null;
    this.phase = 'BETTING_LOOP';
    const requester = this.seats[pending.requester]!;
    const target = this.seats[pending.target]!;
    let verdict = {};
    if (accepted && !target.folded && !requester.folded) {
      // A tie goes against the one who asked.
      const requesterWins = this.score(requester.cards).score > this.score(target.cards).score;
      const winner = requesterWins ? requester : target;
      const loser = requesterWins ? target : requester;
      loser.folded = true;
      loser.lastAction = 'FOLD';
      const mine = this.isHero(requester) || this.isHero(target);
      verdict = {
        winnerSeat: winner.seatIndex,
        loserSeat: loser.seatIndex,
        ...(mine
          ? {
              revealedCards: {
                [requester.seatIndex]: requester.cards.map((c) => ({ ...c, faceUp: true })),
                [target.seatIndex]: target.cards.map((c) => ({ ...c, faceUp: true })),
              },
            }
          : {}),
      };
    }
    this.host.emit('sideshow_resolved', {
      tableId: this.config.tableId,
      handId: this.handId,
      accepted,
      ...verdict,
    });
    this.advance(requester.seatIndex);
  }

  protected autoAct(seat: Seat): void {
    this.apply(seat, 'FOLD');
  }

  protected botAct(seat: Seat): void {
    const { actions, minBet } = this.validActions(seat);
    const opponents = Math.max(1, this.live().filter((s) => s.seatIndex !== seat.seatIndex).length);
    const revealedCards = seat.isSeen ? seat.cards.map((c) => ({ ...c, faceUp: true })) : seat.cards;
    let decision = decideTeenPatti(
      {
        validActions: actions,
        isSeen: seat.isSeen,
        cards: revealedCards,
        blindTurnsUsed: seat.blindTurns,
        maxBlindTurns: MAX_BLIND_TURNS,
        chips: seat.chips,
        minBet,
        pot: this.potTotal(),
        opponents,
        currentStake: this.stake,
        variant: this.variant,
        hukamWildCard: this.hukamWildCard,
      },
      seat.profile ?? 'CONSERVATIVE',
      this.host.rng
    );
    if (decision.action === 'PEEK') {
      seat.isSeen = true;
      this.broadcast();
      const seen = this.validActions(seat);
      decision = decideTeenPatti(
        {
          validActions: seen.actions,
          isSeen: true,
          cards: seat.cards.map((c) => ({ ...c, faceUp: true })),
          blindTurnsUsed: seat.blindTurns,
          maxBlindTurns: MAX_BLIND_TURNS,
          chips: seat.chips,
          minBet: seen.minBet,
          pot: this.potTotal(),
          opponents,
          currentStake: this.stake,
          variant: this.variant,
          hukamWildCard: this.hukamWildCard,
        },
        seat.profile ?? 'CONSERVATIVE',
        this.host.rng
      );
    }
    const refusal = this.apply(seat, decision.action);
    if (refusal) {
      this.autoAct(seat);
      return;
    }
    if (decision.action === 'FOLD') {
      this.host.banter?.(this.config.tableId, seat, 'FOLD');
    } else if (decision.action === 'RAISE_CHAAL' || decision.action === 'RAISE_BLIND') {
      this.host.banter?.(this.config.tableId, seat, 'BIG_RAISE');
    }
  }

  protected surrenderSeat(seat: Seat): boolean {
    if (this.sideshow && [this.sideshow.requester, this.sideshow.target].includes(seat.seatIndex)) {
      const requester = this.sideshow.requester;
      this.sideshow = null;
      this.cancel('turn');
      this.phase = 'BETTING_LOOP';
      seat.folded = true;
      this.advance(requester);
      return true;
    }
    return super.surrenderSeat(seat);
  }

  protected resetGame(): void {
    super.resetGame();
    this.sideshow = null;
    this.hukamWildCard = null;
  }

  protected snapshotExtras(): Partial<TableSnapshotEvent> {
    return {
      currentStake: this.stake,
      teenPattiVariant: this.variant,
      ...(this.hukamWildCard ? { hukamWildCard: this.hukamWildCard } : {}),
    };
  }
}
