import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MenuPage } from '../layout/menu-page';
import { QuestStore } from '../plans/quest-store';
import { ConfirmDialog } from '../ui/confirm-dialog';
import { SparksPipe } from '../ui/sparks-pipe';
import { LEVELS } from './game/levels';
import { LevelCard } from './level-card';
import { LevelState, PlayStore } from './play-store';

@Component({
  selector: 'app-play-page',
  imports: [MenuPage, LevelCard, ConfirmDialog, SparksPipe],
  template: `
    <app-menu-page
      eyebrow="PLAY SPACE"
      heading="Firefly Grove"
      icon="gamepad"
      footer="✦ QUESTS EARN SPARKS, SPARKS OPEN LEVELS ✦"
      [error]="store.error()"
    >
      <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        @for (state of store.levels(); track state.level) {
          <li>
            <app-level-card
              class="h-full"
              [definition]="levels[state.level - 1]"
              [state]="state"
              [balance]="balance()"
              [previousUnlocked]="state.level === 1 || store.isUnlocked(state.level - 1)"
              [busy]="store.loading()"
              (unlock)="choosing.set(state)"
            />
          </li>
        }
      </ul>
      <p class="mt-4 text-center text-sm text-ink-muted">
        Move with the arrows or A and D · jump twice with Space · dash with Shift · pause with P ·
        hold
        <kbd class="rounded border-2 border-ink px-1.5 font-mono">T</kbd> to talk. When something
        timed is due, the game pauses at a safe moment
      </p>
    </app-menu-page>

    @if (choosing(); as level) {
      <app-confirm-dialog
        [heading]="'Spend ' + (level.cost | sparks) + ' on ' + levels[level.level - 1].name + '?'"
        confirmLabel="Unlock"
        confirmVariant="primary"
        (confirmed)="unlock(level)"
        (cancelled)="choosing.set(null)"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayPage implements OnInit {
  protected readonly store = inject(PlayStore);
  private readonly quests = inject(QuestStore);
  protected readonly levels = LEVELS;
  protected readonly balance = computed(() => this.quests.sparks()?.balance ?? 0);
  protected readonly choosing = signal<LevelState | null>(null);

  ngOnInit(): void {
    void this.store.load();
    this.quests.refreshSparks();
  }

  protected unlock(level: LevelState): void {
    this.choosing.set(null);
    void this.store.unlock(level.level);
  }
}
