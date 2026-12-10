import { Injectable, inject, signal } from '@angular/core';
import { RoomService } from '@app/services/room.service';
import { SocketService } from '@app/services/socket.service';
import { SOCKET_EVENTS } from '@shared/constants/socket.constants';
import type { CardColor } from '@shared/enums/card-color.enum';
import type { IGameStateView } from '@shared/interfaces/room.interface';

@Injectable({ providedIn: 'root' })
export class GameService {
  readonly gameState = signal<IGameStateView | null>(null);

  private readonly roomService = inject(RoomService);
  private readonly socketService = inject(SocketService);

  constructor() {
    this.socketService.on<IGameStateView>(SOCKET_EVENTS.GAME_STATE, (state) => {
      this.gameState.set(state);
    });

    this.socketService.on(SOCKET_EVENTS.ROOM_CLOSED, () => {
      this.gameState.set(null);
    });
  }

  catchUno(roomCode: string, targetUserId: string): void {
    this.roomService.clearError();
    this.socketService.emit(SOCKET_EVENTS.GAME_CATCH_UNO, {
      roomCode: roomCode.trim().toUpperCase(),
      targetUserId,
    });
  }

  declareUno(roomCode: string): void {
    this.roomService.clearError();
    this.socketService.emit(SOCKET_EVENTS.GAME_DECLARE_UNO, {
      roomCode: roomCode.trim().toUpperCase(),
    });
  }

  drawCard(roomCode: string): void {
    this.roomService.clearError();
    this.socketService.emit(SOCKET_EVENTS.GAME_DRAW_CARD, {
      roomCode: roomCode.trim().toUpperCase(),
    });
  }

  passTurn(roomCode: string): void {
    this.roomService.clearError();
    this.socketService.emit(SOCKET_EVENTS.GAME_PASS_TURN, {
      roomCode: roomCode.trim().toUpperCase(),
    });
  }

  playCard(roomCode: string, cardId: string, chosenColor?: CardColor): void {
    this.roomService.clearError();
    this.socketService.emit(SOCKET_EVENTS.GAME_PLAY_CARD, {
      roomCode: roomCode.trim().toUpperCase(),
      cardId,
      chosenColor,
    });
  }

  reset(): void {
    this.gameState.set(null);
  }

  voteRematch(roomCode: string): void {
    this.roomService.clearError();
    this.socketService.emit(SOCKET_EVENTS.GAME_REMATCH, {
      roomCode: roomCode.trim().toUpperCase(),
    });
  }
}
