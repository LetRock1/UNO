import { Component, Signal, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { IAuthFormControls } from '@app/interfaces/auth.interface';
import { AuthService } from '@app/services/auth.service';
import { extractErrorMessage } from '@app/utils/error.util';
import { getActiveRoomUrl } from '@app/utils/room-route.util';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: '../../styles/auth.css',
})
export class LoginComponent {
  readonly errorMessage = signal<string | null>(null);
  form: FormGroup<IAuthFormControls>;
  readonly loading = signal(false);
  readonly submitLabel: Signal<string>;

  private readonly authService = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  constructor() {
    this.form = this.fb.nonNullable.group({
      username: ['', [Validators.required]],
      password: ['', [Validators.required]],
    });
    this.submitLabel = computed(() => (this.loading() ? 'Logging in...' : 'Login'));
  }

  async onSubmit(): Promise<void> {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    const { username, password } = this.form.getRawValue();
    try {
      const res = await this.authService.login(username, password);
      const target = getActiveRoomUrl(res.activeRoom);
      await this.router.navigateByUrl(target ?? '/home');
    } catch (err: unknown) {
      this.errorMessage.set(extractErrorMessage(err, 'Login failed'));
    } finally {
      this.loading.set(false);
    }
  }
}
