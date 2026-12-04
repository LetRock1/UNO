import { ConflictException, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RoomService } from './room.service';

@Controller('api/rooms')
export class RoomsController {
  constructor(private readonly roomService: RoomService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  createRoom(@Req() req: any) {
    const user = req.user as { id: string; username: string };
    const existing = this.roomService.findActiveRoomByUserId(user.id);
    if (existing) {
      throw new ConflictException(`Already in active room ${existing.roomCode}`);
    }

    const room = this.roomService.createRoom(user.id, user.username);
    return { roomCode: room.roomCode };
  }
}
