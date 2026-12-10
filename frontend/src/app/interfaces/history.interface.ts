import type { GameStatus } from '@shared/enums/game-status.enum';

export interface IGameHistoryRowView {
  durationLabel: string;
  finishedAt: Date | string;
  gameId: string;
  myCardsRemaining: number;
  playersSummary: string;
  resultLabel: string;
  resultTagClass: string;
  roomCode: string;
  status: GameStatus;
  winnerLabel: string;
}
