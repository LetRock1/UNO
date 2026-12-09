import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from 'sequelize-typescript';
import { GamePlayerResult } from '../../../../shared/enums/game-player-result.enum';
import type { GamePlayerCreationAttributes, IGamePlayer } from '../interfaces/db.interface';
import { Game } from './game.model';
import { User } from './user.model';

@Table({
  tableName: 'game_players',
  underscored: true,
  timestamps: false,
  indexes: [{ fields: ['user_id'] }],
})
export class GamePlayer
  extends Model<IGamePlayer, GamePlayerCreationAttributes>
  implements IGamePlayer
{
  @PrimaryKey
  @ForeignKey(() => Game)
  @Column({ field: 'game_id', type: DataType.UUID, allowNull: false })
  gameId: string;

  @PrimaryKey
  @ForeignKey(() => User)
  @Column({ field: 'user_id', type: DataType.UUID, allowNull: false })
  userId: string;

  @Column({ type: DataType.ENUM(...Object.values(GamePlayerResult)), allowNull: true })
  result: GamePlayerResult | null;

  @Column({ field: 'cards_remaining', type: DataType.INTEGER, allowNull: false })
  cardsRemaining: number;

  @BelongsTo(() => Game, { as: 'game' })
  game: Game;

  @BelongsTo(() => User, { as: 'user' })
  user: User;
}
