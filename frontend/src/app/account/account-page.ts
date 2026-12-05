import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { MenuPage } from '../layout/menu-page';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { DeleteAccount } from './delete-account';
import { DetailsForm } from './details-form';
import { PasswordForm } from './password-form';
import { QuietHoursForm } from './quiet-hours-form';

@Component({
  selector: 'app-account-page',
  imports: [MenuPage, Button, Card, DeleteAccount, DetailsForm, PasswordForm, QuietHoursForm],
  template: `
    <app-menu-page
      eyebrow="WHO LIVES HERE"
      heading="Account"
      icon="user"
      footer="✦ YOUR ROOM, YOUR RULES ✦"
      [error]="problem()"
    >
      <div class="grid gap-4 md:grid-cols-2">
        <section app-card tone="plain" class="p-4" aria-labelledby="details-heading">
          <h2 id="details-heading" class="mb-3 text-lg font-bold">Details</h2>
          <app-details-form />
        </section>
        <section app-card tone="plain" class="p-4" aria-labelledby="password-heading">
          <h2 id="password-heading" class="mb-3 text-lg font-bold">Password</h2>
          <app-password-form />
        </section>
        <section app-card tone="plain" class="p-4 md:col-span-2" aria-labelledby="quiet-heading">
          <h2 id="quiet-heading" class="mb-3 text-lg font-bold">Quiet hours</h2>
          <app-quiet-hours-form />
        </section>
        <section app-card tone="blush" class="p-4 md:col-span-2" aria-labelledby="delete-heading">
          <h2 id="delete-heading" class="mb-3 text-lg font-bold">Delete my data</h2>
          <app-delete-account />
        </section>
      </div>
      <div class="mt-5 text-center">
        <button app-button type="button" (click)="logOut()">Log out</button>
      </div>
    </app-menu-page>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountPage {
  private readonly auth = inject(AuthService);
  protected readonly problem = signal<string | null>(null);

  protected async logOut(): Promise<void> {
    this.problem.set(await this.auth.logOut());
  }
}
