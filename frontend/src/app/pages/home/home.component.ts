import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { SocketService } from '../../services/socket.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="top-nav">
      <strong>UNO Multiplayer</strong>
      <div class="nav-links">
        <span>Signed in as <strong>{{ authService.currentUser()?.username }}</strong></span>
        <a routerLink="/history">History</a>
        <a routerLink="/stats">Stats</a>
        <button type="button" (click)="logout()">Logout</button>
      </div>
    </div>

    <div class="page-container">
      @if (errorMessage()) {
        <div class="error-banner">
          <span>{{ errorMessage() }}</span>
          <button type="button" (click)="errorMessage.set(null)">Dismiss</button>
        </div>
      }

      <div class="card-box">
        <h3>Create a Room</h3>
        <p>Start a new UNO lobby and share the 6-character room code with friends.</p>
        <button
          type="button"
          class="btn-primary"
          [disabled]="creating()"
          (click)="createRoom()"
        >
          {{ creating() ? 'Creating...' : 'Create Room' }}
        </button>
      </div>

      <div class="card-box">
        <h3>Join a Room</h3>
        <form [formGroup]="joinForm" (ngSubmit)="joinRoom()" style="display: flex; gap: 10px;">
          <input
            type="text"
            formControlName="roomCode"
            placeholder="Enter 6-char room code"
            maxlength="6"
            style="padding: 8px 10px; border: 1px solid #c4c9d0; border-radius: 4px; text-transform: uppercase; width: 220px;"
          />
          <button type="submit" class="btn-success" [disabled]="joining() || joinForm.invalid">
            {{ joining() ? 'Joining...' : 'Join Room' }}
          </button>
        </form>
      </div>
    </div>
  `,
})
export class HomeComponent {
  readonly authService = inject(AuthService);
  private readonly socketService = inject(SocketService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly creating = signal(false);
  readonly joining = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly joinForm = this.fb.nonNullable.group({
    roomCode: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(6)]],
  });

  async createRoom(): Promise<void> {
    if (this.creating()) return;
    this.creating.set(true);
    this.errorMessage.set(null);

    try {
      const { roomCode } = await this.authService.createRoom();
      await this.router.navigate(['/lobby', roomCode]);
    } catch (err: any) {
      this.errorMessage.set(err?.error?.message || 'Could not create room');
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

      if (ack.status === 'active' || ack.status === 'finished') {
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
