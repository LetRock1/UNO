import { Injectable, UnauthorizedException } from '@nestjs/common';
import { Op } from 'sequelize';
import { GamePlayer } from '../db/models/game-player.model';
import { Game } from '../db/models/game.model';
import { User } from '../db/models/user.model';
import { RoomService } from '../rooms/room.service';

@Injectable()
export class UsersService {
  constructor(private readonly roomService: RoomService) {}

  async getMe(userId: string) {
    const user = await User.findByPk(userId, {
      attributes: ['id', 'username', 'created_at'],
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const activeRoom = this.roomService.findActiveRoomByUserId(user.id);
    return {
      user: {
        id: user.id,
        username: user.username,
        createdAt: user.created_at,
      },
      activeRoom,
    };
  }

  async getHistory(userId: string) {
    const myEntries = await GamePlayer.findAll({
      where: { user_id: userId },
      include: [
        {
          model: Game,
          as: 'game',
          required: true,
          attributes: ['id', 'room_code', 'status', 'duration_seconds', 'finished_at', 'winner_user_id'],
          include: [
            {
              model: User,
              as: 'winner',
              attributes: ['id', 'username'],
            },
          ],
        },
      ],
      order: [[{ model: Game, as: 'game' }, 'finished_at', 'DESC']],
      limit: 20,
    });

    if (myEntries.length === 0) {
      return [];
    }

    const gameIds = myEntries.map((entry: any) => entry.game.id as string);
    const allParticipants = await GamePlayer.findAll({
      where: { game_id: { [Op.in]: gameIds } },
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'username'],
        },
      ],
    });

    const participantsByGame = new Map<
      string,
      Array<{ userId: string; username: string; result: string; cardsRemaining: number }>
    >();

    for (const row of allParticipants as any[]) {
      const list = participantsByGame.get(row.game_id) ?? [];
      list.push({
        userId: row.user_id,
        username: row.user?.username ?? 'Player',
        result: row.result,
        cardsRemaining: row.cards_remaining,
      });
      participantsByGame.set(row.game_id, list);
    }

    return myEntries.map((entry: any) => ({
      gameId: entry.game.id,
      roomCode: entry.game.room_code,
      status: entry.game.status,
      durationSeconds: entry.game.duration_seconds,
      finishedAt: entry.game.finished_at,
      winnerUsername: entry.game.winner?.username ?? null,
      myResult: entry.result,
      myCardsRemaining: entry.cards_remaining,
      players: participantsByGame.get(entry.game.id) ?? [],
    }));
  }

  async getStats(userId: string) {
    const rows = await GamePlayer.findAll({
      where: { user_id: userId },
      attributes: ['result'],
      include: [
        {
          model: Game,
          as: 'game',
          required: true,
          where: { status: { [Op.in]: ['completed', 'forfeit'] } },
          attributes: [],
        },
      ],
    });

    const gamesPlayed = rows.length;
    const gamesWon = rows.filter((r) => r.result === 'won').length;
    const gamesLost = gamesPlayed - gamesWon;
    const winPercentage = gamesPlayed > 0 ? Math.round((gamesWon / gamesPlayed) * 100) : 0;

    return {
      gamesPlayed,
      gamesWon,
      gamesLost,
      winPercentage,
    };
  }
}
