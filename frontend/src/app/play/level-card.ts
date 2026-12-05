import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Icon } from '../ui/icon';
import { LevelTimePipe } from '../ui/level-time-pipe';
import { SparksPipe } from '../ui/sparks-pipe';
import { LevelDef } from './game/levels';
import { LevelState } from './play-store';

@Component({
  selector: 'app-level-card',
  imports: [RouterLink, Button, Card, Icon, LevelTimePipe, SparksPipe],
  template: `
    @let level = state();
    <article app-card [tone]="level.unlocked ? 'mint' : 'plain'" class="grid h-full gap-2 p-3">
      <header>
        <span class="text-xs font-bold tracking-widest text-ink-muted uppercase">
          Level {{ level.level }}
        </span>
        <h2 class="font-bold">{{ definition().name }}</h2>
        <p class="text-xs text-ink-muted">{{ definition().subtitle }}</p>
      </header>

      @if (level.unlocked) {
        <p class="flex items-center justify-between text-sm">
          <span role="img" [attr.aria-label]="level.best_stars + ' of 3 stars'">
            @for (star of stars; track star) {
              <span [class]="star <= level.best_stars ? 'text-amber' : 'text-ink/25'">★</span>
            }
          </span>
          <span>Best {{ level.best_time_ms | levelTime }}</span>
        </p>
        <a app-button variant="primary" class="self-end" [routerLink]="['/play', level.level]">
          <app-icon name="gamepad" />Play
        </a>
      } @else {
        <p class="flex items-center gap-1.5 text-sm"><app-icon name="lock" />{{ hint() }}</p>
        <button
          app-button
          type="button"
          class="self-end"
          [disabled]="!affordable() || !previousUnlocked() || busy()"
          (click)="unlock.emit()"
        >
          Unlock for {{ level.cost | sparks }}
        </button>
      }
    </article>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelCard {
  readonly definition = input.required<LevelDef>();
  readonly state = input.required<LevelState>();
  readonly balance = input.required<number>();
  readonly previousUnlocked = input.required<boolean>();
  readonly busy = input(false);
  readonly unlock = output();

  protected readonly stars = [1, 2, 3];
  protected readonly affordable = computed(() => this.balance() >= this.state().cost);
  protected readonly hint = computed(() => {
    if (!this.previousUnlocked()) {
      return `Unlock level ${this.state().level - 1} first`;
    }
    const missing = this.state().cost - this.balance();
    return missing > 0 ? `Finish quests for ${missing} more` : 'Ready to unlock';
  });
}
