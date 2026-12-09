import { Column, DataType, HasMany, Model, Table } from 'sequelize-typescript';
import { GameStatus } from '../../../../shared/enums/game-status.enum';
import type { GameCreationAttributes, IGame } from '../interfaces/db.interface';
import { GamePlayer } from './game-player.model';

@Table({
  tableName: 'games',
  underscored: true,
  timestamps: false,
})
export class Game extends Model<IGame, GameCreationAttributes> implements IGame {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true })
  id: string;

  @Column({ field: 'room_code', type: DataType.STRING(6), allowNull: false })
  roomCode: string;

  @Column({ type: DataType.ENUM(...Object.values(GameStatus)), allowNull: false })
  status: GameStatus;

  @Column({ field: 'started_at', type: DataType.DATE, allowNull: false })
  startedAt: Date;

  @Column({ field: 'finished_at', type: DataType.DATE, allowNull: false })
  finishedAt: Date;

  @HasMany(() => GamePlayer, { as: 'players' })
  players: GamePlayer[];
}
