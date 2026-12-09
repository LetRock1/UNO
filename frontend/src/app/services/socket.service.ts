import { Injectable, signal } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import type { CardColor } from '@shared/enums/card-color.enum';
import type {
  ICreateRoomAck,
  IGameStateView,
  IJoinRoomAck,
  ILobbyState,
  IRoomClosedPayload,
} from '@shared/interfaces/room.interface';
import { environment } from '@env/environment';

@Injectable({ providedIn: 'root' })
export class SocketService {
  readonly closedReason = signal<string | null>(null);
  readonly connected = signal(false);
  readonly gameState = signal<IGameStateView | null>(null);
  readonly lastError = signal<string | null>(null);
  readonly lobbyState = signal<ILobbyState | null>(null);

  private activeRoomCode: string | null = null;
  private socket: Socket | null = null;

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
      this.socket.on('connect', () => {
        this.connected.set(true);
        if (this.activeRoomCode) {
          void this.joinRoom(this.activeRoomCode);
        }
      });

      this.socket.on('disconnect', () => {
        this.connected.set(false);
      });

      this.socket.on('lobby:state', (state: ILobbyState) => {
        this.lobbyState.set(state);
      });

      this.socket.on('game:state', (state: IGameStateView) => {
        this.gameState.set(state);
      });

      this.socket.on('room:closed', (payload: IRoomClosedPayload) => {
        this.closedReason.set(payload.reason || 'Room closed');
        this.activeRoomCode = null;
        this.lobbyState.set(null);
        this.gameState.set(null);
      });

      this.socket.on('error', (err: { code?: string; message?: string }) => {
        this.lastError.set(err?.message || 'Unexpected socket error');
      });
    }

    this.socket.connect();
  }

  disconnect(): void {
    this.activeRoomCode = null;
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

  setActiveRoom(roomCode: string | null): void {
    this.activeRoomCode = roomCode ? roomCode.toUpperCase() : null;
  }

  clearError(): void {
    this.lastError.set(null);
  }

  createRoom(): Promise<ICreateRoomAck> {
    this.closedReason.set(null);
    return this.emitWithAck<ICreateRoomAck>('room:create', {}, 'No response from server');
  }

  joinRoom(roomCode: string): Promise<IJoinRoomAck> {
    const code = roomCode.trim().toUpperCase();
    this.closedReason.set(null);
    return this.emitWithAck<IJoinRoomAck>(
      'room:join',
      { roomCode: code },
      'No response from server',
    );
  }

  leaveRoom(roomCode: string): void {
    const code = roomCode.trim().toUpperCase();
    this.activeRoomCode = null;
    this.lobbyState.set(null);
    this.gameState.set(null);
    this.socket?.emit('room:leave', { roomCode: code });
  }

  setReady(roomCode: string, ready: boolean): void {
    this.socket?.emit('player:ready', { roomCode: roomCode.toUpperCase(), ready });
  }

  startGame(roomCode: string): void {
    this.lastError.set(null);
    this.socket?.emit('game:start', { roomCode: roomCode.toUpperCase() });
  }

  playCard(roomCode: string, cardId: string, chosenColor?: CardColor): void {
    this.lastError.set(null);
    this.socket?.emit('game:play-card', {
      roomCode: roomCode.toUpperCase(),
      cardId,
      chosenColor,
    });
  }

  drawCard(roomCode: string): void {
    this.lastError.set(null);
    this.socket?.emit('game:draw-card', { roomCode: roomCode.toUpperCase() });
  }

  passTurn(roomCode: string): void {
    this.lastError.set(null);
    this.socket?.emit('game:pass-turn', { roomCode: roomCode.toUpperCase() });
  }

  declareUno(roomCode: string): void {
    this.lastError.set(null);
    this.socket?.emit('game:declare-uno', { roomCode: roomCode.toUpperCase() });
  }

  catchUno(roomCode: string, targetUserId: string): void {
    this.lastError.set(null);
    this.socket?.emit('game:catch-uno', {
      roomCode: roomCode.toUpperCase(),
      targetUserId,
    });
  }

  voteRematch(roomCode: string): void {
    this.lastError.set(null);
    this.socket?.emit('game:rematch', { roomCode: roomCode.toUpperCase() });
  }

  private emitWithAck<T extends { ok: boolean; message?: string }>(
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
        sock.once('connect', send);
        sock.once('connect_error', () => {
          resolve({ ok: false, message: 'Socket connection failed' } as T);
        });
      }
    });
  }
}
