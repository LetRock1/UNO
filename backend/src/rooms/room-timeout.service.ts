import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { GameActionType } from '../../../shared/enums/game-action-type.enum';
import { RoomStatus } from '../../../shared/enums/room-status.enum';
import type { IGameState } from '../uno/interfaces/uno.interface';
import { UnoService } from '../uno/uno.service';
import {
  ACTIVE_DISCONNECT_GRACE_MS,
  LOBBY_DISCONNECT_GRACE_MS,
  TIMER_SWEEP_INTERVAL_MS,
  TURN_AUTO_PASS_MS,
} from './constants/rooms.constants';
import { transferRoomHostIfNeeded } from './helpers/room.helper';
import type { IRoomSeat, IRoomSession } from './interfaces/room.interface';
import { RoomMatchService } from './room-match.service';
import { RoomService } from './room.service';

@Injectable()
export class RoomTimeoutService implements OnModuleInit, OnModuleDestroy {
  private readonly sweepingRooms = new Set<string>();
  private sweepInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly roomService: RoomService,
    private readonly roomMatchService: RoomMatchService,
    private readonly unoService: UnoService,
  ) {}

  onModuleInit(): void {
    // Single sweeper derives disconnect grace expirations and offline turn auto-passes from timestamps
    this.sweepInterval = setInterval(() => {
      this.sweepExpiredRoomStates();
    }, TIMER_SWEEP_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    if (this.sweepInterval) {
      clearInterval(this.sweepInterval);
      this.sweepInterval = null;
    }
  }

  private sweepExpiredRoomStates(): void {
    const now = Date.now();
    for (const [roomCode, room] of this.roomService.getRoomEntries()) {
      if (this.sweepingRooms.has(roomCode)) {
        continue;
      }

      if (room.status === RoomStatus.WAITING) {
        this.sweepWaitingRoom(room, now);
      } else if (room.status === RoomStatus.ACTIVE) {
        this.sweepActiveRoom(room, now);
      }
    }
  }

  private sweepWaitingRoom(room: IRoomSession, now: number): void {
    let changed = false;
    for (const seat of Array.from(room.seats.values())) {
      if (
        !seat.connected &&
        seat.disconnectedAt !== null &&
        now - seat.disconnectedAt >= LOBBY_DISCONNECT_GRACE_MS
      ) {
        room.seats.delete(seat.userId);
        transferRoomHostIfNeeded(room, seat.userId);
        changed = true;
      }
    }

    if (!changed) return;

    if (room.seats.size === 0) {
      this.roomService.deleteRoom(room.roomCode);
    } else {
      this.roomService.emitPlan({ lobbyRoom: room.roomCode });
    }
  }

  private sweepActiveRoom(room: IRoomSession, now: number): void {
    for (const seat of Array.from(room.seats.values())) {
      if (
        !seat.connected &&
        seat.disconnectedAt !== null &&
        now - seat.disconnectedAt >= ACTIVE_DISCONNECT_GRACE_MS
      ) {
        this.sweepingRooms.add(room.roomCode);
        void this.roomMatchService.handleTimedOutDisconnect(room, seat).finally(() => {
          this.sweepingRooms.delete(room.roomCode);
        });
        return;
      }
    }

    const game = this.unoService.getGame(room.roomCode);
    if (!game || game.winnerId) {
      room.turnTimeout = null;
      return;
    }

    const currentPlayer = game.players[game.currentPlayerIndex];
    const currentSeat = currentPlayer ? room.seats.get(currentPlayer.id) : undefined;
    if (!currentSeat || currentSeat.connected) {
      room.turnTimeout = null;
      return;
    }

    if (
      !room.turnTimeout ||
      room.turnTimeout.userId !== currentSeat.userId ||
      room.turnTimeout.actionSeq !== room.actionSeq
    ) {
      room.turnTimeout = {
        userId: currentSeat.userId,
        actionSeq: room.actionSeq,
        deadlineAt: now + TURN_AUTO_PASS_MS,
      };
      return;
    }

    if (now >= room.turnTimeout.deadlineAt) {
      this.autoAdvanceDisconnectedTurn(room, game, currentSeat);
    }
  }

  private autoAdvanceDisconnectedTurn(room: IRoomSession, game: IGameState, seat: IRoomSeat): void {
    if (game.drawnPlayableCardId) {
      this.unoService.passTurn(room.roomCode, seat.userId);
    } else {
      const { drawnCard, canPlayDrawn } = this.unoService.drawCard(room.roomCode, seat.userId);
      if (canPlayDrawn) {
        this.unoService.passTurn(room.roomCode, seat.userId);
      }
      room.actionSeq += 1;
      room.lastAction = {
        seq: room.actionSeq,
        type: GameActionType.DRAW,
        actorUserId: seat.userId,
        actorUsername: seat.username,
        targetUserId: seat.userId,
        targetUsername: seat.username,
        drawCount: drawnCard ? 1 : 0,
      };
    }

    room.turnTimeout = null;
    room.lastEvent = `${seat.username} timed out and drew a card.`;
    this.roomService.emitPlan({ gameRoom: room.roomCode });
  }
}
