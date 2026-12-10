import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '@app/services/auth.service';
import { SocketService } from '@app/services/socket.service';
import { getActiveRoomUrl } from '@app/utils/room-route.util';

export const guestGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const socketService = inject(SocketService);
  const router = inject(Router);

  if (!authService.initialized()) {
    await authService.hydrate();
  }

  if (authService.currentUser()) {
    return router.createUrlTree([getActiveRoomUrl(socketService.activeRoomHint()) ?? '/home']);
  }

  return true;
};
