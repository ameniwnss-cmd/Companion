import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
  output,
} from '@angular/core';
import { ActionKind, PendingItem } from '../session/protocol';
import { Button } from '../ui/button';
import { Icon, IconName } from '../ui/icon';
import { batchTitle, confirmWords } from './action-words';

const KIND_ICONS: Record<ActionKind, IconName> = {
  task: 'quests',
  reminder: 'bell',
  weekly_plan: 'calendar',
  complete_task: 'promise',
  cancel_reminder: 'bell',
  move_reminder: 'bell',
};

@Component({
  selector: '[app-pending-card]',
  imports: [Button, Icon],
  template: `
    <p class="text-xs font-bold tracking-wider text-ink-muted uppercase" id="pending-title">
      {{ title() }}
    </p>
    <ul class="grid gap-1.5 text-lg">
      @for (item of items(); track $index) {
        <li class="flex items-center gap-2">
          <app-icon [name]="icons[item.kind]" class="text-amber" />{{ item.summary }}
        </li>
      }
    </ul>
    <div class="flex gap-2.5">
      <button
        app-button
        variant="primary"
        type="button"
        [disabled]="disabled()"
        (click)="confirmed.emit()"
      >
        <app-icon name="check" />{{ confirmLabel() }}
      </button>
      <button app-button type="button" [disabled]="disabled()" (click)="cancelled.emit()">
        <app-icon name="close" />Cancel
      </button>
    </div>
  `,
  host: {
    class: 'cozy-card grid w-full animate-rise gap-2.5 px-5 py-4',
    role: 'group',
    'aria-labelledby': 'pending-title',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PendingCard {
  readonly items = input.required<readonly PendingItem[]>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly confirmed = output();
  readonly cancelled = output();

  protected readonly icons = KIND_ICONS;

  protected readonly title = computed(() => batchTitle(this.items()));
  protected readonly confirmLabel = computed(() => confirmWords(this.items()));
}
