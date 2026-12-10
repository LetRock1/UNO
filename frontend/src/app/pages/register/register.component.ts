import { Component, Signal, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { IAuthFormControls } from '@app/interfaces/auth.interface';
import { AuthService } from '@app/services/auth.service';
import { extractErrorMessage } from '@app/utils/error.util';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: '../../styles/auth.css',
})
export class RegisterComponent {
  readonly errorMessage = signal<string | null>(null);
  form: FormGroup<IAuthFormControls>;
  readonly loading = signal(false);
  readonly submitLabel: Signal<string>;

  private readonly authService = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  constructor() {
    this.form = this.fb.nonNullable.group({
      username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(30)]],
      password: ['', [Validators.required, Validators.minLength(6)]],
    });
    this.submitLabel = computed(() => (this.loading() ? 'Creating account...' : 'Register'));
  }

  async onSubmit(): Promise<void> {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    const { username, password } = this.form.getRawValue();
    try {
      await this.authService.register(username, password);
      await this.router.navigate(['/home']);
    } catch (err: unknown) {
      this.errorMessage.set(extractErrorMessage(err, 'Registration failed'));
    } finally {
      this.loading.set(false);
    }
  }
}
