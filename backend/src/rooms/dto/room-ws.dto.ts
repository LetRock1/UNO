import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { CardColor } from '../../../../shared/enums/card-color.enum';
import type {
  ICatchUnoPayload,
  IPlayCardPayload,
  IPlayerReadyPayload,
  IRoomCodePayload,
} from '../../../../shared/interfaces/room.interface';

export class RoomCodeDto implements IRoomCodePayload {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : ''))
  @IsString()
  @IsNotEmpty({ message: 'Room code is required' })
  roomCode!: string;
}

export class PlayerReadyDto extends RoomCodeDto implements IPlayerReadyPayload {
  @IsBoolean()
  ready!: boolean;
}

export class PlayCardDto extends RoomCodeDto implements IPlayCardPayload {
  @IsString()
  @IsNotEmpty({ message: 'Card ID is required' })
  cardId!: string;

  @IsOptional()
  @IsEnum(CardColor)
  chosenColor?: CardColor;
}

export class CatchUnoDto extends RoomCodeDto implements ICatchUnoPayload {
  @IsString()
  @IsNotEmpty({ message: 'Target user ID is required' })
  targetUserId!: string;
}
