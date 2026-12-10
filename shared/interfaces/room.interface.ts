import type { CardColor } from '../enums/card-color.enum';
import type { CardValue } from '../enums/card-value.enum';
import type { GameActionType } from '../enums/game-action-type.enum';
import type { GameStatus } from '../enums/game-status.enum';
import type { RoomStatus } from '../enums/room-status.enum';
import type { ICard } from './uno.interface';

export interface IActiveRoomSummary {
  roomCode: string;
  status: RoomStatus.WAITING | RoomStatus.ACTIVE;
}

export interface ISocketAckBase {
  ok: boolean;
  message?: string;
}

export interface ISocketErrorPayload {
  code?: string;
  message?: string;
}

export interface ICreateRoomAck extends ISocketAckBase {
  roomCode?: string;
}

export interface IJoinRoomAck extends ISocketAckBase {
  status?: RoomStatus;
}

export interface IRoomClosedPayload {
  roomCode: string;
  reason: string;
}

export interface IRoomCodePayload {
  roomCode: string;
}

export interface IPlayerReadyPayload extends IRoomCodePayload {
  ready: boolean;
}

export interface IPlayCardPayload extends IRoomCodePayload {
  cardId: string;
  chosenColor?: CardColor;
}

export interface ICatchUnoPayload extends IRoomCodePayload {
  targetUserId: string;
}

export interface ILobbyPlayerView {
  userId: string;
  username: string;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface ILobbyState {
  roomCode: string;
  hostUserId: string;
  status: RoomStatus;
  players: ILobbyPlayerView[];
}

export interface IGamePlayerSummary {
  userId: string;
  username: string;
  cardCount: number;
  connected: boolean;
  isHost: boolean;
}

export interface IGameResultSummary {
  winnerUserId: string;
  winnerUsername: string;
  status: GameStatus.COMPLETED | GameStatus.FORFEIT;
  durationSeconds: number;
}

export interface IGameActionInfo {
  seq: number;
  type: GameActionType;
  actorUserId: string;
  actorUsername: string;
  targetUserId: string | null;
  targetUsername: string | null;
  cardValue?: CardValue;
  chosenColor?: CardColor;
  drawCount?: number;
}

export interface IGameStateView {
  roomCode: string;
  hostUserId: string;
  status: RoomStatus;
  myUserId: string;
  myHand: ICard[];
  players: IGamePlayerSummary[];
  topDiscard: ICard | null;
  activeColor: CardColor;
  direction: 1 | -1;
  currentTurnUserId: string | null;
  drawPileCount: number;
  drawnPlayableCardId: string | null;
  unoVulnerableUserIds: string[];
  lastEvent: string | null;
  lastAction: IGameActionInfo | null;
  result: IGameResultSummary | null;
  rematchVotes: string[];
}
