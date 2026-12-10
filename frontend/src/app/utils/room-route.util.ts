import { RoomStatus } from '@shared/enums/room-status.enum';
import type { IActiveRoomSummary } from '@shared/interfaces/room.interface';

export function getRoomRouteByStatus(roomCode: string, status?: RoomStatus): string {
  if (status === RoomStatus.ACTIVE || status === RoomStatus.FINISHED) {
    return `/game/${roomCode}`;
  }
  return `/lobby/${roomCode}`;
}

export function getActiveRoomUrl(activeRoom: IActiveRoomSummary | null): string | null {
  if (!activeRoom) {
    return null;
  }
  return getRoomRouteByStatus(activeRoom.roomCode, activeRoom.status);
}
