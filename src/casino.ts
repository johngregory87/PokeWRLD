// Casino games. Pure rules here; the panel in app.ts draws them.

export type SlotSymbol = 'cherry' | 'lemon' | 'bell' | 'star' | 'seven' | 'ball';

/** Reel weights and three-of-a-kind multipliers. Two of a kind pays 1.5×; return to player ≈ 93%. */
export const SLOT_SYMBOLS: Array<{ id: SlotSymbol; weight: number; pays: number }> = [
  { id: 'cherry', weight: 6, pays: 3 },
  { id: 'lemon', weight: 5, pays: 4 },
  { id: 'bell', weight: 4, pays: 6 },
  { id: 'star', weight: 3, pays: 10 },
  { id: 'seven', weight: 2, pays: 20 },
  { id: 'ball', weight: 1, pays: 50 },
];
export const SLOT_BETS = [20, 50, 100, 250];
export const BLACKJACK_BETS = [50, 100, 250, 500];

export function spinReels(random: () => number = Math.random): SlotSymbol[] {
  const total = SLOT_SYMBOLS.reduce((sum, s) => sum + s.weight, 0);
  return Array.from({ length: 3 }, () => {
    let roll = random() * total;
    for (const symbol of SLOT_SYMBOLS) { roll -= symbol.weight; if (roll <= 0) return symbol.id; }
    return 'cherry';
  });
}

export function slotPayout(reels: SlotSymbol[], bet: number): { win: number; label: string } {
  const [a, b, c] = reels;
  if (a === b && b === c) {
    const pays = SLOT_SYMBOLS.find((s) => s.id === a)!.pays;
    return { win: bet * pays, label: a === 'ball' ? `JACKPOT! ×${pays}` : `Three of a kind! ×${pays}` };
  }
  if (a === b || b === c || a === c) return { win: Math.floor(bet * 1.5), label: 'Two of a kind! ×1.5' };
  return { win: 0, label: 'No luck this time.' };
}

export interface Card { rank: number; suit: number }
export interface BlackjackHand {
  deck: Card[];
  player: Card[];
  dealer: Card[];
  bet: number;
  done: boolean;
  outcome: 'blackjack' | 'win' | 'push' | 'lose' | null;
  /** Money returned to the player when the hand ends (stake included). */
  payout: number;
  message: string;
}

function shuffledDeck(random: () => number): Card[] {
  const deck: Card[] = [];
  for (let suit = 0; suit < 4; suit++) for (let rank = 1; rank <= 13; rank++) deck.push({ rank, suit });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function handValue(cards: Card[]): number {
  let total = 0, aces = 0;
  for (const card of cards) {
    if (card.rank === 1) { aces++; total += 11; } else total += Math.min(10, card.rank);
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return total;
}

const isBlackjack = (cards: Card[]) => cards.length === 2 && handValue(cards) === 21;

function finish(hand: BlackjackHand, outcome: NonNullable<BlackjackHand['outcome']>, message: string): BlackjackHand {
  hand.done = true;
  hand.outcome = outcome;
  hand.payout = outcome === 'blackjack' ? Math.floor(hand.bet * 2.5) : outcome === 'win' ? hand.bet * 2 : outcome === 'push' ? hand.bet : 0;
  hand.message = message;
  return hand;
}

export function dealHand(bet: number, random: () => number = Math.random): BlackjackHand {
  const deck = shuffledDeck(random);
  const hand: BlackjackHand = { deck, player: [deck.pop()!, deck.pop()!], dealer: [deck.pop()!, deck.pop()!], bet, done: false, outcome: null, payout: 0, message: 'Hit or stand?' };
  const playerBJ = isBlackjack(hand.player), dealerBJ = isBlackjack(hand.dealer);
  if (playerBJ && dealerBJ) return finish(hand, 'push', 'Both have blackjack — push.');
  if (playerBJ) return finish(hand, 'blackjack', 'Blackjack! Pays 3 to 2.');
  if (dealerBJ) return finish(hand, 'lose', 'Dealer has blackjack.');
  return hand;
}

export function hit(hand: BlackjackHand): BlackjackHand {
  if (hand.done) return hand;
  hand.player.push(hand.deck.pop()!);
  const value = handValue(hand.player);
  if (value > 21) return finish(hand, 'lose', `Bust with ${value}!`);
  if (value === 21) return stand(hand);
  hand.message = `You have ${value}. Hit or stand?`;
  return hand;
}

export function stand(hand: BlackjackHand): BlackjackHand {
  if (hand.done) return hand;
  while (handValue(hand.dealer) < 17) hand.dealer.push(hand.deck.pop()!);
  const player = handValue(hand.player), dealer = handValue(hand.dealer);
  if (dealer > 21) return finish(hand, 'win', `Dealer busts with ${dealer}. You win!`);
  if (player > dealer) return finish(hand, 'win', `${player} beats ${dealer}. You win!`);
  if (player === dealer) return finish(hand, 'push', `${player} each — push.`);
  return finish(hand, 'lose', `Dealer's ${dealer} beats your ${player}.`);
}
