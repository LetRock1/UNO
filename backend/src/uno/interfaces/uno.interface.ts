import type { CardColor } from '../../../../shared/enums/card-color.enum';
import type { ICard } from '../../../../shared/interfaces/uno.interface';

export interface IPlayer {
  id: string;
  hand: ICard[];
}

export interface IGameState {
  roomCode: string;
  players: IPlayer[];
  drawPile: ICard[];
  discardPile: ICard[];
  currentPlayerIndex: number;
  direction: 1 | -1;
  activeColor: CardColor;
  drawnPlayableCardId: string | null;
  unoVulnerablePlayerIds: string[];
  winnerId: string | null;
}

export interface IPlayCardResult {
  game: IGameState;
  playedCard: ICard;
  affectedPlayerId: string | null;
}

export interface IDrawCardResult {
  game: IGameState;
  drawnCard: ICard | null;
  canPlayDrawn: boolean;
}

export interface IRemovePlayerResult {
  game: IGameState;
  cardsRemaining: number;
}
