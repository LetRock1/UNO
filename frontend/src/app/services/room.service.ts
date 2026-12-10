import { Injectable, inject, signal } from '@angular/core';
import { CLIENT_SOCKET_EVENTS } from '@app/constants/api.constants';
import { SocketService } from '@app/services/socket.service';
import { SOCKET_EVENTS } from '@shared/constants/socket.constants';
import type {
  IActiveRoomSummary,
  ICreateRoomAck,
  IJoinRoomAck,
  ILobbyState,
  IRoomClosedPayload,
  ISocketErrorPayload,
} from '@shared/interfaces/room.interface';

@Injectable({ providedIn: 'root' })
export class RoomService {
  readonly activeRoomHint = signal<IActiveRoomSummary | null>(null);
  readonly closedReason = signal<string | null>(null);
  readonly lastError = signal<string | null>(null);
  readonly lobbyState = signal<ILobbyState | null>(null);

  private activeRoomCode: string | null = null;
  private readonly socketService = inject(SocketService);

  constructor() {
    // Automatically re-join the active room if the socket reconnects mid-session
    this.socketService.onConnect(() => {
      if (this.activeRoomCode) {
        void this.joinRoom(this.activeRoomCode).catch(() => {});
      }
    });

    this.socketService.on<ILobbyState>(SOCKET_EVENTS.LOBBY_STATE, (state) => {
      this.lobbyState.set(state);
    });

    this.socketService.on<IRoomClosedPayload>(SOCKET_EVENTS.ROOM_CLOSED, (payload) => {
      this.closedReason.set(payload.reason || 'Room closed');
      this.activeRoomCode = null;
      this.lobbyState.set(null);
    });

    this.socketService.on<ISocketErrorPayload>(CLIENT_SOCKET_EVENTS.ERROR, (err) => {
      this.lastError.set(err?.message || 'Unexpected socket error');
    });
  }

  clearActiveRoomHint(): void {
    this.activeRoomHint.set(null);
  }

  clearError(): void {
    this.lastError.set(null);
  }

  createRoom(): Promise<ICreateRoomAck> {
    this.closedReason.set(null);
    return this.socketService.emitWithAck<ICreateRoomAck>(
      SOCKET_EVENTS.ROOM_CREATE,
      {},
      'No response from server',
    );
  }

  joinRoom(roomCode: string): Promise<IJoinRoomAck> {
    const code = roomCode.trim().toUpperCase();
    this.closedReason.set(null);
    return this.socketService.emitWithAck<IJoinRoomAck>(
      SOCKET_EVENTS.ROOM_JOIN,
      { roomCode: code },
      'No response from server',
    );
  }

  leaveRoom(roomCode: string): void {
    const code = roomCode.trim().toUpperCase();
    this.activeRoomCode = null;
    this.activeRoomHint.set(null);
    this.lobbyState.set(null);
    this.socketService.emit(SOCKET_EVENTS.ROOM_LEAVE, { roomCode: code });
  }

  reset(): void {
    this.activeRoomCode = null;
    this.activeRoomHint.set(null);
    this.lobbyState.set(null);
    this.lastError.set(null);
    this.closedReason.set(null);
  }

  setActiveRoom(roomCode: string | null): void {
    this.activeRoomCode = roomCode ? roomCode.trim().toUpperCase() : null;
  }

  setActiveRoomHint(activeRoom: IActiveRoomSummary | null): void {
    this.activeRoomHint.set(activeRoom);
  }

  setReady(roomCode: string, ready: boolean): void {
    this.socketService.emit(SOCKET_EVENTS.PLAYER_READY, {
      roomCode: roomCode.trim().toUpperCase(),
      ready,
    });
  }

  startGame(roomCode: string): void {
    this.lastError.set(null);
    this.socketService.emit(SOCKET_EVENTS.GAME_START, {
      roomCode: roomCode.trim().toUpperCase(),
    });
  }
}
