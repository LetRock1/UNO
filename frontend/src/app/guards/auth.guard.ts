import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '@app/services/auth.service';
import { RoomService } from '@app/services/room.service';
import { getActiveRoomUrl } from '@app/utils/room-route.util';

export const authGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  const roomService = inject(RoomService);
  const router = inject(Router);

  try {
    if (!authService.initialized()) {
      await authService.hydrate();
    }
  } catch {
    return router.createUrlTree(['/login']);
  }

  if (!authService.currentUser()) {
    return router.createUrlTree(['/login']);
  }

  const activeRoomUrl = getActiveRoomUrl(roomService.activeRoomHint());
  if (activeRoomUrl && !state.url.startsWith(activeRoomUrl)) {
    return router.createUrlTree([activeRoomUrl]);
  }

  return true;
};
