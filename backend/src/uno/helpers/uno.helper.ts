import type { ICard } from '../../../../shared/interfaces/uno.interface';
import type { IGameState, IPlayer } from '../interfaces/uno.interface';
import { shuffleCards } from './deck.helper';

export function getShiftedPlayerIndex(game: IGameState, steps = 1): number | null {
  const len = game.players.length;
  if (len === 0) return null;
  return (((game.currentPlayerIndex + game.direction * steps) % len) + len) % len;
}

export function drawCardFromPile(game: IGameState): ICard | null {
  // Recycle all discards except the top card back into the draw pile when exhausted
  if (game.drawPile.length === 0) {
    if (game.discardPile.length <= 1) {
      return null;
    }
    const topCard = game.discardPile.pop()!;
    const recycled = game.discardPile.splice(0);
    game.discardPile = [topCard];
    game.drawPile = shuffleCards(recycled);
  }

  return game.drawPile.pop() ?? null;
}

export function dealCardsToPlayer(game: IGameState, target: IPlayer, count: number): void {
  for (let i = 0; i < count; i++) {
    const card = drawCardFromPile(game);
    if (card) {
      target.hand.push(card);
    }
  }
}
