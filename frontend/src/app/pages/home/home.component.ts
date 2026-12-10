import { Component, Signal, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { IJoinRoomFormControls } from '@app/interfaces/home.interface';
import { AuthService } from '@app/services/auth.service';
import { RoomService } from '@app/services/room.service';
import { extractErrorMessage } from '@app/utils/error.util';
import { getRoomRouteByStatus } from '@app/utils/room-route.util';
import { ROOM_CODE_LENGTH } from '@shared/constants/room.constants';

@Component({
  selector: 'app-home',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  readonly createButtonLabel: Signal<string>;
  readonly creating = signal(false);
  readonly currentUsername: Signal<string>;
  readonly errorMessage = signal<string | null>(null);
  readonly joinButtonLabel: Signal<string>;
  joinForm: FormGroup<IJoinRoomFormControls>;
  readonly joining = signal(false);
  readonly roomCodeDescription: Signal<string>;
  readonly roomCodeLength = ROOM_CODE_LENGTH;
  readonly roomCodePlaceholder: Signal<string>;

  private readonly authService = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly roomService = inject(RoomService);
  private readonly router = inject(Router);

  constructor() {
    this.joinForm = this.fb.nonNullable.group({
      roomCode: [
        '',
        [
          Validators.required,
          Validators.minLength(ROOM_CODE_LENGTH),
          Validators.maxLength(ROOM_CODE_LENGTH),
        ],
      ],
    });
    this.currentUsername = computed(() => this.authService.currentUser()?.username ?? '');
    this.createButtonLabel = computed(() => (this.creating() ? 'Creating...' : 'Create Room'));
    this.joinButtonLabel = computed(() => (this.joining() ? 'Joining...' : 'Join Room'));
    this.roomCodeDescription = computed(
      () =>
        `Start a new UNO lobby and share the ${this.roomCodeLength}-character room code with friends.`,
    );
    this.roomCodePlaceholder = computed(() => `Enter ${this.roomCodeLength}-char room code`);
  }

  async createRoom(): Promise<void> {
    if (this.creating()) return;
    this.creating.set(true);
    this.errorMessage.set(null);

    try {
      const ack = await this.roomService.createRoom();
      if (!ack.ok || !ack.roomCode) {
        this.errorMessage.set(ack.message || 'Could not create room');
        return;
      }
      await this.router.navigate(['/lobby', ack.roomCode]);
    } catch (err: unknown) {
      this.errorMessage.set(extractErrorMessage(err, 'Could not create room'));
    } finally {
      this.creating.set(false);
    }
  }

  dismissError(): void {
    this.errorMessage.set(null);
  }

  async joinRoom(): Promise<void> {
    if (this.joinForm.invalid || this.joining()) return;
    this.joining.set(true);
    this.errorMessage.set(null);

    const code = this.joinForm.getRawValue().roomCode.trim().toUpperCase();
    try {
      const ack = await this.roomService.joinRoom(code);
      if (!ack.ok) {
        this.errorMessage.set(ack.message || 'Could not join room');
        return;
      }
      await this.router.navigateByUrl(getRoomRouteByStatus(code, ack.status));
    } catch (err: unknown) {
      this.errorMessage.set(extractErrorMessage(err, 'Could not join room'));
    } finally {
      this.joining.set(false);
    }
  }

  async logout(): Promise<void> {
    try {
      await this.authService.logout();
    } catch (err: unknown) {
      this.errorMessage.set(extractErrorMessage(err, 'Logout failed'));
    }
  }
}
