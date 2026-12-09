import {
  Column,
  CreatedAt,
  DataType,
  HasMany,
  Model,
  Table,
  UpdatedAt,
} from 'sequelize-typescript';
import type { IUser, UserCreationAttributes } from '../interfaces/db.interface';
import { GamePlayer } from './game-player.model';

@Table({
  tableName: 'users',
  underscored: true,
  timestamps: true,
})
export class User extends Model<IUser, UserCreationAttributes> implements IUser {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true })
  id: string;

  @Column({ type: DataType.STRING(50), allowNull: false, unique: true })
  username: string;

  @Column({ field: 'password_hash', type: DataType.STRING(255), allowNull: false })
  passwordHash: string;

  @CreatedAt
  @Column({ field: 'created_at', type: DataType.DATE, allowNull: false })
  createdAt: Date;

  @UpdatedAt
  @Column({ field: 'updated_at', type: DataType.DATE, allowNull: false })
  updatedAt: Date;

  @HasMany(() => GamePlayer, { as: 'gamePlayers' })
  gamePlayers: GamePlayer[];
}
