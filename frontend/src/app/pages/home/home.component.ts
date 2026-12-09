import { Component, inject, signal } from '@angular/core';
import {
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ROOM_CODE_LENGTH } from '@shared/constants/room.constants';
import { RoomStatus } from '@shared/enums/room-status.enum';
import { AuthService } from '@app/services/auth.service';
import { SocketService } from '@app/services/socket.service';

interface JoinRoomFormControls {
  roomCode: FormControl<string>;
}

@Component({
  selector: 'app-home',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  readonly authService = inject(AuthService);
  readonly creating = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly joinForm: FormGroup<JoinRoomFormControls>;
  readonly joining = signal(false);
  readonly roomCodeLength = ROOM_CODE_LENGTH;

  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly socketService = inject(SocketService);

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
  }

  async createRoom(): Promise<void> {
    if (this.creating()) return;
    this.creating.set(true);
    this.errorMessage.set(null);

    try {
      const ack = await this.socketService.createRoom();
      if (!ack.ok || !ack.roomCode) {
        this.errorMessage.set(ack.message || 'Could not create room');
        return;
      }
      await this.router.navigate(['/lobby', ack.roomCode]);
    } finally {
      this.creating.set(false);
    }
  }

  async joinRoom(): Promise<void> {
    if (this.joinForm.invalid || this.joining()) return;
    this.joining.set(true);
    this.errorMessage.set(null);

    const code = this.joinForm.getRawValue().roomCode.trim().toUpperCase();
    try {
      const ack = await this.socketService.joinRoom(code);
      if (!ack.ok) {
        this.errorMessage.set(ack.message || 'Could not join room');
        return;
      }

      if (ack.status === RoomStatus.ACTIVE || ack.status === RoomStatus.FINISHED) {
        await this.router.navigate(['/game', code]);
      } else {
        await this.router.navigate(['/lobby', code]);
      }
    } finally {
      this.joining.set(false);
    }
  }

  async logout(): Promise<void> {
    await this.authService.logout();
  }
}
