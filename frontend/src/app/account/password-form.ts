import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../auth/auth.service';
import { strongPassword } from '../auth/password';
import { PasswordRules } from '../auth/password-rules';
import { Button } from '../ui/button';
import { FormField } from '../ui/form-field';
import { fieldError } from '../ui/validators';

@Component({
  selector: 'app-password-form',
  imports: [ReactiveFormsModule, Button, FormField, PasswordRules],
  template: `
    <form
      class="grid gap-3"
      novalidate
      aria-label="Password"
      [formGroup]="form"
      (ngSubmit)="save()"
    >
      <app-form-field
        label="Current password"
        controlId="current-password"
        [error]="currentError()"
      >
        <input
          id="current-password"
          type="password"
          class="field"
          formControlName="current"
          autocomplete="current-password"
        />
      </app-form-field>
      <app-form-field label="New password" controlId="new-password" [error]="nextError()">
        <input
          id="new-password"
          type="password"
          class="field"
          formControlName="next"
          autocomplete="new-password"
        />
        <app-password-rules [password]="form.controls.next.value" />
      </app-form-field>
      @if (result(); as message) {
        <p class="text-sm font-bold" role="status">{{ message }}</p>
      }
      <button app-button variant="primary" type="submit" class="justify-self-start">
        Change password
      </button>
    </form>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PasswordForm {
  private readonly auth = inject(AuthService);
  private attempted = false;

  protected readonly result = signal<string | null>(null);
  protected readonly form = new FormGroup({
    current: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    next: new FormControl('', { nonNullable: true, validators: [strongPassword] }),
  });

  protected currentError(): string | null {
    return fieldError(this.form.controls.current, this.attempted, {
      required: 'Enter your current password.',
    });
  }

  protected nextError(): string | null {
    return fieldError(this.form.controls.next, this.attempted, {
      weak: "That password doesn't follow the rules yet.",
    });
  }

  protected async save(): Promise<void> {
    this.attempted = true;
    this.result.set(null);
    if (this.form.invalid) {
      return;
    }
    const { current, next } = this.form.getRawValue();
    const problem = await this.auth.changePassword(current, next);
    if (!problem) {
      this.attempted = false;
      this.form.reset();
    }
    this.result.set(problem ?? 'Password changed. Other devices were signed out.');
  }
}
