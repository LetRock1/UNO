import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { GamePlayer } from './models/game-player.model';
import { Game } from './models/game.model';
import { User } from './models/user.model';

@Module({
  imports: [
    SequelizeModule.forRootAsync({
      useFactory: () => {
        const useSsl =
          process.env.DB_SSL === 'true' ||
          (process.env.NODE_ENV === 'production' && process.env.DB_SSL !== 'false');

        return {
          dialect: 'postgres',
          host: process.env.DB_HOST,
          port: Number(process.env.DB_PORT),
          username: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
          database: process.env.DB_NAME,
          models: [User, Game, GamePlayer],
          logging: false,
          ...(useSsl
            ? { dialectOptions: { ssl: { require: true, rejectUnauthorized: false } } }
            : {}),
        };
      },
    }),
  ],
})
export class DatabaseModule {}
