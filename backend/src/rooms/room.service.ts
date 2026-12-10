import { Injectable } from '@nestjs/common';
import { MAX_UNO_PLAYERS, MIN_UNO_PLAYERS } from '../../../shared/constants/uno.constants';
import { RoomStatus } from '../../../shared/enums/room-status.enum';
import type {
  IActiveRoomSummary,
  ICreateRoomAck,
  ILobbyState,
} from '../../../shared/interfaces/room.interface';
import { UnoService } from '../uno/uno.service';
import {
  buildGameStateRecipientsView,
  buildLobbyStateView,
  generateUniqueRoomCode,
  hasConnectedRoomPlayer,
  transferRoomHostIfNeeded,
} from './helpers/room.helper';
import type {
  IGameStateRecipient,
  IJoinRoomOutcome,
  IRoomSeat,
  IRoomSession,
  ISocketDispatchPlan,
  ISocketUser,
} from './interfaces/room.interface';

@Injectable()
export class RoomService {
  private readonly rooms = new Map<string, IRoomSession>();
  private notifier: ((plan: ISocketDispatchPlan) => void) | null = null;

  constructor(private readonly unoService: UnoService) {}

  setNotifier(notifier: (plan: ISocketDispatchPlan) => void): void {
    this.notifier = notifier;
  }

  emitPlan(plan: ISocketDispatchPlan): void {
    this.notifier?.(plan);
  }

  getRoomEntries(): Array<[string, IRoomSession]> {
    return Array.from(this.rooms.entries());
  }

  getRoom(roomCode: string): IRoomSession | undefined {
    return this.rooms.get(roomCode.trim().toUpperCase());
  }

  createRoom(user: ISocketUser, socketId: string): ICreateRoomAck {
    const existing = this.findActiveRoomByUserId(user.id);
    if (existing) {
      return { ok: false, message: `Already in active room ${existing.roomCode}` };
    }

    const roomCode = generateUniqueRoomCode(this.rooms);
    const seats = new Map<string, IRoomSeat>();
    seats.set(user.id, {
      userId: user.id,
      username: user.username,
      socketId,
      ready: true,
      connected: true,
      disconnectedAt: null,
    });

    this.rooms.set(roomCode, {
      roomCode,
      hostUserId: user.id,
      status: RoomStatus.WAITING,
      seats,
      forfeitedPlayers: [],
      rematchVotes: new Set<string>(),
      startedAt: null,
      isPersisted: false,
      lastEvent: null,
      lastAction: null,
      actionSeq: 0,
      turnTimeout: null,
      result: null,
    });

    return { ok: true, roomCode };
  }

  findActiveRoomByUserId(userId: string): IActiveRoomSummary | null {
    for (const room of this.rooms.values()) {
      if (
        (room.status === RoomStatus.WAITING || room.status === RoomStatus.ACTIVE) &&
        room.seats.has(userId)
      ) {
        return { roomCode: room.roomCode, status: room.status };
      }
    }
    return null;
  }

  joinRoom(user: ISocketUser, roomCode: string, socketId: string): IJoinRoomOutcome {
    const room = this.getRoom(roomCode);
    if (!room) {
      return { ack: { ok: false, message: 'Room not found' } };
    }

    const existingSeat = room.seats.get(user.id);
    if (existingSeat) {
      existingSeat.socketId = socketId;
      existingSeat.connected = true;
      existingSeat.disconnectedAt = null;
      return {
        ack: { ok: true, status: room.status },
        dispatch:
          room.status === RoomStatus.WAITING
            ? { lobbyRoom: room.roomCode }
            : { gameRoom: room.roomCode },
      };
    }

    const activeOther = this.findActiveRoomByUserId(user.id);
    if (activeOther && activeOther.roomCode !== room.roomCode) {
      return {
        ack: { ok: false, message: `You are already in room ${activeOther.roomCode}` },
      };
    }
    if (room.status !== RoomStatus.WAITING) {
      return { ack: { ok: false, message: 'Game has already started' } };
    }
    if (room.seats.size >= MAX_UNO_PLAYERS) {
      return { ack: { ok: false, message: `Room is full (max ${MAX_UNO_PLAYERS} players)` } };
    }

    room.seats.set(user.id, {
      userId: user.id,
      username: user.username,
      socketId,
      ready: false,
      connected: true,
      disconnectedAt: null,
    });

    return {
      ack: { ok: true, status: room.status },
      dispatch: { lobbyRoom: room.roomCode },
    };
  }

  handleSocketDisconnect(userId: string, socketId: string): ISocketDispatchPlan | null {
    const room = this.findRoomByUserId(userId);
    const seat = room?.seats.get(userId);
    if (!room || !seat) return null;

    // Stale Socket Guard: ignore late disconnect from an older tab after fast refresh
    if (seat.socketId !== socketId) return null;

    if (room.status === RoomStatus.FINISHED) {
      // Remove disconnected post-game players immediately so rematch is never blocked
      room.seats.delete(userId);
      room.rematchVotes.delete(userId);
      transferRoomHostIfNeeded(room, userId);

      if (room.seats.size < MIN_UNO_PLAYERS || !hasConnectedRoomPlayer(room)) {
        const closedRoom = { roomCode: room.roomCode, reason: 'All other players left the room.' };
        this.deleteRoom(room.roomCode);
        return { closedRoom };
      }
      return { gameRoom: room.roomCode };
    }

    seat.connected = false;
    seat.socketId = null;
    seat.disconnectedAt = Date.now();

    return room.status === RoomStatus.WAITING
      ? { lobbyRoom: room.roomCode }
      : { gameRoom: room.roomCode };
  }

  setPlayerReady(userId: string, roomCode: string, ready: boolean): ISocketDispatchPlan | null {
    const room = this.getRoom(roomCode);
    const seat = room?.seats.get(userId);
    if (!room || room.status !== RoomStatus.WAITING || !seat) return null;

    seat.ready = room.hostUserId === userId ? true : ready;
    return { lobbyRoom: room.roomCode };
  }

  buildLobbyState(roomCode: string): ILobbyState | null {
    const room = this.getRoom(roomCode);
    return room ? buildLobbyStateView(room) : null;
  }

  buildGameStateRecipients(roomCode: string): IGameStateRecipient[] {
    const room = this.getRoom(roomCode);
    const game = room ? this.unoService.getGame(room.roomCode) : undefined;
    return room && game ? buildGameStateRecipientsView(room, game) : [];
  }

  deleteRoom(roomCode: string): void {
    const normalized = roomCode.trim().toUpperCase();
    this.rooms.delete(normalized);
    this.unoService.deleteGame(normalized);
  }

  private findRoomByUserId(userId: string): IRoomSession | null {
    for (const room of this.rooms.values()) {
      if (room.seats.has(userId)) {
        return room;
      }
    }
    return null;
  }
}
