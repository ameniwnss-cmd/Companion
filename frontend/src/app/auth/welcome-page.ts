import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { RoomScene } from '../scene/room-scene';
import { Card } from '../ui/card';
import { Filter, FilterOption } from '../ui/filter';
import { Icon } from '../ui/icon';
import { AuthService, Credentials, Registration } from './auth.service';
import { SignInForm } from './sign-in-form';
import { SignUpForm } from './sign-up-form';

type Tab = 'sign-in' | 'sign-up';

const TABS: readonly FilterOption<Tab>[] = [
  { value: 'sign-in', label: 'I have an account' },
  { value: 'sign-up', label: "I'm new here" },
];

@Component({
  selector: 'app-welcome-page',
  imports: [RoomScene, Card, Filter, Icon, SignInForm, SignUpForm],
  template: `
    <app-room-scene />
    <main app-card class="relative z-1 w-full max-w-md animate-rise p-6">
      <h1 class="mb-1 flex items-center gap-2 font-display text-2xl">
        <app-icon name="sparkles" class="text-amber" />companion
      </h1>
      <p class="mb-4 text-ink-muted">Your little world, and the one who nags you kindly.</p>
      <app-filter label="Account" [options]="tabs" [(value)]="tab" />
      @if (problem(); as text) {
        <p class="mb-3 rounded-md border-2 border-ink bg-blush px-3 py-2" role="alert">
          {{ text }}
        </p>
      }
      @if (tab() === 'sign-in') {
        <app-sign-in-form [busy]="busy()" (submitted)="signIn($event)" />
      } @else {
        <app-sign-up-form [busy]="busy()" (submitted)="signUp($event)" />
      }
    </main>
  `,
  host: { class: 'grid min-h-dvh place-items-center px-3 py-6' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WelcomePage {
  readonly returnUrl = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly tabs = TABS;
  protected readonly tab = signal<Tab>('sign-in');
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);

  protected signIn(credentials: Credentials): Promise<void> {
    return this.enter(() => this.auth.logIn(credentials));
  }

  protected signUp(registration: Registration): Promise<void> {
    return this.enter(() => this.auth.register(registration));
  }

  private async enter(attempt: () => Promise<string | null>): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    const problem = await attempt();
    this.problem.set(problem);
    this.busy.set(false);
    if (!problem) {
      await this.router.navigateByUrl(this.returnUrl() ?? '/');
    }
  }
}
