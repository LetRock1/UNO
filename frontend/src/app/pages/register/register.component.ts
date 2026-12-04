import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-box">
      <h2>Create UNO Account</h2>
      <form [formGroup]="form" (ngSubmit)="onSubmit()">
        <div class="form-group">
          <label for="username">Username (3-30 chars, letters/numbers/_)</label>
          <input id="username" type="text" formControlName="username" autocomplete="username" />
        </div>
        <div class="form-group">
          <label for="password">Password (min 6 chars)</label>
          <input
            id="password"
            type="password"
            formControlName="password"
            autocomplete="new-password"
          />
        </div>
        @if (errorMessage()) {
          <div class="error-text">{{ errorMessage() }}</div>
        }
        <div style="margin-top: 16px;">
          <button type="submit" class="btn-primary" [disabled]="loading() || form.invalid">
            {{ loading() ? 'Creating account...' : 'Register' }}
          </button>
        </div>
      </form>
      <p style="margin-top: 16px; font-size: 14px;">
        Already registered? <a routerLink="/login">Login</a>
      </p>
    </div>
  `,
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(30)]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  async onSubmit(): Promise<void> {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    const { username, password } = this.form.getRawValue();
    try {
      await this.authService.register(username, password);
      await this.router.navigate(['/home']);
    } catch (err: any) {
      this.errorMessage.set(err?.error?.message || 'Registration failed');
    } finally {
      this.loading.set(false);
    }
  }
}
