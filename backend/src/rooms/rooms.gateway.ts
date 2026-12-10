import { UsePipes, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { SOCKET_EVENTS } from '../../../shared/constants/socket.constants';
import type { ICreateRoomAck, IJoinRoomAck } from '../../../shared/interfaces/room.interface';
import { extractAuthToken } from '../common/utils/token.util';
import { CatchUnoDto, PlayCardDto, PlayerReadyDto, RoomCodeDto } from './dto/room-ws.dto';
import type { ISocketDispatchPlan, ISocketUser } from './interfaces/room.interface';
import { RoomMatchService } from './room-match.service';
import { RoomService } from './room.service';

@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    exceptionFactory: (errors) => {
      const firstMessage = errors
        .flatMap((err) => Object.values(err.constraints ?? {}))
        .find((msg) => msg.length > 0);
      return new WsException(firstMessage || 'Invalid socket payload');
    },
  }),
)
@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN,
    credentials: true,
  },
})
export class RoomsGateway implements OnGatewayInit, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly roomService: RoomService,
    private readonly roomMatchService: RoomMatchService,
    private readonly jwtService: JwtService,
  ) {}

  afterInit(server: Server): void {
    this.roomService.setNotifier((plan) => this.dispatchPlan(plan));

    server.use((socket, next) => {
      try {
        const token = extractAuthToken({
          cookieHeader: socket.handshake.headers.cookie || '',
        });
        if (!token) {
          return next(new Error('Unauthorized'));
        }
        const payload = this.jwtService.verify<{ sub: string; username: string }>(token);
        socket.data.user = { id: payload.sub, username: payload.username } as ISocketUser;
        next();
      } catch {
        next(new Error('Unauthorized'));
      }
    });
  }

  handleDisconnect(client: Socket): void {
    const user = client.data?.user as ISocketUser | undefined;
    if (!user) return;

    const plan = this.roomService.handleSocketDisconnect(user.id, client.id);
    if (plan) {
      this.dispatchPlan(plan);
    }
  }

  @SubscribeMessage(SOCKET_EVENTS.ROOM_CREATE)
  handleCreateRoom(@ConnectedSocket() client: Socket): ICreateRoomAck {
    const user = client.data.user as ISocketUser;
    const ack = this.roomService.createRoom(user, client.id);
    if (ack.ok && ack.roomCode) {
      void client.join(ack.roomCode);
    }
    return ack;
  }

  @SubscribeMessage(SOCKET_EVENTS.ROOM_JOIN)
  handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: RoomCodeDto,
  ): IJoinRoomAck {
    const user = client.data.user as ISocketUser;
    const { ack, dispatch } = this.roomService.joinRoom(user, payload.roomCode, client.id);
    if (ack.ok && dispatch) {
      void client.join(payload.roomCode);
      this.dispatchPlan(dispatch);
    }
    return ack;
  }

  @SubscribeMessage(SOCKET_EVENTS.ROOM_LEAVE)
  async handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: RoomCodeDto,
  ): Promise<void> {
    const user = client.data.user as ISocketUser;
    try {
      await client.leave(payload.roomCode);
      const plan = await this.roomMatchService.leaveRoom(user, payload.roomCode);
      if (plan) {
        this.dispatchPlan(plan);
      }
    } catch (err: unknown) {
      this.emitSocketError(client, 'GAME_ERROR', err, 'Failed to leave room');
    }
  }

  @SubscribeMessage(SOCKET_EVENTS.PLAYER_READY)
  handlePlayerReady(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: PlayerReadyDto,
  ): void {
    const user = client.data.user as ISocketUser;
    const plan = this.roomService.setPlayerReady(user.id, payload.roomCode, payload.ready);
    if (plan) {
      this.dispatchPlan(plan);
    }
  }

  @SubscribeMessage(SOCKET_EVENTS.GAME_START)
  handleStartGame(@ConnectedSocket() client: Socket, @MessageBody() payload: RoomCodeDto): void {
    const user = client.data.user as ISocketUser;
    try {
      const plan = this.roomMatchService.startGame(user.id, payload.roomCode);
      this.dispatchPlan(plan);
    } catch (err: unknown) {
      this.emitSocketError(client, 'GAME_ERROR', err, 'Failed to start game');
    }
  }

  @SubscribeMessage(SOCKET_EVENTS.GAME_PLAY_CARD)
  async handlePlayCard(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: PlayCardDto,
  ): Promise<void> {
    const user = client.data.user as ISocketUser;
    try {
      const plan = await this.roomMatchService.playCard(
        user,
        payload.roomCode,
        payload.cardId,
        payload.chosenColor,
      );
      this.dispatchPlan(plan);
    } catch (err: unknown) {
      this.emitSocketError(client, 'INVALID_MOVE', err, 'Cannot play card');
    }
  }

  @SubscribeMessage(SOCKET_EVENTS.GAME_DRAW_CARD)
  handleDrawCard(@ConnectedSocket() client: Socket, @MessageBody() payload: RoomCodeDto): void {
    const user = client.data.user as ISocketUser;
    try {
      const plan = this.roomMatchService.drawCard(user, payload.roomCode);
      this.dispatchPlan(plan);
    } catch (err: unknown) {
      this.emitSocketError(client, 'INVALID_MOVE', err, 'Cannot draw card');
    }
  }

  @SubscribeMessage(SOCKET_EVENTS.GAME_PASS_TURN)
  handlePassTurn(@ConnectedSocket() client: Socket, @MessageBody() payload: RoomCodeDto): void {
    const user = client.data.user as ISocketUser;
    try {
      const plan = this.roomMatchService.passTurn(user, payload.roomCode);
      this.dispatchPlan(plan);
    } catch (err: unknown) {
      this.emitSocketError(client, 'INVALID_MOVE', err, 'Cannot pass turn');
    }
  }

  @SubscribeMessage(SOCKET_EVENTS.GAME_DECLARE_UNO)
  handleDeclareUno(@ConnectedSocket() client: Socket, @MessageBody() payload: RoomCodeDto): void {
    const user = client.data.user as ISocketUser;
    try {
      const plan = this.roomMatchService.declareUno(user, payload.roomCode);
      this.dispatchPlan(plan);
    } catch (err: unknown) {
      this.emitSocketError(client, 'UNO_ERROR', err, 'Cannot call UNO');
    }
  }

  @SubscribeMessage(SOCKET_EVENTS.GAME_CATCH_UNO)
  handleCatchUno(@ConnectedSocket() client: Socket, @MessageBody() payload: CatchUnoDto): void {
    const user = client.data.user as ISocketUser;
    try {
      const plan = this.roomMatchService.catchUno(user, payload.roomCode, payload.targetUserId);
      this.dispatchPlan(plan);
    } catch (err: unknown) {
      this.emitSocketError(client, 'UNO_ERROR', err, 'Cannot catch UNO');
    }
  }

  @SubscribeMessage(SOCKET_EVENTS.GAME_REMATCH)
  handleRematch(@ConnectedSocket() client: Socket, @MessageBody() payload: RoomCodeDto): void {
    const user = client.data.user as ISocketUser;
    try {
      const plan = this.roomMatchService.voteRematch(user.id, payload.roomCode);
      if (plan) {
        this.dispatchPlan(plan);
      }
    } catch (err: unknown) {
      this.emitSocketError(client, 'ROOM_ERROR', err, 'Cannot vote rematch');
    }
  }

  private dispatchPlan(plan: ISocketDispatchPlan): void {
    if (plan.closedRoom) {
      this.server.to(plan.closedRoom.roomCode).emit(SOCKET_EVENTS.ROOM_CLOSED, plan.closedRoom);
    }

    if (plan.lobbyRoom) {
      const state = this.roomService.buildLobbyState(plan.lobbyRoom);
      if (state) {
        this.server.to(plan.lobbyRoom).emit(SOCKET_EVENTS.LOBBY_STATE, state);
      }
    }

    if (plan.gameRoom) {
      const recipients = this.roomService.buildGameStateRecipients(plan.gameRoom);
      for (const recipient of recipients) {
        this.server.to(recipient.socketId).emit(SOCKET_EVENTS.GAME_STATE, recipient.state);
      }
    }
  }

  private emitSocketError(client: Socket, code: string, err: unknown, fallback: string): void {
    const message = err instanceof Error && err.message.trim().length > 0 ? err.message : fallback;
    client.emit('error', { code, message });
  }
}
