import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Card } from '../ui/card';
import { Icon, IconName } from '../ui/icon';

@Component({
  selector: 'app-side-card',
  imports: [RouterLink, Card, Icon],
  template: `
    <section app-card class="grid gap-2.5 p-3.5" [attr.aria-label]="heading()">
      <h2 class="flex items-center gap-1.5 font-bold">
        <app-icon [name]="icon()" class="text-amber" />
        <span class="flex-1">{{ heading() }}</span>
        <span class="rounded bg-ink px-1.5 py-0.5 text-xs text-parchment">{{ count() }}</span>
      </h2>
      <ng-content />
      <a
        class="flex min-h-6 items-center justify-center gap-1 text-sm font-bold text-ink no-underline hover:underline"
        [routerLink]="link()"
      >
        {{ linkLabel() }} <app-icon name="arrow-right" />
      </a>
    </section>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SideCard {
  readonly heading = input.required<string>();
  readonly icon = input.required<IconName>();
  readonly count = input.required<number>();
  readonly link = input.required<string>();
  readonly linkLabel = input.required<string>();
}
