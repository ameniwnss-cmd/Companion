import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
  output,
} from '@angular/core';
import { Button } from '../ui/button';
import { Check } from '../ui/check';
import { DeleteButton } from '../ui/delete-button';
import { Icon } from '../ui/icon';
import { Task } from './quest-store';
import { clockTime, repeatLabel } from './repeat';

@Component({
  selector: '[app-task-item]',
  imports: [DatePipe, Button, Check, DeleteButton, Icon],
  template: `
    <div class="grid min-w-0 flex-1 gap-0.5">
      <app-check [checked]="task().done" (toggled)="toggled.emit()">{{ task().title }}</app-check>
      @if (task().repeat_days; as days) {
        <span class="flex items-center gap-1 pl-7 text-xs text-ink-muted uppercase">
          <app-icon name="repeat" />{{ repeats(days) }}
          @if (time(); as at) {
            · {{ at | date: 'h:mm a' }}
          }
        </span>
      } @else if (task().due_at; as due) {
        <span class="pl-7 text-xs text-ink-muted uppercase"
          >Due {{ due | date: dateFormat() }}</span
        >
      }
    </div>
    @if (editable()) {
      <button
        app-button
        variant="ghost"
        type="button"
        [attr.aria-label]="'Edit task ' + task().title"
        (click)="edited.emit()"
      >
        <app-icon name="pencil" />
      </button>
    }
    @if (removable()) {
      <app-delete-button
        [label]="'Delete task ' + task().title"
        question="Delete this task?"
        (confirmed)="removed.emit()"
      />
    }
  `,
  host: {
    class: 'cozy-tile flex items-center gap-2.5 px-3 py-2',
    '[class.done]': 'task().done',
    '[class.opacity-60]': 'task().done',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskItem {
  readonly task = input.required<Task>();
  readonly removable = input(false, { transform: booleanAttribute });
  readonly editable = input(false, { transform: booleanAttribute });
  readonly edited = output();
  readonly dateFormat = input('EEE d MMM, h:mm a');
  readonly toggled = output();
  readonly removed = output();

  protected readonly repeats = repeatLabel;
  protected readonly time = computed(() => {
    const at = this.task().time_of_day;
    return at ? clockTime(at) : null;
  });
}
