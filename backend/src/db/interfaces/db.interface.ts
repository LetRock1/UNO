import type { Optional } from 'sequelize';
import type { GamePlayerResult } from '../../../../shared/enums/game-player-result.enum';
import type { GameStatus } from '../../../../shared/enums/game-status.enum';

export interface IUser {
  id: string;
  username: string;
  passwordHash: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export type UserCreationAttributes = Optional<IUser, 'id' | 'createdAt' | 'updatedAt'>;

export interface IGame {
  id: string;
  roomCode: string;
  status: GameStatus;
  startedAt: Date;
  finishedAt: Date;
}

export type GameCreationAttributes = Optional<IGame, 'id'>;

export interface IGamePlayer {
  gameId: string;
  userId: string;
  result: GamePlayerResult | null;
  cardsRemaining: number;
}

export type GamePlayerCreationAttributes = IGamePlayer;

export interface IMigrationRow {
  name: string;
}
