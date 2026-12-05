import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnChanges,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { QuestStore } from '../plans/quest-store';
import { RoomScene } from '../scene/room-scene';
import { CompanionSession } from '../session/companion-session';
import { GameContextEvent, GameMoment } from '../session/protocol';
import { Autofocus } from '../ui/autofocus';
import { Button } from '../ui/button';
import { ConfirmDialog } from '../ui/confirm-dialog';
import { Icon } from '../ui/icon';
import { LevelTimePipe } from '../ui/level-time-pipe';
import { AudioPlayer } from '../voice/audio-player';
import { DueCard } from './due-card';
import { DueAnswer, DueItem, DueWatch } from './due-watch';
import { GameEvent, Hud, MAX_HEARTS, RunResult } from './game/types';
import { LEVELS } from './game/levels';
import { GameCanvas } from './game-canvas';
import { GameCompanion } from './game-companion';
import { GameHud } from './game-hud';
import { GameKeys, KeyPress } from './game-keys';
import { GameOverlay } from './game-overlay';
import { RunInProgress } from './guards';
import { PlayStore } from './play-store';
import { TouchPad } from './touch-pad';

export type Screen = GameContextEvent['screen'];

const REMEMBERED_MOMENTS = 6;
const SAFE_MOMENTS: readonly GameEvent['type'][] = ['checkpoint', 'fell', 'over', 'completed'];

@Component({
  selector: 'app-level-page',
  imports: [
    RouterLink,
    RoomScene,
    Autofocus,
    Button,
    ConfirmDialog,
    Icon,
    LevelTimePipe,
    DueCard,
    GameCanvas,
    GameCompanion,
    GameHud,
    GameKeys,
    GameOverlay,
    TouchPad,
  ],
  providers: [DueWatch],
  template: `
    <app-room-scene decorative still />
    <main
      class="relative z-1 mx-auto grid w-full content-start justify-center gap-3 px-3 py-2 lg:grid-cols-[minmax(20rem,calc((100dvh-12rem)*5/3))_16rem]"
      [appGameKeys]="screen() === 'playing'"
      (keyPressed)="press($event)"
      (keyReleased)="release($event)"
      (focusLost)="pause()"
    >
      <div class="flex items-center gap-2 lg:col-start-1">
        <a app-button routerLink="/play"><app-icon name="arrow-left" />Levels</a>
        <h1 class="flex-1 truncate text-center font-display text-lg">{{ definition().name }}</h1>
        <button
          app-button
          variant="tool"
          type="button"
          [attr.aria-label]="muted() ? 'Turn sound on' : 'Turn sound off'"
          (click)="muted.set(!muted())"
        >
          <app-icon [name]="muted() ? 'mute' : 'volume'" />
        </button>
        <button
          app-button
          variant="tool"
          type="button"
          aria-label="Pause"
          [disabled]="screen() !== 'playing'"
          (click)="pause()"
        >
          <app-icon name="pause" />
        </button>
      </div>

      <div
        class="relative aspect-[5/3] w-full overflow-hidden rounded-md border-4 border-line lg:col-start-1"
      >
        <app-game-canvas
          [level]="definition()"
          [muted]="muted() || companion.talking()"
          (hudChanged)="hud.set($event)"
          (happened)="onGameEvent($event)"
        />
        @if (hud(); as state) {
          <app-game-hud
            class="pointer-events-none absolute inset-x-0 top-0 z-10"
            [name]="'Level ' + level()"
            [hud]="state"
          />
        }

        @if (due.current(); as item) {
          <app-game-overlay class="max-sm:fixed max-sm:top-20" heading="It's time">
            <app-due-card
              [item]="item"
              [problem]="due.problem()"
              (answered)="reply(item, $event)"
            />
          </app-game-overlay>
        } @else {
          @switch (screen()) {
            @case ('paused') {
              <app-game-overlay heading="Paused">
                @if (note(); as text) {
                  <p class="text-sm font-bold" role="status">{{ text }}</p>
                }
                <button app-button appAutofocus variant="primary" type="button" (click)="resume()">
                  Resume
                </button>
                <button app-button type="button" (click)="restart()">Restart level</button>
              </app-game-overlay>
            }
            @case ('over') {
              <app-game-overlay heading="Try again">
                <p class="text-sm">Dash through danger or land on monsters from above.</p>
                <button app-button appAutofocus variant="primary" type="button" (click)="restart()">
                  Retry level
                </button>
                <a app-button routerLink="/play">All levels</a>
              </app-game-overlay>
            }
            @case ('complete') {
              @if (result(); as run) {
                <app-game-overlay heading="Level clear">
                  <p class="text-2xl" role="img" [attr.aria-label]="run.stars + ' of 3 stars'">
                    @for (star of [1, 2, 3]; track star) {
                      <span [class]="star <= run.stars ? 'text-amber' : 'text-ink/25'">★</span>
                    }
                  </p>
                  <p class="text-sm" data-testid="result">
                    {{ run.score }} points · {{ run.orbs }}/{{ run.totalOrbs }} orbs ·
                    {{ run.timeMs | levelTime }}
                  </p>
                  @if (store.error(); as message) {
                    <p class="text-sm text-danger" role="alert">{{ message }}</p>
                  }
                  @if (next(); as target) {
                    <a app-button appAutofocus variant="primary" [routerLink]="target.link">
                      {{ target.label }}
                    </a>
                  }
                  <button app-button type="button" (click)="restart()">Play again</button>
                  <a app-button routerLink="/play">All levels</a>
                </app-game-overlay>
              }
            }
          }
        }
      </div>

      <app-touch-pad
        class="lg:col-start-1"
        (padPressed)="press($event)"
        (padReleased)="release($event)"
      />

      <app-game-companion
        #companion
        class="lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:self-start"
        [context]="context()"
      />
    </main>

    @if (leaving()) {
      <app-confirm-dialog
        heading="Leave this level? This run will be lost."
        confirmLabel="Leave"
        (confirmed)="answer(true)"
        (cancelled)="answer(false)"
      />
    }
  `,
  host: { class: 'block', '(window:keydown)': 'onShortcut($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelPage implements OnChanges, RunInProgress {
  readonly level = input.required<number, unknown>({ transform: numberAttribute });

  protected readonly store = inject(PlayStore);
  protected readonly due = inject(DueWatch);
  private readonly session = inject(CompanionSession);
  private readonly player = inject(AudioPlayer);
  private readonly quests = inject(QuestStore);
  protected readonly note = signal<string | null>(null);
  private announced = '';
  readonly screen = signal<Screen>('playing');
  protected readonly hud = signal<Hud | null>(null);
  protected readonly result = signal<RunResult | null>(null);
  protected readonly muted = signal(false);
  protected readonly leaving = signal<((leave: boolean) => void) | null>(null);
  protected readonly definition = computed(() => LEVELS[this.level() - 1]);
  protected readonly next = computed(() => {
    const level = this.level() + 1;
    if (level > LEVELS.length) {
      return null;
    }
    return this.store.isUnlocked(level)
      ? { link: ['/play', level], label: 'Next level' }
      : { link: ['/play'], label: 'Unlock the next level' };
  });

  private readonly moments = signal<readonly GameMoment[]>([]);
  protected readonly context = computed<GameContextEvent>(() => {
    const hud = this.hud();
    return {
      type: 'game_context',
      level: this.level(),
      screen: this.screen(),
      hearts: hud?.hearts ?? MAX_HEARTS,
      orbs: hud?.orbs ?? 0,
      total_orbs: hud?.totalOrbs ?? 0,
      seconds: hud?.seconds ?? 0,
      recent: [...this.moments()],
    };
  });

  private readonly canvas = viewChild.required(GameCanvas);

  constructor() {
    this.session.setPlaying(true);
    inject(DestroyRef).onDestroy(() => this.session.setPlaying(false));
    effect(() => {
      if (this.due.waiting() && this.screen() !== 'playing') {
        untracked(() => this.due.show());
      }
    });
    effect(() => {
      const item = this.due.current();
      if (item) {
        untracked(() => this.interrupt(item));
      }
    });
  }

  ngOnChanges(): void {
    this.forgetRun();
  }

  confirmLeave(): boolean | Promise<boolean> {
    if (this.screen() === 'over' || this.screen() === 'complete') {
      return true;
    }
    this.pause();
    this.leaving()?.(false);
    return new Promise((resolve) => this.leaving.set(resolve));
  }

  pause(): void {
    if (this.screen() === 'playing') {
      this.canvas().pause();
      this.screen.set('paused');
    }
  }

  protected resume(): void {
    if (this.due.current()) {
      return;
    }
    this.note.set(null);
    this.screen.set('playing');
    this.canvas().resume();
  }

  protected restart(): void {
    this.forgetRun();
    this.canvas().restart();
  }

  protected answer(leave: boolean): void {
    this.leaving()?.(leave);
    this.leaving.set(null);
  }

  protected press({ action, source }: KeyPress): void {
    this.canvas().controls.press(action, source);
  }

  protected release(source: string): void {
    this.canvas().controls.release(source);
  }

  protected onShortcut(event: KeyboardEvent): void {
    const blocked = this.leaving() || this.due.current();
    if (event.repeat || event.ctrlKey || event.metaKey || blocked) {
      return;
    }
    if (event.code === 'KeyP' || event.code === 'Escape') {
      if (this.screen() === 'paused') {
        this.resume();
      } else {
        this.pause();
      }
    } else if (event.code === 'KeyR' && this.screen() !== 'complete') {
      this.restart();
    }
  }

  protected async reply(item: DueItem, answer: DueAnswer): Promise<void> {
    if (!(await this.due.answer(item, answer))) {
      return;
    }
    if (answer.answer === 'start') {
      this.note.set('Your run is saved. Go and do it, then press Resume.');
    } else if (answer.answer === 'delay') {
      this.note.set(`I'll ask again in ${answer.minutes} minutes.`);
    } else {
      this.quests.refresh();
    }
  }

  private interrupt(item: DueItem): void {
    this.pause();
    const occurrence = `${item.id} ${item.due_at} ${item.delay_left}`;
    if (occurrence === this.announced) {
      return;
    }
    this.announced = occurrence;
    if (!item.quiet) {
      void this.player.chime();
    }
    this.session.announceDue(item.kind, item.id);
  }

  private forgetRun(): void {
    this.note.set(null);
    this.screen.set('playing');
    this.result.set(null);
    this.moments.set([]);
  }

  protected onGameEvent(event: GameEvent): void {
    const { type } = event;
    if (type !== 'over' && type !== 'completed') {
      this.moments.update((list) => [...list, type].slice(-REMEMBERED_MOMENTS));
    }
    if (event.type === 'over') {
      this.screen.set('over');
    } else if (event.type === 'completed') {
      const { timeMs, stars, score, golden } = event.result;
      this.result.set(event.result);
      this.screen.set('complete');
      void this.store.finish(this.level(), { time_ms: timeMs, stars, score, golden });
    }
    if (SAFE_MOMENTS.includes(type)) {
      this.due.show();
    }
  }
}
