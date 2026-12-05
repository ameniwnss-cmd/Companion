import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RoomScene } from '../scene/room-scene';
import { Card } from '../ui/card';
import { Icon, IconName } from '../ui/icon';

@Component({
  selector: 'app-menu-page',
  imports: [RoomScene, Card, Icon],
  template: `
    <app-room-scene decorative />
    <main app-card class="relative z-1 w-full max-w-4xl animate-rise self-start p-5 sm:p-7">
      <header class="mb-4 border-b-2 border-dashed border-ink/30 pb-4">
        <span class="text-xs font-bold tracking-[0.22em] text-ink-muted uppercase">
          {{ eyebrow() }}
        </span>
        <h1 class="mt-1 flex items-center gap-2 font-display text-2xl sm:text-3xl">
          <app-icon [name]="icon()" class="text-amber" />{{ heading() }}
        </h1>
      </header>
      @if (error(); as message) {
        <p class="mb-4 rounded-md border-2 border-ink bg-blush px-3 py-2" role="alert">
          {{ message }}
        </p>
      }
      <ng-content />
      <footer class="mt-6 text-center text-xs tracking-wider text-ink-muted">{{ footer() }}</footer>
    </main>
  `,
  host: { class: 'flex min-h-[calc(100dvh-5rem)] justify-center px-3 py-6 sm:px-5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuPage {
  readonly eyebrow = input.required<string>();
  readonly heading = input.required<string>();
  readonly icon = input.required<IconName>();
  readonly footer = input.required<string>();
  readonly error = input<string | null>(null);
}
