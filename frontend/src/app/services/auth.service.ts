import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  ActiveRoom,
  AuthResponse,
  PaginatedHistoryResponse,
  User,
  UserStats,
} from '@app/models/uno.models';
import { SocketService } from '@app/services/socket.service';
import { environment } from '@env/environment';

const API_BASE = `${environment.apiUrl}/api`;
const ACCESS_TOKEN_KEY = 'access_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly activeRoom = signal<ActiveRoom | null>(null);
  readonly currentUser = signal<User | null>(null);
  readonly initialized = signal(false);

  private hydratePromise: Promise<User | null> | null = null;
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly socketService = inject(SocketService);

  // Reuses a single HTTP request across concurrent guard checks on initial load
  async hydrate(): Promise<User | null> {
    if (this.initialized()) {
      return this.currentUser();
    }
    if (this.hydratePromise) {
      return this.hydratePromise;
    }

    this.hydratePromise = firstValueFrom(this.http.get<AuthResponse>(`${API_BASE}/users/me`))
      .then((res) => {
        this.currentUser.set(res.user);
        this.activeRoom.set(res.activeRoom);
        this.initialized.set(true);
        this.socketService.connect();
        return res.user;
      })
      .catch(() => {
        sessionStorage.removeItem(ACCESS_TOKEN_KEY);
        this.currentUser.set(null);
        this.activeRoom.set(null);
        this.initialized.set(true);
        return null;
      })
      .finally(() => {
        this.hydratePromise = null;
      });

    return this.hydratePromise;
  }

  async register(username: string, password: string): Promise<{ user: User; token?: string }> {
    const res = await firstValueFrom(
      this.http.post<{ user: User; token?: string }>(`${API_BASE}/auth/register`, {
        username,
        password,
      }),
    );
    // Persist fallback Bearer token in sessionStorage for cross-origin REST/Socket requests
    if (res.token) {
      sessionStorage.setItem(ACCESS_TOKEN_KEY, res.token);
    }
    this.currentUser.set(res.user);
    this.activeRoom.set(null);
    this.initialized.set(true);
    this.socketService.connect();
    return res;
  }

  async login(username: string, password: string): Promise<AuthResponse & { token?: string }> {
    const res = await firstValueFrom(
      this.http.post<AuthResponse & { token?: string }>(`${API_BASE}/auth/login`, {
        username,
        password,
      }),
    );
    // Persist fallback Bearer token in sessionStorage for cross-origin REST/Socket requests
    if (res.token) {
      sessionStorage.setItem(ACCESS_TOKEN_KEY, res.token);
    }
    this.currentUser.set(res.user);
    this.activeRoom.set(res.activeRoom);
    this.initialized.set(true);
    this.socketService.connect();
    return res;
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post<{ ok: boolean }>(`${API_BASE}/auth/logout`, {}));
    } catch {
      // Clear local session state even if server logout fails
    }
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    this.currentUser.set(null);
    this.activeRoom.set(null);
    this.socketService.disconnect();
    await this.router.navigate(['/login']);
  }

  clearActiveRoom(): void {
    this.activeRoom.set(null);
  }

  createRoom(): Promise<{ roomCode: string }> {
    return firstValueFrom(this.http.post<{ roomCode: string }>(`${API_BASE}/rooms`, {}));
  }

  getHistory(page: number = 1, limit: number = 20): Promise<PaginatedHistoryResponse> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return firstValueFrom(
      this.http.get<PaginatedHistoryResponse>(`${API_BASE}/users/me/history`, { params }),
    );
  }

  getStats(): Promise<UserStats> {
    return firstValueFrom(this.http.get<UserStats>(`${API_BASE}/users/me/stats`));
  }

  extractErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { message?: string | string[] } | null;
      if (Array.isArray(body?.message) && body.message.length > 0) {
        return body.message.join(', ');
      }
      if (typeof body?.message === 'string' && body.message.trim().length > 0) {
        return body.message;
      }
    }
    if (err instanceof Error && err.message.trim().length > 0) {
      return err.message;
    }
    return fallback;
  }
}
