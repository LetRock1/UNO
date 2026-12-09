import { RoomStatus } from '@shared/enums/room-status.enum';
import type { IActiveRoomSummary } from '@shared/interfaces/room.interface';

export function getActiveRoomUrl(activeRoom: IActiveRoomSummary | null): string | null {
  if (!activeRoom) {
    return null;
  }
  return activeRoom.status === RoomStatus.ACTIVE
    ? `/game/${activeRoom.roomCode}`
    : `/lobby/${activeRoom.roomCode}`;
}
