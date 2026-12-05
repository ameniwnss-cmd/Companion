import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Autofocus } from '../ui/autofocus';
import { Button } from '../ui/button';
import { FormField } from '../ui/form-field';
import { EMAIL_PATTERN, fieldError, notBlank } from '../ui/validators';
import { Registration } from './auth.service';
import { strongPassword } from './password';
import { PasswordRules } from './password-rules';

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const { password, confirm } = group.value as { password: string; confirm: string };
  return password === confirm ? null : { mismatch: true };
}

@Component({
  selector: 'app-sign-up-form',
  imports: [ReactiveFormsModule, Autofocus, Button, FormField, PasswordRules],
  template: `
    <form
      class="grid gap-3"
      novalidate
      aria-label="Create account"
      [formGroup]="form"
      (ngSubmit)="submit()"
    >
      <app-form-field label="Your name" controlId="sign-up-name" [error]="nameError()">
        <input
          id="sign-up-name"
          class="field"
          formControlName="name"
          autocomplete="name"
          maxlength="80"
          appAutofocus
        />
      </app-form-field>
      <app-form-field label="Email" controlId="sign-up-email" [error]="emailError()">
        <input
          id="sign-up-email"
          type="email"
          class="field"
          formControlName="email"
          autocomplete="email"
        />
      </app-form-field>
      <app-form-field label="Password" controlId="sign-up-password" [error]="passwordError()">
        <input
          id="sign-up-password"
          type="password"
          class="field"
          formControlName="password"
          autocomplete="new-password"
        />
        <app-password-rules [password]="form.controls.password.value" />
      </app-form-field>
      <app-form-field label="Repeat password" controlId="sign-up-confirm" [error]="confirmError()">
        <input
          id="sign-up-confirm"
          type="password"
          class="field"
          formControlName="confirm"
          autocomplete="new-password"
        />
      </app-form-field>
      <button app-button variant="primary" type="submit" [disabled]="busy()">Create account</button>
    </form>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignUpForm {
  readonly busy = input(false, { transform: booleanAttribute });
  readonly submitted = output<Registration>();

  private attempted = false;

  protected readonly form = new FormGroup(
    {
      name: new FormControl('', { nonNullable: true, validators: [notBlank] }),
      email: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.pattern(EMAIL_PATTERN)],
      }),
      password: new FormControl('', { nonNullable: true, validators: [strongPassword] }),
      confirm: new FormControl('', { nonNullable: true }),
    },
    { validators: passwordsMatch },
  );

  protected nameError(): string | null {
    return fieldError(this.form.controls.name, this.attempted, { blank: 'Tell us your name.' });
  }

  protected emailError(): string | null {
    return fieldError(this.form.controls.email, this.attempted, {
      required: 'Enter your email.',
      pattern: "That doesn't look like an email.",
    });
  }

  protected passwordError(): string | null {
    return fieldError(this.form.controls.password, this.attempted, {
      weak: "That password doesn't follow the rules yet.",
    });
  }

  protected confirmError(): string | null {
    const shown = this.attempted || this.form.controls.confirm.touched;
    return shown && this.form.hasError('mismatch') ? "The passwords don't match." : null;
  }

  protected submit(): void {
    this.attempted = true;
    if (this.form.valid) {
      const { name, email, password } = this.form.getRawValue();
      this.submitted.emit({ name: name.trim(), email, password });
    }
  }
}
