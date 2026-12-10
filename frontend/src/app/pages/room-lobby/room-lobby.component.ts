import {
  Component,
  OnDestroy,
  OnInit,
  Signal,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, timer } from 'rxjs';
import { COPY_FEEDBACK_DURATION_MS } from '@app/constants/ui.constants';
import type { ILobbyPlayerRowView } from '@app/interfaces/lobby.interface';
import { AuthService } from '@app/services/auth.service';
import { GameService } from '@app/services/game.service';
import { RoomService } from '@app/services/room.service';
import { extractErrorMessage } from '@app/utils/error.util';
import { getRoomRouteByStatus } from '@app/utils/room-route.util';
import { MAX_UNO_PLAYERS, MIN_UNO_PLAYERS } from '@shared/constants/uno.constants';
import { RoomStatus } from '@shared/enums/room-status.enum';
import type { ILobbyState } from '@shared/interfaces/room.interface';

@Component({
  selector: 'app-room-lobby',
  templateUrl: './room-lobby.component.html',
  styleUrl: './room-lobby.component.css',
})
export class RoomLobbyComponent implements OnInit, OnDestroy {
  readonly canStart: Signal<boolean>;
  readonly copied = signal(false);
  readonly copyLabel: Signal<string>;
  readonly currentUsername: Signal<string>;
  readonly isHost: Signal<boolean>;
  readonly joinError = signal<string | null>(null);
  readonly lastError: Signal<string | null>;
  readonly lobby: Signal<ILobbyState | null>;
  readonly lobbyPlayers: Signal<ILobbyPlayerRowView[]>;
  readonly lobbySubtitle = `Share this code with up to ${MAX_UNO_PLAYERS} players. Need at least ${MIN_UNO_PLAYERS} players to start.`;
  readonly myReady: Signal<boolean>;
  readonly myUserId: Signal<string>;
  readonly playersHeading: Signal<string>;
  readonly readyButtonLabel: Signal<string>;

  private readonly authService = inject(AuthService);
  private copyTimerSub: Subscription | null = null;
  private readonly gameService = inject(GameService);
  private roomCode = '';
  private readonly roomService = inject(RoomService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  constructor() {
    this.lobby = this.roomService.lobbyState;
    this.lastError = this.roomService.lastError;
    this.currentUsername = computed(() => this.authService.currentUser()?.username ?? '');
    this.myUserId = computed(() => this.authService.currentUser()?.id ?? '');
    this.canStart = computed(() => {
      const state = this.lobby();
      if (
        !state ||
        state.players.length < MIN_UNO_PLAYERS ||
        state.players.length > MAX_UNO_PLAYERS
      ) {
        return false;
      }
      return state.players.every((p) => p.isHost || p.ready);
    });
    this.isHost = computed(() => {
      const state = this.lobby();
      return Boolean(state && state.hostUserId === this.myUserId());
    });
    this.myReady = computed(() => {
      const state = this.lobby();
      const me = state?.players.find((p) => p.userId === this.myUserId());
      return Boolean(me?.ready);
    });
    this.copyLabel = computed(() => (this.copied() ? 'Copied' : 'Copy Code'));
    this.readyButtonLabel = computed(() => (this.myReady() ? 'Set Not Ready' : 'Ready'));
    this.playersHeading = computed(() => {
      const count = this.lobby()?.players.length ?? 0;
      return `Players (${count}/${MAX_UNO_PLAYERS})`;
    });
    this.lobbyPlayers = computed(() => {
      const state = this.lobby();
      const myId = this.myUserId();
      if (!state) return [];
      return state.players.map((player) => {
        const isReady = player.isHost || player.ready;
        return {
          displayName: player.userId === myId ? `${player.username} (You)` : player.username,
          roleLabel: player.isHost ? 'Host' : 'Player',
          roleTagClass: player.isHost ? 'tag tag-host' : '',
          statusLabel: !player.connected ? 'Offline' : isReady ? 'Ready' : 'Not Ready',
          statusTagClass: !player.connected ? 'tag tag-offline' : isReady ? 'tag tag-ready' : 'tag',
          userId: player.userId,
        };
      });
    });

    effect(() => {
      const gs = this.gameService.gameState();
      if (gs && gs.roomCode === this.roomCode && gs.status === RoomStatus.ACTIVE) {
        void this.router.navigate(['/game', this.roomCode]);
      }
    });

    effect(() => {
      const reason = this.roomService.closedReason();
      if (reason) {
        void this.router.navigate(['/home']);
      }
    });
  }

  async ngOnInit(): Promise<void> {
    await this.initializeLobby();
  }

  ngOnDestroy(): void {
    this.copyTimerSub?.unsubscribe();
    // Only clear activeRoom if we are not transitioning directly to /game/:roomCode
    if (!this.router.url.startsWith(`/game/${this.roomCode}`)) {
      this.roomService.setActiveRoom(null);
    }
  }

  clearError(): void {
    this.roomService.clearError();
  }

  copyCode(code: string): void {
    void navigator.clipboard?.writeText(code);
    this.copied.set(true);
    this.copyTimerSub?.unsubscribe();
    this.copyTimerSub = timer(COPY_FEEDBACK_DURATION_MS).subscribe(() => {
      this.copied.set(false);
    });
  }

  goHome(): void {
    this.roomService.setActiveRoom(null);
    void this.router.navigate(['/home']);
  }

  leaveRoom(): void {
    this.gameService.reset();
    this.roomService.leaveRoom(this.roomCode);
    void this.router.navigate(['/home']);
  }

  startGame(): void {
    this.roomService.startGame(this.roomCode);
  }

  toggleReady(): void {
    this.roomService.setReady(this.roomCode, !this.myReady());
  }

  private async initializeLobby(): Promise<void> {
    this.roomService.clearActiveRoomHint();
    this.roomCode = (this.route.snapshot.paramMap.get('roomCode') || '').trim().toUpperCase();

    try {
      if (!this.roomCode) {
        await this.router.navigate(['/home']);
        return;
      }

      this.roomService.setActiveRoom(this.roomCode);
      const ack = await this.roomService.joinRoom(this.roomCode);
      if (!ack.ok) {
        this.roomService.setActiveRoom(null);
        this.joinError.set(ack.message || 'Unable to join room');
        return;
      }

      if (ack.status === RoomStatus.ACTIVE || ack.status === RoomStatus.FINISHED) {
        await this.router.navigateByUrl(getRoomRouteByStatus(this.roomCode, ack.status));
      }
    } catch (err: unknown) {
      this.roomService.setActiveRoom(null);
      this.joinError.set(extractErrorMessage(err, 'Unable to join room'));
    }
  }
}
