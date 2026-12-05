import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';
import { DeleteButton } from '../ui/delete-button';
import { Reminder } from './quest-store';
import { repeatLabel } from './repeat';

@Component({
  selector: '[app-reminder-item]',
  imports: [DatePipe, DeleteButton],
  template: `
    <span class="grid flex-none font-bold">
      {{ reminder().remind_at | date: 'h:mm a' }}
      <span class="text-xs font-normal text-ink-muted uppercase">
        @if (reminder().repeat_days; as days) {
          {{ repeats(days) }}
        } @else {
          {{ reminder().delivered ? 'SENT' : (reminder().remind_at | date: 'EEE d MMM') }}
        }
      </span>
    </span>
    <span class="min-w-0 flex-1 wrap-anywhere">{{ reminder().title }}</span>
    @if (removable()) {
      <app-delete-button
        [label]="'Delete reminder ' + reminder().title"
        question="Delete this reminder?"
        (confirmed)="removed.emit()"
      />
    }
  `,
  host: {
    class: 'cozy-tile flex items-center gap-2.5 px-3 py-2',
    '[class.done]': 'reminder().delivered',
    '[class.opacity-60]': 'reminder().delivered',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReminderItem {
  readonly reminder = input.required<Reminder>();
  readonly removable = input(false, { transform: booleanAttribute });
  readonly removed = output();

  protected readonly repeats = repeatLabel;
}
