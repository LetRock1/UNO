import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '@app/constants/api.constants';
import type { IRegisterResponse } from '@app/interfaces/auth.interface';
import { GameService } from '@app/services/game.service';
import { RoomService } from '@app/services/room.service';
import { SocketService } from '@app/services/socket.service';
import type { IActiveRoomSummary } from '@shared/interfaces/room.interface';
import type { IAuthResponse, IUserSummary } from '@shared/interfaces/users.interface';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly currentUser = signal<IUserSummary | null>(null);
  readonly initialized = signal(false);

  private readonly gameService = inject(GameService);
  private readonly http = inject(HttpClient);
  private hydratePromise: Promise<IUserSummary | null> | null = null;
  private readonly roomService = inject(RoomService);
  private readonly router = inject(Router);
  private readonly socketService = inject(SocketService);

  // Deduplicates concurrent hydrate calls across guards on initial page load
  async hydrate(): Promise<IUserSummary | null> {
    if (this.initialized()) {
      return this.currentUser();
    }
    if (!this.hydratePromise) {
      this.hydratePromise = this.fetchSession();
    }
    return this.hydratePromise;
  }

  async login(username: string, password: string): Promise<IAuthResponse> {
    const res = await firstValueFrom(
      this.http.post<IAuthResponse>(`${API_BASE_URL}/auth/login`, {
        username,
        password,
      }),
    );
    this.applySessionState(res.user, res.activeRoom);
    return res;
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post<{ ok: boolean }>(`${API_BASE_URL}/auth/logout`, {}));
    } catch {}
    this.currentUser.set(null);
    this.roomService.reset();
    this.gameService.reset();
    this.socketService.disconnect();
    try {
      await this.router.navigate(['/login']);
    } catch {}
  }

  async register(username: string, password: string): Promise<IRegisterResponse> {
    const res = await firstValueFrom(
      this.http.post<IRegisterResponse>(`${API_BASE_URL}/auth/register`, {
        username,
        password,
      }),
    );
    this.applySessionState(res.user, null);
    return res;
  }

  private applySessionState(
    user: IUserSummary | null,
    activeRoom: IActiveRoomSummary | null,
  ): void {
    this.currentUser.set(user);
    this.initialized.set(true);
    this.roomService.setActiveRoomHint(activeRoom);
    if (user) {
      this.socketService.connect();
    }
  }

  private async fetchSession(): Promise<IUserSummary | null> {
    try {
      const res = await firstValueFrom(this.http.get<IAuthResponse>(`${API_BASE_URL}/users/me`));
      this.applySessionState(res.user, res.activeRoom);
      return res.user;
    } catch {
      this.applySessionState(null, null);
      return null;
    } finally {
      this.hydratePromise = null;
    }
  }
}
