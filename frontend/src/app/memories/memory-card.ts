import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Autofocus } from '../ui/autofocus';
import { Button } from '../ui/button';
import { Card, CardTone } from '../ui/card';
import { DeleteButton } from '../ui/delete-button';
import { Icon } from '../ui/icon';
import { RelativeTimePipe } from '../ui/relative-time-pipe';
import { MEMORY_KIND_INFO, Memory, MemoryKind } from './memory';

const TONES: Record<MemoryKind, CardTone> = {
  goal: 'butter',
  commitment: 'blush',
  habit: 'mint',
  preference: 'plain',
  recent_context: 'sky',
};

@Component({
  selector: 'app-memory-card',
  imports: [RouterLink, Autofocus, Button, Card, DeleteButton, Icon, RelativeTimePipe],
  template: `
    <article app-card class="flex h-full min-h-36 flex-col gap-2 p-3.5" [tone]="tone()">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-bold tracking-wider text-ink-muted">{{ info().tag }}</span>
        <app-icon [name]="info().icon" />
      </div>
      @if (editing()) {
        <form class="grid gap-2" (submit)="$event.preventDefault(); saved.emit(draft())">
          <label [for]="'memory-' + memory().id" class="sr-only">Memory</label>
          <textarea
            #field
            appAutofocus
            rows="3"
            maxlength="300"
            class="w-full resize-y rounded-md border-2 border-ink bg-parchment/70 px-2 py-1.5"
            [id]="'memory-' + memory().id"
            [value]="draft()"
            (input)="draft.set(field.value)"
          ></textarea>
          <div class="flex gap-1.5">
            <button app-button variant="primary" type="submit">Save</button>
            <button app-button type="button" (click)="cancelled.emit()">Cancel</button>
          </div>
        </form>
      } @else {
        <p class="flex-1 text-lg leading-snug wrap-anywhere">{{ memory().content }}</p>
        <footer class="flex items-center justify-between">
          <a
            class="text-xs font-bold text-ink-muted hover:underline"
            [routerLink]="['/diary', memory().id]"
            aria-label="Open memory"
          >
            {{ memory().updated_at | relativeTime }} →
          </a>
          <span class="flex">
            <button
              app-button
              variant="ghost"
              type="button"
              aria-label="Edit memory"
              (click)="editStarted.emit()"
            >
              <app-icon name="pencil" />
            </button>
            <app-delete-button
              label="Forget memory"
              question="Forget this memory?"
              confirmLabel="Forget"
              (confirmed)="removed.emit()"
            />
          </span>
        </footer>
      }
    </article>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MemoryCard {
  readonly memory = input.required<Memory>();
  readonly editing = input(false);
  readonly editStarted = output();
  readonly cancelled = output();
  readonly saved = output<string>();
  readonly removed = output();

  protected readonly info = computed(() => MEMORY_KIND_INFO[this.memory().kind]);
  protected readonly tone = computed(() => TONES[this.memory().kind]);
  protected readonly draft = linkedSignal(() => (this.editing() ? this.memory().content : ''));
}
