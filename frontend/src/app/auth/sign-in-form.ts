import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Autofocus } from '../ui/autofocus';
import { Button } from '../ui/button';
import { FormField } from '../ui/form-field';
import { EMAIL_PATTERN, fieldError } from '../ui/validators';
import { Credentials } from './auth.service';

@Component({
  selector: 'app-sign-in-form',
  imports: [ReactiveFormsModule, Autofocus, Button, FormField],
  template: `
    <form
      class="grid gap-3"
      novalidate
      aria-label="Sign in"
      [formGroup]="form"
      (ngSubmit)="submit()"
    >
      <app-form-field label="Email" controlId="sign-in-email" [error]="emailError()">
        <input
          id="sign-in-email"
          type="email"
          class="field"
          formControlName="email"
          autocomplete="email"
          appAutofocus
        />
      </app-form-field>
      <app-form-field label="Password" controlId="sign-in-password" [error]="passwordError()">
        <input
          id="sign-in-password"
          type="password"
          class="field"
          formControlName="password"
          autocomplete="current-password"
        />
      </app-form-field>
      <button app-button variant="primary" type="submit" [disabled]="busy()">Sign in</button>
    </form>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignInForm {
  readonly busy = input(false, { transform: booleanAttribute });
  readonly submitted = output<Credentials>();

  private attempted = false;

  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(EMAIL_PATTERN)],
    }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected emailError(): string | null {
    return fieldError(this.form.controls.email, this.attempted, {
      required: 'Enter your email.',
      pattern: "That doesn't look like an email.",
    });
  }

  protected passwordError(): string | null {
    return fieldError(this.form.controls.password, this.attempted, {
      required: 'Enter your password.',
    });
  }

  protected submit(): void {
    this.attempted = true;
    if (this.form.valid) {
      this.submitted.emit(this.form.getRawValue());
    }
  }
}
