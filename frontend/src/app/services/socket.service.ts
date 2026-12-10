import { Injectable, signal } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { CLIENT_SOCKET_EVENTS } from '@app/constants/api.constants';
import { environment } from '@env/environment';
import type { ISocketAckBase } from '@shared/interfaces/room.interface';

@Injectable({ providedIn: 'root' })
export class SocketService {
  readonly connected = signal(false);

  private readonly listeners = new Map<string, Array<(payload: unknown) => void>>();
  private readonly reconnectCallbacks: Array<() => void> = [];
  private socket: Socket | null = null;

  connect(): void {
    if (this.socket?.connected) {
      return;
    }

    if (!this.socket) {
      this.initializeSocket();
    }

    this.socket?.connect();
  }

  disconnect(): void {
    this.connected.set(false);
    if (this.socket) {
      this.socket.disconnect();
      this.socket.removeAllListeners();
      this.socket = null;
    }
  }

  emit(event: string, payload?: unknown): void {
    this.socket?.emit(event, payload);
  }

  emitWithAck<T extends ISocketAckBase>(
    event: string,
    payload: unknown,
    emptyMessage: string,
  ): Promise<T> {
    this.connect();
    return new Promise((resolve) => {
      const sock = this.socket;
      if (!sock) {
        resolve({ ok: false, message: 'Socket connection failed' } as T);
        return;
      }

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

  on<T>(event: string, handler: (payload: T) => void): void {
    const wrapped = (payload: unknown) => handler(payload as T);
    const handlers = this.listeners.get(event) ?? [];
    handlers.push(wrapped);
    this.listeners.set(event, handlers);
    this.socket?.on(event, wrapped);
  }

  onConnect(callback: () => void): void {
    this.reconnectCallbacks.push(callback);
  }

  private initializeSocket(): void {
    const sock = io(environment.apiUrl, {
      withCredentials: true,
      autoConnect: false,
    });

    sock.on(CLIENT_SOCKET_EVENTS.CONNECT, () => {
      this.connected.set(true);
      for (const callback of this.reconnectCallbacks) {
        callback();
      }
    });

    sock.on(CLIENT_SOCKET_EVENTS.DISCONNECT, () => {
      this.connected.set(false);
    });

    for (const [event, handlers] of this.listeners.entries()) {
      for (const handler of handlers) {
        sock.on(event, handler);
      }
    }

    this.socket = sock;
  }
}
