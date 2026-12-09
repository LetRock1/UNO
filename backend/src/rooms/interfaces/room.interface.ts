import type { GamePlayerResult } from '../../../../shared/enums/game-player-result.enum';
import type { RoomStatus } from '../../../../shared/enums/room-status.enum';
import type {
  IGameActionInfo,
  IGameResultSummary,
  IGameStateView,
  IJoinRoomAck,
  IRoomClosedPayload,
} from '../../../../shared/interfaces/room.interface';

export interface ISocketUser {
  id: string;
  username: string;
}

export interface IRoomSeat {
  userId: string;
  username: string;
  socketId: string | null;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
}

export interface ITurnTimeout {
  userId: string;
  actionSeq: number;
  deadlineAt: number;
}

export interface IForfeitedPlayer {
  userId: string;
  cardsRemaining: number;
}

export interface IRoomSession {
  roomCode: string;
  hostUserId: string;
  status: RoomStatus;
  seats: Map<string, IRoomSeat>;
  forfeitedPlayers: IForfeitedPlayer[];
  rematchVotes: Set<string>;
  startedAt: Date | null;
  isPersisted: boolean;
  lastEvent: string | null;
  lastAction: IGameActionInfo | null;
  actionSeq: number;
  turnTimeout: ITurnTimeout | null;
  result: IGameResultSummary | null;
}

export interface IJoinRoomOutcome {
  ack: IJoinRoomAck;
  dispatch?: ISocketDispatchPlan;
}

export interface ISocketDispatchPlan {
  lobbyRoom?: string;
  gameRoom?: string;
  closedRoom?: IRoomClosedPayload;
}

export interface IGameStateRecipient {
  socketId: string;
  state: IGameStateView;
}

export interface IFinalizedMatchTiming {
  startedAt: Date;
  finishedAt: Date;
  durationSeconds: number;
}

export interface IGamePlayerBulkRow {
  gameId: string;
  userId: string;
  result: GamePlayerResult | null;
  cardsRemaining: number;
}
