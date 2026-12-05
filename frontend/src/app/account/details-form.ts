import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../auth/auth.service';
import { Button } from '../ui/button';
import { FormField } from '../ui/form-field';
import { EMAIL_PATTERN, fieldError, notBlank } from '../ui/validators';

@Component({
  selector: 'app-details-form',
  imports: [ReactiveFormsModule, Button, FormField],
  template: `
    <form class="grid gap-3" novalidate aria-label="Details" [formGroup]="form" (ngSubmit)="save()">
      <app-form-field label="Your name" controlId="account-name" [error]="nameError()">
        <input id="account-name" class="field" formControlName="name" maxlength="80" />
      </app-form-field>
      <app-form-field label="Email" controlId="account-email" [error]="emailError()">
        <input id="account-email" type="email" class="field" formControlName="email" />
      </app-form-field>
      @if (emailChanged()) {
        <app-form-field
          label="Password, to change your email"
          controlId="account-email-password"
          [error]="passwordError()"
        >
          <input
            id="account-email-password"
            type="password"
            class="field"
            formControlName="password"
            autocomplete="current-password"
          />
        </app-form-field>
      }
      @if (result(); as message) {
        <p class="text-sm font-bold" role="status">{{ message }}</p>
      }
      <button app-button variant="primary" type="submit" class="justify-self-start">
        Save details
      </button>
    </form>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetailsForm implements OnInit {
  private readonly auth = inject(AuthService);
  private attempted = false;

  protected readonly result = signal<string | null>(null);
  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [notBlank] }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(EMAIL_PATTERN)],
    }),
    password: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    const account = this.auth.account();
    this.form.patchValue({ name: account?.name ?? '', email: account?.email ?? '' });
  }

  protected emailChanged(): boolean {
    return this.form.controls.email.value.trim().toLowerCase() !== this.auth.account()?.email;
  }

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
    const missing = this.attempted && this.emailChanged() && !this.form.controls.password.value;
    return missing ? 'Enter your password.' : null;
  }

  protected async save(): Promise<void> {
    this.attempted = true;
    this.result.set(null);
    if (this.form.invalid || this.passwordError()) {
      return;
    }
    const { name, email, password } = this.form.getRawValue();
    const problem = await this.auth.update({
      name: name.trim(),
      email,
      password: this.emailChanged() ? password : null,
    });
    if (!problem) {
      this.attempted = false;
      this.form.reset({ name: name.trim(), email: this.auth.account()?.email, password: '' });
    }
    this.result.set(problem ?? 'Saved.');
  }
}
