import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { QuestStore } from '../plans/quest-store';
import { SparksPipe } from './sparks-pipe';

@Component({
  selector: 'app-spark-badge',
  imports: [SparksPipe],
  template: `
    @if (store.sparks(); as sparks) {
      <span
        class="inline-flex items-center gap-1.5 rounded-md border-2 border-amber bg-night/85 px-2.5 py-1 text-sm font-bold text-gold"
        data-testid="sparks"
        [title]="'Earned today: ' + sparks.earned_today + ' of ' + sparks.daily_cap"
      >
        <span aria-hidden="true">✦</span>{{ sparks.balance | sparks }}
      </span>
    }
  `,
  host: { class: 'inline-flex' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SparkBadge {
  protected readonly store = inject(QuestStore);
}
