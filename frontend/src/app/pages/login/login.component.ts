import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-box">
      <h2>UNO Login</h2>
      <form [formGroup]="form" (ngSubmit)="onSubmit()">
        <div class="form-group">
          <label for="username">Username</label>
          <input id="username" type="text" formControlName="username" autocomplete="username" />
        </div>
        <div class="form-group">
          <label for="password">Password</label>
          <input
            id="password"
            type="password"
            formControlName="password"
            autocomplete="current-password"
          />
        </div>
        @if (errorMessage()) {
          <div class="error-text">{{ errorMessage() }}</div>
        }
        <div style="margin-top: 16px;">
          <button type="submit" class="btn-primary" [disabled]="loading() || form.invalid">
            {{ loading() ? 'Logging in...' : 'Login' }}
          </button>
        </div>
      </form>
      <p style="margin-top: 16px; font-size: 14px;">
        Need an account? <a routerLink="/register">Register</a>
      </p>
    </div>
  `,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });

  async onSubmit(): Promise<void> {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    const { username, password } = this.form.getRawValue();
    try {
      const res = await this.authService.login(username, password);
      if (res.activeRoom) {
        const target =
          res.activeRoom.status === 'active'
            ? `/game/${res.activeRoom.roomCode}`
            : `/lobby/${res.activeRoom.roomCode}`;
        await this.router.navigateByUrl(target);
      } else {
        await this.router.navigate(['/home']);
      }
    } catch (err: any) {
      this.errorMessage.set(err?.error?.message || 'Login failed');
    } finally {
      this.loading.set(false);
    }
  }
}