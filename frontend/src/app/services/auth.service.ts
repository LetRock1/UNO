import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { ActiveRoom, AuthResponse, GameHistoryItem, User, UserStats } from '../models/uno.models';
import { SocketService } from './socket.service';

const API_BASE = `${environment.apiUrl}/api`;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly socketService = inject(SocketService);

  readonly currentUser = signal<User | null>(null);
  readonly activeRoom = signal<ActiveRoom | null>(null);
  readonly initialized = signal(false);

  private hydratePromise: Promise<User | null> | null = null;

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
        sessionStorage.removeItem('access_token');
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
    if (res.token) {
      sessionStorage.setItem('access_token', res.token);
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
    if (res.token) {
      sessionStorage.setItem('access_token', res.token);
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
      
    }
    sessionStorage.removeItem('access_token');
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

  getHistory(): Promise<GameHistoryItem[]> {
    return firstValueFrom(this.http.get<GameHistoryItem[]>(`${API_BASE}/users/me/history`));
  }

  getStats(): Promise<UserStats> {
    return firstValueFrom(this.http.get<UserStats>(`${API_BASE}/users/me/stats`));
  }
}