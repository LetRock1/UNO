import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '@app/services/auth.service';
import { getActiveRoomUrl } from '@app/utils/room-route.util';

export const authGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.initialized()) {
    await authService.hydrate();
  }

  if (!authService.currentUser()) {
    return router.createUrlTree(['/login']);
  }

  const activeRoomUrl = getActiveRoomUrl(authService.activeRoom());
  if (activeRoomUrl && !state.url.startsWith(activeRoomUrl)) {
    return router.createUrlTree([activeRoomUrl]);
  }

  return true;
};
