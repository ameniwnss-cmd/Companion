import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Orb, OrbState } from '../orb/orb';
import { QuestStore } from '../plans/quest-store';
import { CompanionSession } from '../session/companion-session';
import { GameContextEvent } from '../session/protocol';
import { PushToTalk } from '../session/push-to-talk';
import { voiceState, whenPlansChange } from '../session/voice-state';
import { Captions } from '../talk/captions';
import { PendingCard } from '../talk/pending-card';
import { Button } from '../ui/button';
import { HoldToTalk } from '../ui/hold-to-talk';
import { Icon } from '../ui/icon';
import { AudioPlayer } from '../voice/audio-player';
import { Recorder } from '../voice/recorder';

const HINTS: Record<OrbState, string> = {
  idle: 'Quiet until you talk',
  listening: 'Listening…',
  thinking: 'Thinking…',
  speaking: 'Talking',
  offline: 'Offline. Reconnecting…',
};

@Component({
  selector: 'app-game-companion',
  imports: [Orb, Captions, PendingCard, Button, HoldToTalk, Icon],
  providers: [PushToTalk],
  template: `
    <app-orb class="w-24" [class.still]="state() === 'idle'" [state]="state()" [level]="level" />
    <p class="text-center text-sm text-parchment/80" data-testid="game-hint">{{ hint() }}</p>
    <button
      app-button
      variant="primary"
      type="button"
      appHoldToTalk
      holdKey="KeyT"
      (holdStart)="talk.start()"
      (holdEnd)="talk.stop(context())"
      [class.animate-talking]="talk.recording()"
      [class.bg-mint!]="talk.recording()"
      [disabled]="state() === 'offline'"
      [attr.aria-pressed]="talk.recording()"
    >
      <app-icon name="mic" />
      @if (talk.recording()) {
        Listening…
      } @else {
        Hold <kbd class="rounded border-2 border-ink bg-parchment px-1.5 font-mono">T</kbd> to talk
      }
    </button>

    @if (heard() || said()) {
      <app-captions class="mt-2" [heard]="heard()" [said]="said()" />
    }
    @if (session.pendingAction(); as action) {
      <div
        app-pending-card
        data-testid="pending-action"
        [items]="action.items"
        [disabled]="!session.canSend()"
        (confirmed)="session.resolve(action.actionId, true)"
        (cancelled)="session.resolve(action.actionId, false)"
      ></div>
    }
    @if (problem(); as text) {
      <p class="rounded-md border-2 border-ink bg-blush px-3 py-1.5 text-sm text-ink" role="alert">
        {{ text }}
      </p>
    }
  `,
  host: { class: 'flex w-full flex-col items-center gap-2' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameCompanion {
  readonly context = input.required<GameContextEvent>();

  protected readonly session = inject(CompanionSession);
  protected readonly talk = inject(PushToTalk);
  private readonly player = inject(AudioPlayer);
  private readonly recorder = inject(Recorder);
  private readonly since = (this.session.entries().at(-1)?.id ?? -1) + 1;

  readonly talking = this.talk.recording;

  protected readonly state = computed(() =>
    voiceState(this.session, this.talk.recording(), this.player.playing()),
  );
  protected readonly hint = computed(() => HINTS[this.state()]);
  protected readonly heard = computed(() => this.fresh(this.session.lastHeard()));
  protected readonly said = computed(() => this.fresh(this.session.lastSaid()));
  protected readonly problem = computed(() => {
    const last = this.session.entries().at(-1);
    return last?.from === 'system' && last.id >= this.since ? last.text : null;
  });

  constructor() {
    const quests = inject(QuestStore);
    whenPlansChange(this.session, () => quests.refresh());
  }

  protected readonly level = (): number =>
    this.talk.recording() ? this.recorder.level() : this.player.level();

  private fresh(entry: { id: number; text: string } | null): string | undefined {
    return entry && entry.id >= this.since ? entry.text : undefined;
  }
}
