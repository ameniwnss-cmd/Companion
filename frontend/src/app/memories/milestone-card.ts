import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LEVELS } from '../play/game/levels';
import { Card } from '../ui/card';
import { Icon } from '../ui/icon';
import { LevelTimePipe } from '../ui/level-time-pipe';
import { RelativeTimePipe } from '../ui/relative-time-pipe';

export interface Milestone {
  kind: 'unlocked' | 'cleared';
  level: number;
  at: string;
  best_time_ms: number | null;
  best_stars: number;
  golden: boolean;
}

@Component({
  selector: 'app-milestone-card',
  imports: [Card, Icon, LevelTimePipe, RelativeTimePipe],
  template: `
    <article app-card class="flex h-full items-start gap-2.5 p-3" tone="mint">
      <app-icon [name]="cleared() ? 'flag' : 'lock'" class="mt-1 text-mint-deep" />
      <div>
        <p class="font-bold">{{ cleared() ? 'Cleared' : 'Unlocked' }} {{ name() }}</p>
        @if (cleared()) {
          <p class="text-sm">
            {{ milestone().best_stars }} of 3 stars · best
            {{ milestone().best_time_ms | levelTime }}
            @if (milestone().golden) {
              · golden firefly found
            }
          </p>
        }
        <p class="text-xs font-bold text-ink-muted">{{ milestone().at | relativeTime }}</p>
      </div>
    </article>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MilestoneCard {
  readonly milestone = input.required<Milestone>();

  protected readonly cleared = computed(() => this.milestone().kind === 'cleared');
  protected readonly name = computed(() => LEVELS[this.milestone().level - 1]?.name);
}
