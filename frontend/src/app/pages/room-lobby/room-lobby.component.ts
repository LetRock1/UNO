import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { SocketService } from '../../services/socket.service';

@Component({
  selector: 'app-room-lobby',
  standalone: true,
  template: `
    <div class="top-nav">
      <strong>UNO Lobby</strong>
      <div class="nav-links">
        <span>Signed in as <strong>{{ authService.currentUser()?.username }}</strong></span>
        <button type="button" class="btn-danger" (click)="leaveRoom()">Leave Room</button>
      </div>
    </div>

    <div class="page-container">
      @if (joinError()) {
        <div class="error-banner">
          <span>{{ joinError() }}</span>
          <button type="button" (click)="goHome()">Back to Home</button>
        </div>
      }

      @if (socketService.lastError()) {
        <div class="error-banner">
          <span>{{ socketService.lastError() }}</span>
          <button type="button" (click)="socketService.clearError()">Dismiss</button>
        </div>
      }

      @if (lobby(); as state) {
        <div class="card-box">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
            <div>
              <h2 style="margin: 0;">Room Code: {{ state.roomCode }}</h2>
              <p style="margin: 4px 0 0; color: #555; font-size: 14px;">
                Share this code with up to 10 players. Need at least 2 players to start.
              </p>
            </div>
            <button type="button" (click)="copyCode(state.roomCode)">
              {{ copied() ? 'Copied' : 'Copy Code' }}
            </button>
          </div>
        </div>

        <div class="card-box">
          <h3 style="margin-top: 0;">Players ({{ state.players.length }}/10)</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Role</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              @for (player of state.players; track player.userId) {
                <tr>
                  <td>
                    {{ player.username }}
                    @if (player.userId === myUserId()) {
                      <span>(You)</span>
                    }
                  </td>
                  <td>
                    @if (player.isHost) {
                      <span class="tag tag-host">Host</span>
                    } @else {
                      <span>Player</span>
                    }
                  </td>
                  <td>
                    @if (!player.connected) {
                      <span class="tag tag-offline">Offline</span>
                    } @else if (player.isHost || player.ready) {
                      <span class="tag tag-ready">Ready</span>
                    } @else {
                      <span class="tag">Not Ready</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>

          <div style="margin-top: 16px; display: flex; gap: 10px;">
            @if (isHost()) {
              <button
                type="button"
                class="btn-primary"
                [disabled]="!canStart()"
                (click)="startGame()"
              >
                Start Game
              </button>
            } @else {
              <button type="button" class="btn-success" (click)="toggleReady()">
                {{ myReady() ? 'Set Not Ready' : 'Ready' }}
              </button>
            }
          </div>
        </div>
      } @else if (!joinError()) {
        <div class="card-box">Connecting to lobby...</div>
      }
    </div>
  `,
})
export class RoomLobbyComponent implements OnInit, OnDestroy {
  readonly authService = inject(AuthService);
  readonly socketService = inject(SocketService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private roomCode = '';
  readonly copied = signal(false);
  readonly joinError = signal<string | null>(null);

  readonly lobby = this.socketService.lobbyState;
  readonly myUserId = computed(() => this.authService.currentUser()?.id ?? '');

  readonly isHost = computed(() => {
    const state = this.lobby();
    return Boolean(state && state.hostUserId === this.myUserId());
  });

  readonly myReady = computed(() => {
    const state = this.lobby();
    const me = state?.players.find((p) => p.userId === this.myUserId());
    return Boolean(me?.ready);
  });

  readonly canStart = computed(() => {
    const state = this.lobby();
    if (!state || state.players.length < 2 || state.players.length > 10) return false;
    return state.players.every((p) => p.isHost || p.ready);
  });

  constructor() {
    effect(() => {
      const gs = this.socketService.gameState();
      if (gs && gs.roomCode === this.roomCode && gs.status === 'active') {
        void this.router.navigate(['/game', this.roomCode]);
      }
    });

    effect(() => {
      const reason = this.socketService.closedReason();
      if (reason) {
        void this.router.navigate(['/home']);
      }
    });
  }

  async ngOnInit(): Promise<void> {
    this.roomCode = (this.route.snapshot.paramMap.get('roomCode') || '').toUpperCase();
    if (!this.roomCode) {
      await this.router.navigate(['/home']);
      return;
    }

    this.socketService.setActiveRoom(this.roomCode);
    const ack = await this.socketService.joinRoom(this.roomCode);
    if (!ack.ok) {
      this.socketService.setActiveRoom(null);
      this.joinError.set(ack.message || 'Unable to join room');
      return;
    }

    if (ack.status === 'active' || ack.status === 'finished') {
      await this.router.navigate(['/game', this.roomCode]);
    }
  }

  ngOnDestroy(): void {
    // Only clear activeRoom if we are not transitioning directly to /game/:roomCode
    if (!this.router.url.startsWith(`/game/${this.roomCode}`)) {
      this.socketService.setActiveRoom(null);
    }
  }

  copyCode(code: string): void {
    void navigator.clipboard?.writeText(code);
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1500);
  }

  toggleReady(): void {
    this.socketService.setReady(this.roomCode, !this.myReady());
  }

  startGame(): void {
    this.socketService.startGame(this.roomCode);
  }

  leaveRoom(): void {
    this.socketService.leaveRoom(this.roomCode);
    this.authService.clearActiveRoom();
    void this.router.navigate(['/home']);
  }

  goHome(): void {
    this.socketService.setActiveRoom(null);
    void this.router.navigate(['/home']);
  }
}
