import { TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Card } from '../ui/card';
import { DeleteButton } from '../ui/delete-button';
import { WeeklyPlan } from './quest-store';

@Component({
  selector: 'app-weekly-plan-card',
  imports: [TitleCasePipe, Card, DeleteButton],
  template: `
    <article app-card tone="mint" class="mb-2.5 px-3 py-2">
      <header class="mb-1.5 flex items-center justify-between">
        <h3 class="font-bold">{{ plan().name }}</h3>
        <app-delete-button
          [label]="'Delete weekly plan ' + plan().name"
          question="Delete this weekly plan?"
          (confirmed)="removed.emit()"
        />
      </header>
      <ul class="grid gap-1 text-sm">
        @for (session of plan().sessions; track $index) {
          <li>
            <span class="inline-block min-w-24 text-xs font-bold uppercase">
              {{ session.day | titlecase }}
            </span>
            {{ session.activity }}
            @if (session.minutes) {
              · {{ session.minutes }} min
            }
          </li>
        }
      </ul>
    </article>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeeklyPlanCard {
  readonly plan = input.required<WeeklyPlan>();
  readonly removed = output();
}
