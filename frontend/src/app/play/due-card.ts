import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Button } from '../ui/button';
import { localDay } from '../ui/validators';
import { DueAnswer, DueItem } from './due-watch';
import { RescheduleForm } from './reschedule-form';

const DELAYS = [5, 10, 15, 30];

@Component({
  selector: 'app-due-card',
  imports: [DatePipe, Button, RescheduleForm],
  template: `
    <p class="text-lg font-bold">{{ item().title }}</p>
    <p class="text-sm">Set for {{ item().due_at | date: 'shortTime' }}</p>

    <button app-button variant="primary" type="button" (click)="answered.emit({ answer: 'start' })">
      Start it
    </button>

    @if (item().delay_left > 0) {
      <p class="text-xs">Remind me in ({{ item().delay_left }} minutes of delay left)</p>
      <div class="flex justify-center gap-2" role="group" aria-label="Delay">
        @for (minutes of delays(); track minutes) {
          <button
            app-button
            type="button"
            class="whitespace-nowrap max-sm:px-2!"
            (click)="answered.emit({ answer: 'delay', minutes })"
          >
            {{ minutes }} min
          </button>
        }
      </div>
    } @else {
      <p class="text-sm font-bold">No delay left. Start it or move it to another day.</p>
    }

    <div class="flex flex-wrap justify-center gap-2">
      <button app-button type="button" (click)="answered.emit({ answer: 'done' })">
        Already done
      </button>
      @if (item().repeats) {
        <button app-button type="button" (click)="moveTo(tomorrow)">Skip today</button>
      } @else if (item().delay_left > 0) {
        <button app-button type="button" (click)="moveTo(tomorrow)">Tomorrow</button>
      }
    </div>
    @if (!item().repeats && item().delay_left === 0) {
      <app-reschedule-form (picked)="moveTo($event)" />
    }

    @if (problem(); as message) {
      <p class="text-sm font-bold text-danger" role="alert">{{ message }}</p>
    }
  `,
  host: { class: 'grid gap-2' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DueCard {
  readonly item = input.required<DueItem>();
  readonly problem = input<string | null>(null);
  readonly answered = output<DueAnswer>();

  protected readonly tomorrow = localDay(1);
  protected readonly delays = computed(() =>
    DELAYS.filter((minutes) => minutes <= this.item().delay_left),
  );

  protected moveTo(day: string): void {
    this.answered.emit({ answer: 'reschedule', day });
  }
}
