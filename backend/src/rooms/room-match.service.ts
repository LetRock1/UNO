import { Injectable, Logger } from '@nestjs/common';
import {
  DRAW_TWO_PENALTY_CARDS,
  MAX_UNO_PLAYERS,
  MIN_UNO_PLAYERS,
  UNO_CATCH_PENALTY_CARDS,
  WILD_DRAW_FOUR_PENALTY_CARDS,
} from '../../../shared/constants/uno.constants';
import { CardColor } from '../../../shared/enums/card-color.enum';
import { CardValue } from '../../../shared/enums/card-value.enum';
import { GameActionType } from '../../../shared/enums/game-action-type.enum';
import { GameStatus } from '../../../shared/enums/game-status.enum';
import { RoomStatus } from '../../../shared/enums/room-status.enum';
import { UnoService } from '../uno/uno.service';
import {
  formatPlayActionEvent,
  hasConnectedRoomPlayer,
  transferRoomHostIfNeeded,
} from './helpers/room.helper';
import type {
  IRoomSeat,
  IRoomSession,
  ISocketDispatchPlan,
  ISocketUser,
} from './interfaces/room.interface';
import { MatchPersistenceService } from './match-persistence.service';
import { RoomService } from './room.service';

@Injectable()
export class RoomMatchService {
  private readonly logger = new Logger(RoomMatchService.name);

  constructor(
    private readonly roomService: RoomService,
    private readonly unoService: UnoService,
    private readonly matchPersistenceService: MatchPersistenceService,
  ) {}

  startGame(userId: string, roomCode: string): ISocketDispatchPlan {
    const room = this.roomService.getRoom(roomCode);
    if (!room) throw new Error('Room not found');
    if (room.hostUserId !== userId) throw new Error('Only the host can start the game');
    if (room.status !== RoomStatus.WAITING) throw new Error('Game already started');
    if (room.seats.size < MIN_UNO_PLAYERS || room.seats.size > MAX_UNO_PLAYERS) {
      throw new Error(`Need ${MIN_UNO_PLAYERS} to ${MAX_UNO_PLAYERS} players to start`);
    }
    for (const seat of room.seats.values()) {
      if (seat.userId !== room.hostUserId && !seat.ready) {
        throw new Error('All players must be ready');
      }
    }

    this.startNewRound(room, Array.from(room.seats.keys()), 'Game started.');
    return { gameRoom: room.roomCode };
  }

  async playCard(
    user: ISocketUser,
    roomCode: string,
    cardId: string,
    chosenColor?: CardColor,
  ): Promise<ISocketDispatchPlan> {
    const room = this.requireActiveRoom(roomCode);
    const { game, playedCard, affectedPlayerId } = this.unoService.playCard(
      room.roomCode,
      user.id,
      cardId,
      chosenColor,
    );

    const targetUsername = affectedPlayerId
      ? (room.seats.get(affectedPlayerId)?.username ?? 'Player')
      : null;
    const colorLabel =
      playedCard.color === CardColor.WILD ? chosenColor || CardColor.WILD : playedCard.color;
    const drawCount =
      playedCard.value === CardValue.WILD_DRAW_FOUR
        ? WILD_DRAW_FOUR_PENALTY_CARDS
        : playedCard.value === CardValue.DRAW_TWO
          ? DRAW_TWO_PENALTY_CARDS
          : undefined;

    room.actionSeq += 1;
    room.turnTimeout = null;
    room.lastAction = {
      seq: room.actionSeq,
      type: GameActionType.PLAY,
      actorUserId: user.id,
      actorUsername: user.username,
      targetUserId: affectedPlayerId,
      targetUsername,
      cardValue: playedCard.value,
      chosenColor: colorLabel,
      drawCount,
    };
    room.lastEvent = formatPlayActionEvent(
      user.username,
      playedCard.color,
      playedCard.value,
      colorLabel,
      targetUsername,
    );

    if (game.winnerId) {
      await this.matchPersistenceService.persistMatch(room, game, GameStatus.COMPLETED);
    }

    return { gameRoom: room.roomCode };
  }

  drawCard(user: ISocketUser, roomCode: string): ISocketDispatchPlan {
    const room = this.requireActiveRoom(roomCode);
    const { drawnCard, canPlayDrawn } = this.unoService.drawCard(room.roomCode, user.id);

    room.actionSeq += 1;
    room.turnTimeout = null;
    room.lastAction = {
      seq: room.actionSeq,
      type: GameActionType.DRAW,
      actorUserId: user.id,
      actorUsername: user.username,
      targetUserId: user.id,
      targetUsername: user.username,
      drawCount: drawnCard ? 1 : 0,
    };
    room.lastEvent = canPlayDrawn
      ? `${user.username} drew a card (may play or pass).`
      : `${user.username} drew a card.`;

    return { gameRoom: room.roomCode };
  }

  passTurn(user: ISocketUser, roomCode: string): ISocketDispatchPlan {
    const room = this.requireActiveRoom(roomCode);
    this.unoService.passTurn(room.roomCode, user.id);

    room.actionSeq += 1;
    room.turnTimeout = null;
    room.lastAction = {
      seq: room.actionSeq,
      type: GameActionType.PASS,
      actorUserId: user.id,
      actorUsername: user.username,
      targetUserId: null,
      targetUsername: null,
    };
    room.lastEvent = `${user.username} passed their turn.`;

    return { gameRoom: room.roomCode };
  }

  declareUno(user: ISocketUser, roomCode: string): ISocketDispatchPlan {
    const room = this.requireActiveRoom(roomCode);
    this.unoService.declareUno(room.roomCode, user.id);
    room.lastEvent = `${user.username} called UNO!`;
    return { gameRoom: room.roomCode };
  }

  catchUno(user: ISocketUser, roomCode: string, targetUserId: string): ISocketDispatchPlan {
    const room = this.requireActiveRoom(roomCode);
    this.unoService.catchUno(room.roomCode, user.id, targetUserId);
    const targetName = room.seats.get(targetUserId)?.username || 'Player';

    room.actionSeq += 1;
    room.lastAction = {
      seq: room.actionSeq,
      type: GameActionType.CATCH_UNO,
      actorUserId: user.id,
      actorUsername: user.username,
      targetUserId,
      targetUsername: targetName,
      drawCount: UNO_CATCH_PENALTY_CARDS,
    };
    room.lastEvent = `${user.username} caught ${targetName} without calling UNO! (+2 cards)`;
    return { gameRoom: room.roomCode };
  }

  voteRematch(userId: string, roomCode: string): ISocketDispatchPlan {
    const room = this.roomService.getRoom(roomCode);
    if (!room || room.status !== RoomStatus.FINISHED) {
      throw new Error('Match is not finished');
    }
    if (!room.seats.has(userId)) {
      return { gameRoom: room.roomCode };
    }

    room.rematchVotes.add(userId);
    const remainingIds = Array.from(room.seats.keys());

    if (
      remainingIds.length >= MIN_UNO_PLAYERS &&
      remainingIds.every((id) => room.rematchVotes.has(id))
    ) {
      this.startNewRound(room, remainingIds, 'Rematch started.');
    }

    return { gameRoom: room.roomCode };
  }

  async leaveRoom(user: ISocketUser, roomCode: string): Promise<ISocketDispatchPlan | null> {
    const room = this.roomService.getRoom(roomCode);
    const seat = room?.seats.get(user.id);
    if (!room || !seat) return null;

    room.seats.delete(user.id);
    room.rematchVotes.delete(user.id);
    transferRoomHostIfNeeded(room, user.id);

    if (room.status === RoomStatus.WAITING) {
      if (room.seats.size === 0) {
        this.roomService.deleteRoom(room.roomCode);
        return null;
      }
      return { lobbyRoom: room.roomCode };
    }

    if (room.status === RoomStatus.ACTIVE) {
      return this.forfeitSeatFromActiveMatch(room, user.id, `${user.username} left the game.`);
    }

    if (room.status === RoomStatus.FINISHED) {
      if (room.seats.size < MIN_UNO_PLAYERS || !hasConnectedRoomPlayer(room)) {
        const closedRoom = { roomCode: room.roomCode, reason: 'All other players left the room.' };
        this.roomService.deleteRoom(room.roomCode);
        return { closedRoom };
      }
      return { gameRoom: room.roomCode };
    }

    return null;
  }

  async handleTimedOutDisconnect(room: IRoomSession, seat: IRoomSeat): Promise<void> {
    if (room.status !== RoomStatus.ACTIVE || seat.connected) return;

    try {
      // Save as cancelled in history if all players disconnected, then clean up room
      if (!hasConnectedRoomPlayer(room)) {
        const game = this.unoService.getGame(room.roomCode);
        if (game) {
          await this.matchPersistenceService.persistMatch(room, game, GameStatus.CANCELLED);
        }
        this.roomService.deleteRoom(room.roomCode);
        return;
      }

      room.seats.delete(seat.userId);
      transferRoomHostIfNeeded(room, seat.userId);
      const plan = await this.forfeitSeatFromActiveMatch(
        room,
        seat.userId,
        `${seat.username} disconnected and forfeited.`,
      );
      if (plan) {
        this.roomService.emitPlan(plan);
      }
    } catch (err: unknown) {
      this.logger.error(
        `Failed to handle timed-out disconnect for room ${room.roomCode}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  private async forfeitSeatFromActiveMatch(
    room: IRoomSession,
    userId: string,
    eventMessage: string,
  ): Promise<ISocketDispatchPlan | null> {
    try {
      const { game, cardsRemaining } = this.unoService.removePlayer(room.roomCode, userId);
      room.forfeitedPlayers.push({ userId, cardsRemaining });
      room.lastEvent = eventMessage;
      room.turnTimeout = null;

      if (!hasConnectedRoomPlayer(room)) {
        await this.matchPersistenceService.persistMatch(room, game, GameStatus.CANCELLED);
        this.roomService.deleteRoom(room.roomCode);
        return null;
      }

      if (room.seats.size < MIN_UNO_PLAYERS || game.winnerId) {
        await this.matchPersistenceService.persistMatch(room, game, GameStatus.FORFEIT);
      }
      return { gameRoom: room.roomCode };
    } catch {
      if (room.seats.size === 0) {
        this.roomService.deleteRoom(room.roomCode);
      }
      return null;
    }
  }

  private startNewRound(room: IRoomSession, playerIds: string[], lastEvent: string): void {
    this.unoService.createGame(room.roomCode, playerIds);
    room.status = RoomStatus.ACTIVE;
    room.startedAt = new Date();
    room.isPersisted = false;
    room.forfeitedPlayers = [];
    room.rematchVotes.clear();
    room.result = null;
    room.actionSeq = 0;
    room.lastAction = null;
    room.turnTimeout = null;
    room.lastEvent = lastEvent;
  }

  private requireActiveRoom(roomCode: string): IRoomSession {
    const room = this.roomService.getRoom(roomCode);
    if (!room || room.status !== RoomStatus.ACTIVE) {
      throw new Error('Active game not found');
    }
    return room;
  }
}
