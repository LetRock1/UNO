import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { GamePlayer } from '../db/models/game-player.model';
import { Game } from '../db/models/game.model';
import { User } from '../db/models/user.model';
import { RoomsModule } from '../rooms/rooms.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [RoomsModule, SequelizeModule.forFeature([User, Game, GamePlayer])],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
