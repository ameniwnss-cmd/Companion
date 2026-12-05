import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  output,
  signal,
} from '@angular/core';
import { Orb, OrbState } from '../orb/orb';
import { CompanionSession } from '../session/companion-session';
import { HandsFree } from '../session/hands-free';
import { PendingItem } from '../session/protocol';
import { PushToTalk } from '../session/push-to-talk';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { HoldToTalk } from '../ui/hold-to-talk';
import { Icon } from '../ui/icon';
import { AudioPlayer } from '../voice/audio-player';
import { Recorder } from '../voice/recorder';
import { Captions } from './captions';
import { PendingCard } from './pending-card';
import { ticksOff } from './ticks-off';

const HINTS: Record<OrbState, string> = {
  idle: 'Hold the button, or the space bar, and talk',
  listening: 'Listening…',
  thinking: 'Thinking…',
  speaking: 'Talking. Hold to interrupt.',
  offline: "Can't reach your companion. Is the backend running?",
};
const HANDS_FREE_HINTS: Partial<Record<OrbState, string>> = {
  idle: "Hands-free is on. Just talk, and pause when you're done.",
  speaking: "Talking. I'll listen again when I'm done.",
};

@Component({
  selector: 'app-conversation',
  imports: [Orb, Button, Card, Icon, HoldToTalk, Captions, PendingCard],
  templateUrl: './conversation.html',
  providers: [PushToTalk, HandsFree],
  host: { class: 'flex w-full max-w-xl flex-col items-center gap-4' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Conversation {
  protected readonly session = inject(CompanionSession);
  protected readonly talk = inject(PushToTalk);
  protected readonly handsFree = inject(HandsFree);
  protected readonly player = inject(AudioPlayer);
  private readonly recorder = inject(Recorder);
  private readonly dismissedSaved = signal<number | null>(null);

  readonly plansChanged = output();

  protected readonly orbState = computed<OrbState>(() => {
    const state = this.session.state();
    if (state === 'closed') {
      return 'offline';
    }
    if (this.talk.recording() || this.handsFree.hearing()) {
      return 'listening';
    }
    if (this.player.playing() || state === 'speaking') {
      return 'speaking';
    }
    return state === 'thinking' ? 'thinking' : 'idle';
  });

  protected readonly hint = computed(() => {
    const state = this.orbState();
    return (this.handsFree.on() && HANDS_FREE_HINTS[state]) || HINTS[state];
  });

  protected readonly saved = computed(() => {
    const saved = this.session.lastSaved();
    return saved && saved.id !== this.dismissedSaved() ? saved : null;
  });

  protected readonly problem = computed(() => {
    const entries = this.session.entries();
    const last = entries.at(-1);
    return last?.from === 'system' ? last.text : null;
  });

  constructor() {
    let seen = 0;
    effect(() => {
      const version = this.session.plansVersion();
      if (version > seen) {
        seen = version;
        this.plansChanged.emit();
      }
    });
  }

  protected readonly level = (): number => {
    if (this.handsFree.hearing()) {
      return this.handsFree.level();
    }
    return this.talk.recording() ? this.recorder.level() : this.player.level();
  };

  protected savedLabel(items: readonly PendingItem[]): string {
    const done = ticksOff(items) ? 'Ticked off' : 'Saved';
    return items.length === 1 ? done : `${done} all ${items.length}`;
  }

  protected dismissSaved(id: number): void {
    this.dismissedSaved.set(id);
  }

  protected toggleMute(): void {
    this.player.muted.update((muted) => !muted);
    if (this.player.muted()) {
      this.player.stop();
    }
  }
}
