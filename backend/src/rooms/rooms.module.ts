import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { GamePlayer } from '../db/models/game-player.model';
import { Game } from '../db/models/game.model';
import { UnoModule } from '../uno/uno.module';
import { MatchPersistenceService } from './match-persistence.service';
import { RoomMatchService } from './room-match.service';
import { RoomTimeoutService } from './room-timeout.service';
import { RoomService } from './room.service';
import { RoomsGateway } from './rooms.gateway';

@Module({
  imports: [UnoModule, SequelizeModule.forFeature([Game, GamePlayer])],
  providers: [
    MatchPersistenceService,
    RoomMatchService,
    RoomService,
    RoomTimeoutService,
    RoomsGateway,
  ],
  exports: [RoomService],
})
export class RoomsModule {}
