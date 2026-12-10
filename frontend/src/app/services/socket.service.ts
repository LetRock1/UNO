import { Injectable, signal } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { CLIENT_SOCKET_EVENTS } from '@app/constants/api.constants';
import { environment } from '@env/environment';
import { SOCKET_EVENTS } from '@shared/constants/socket.constants';
import type { CardColor } from '@shared/enums/card-color.enum';
import type {
  IActiveRoomSummary,
  ICreateRoomAck,
  IGameStateView,
  IJoinRoomAck,
  ILobbyState,
  IRoomClosedPayload,
  ISocketAckBase,
  ISocketErrorPayload,
} from '@shared/interfaces/room.interface';

@Injectable({ providedIn: 'root' })
export class SocketService {
  readonly activeRoomHint = signal<IActiveRoomSummary | null>(null);
  readonly closedReason = signal<string | null>(null);
  readonly connected = signal(false);
  readonly gameState = signal<IGameStateView | null>(null);
  readonly lastError = signal<string | null>(null);
  readonly lobbyState = signal<ILobbyState | null>(null);

  private activeRoomCode: string | null = null;
  private socket: Socket | null = null;

  catchUno(roomCode: string, targetUserId: string): void {
    this.lastError.set(null);
    this.socket?.emit(SOCKET_EVENTS.GAME_CATCH_UNO, {
      roomCode: roomCode.toUpperCase(),
      targetUserId,
    });
  }

  clearActiveRoomHint(): void {
    this.activeRoomHint.set(null);
  }

  clearError(): void {
    this.lastError.set(null);
  }

  connect(): void {
    if (this.socket?.connected) {
      return;
    }

    if (!this.socket) {
      this.socket = io(environment.apiUrl, {
        withCredentials: true,
        autoConnect: false,
      });

      // Automatically re-join the active room if the socket reconnects mid-session
      this.socket.on(CLIENT_SOCKET_EVENTS.CONNECT, () => {
        this.connected.set(true);
        if (this.activeRoomCode) {
          void this.joinRoom(this.activeRoomCode);
        }
      });

      this.socket.on(CLIENT_SOCKET_EVENTS.DISCONNECT, () => {
        this.connected.set(false);
      });

      this.socket.on(SOCKET_EVENTS.LOBBY_STATE, (state: ILobbyState) => {
        this.lobbyState.set(state);
      });

      this.socket.on(SOCKET_EVENTS.GAME_STATE, (state: IGameStateView) => {
        this.gameState.set(state);
      });

      this.socket.on(SOCKET_EVENTS.ROOM_CLOSED, (payload: IRoomClosedPayload) => {
        this.closedReason.set(payload.reason || 'Room closed');
        this.activeRoomCode = null;
        this.lobbyState.set(null);
        this.gameState.set(null);
      });

      this.socket.on(CLIENT_SOCKET_EVENTS.ERROR, (err: ISocketErrorPayload) => {
        this.lastError.set(err?.message || 'Unexpected socket error');
      });
    }

    this.socket.connect();
  }

  createRoom(): Promise<ICreateRoomAck> {
    this.closedReason.set(null);
    return this.emitWithAck<ICreateRoomAck>(
      SOCKET_EVENTS.ROOM_CREATE,
      {},
      'No response from server',
    );
  }

  declareUno(roomCode: string): void {
    this.lastError.set(null);
    this.socket?.emit(SOCKET_EVENTS.GAME_DECLARE_UNO, { roomCode: roomCode.toUpperCase() });
  }

  disconnect(): void {
    this.activeRoomCode = null;
    this.activeRoomHint.set(null);
    this.connected.set(false);
    this.lobbyState.set(null);
    this.gameState.set(null);
    this.lastError.set(null);
    this.closedReason.set(null);
    if (this.socket) {
      this.socket.disconnect();
      this.socket.removeAllListeners();
      this.socket = null;
    }
  }

  drawCard(roomCode: string): void {
    this.lastError.set(null);
    this.socket?.emit(SOCKET_EVENTS.GAME_DRAW_CARD, { roomCode: roomCode.toUpperCase() });
  }

  joinRoom(roomCode: string): Promise<IJoinRoomAck> {
    const code = roomCode.trim().toUpperCase();
    this.closedReason.set(null);
    return this.emitWithAck<IJoinRoomAck>(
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
    this.gameState.set(null);
    this.socket?.emit(SOCKET_EVENTS.ROOM_LEAVE, { roomCode: code });
  }

  passTurn(roomCode: string): void {
    this.lastError.set(null);
    this.socket?.emit(SOCKET_EVENTS.GAME_PASS_TURN, { roomCode: roomCode.toUpperCase() });
  }

  playCard(roomCode: string, cardId: string, chosenColor?: CardColor): void {
    this.lastError.set(null);
    this.socket?.emit(SOCKET_EVENTS.GAME_PLAY_CARD, {
      roomCode: roomCode.toUpperCase(),
      cardId,
      chosenColor,
    });
  }

  setActiveRoom(roomCode: string | null): void {
    this.activeRoomCode = roomCode ? roomCode.toUpperCase() : null;
  }

  setActiveRoomHint(activeRoom: IActiveRoomSummary | null): void {
    this.activeRoomHint.set(activeRoom);
  }

  setReady(roomCode: string, ready: boolean): void {
    this.socket?.emit(SOCKET_EVENTS.PLAYER_READY, { roomCode: roomCode.toUpperCase(), ready });
  }

  startGame(roomCode: string): void {
    this.lastError.set(null);
    this.socket?.emit(SOCKET_EVENTS.GAME_START, { roomCode: roomCode.toUpperCase() });
  }

  voteRematch(roomCode: string): void {
    this.lastError.set(null);
    this.socket?.emit(SOCKET_EVENTS.GAME_REMATCH, { roomCode: roomCode.toUpperCase() });
  }

  private emitWithAck<T extends ISocketAckBase>(
    event: string,
    payload: unknown,
    emptyMessage: string,
  ): Promise<T> {
    this.connect();
    return new Promise((resolve) => {
      const sock = this.socket!;
      const send = () => {
        sock.emit(event, payload, (ack: T) => {
          resolve(ack ?? ({ ok: false, message: emptyMessage } as T));
        });
      };

      if (sock.connected) {
        send();
      } else {
        sock.once(CLIENT_SOCKET_EVENTS.CONNECT, send);
        sock.once(CLIENT_SOCKET_EVENTS.CONNECT_ERROR, () => {
          resolve({ ok: false, message: 'Socket connection failed' } as T);
        });
      }
    });
  }
}
