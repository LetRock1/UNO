import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { GamePlayerResult } from '../../../shared/enums/game-player-result.enum';
import { GameStatus } from '../../../shared/enums/game-status.enum';
import { RoomStatus } from '../../../shared/enums/room-status.enum';
import { GamePlayer } from '../db/models/game-player.model';
import { Game } from '../db/models/game.model';
import type { IGameState } from '../uno/interfaces/uno.interface';
import type {
  IFinalizedMatchTiming,
  IGamePlayerBulkRow,
  IRoomSession,
} from './interfaces/room.interface';

@Injectable()
export class MatchPersistenceService {
  private readonly logger = new Logger(MatchPersistenceService.name);

  constructor(
    @InjectModel(Game) private readonly gameModel: typeof Game,
    @InjectModel(GamePlayer) private readonly gamePlayerModel: typeof GamePlayer,
    private readonly sequelize: Sequelize,
  ) {}

  async persistMatch(room: IRoomSession, game: IGameState, status: GameStatus): Promise<void> {
    if (room.isPersisted) {
      return;
    }
    if (status !== GameStatus.CANCELLED && !game.winnerId) {
      return;
    }

    try {
      const { startedAt, finishedAt } = this.finalizeRoomMatch(room, game, status);
      await this.saveMatchToDatabase(room, game, status, startedAt, finishedAt);
    } catch (err: unknown) {
      this.logger.error('Failed to persist match', err instanceof Error ? err.stack : String(err));
    }
  }

  private finalizeRoomMatch(
    room: IRoomSession,
    game: IGameState,
    status: GameStatus,
  ): IFinalizedMatchTiming {
    room.isPersisted = true;
    room.turnTimeout = null;

    const finishedAt = new Date();
    const startedAt = room.startedAt ?? finishedAt;
    const durationSeconds = Math.max(
      0,
      Math.round((finishedAt.getTime() - startedAt.getTime()) / 1000),
    );

    room.status = RoomStatus.FINISHED;
    if (status === GameStatus.CANCELLED) {
      room.result = null;
    } else {
      const winnerUsername = room.seats.get(game.winnerId!)?.username ?? 'Winner';
      room.result = {
        winnerUserId: game.winnerId!,
        winnerUsername,
        status: status === GameStatus.FORFEIT ? GameStatus.FORFEIT : GameStatus.COMPLETED,
        durationSeconds,
      };
    }

    return { startedAt, finishedAt, durationSeconds };
  }

  private async saveMatchToDatabase(
    room: IRoomSession,
    game: IGameState,
    status: GameStatus,
    startedAt: Date,
    finishedAt: Date,
  ): Promise<void> {
    const seenUserIds = new Set<string>();
    const playerRows: IGamePlayerBulkRow[] = [];

    // Wrap Game + GamePlayer inserts in one transaction so partial match records never persist
    try {
      await this.sequelize.transaction(async (transaction) => {
        const createdGame = await this.gameModel.create(
          {
            roomCode: room.roomCode,
            status,
            startedAt,
            finishedAt,
          },
          { transaction },
        );

        for (const player of game.players) {
          if (seenUserIds.has(player.id)) continue;
          seenUserIds.add(player.id);
          playerRows.push({
            gameId: createdGame.id,
            userId: player.id,
            result:
              status === GameStatus.CANCELLED
                ? null
                : player.id === game.winnerId
                  ? GamePlayerResult.WON
                  : GamePlayerResult.LOST,
            cardsRemaining: player.hand.length,
          });
        }

        for (const forfeited of room.forfeitedPlayers) {
          if (seenUserIds.has(forfeited.userId)) continue;
          seenUserIds.add(forfeited.userId);
          playerRows.push({
            gameId: createdGame.id,
            userId: forfeited.userId,
            result: status === GameStatus.CANCELLED ? null : GamePlayerResult.LOST,
            cardsRemaining: forfeited.cardsRemaining,
          });
        }

        await this.gamePlayerModel.bulkCreate(playerRows, { transaction });
      });
    } catch (err: unknown) {
      this.logger.error('Failed to persist match', err instanceof Error ? err.stack : String(err));
    }
  }
}
