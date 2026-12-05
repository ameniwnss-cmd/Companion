import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { environment } from '../../environments/environment';
import { Icon, IconName } from '../ui/icon';
import { SparkBadge } from '../ui/spark-badge';

interface NavLink {
  path: string;
  label: string;
  icon: IconName;
  exact: boolean;
}

const LINKS: readonly NavLink[] = [
  { path: '/', label: 'My room', icon: 'house', exact: true },
  { path: '/quests', label: 'Quest log', icon: 'quests', exact: false },
  { path: '/diary', label: 'Diary', icon: 'diary', exact: false },
  { path: '/play', label: 'Play', icon: 'gamepad', exact: false },
  { path: '/account', label: 'Account', icon: 'user', exact: false },
];

@Component({
  selector: 'app-top-bar',
  imports: [RouterLink, RouterLinkActive, Icon, SparkBadge],
  template: `
    <a
      class="flex items-center gap-2 rounded-md bg-night/85 px-2.5 py-1.5 text-parchment no-underline"
      routerLink="/"
    >
      <app-icon name="sparkles" class="animate-twinkle text-amber" />
      <span class="max-lg:sr-only">
        <span class="block font-display text-sm leading-none tracking-widest uppercase">
          companion
        </span>
        <span class="block text-[0.6rem] tracking-[0.2em] text-mint uppercase">
          your little world
        </span>
      </span>
    </a>
    <div class="flex items-center gap-2 sm:gap-3">
      <app-spark-badge />
      <nav
        aria-label="Spaces"
        class="flex gap-1 rounded-md border-2 border-line bg-night/85 p-1 backdrop-blur-sm"
      >
        @for (link of links; track link.path) {
          <a
            class="flex items-center gap-2 rounded px-2 py-1.5 font-semibold text-parchment/85 no-underline hover:bg-raised hover:text-parchment lg:px-3"
            [routerLink]="link.path"
            routerLinkActive="bg-amber! text-ink! shadow-key"
            ariaCurrentWhenActive="page"
            [routerLinkActiveOptions]="{ exact: link.exact }"
            [title]="link.label"
          >
            <app-icon [name]="link.icon" />
            <span class="max-lg:sr-only">{{ link.label }}</span>
          </a>
        }
        @if (devTools) {
          <a
            class="self-center rounded px-2 py-1.5 text-sm text-parchment/60 no-underline hover:bg-raised max-sm:hidden"
            routerLink="/dev"
            routerLinkActive="bg-raised"
          >
            Dev
          </a>
        }
      </nav>
    </div>
  `,
  host: {
    role: 'banner',
    class:
      'fixed inset-x-0 top-0 z-30 flex h-20 items-center justify-between gap-2 bg-linear-to-b from-night/90 to-transparent px-3 sm:px-5',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopBar {
  protected readonly links = LINKS;
  protected readonly devTools = environment.devTools;
}
