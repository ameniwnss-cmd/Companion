import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../environments/environment';
import { Empty } from '../ui/empty';
import { Milestone, MilestoneCard } from './milestone-card';

@Component({
  selector: 'app-game-milestones',
  imports: [RouterLink, Empty, MilestoneCard],
  template: `
    <section class="mt-8" aria-labelledby="milestones-heading">
      <h2 id="milestones-heading" class="mb-3 font-display text-xl">Game milestones</h2>
      @if (milestones.hasValue() && milestones.value().length) {
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
          @for (milestone of milestones.value(); track milestone.kind + milestone.level) {
            <li><app-milestone-card class="h-full" [milestone]="milestone" /></li>
          }
        </ul>
      } @else if (milestones.error()) {
        <app-empty>The milestones didn't load.</app-empty>
      } @else if (milestones.hasValue()) {
        <app-empty>
          None yet. <a class="underline" routerLink="/play">Play a level</a> to start the list.
        </app-empty>
      }
    </section>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameMilestones {
  protected readonly milestones = httpResource<Milestone[]>(
    () => `${environment.apiUrl}/play/milestones`,
  );
}
