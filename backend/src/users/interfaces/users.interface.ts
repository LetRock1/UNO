import type { GamePlayerResult } from '../../../../shared/enums/game-player-result.enum';
import type { IActiveRoomSummary } from '../../../../shared/interfaces/room.interface';
import type { IUserSummary } from '../../../../shared/interfaces/users.interface';

export interface IHistoryQuery {
  page: number;
  limit: number;
}

export interface IUserMeResponse {
  user: IUserSummary;
  activeRoom: IActiveRoomSummary | null;
}

export interface IRawStatsCountRow {
  result: GamePlayerResult;
  count: string;
}
