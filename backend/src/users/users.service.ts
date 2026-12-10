import { HttpException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { col, fn, Op } from 'sequelize';
import { GamePlayerResult } from '../../../shared/enums/game-player-result.enum';
import { GameStatus } from '../../../shared/enums/game-status.enum';
import type {
  IGameHistoryItem,
  IGameHistoryPlayer,
  IPaginatedHistoryResponse,
  IUserStatsResponse,
} from '../../../shared/interfaces/users.interface';
import { GamePlayer } from '../db/models/game-player.model';
import { Game } from '../db/models/game.model';
import { User } from '../db/models/user.model';
import { RoomService } from '../rooms/room.service';
import type { IRawStatsCountRow, IUserMeResponse } from './interfaces/users.interface';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(User) private readonly userModel: typeof User,
    @InjectModel(GamePlayer) private readonly gamePlayerModel: typeof GamePlayer,
    private readonly roomService: RoomService,
  ) {}

  async getMe(userId: string): Promise<IUserMeResponse> {
    try {
      const user = await this.userModel.findByPk(userId, {
        attributes: ['id', 'username', 'createdAt'],
      });
      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      const activeRoom = this.roomService.findActiveRoomByUserId(user.id);
      return {
        user: {
          id: user.id,
          username: user.username,
          createdAt: user.createdAt,
        },
        activeRoom,
      };
    } catch (err: unknown) {
      if (!(err instanceof HttpException)) {
        this.logger.error(
          'Failed to fetch user profile',
          err instanceof Error ? err.stack : String(err),
        );
      }
      throw err;
    }
  }

  async getHistory(
    userId: string,
    page: number,
    limit: number,
  ): Promise<IPaginatedHistoryResponse> {
    try {
      const offset = (page - 1) * limit;

      const { rows: myEntries, count } = await this.gamePlayerModel.findAndCountAll({
        where: { userId },
        include: [
          {
            model: Game,
            as: 'game',
            required: true,
            attributes: ['id', 'roomCode', 'status', 'startedAt', 'finishedAt'],
          },
        ],
        order: [[{ model: Game, as: 'game' }, 'finishedAt', 'DESC']],
        limit,
        offset,
      });

      if (myEntries.length === 0) {
        return { items: [], total: count, page, limit };
      }

      const gameIds = myEntries.map((entry) => entry.game.id);
      const allParticipants = await this.gamePlayerModel.findAll({
        where: { gameId: { [Op.in]: gameIds } },
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'username'],
          },
        ],
      });

      const participantsByGame = this.groupParticipantsByGame(allParticipants);
      const items = this.mapHistoryItems(myEntries, participantsByGame);

      return { items, total: count, page, limit };
    } catch (err: unknown) {
      this.logger.error(
        'Failed to load match history',
        err instanceof Error ? err.stack : String(err),
      );
      throw err;
    }
  }

  private groupParticipantsByGame(
    allParticipants: GamePlayer[],
  ): Map<string, IGameHistoryPlayer[]> {
    const participantsByGame = new Map<string, IGameHistoryPlayer[]>();
    for (const row of allParticipants) {
      const list = participantsByGame.get(row.gameId) ?? [];
      list.push({
        userId: row.userId,
        username: row.user?.username ?? 'Player',
        result: row.result,
        cardsRemaining: row.cardsRemaining,
      });
      participantsByGame.set(row.gameId, list);
    }
    return participantsByGame;
  }

  private mapHistoryItems(
    myEntries: GamePlayer[],
    participantsByGame: Map<string, IGameHistoryPlayer[]>,
  ): IGameHistoryItem[] {
    return myEntries.map((entry) => {
      const participants = participantsByGame.get(entry.game.id) ?? [];
      const winner = participants.find((p) => p.result === GamePlayerResult.WON);
      const durationSeconds = Math.max(
        0,
        Math.round((entry.game.finishedAt.getTime() - entry.game.startedAt.getTime()) / 1000),
      );
      return {
        gameId: entry.game.id,
        roomCode: entry.game.roomCode,
        status: entry.game.status,
        durationSeconds,
        finishedAt: entry.game.finishedAt,
        winnerUsername: winner?.username ?? null,
        myResult: entry.result,
        myCardsRemaining: entry.cardsRemaining,
        players: participants,
      };
    });
  }

  // Aggregate win/loss counts directly in SQL for completed and forfeit matches (exclude cancelled)
  async getStats(userId: string): Promise<IUserStatsResponse> {
    try {
      const grouped = (await this.gamePlayerModel.findAll({
        where: { userId },
        attributes: ['result', [fn('COUNT', col('GamePlayer.game_id')), 'count']],
        include: [
          {
            model: Game,
            as: 'game',
            required: true,
            where: { status: { [Op.in]: [GameStatus.COMPLETED, GameStatus.FORFEIT] } },
            attributes: [],
          },
        ],
        group: ['GamePlayer.result'],
        raw: true,
      })) as unknown as IRawStatsCountRow[];

      let gamesPlayed = 0;
      let gamesWon = 0;
      for (const row of grouped) {
        const rowCount = Number.parseInt(row.count, 10) || 0;
        gamesPlayed += rowCount;
        if (row.result === GamePlayerResult.WON) {
          gamesWon += rowCount;
        }
      }

      const gamesLost = gamesPlayed - gamesWon;
      const winPercentage = gamesPlayed > 0 ? Math.round((gamesWon / gamesPlayed) * 100) : 0;

      return {
        gamesPlayed,
        gamesWon,
        gamesLost,
        winPercentage,
      };
    } catch (err: unknown) {
      this.logger.error(
        'Failed to compute user stats',
        err instanceof Error ? err.stack : String(err),
      );
      throw err;
    }
  }
}
