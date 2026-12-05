import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../auth/auth.service';
import { Button } from '../ui/button';
import { ConfirmDialog } from '../ui/confirm-dialog';
import { FormField } from '../ui/form-field';

@Component({
  selector: 'app-delete-account',
  imports: [ReactiveFormsModule, Button, ConfirmDialog, FormField],
  template: `
    <form class="grid gap-3" novalidate aria-label="Delete account" (submit)="ask($event)">
      <p class="text-sm">
        This removes your account, quests, reminders, plans, Sparks and memories. There is no undo.
      </p>
      <app-form-field label="Password, to delete" controlId="delete-password" [error]="problem()">
        <input
          id="delete-password"
          type="password"
          class="field"
          autocomplete="current-password"
          [formControl]="password"
        />
      </app-form-field>
      <button app-button variant="danger" type="submit" class="justify-self-start">
        Delete my account
      </button>
    </form>
    @if (asking()) {
      <app-confirm-dialog
        heading="Delete your account and everything in it?"
        confirmLabel="Delete it all"
        (confirmed)="remove()"
        (cancelled)="asking.set(false)"
      />
    }
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteAccount {
  private readonly auth = inject(AuthService);

  protected readonly password = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });
  protected readonly asking = signal(false);
  protected readonly problem = signal<string | null>(null);

  protected ask(event: Event): void {
    event.preventDefault();
    this.problem.set(this.password.valid ? null : 'Enter your password.');
    this.asking.set(this.password.valid);
  }

  protected async remove(): Promise<void> {
    this.asking.set(false);
    this.problem.set(await this.auth.deleteAccount(this.password.value));
  }
}
