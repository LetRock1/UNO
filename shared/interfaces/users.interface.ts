import type { GamePlayerResult } from '../enums/game-player-result.enum';
import type { GameStatus } from '../enums/game-status.enum';
import type { IActiveRoomSummary } from './room.interface';

export interface IUserSummary {
  id: string;
  username: string;
  createdAt: Date | string;
}

export interface IAuthResponse {
  user: IUserSummary;
  activeRoom: IActiveRoomSummary | null;
}

export interface IGameHistoryPlayer {
  userId: string;
  username: string;
  result: GamePlayerResult | null;
  cardsRemaining: number;
}

export interface IGameHistoryItem {
  gameId: string;
  roomCode: string;
  status: GameStatus;
  durationSeconds: number;
  finishedAt: Date | string;
  winnerUsername: string | null;
  myResult: GamePlayerResult | null;
  myCardsRemaining: number;
  players: IGameHistoryPlayer[];
}

export interface IPaginatedHistoryResponse {
  items: IGameHistoryItem[];
  total: number;
  page: number;
  limit: number;
}

export interface IUserStatsResponse {
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  winPercentage: number;
}
