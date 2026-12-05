import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { SideCard } from '../layout/side-card';
import { QuestStore } from '../plans/quest-store';
import { ReminderItem } from '../plans/reminder-item';
import { TaskItem } from '../plans/task-item';
import { todayPlan, todayReminders, todayTasks } from '../plans/today';
import { ReminderAlerts } from '../session/reminder-alerts';
import { Button } from '../ui/button';
import { Empty } from '../ui/empty';
import { Icon } from '../ui/icon';
import { Conversation } from './conversation';

@Component({
  selector: 'app-room',
  imports: [SideCard, ReminderItem, TaskItem, Button, Empty, Icon, Conversation],
  template: `
    <app-conversation class="xl:order-2" (plansChanged)="plans.refresh()" />

    <app-side-card
      class="w-full max-w-xl animate-slide xl:order-1"
      heading="Today's quests"
      icon="sparkles"
      link="/quests"
      linkLabel="Open quest log"
      [count]="plan().length + tasks().length"
    >
      <ul class="grid max-h-64 gap-2 overflow-y-auto pb-1">
        @for (item of plan(); track $index) {
          <li
            class="flex items-center gap-2 rounded-md border-2 border-dashed border-ink px-2.5 py-2"
            data-testid="today-plan"
          >
            <app-icon name="calendar" class="text-amber" />
            <span>
              {{ item.activity }}
              <span class="block text-xs text-ink-muted uppercase">{{ item.plan }}</span>
            </span>
          </li>
        }
        @for (task of tasks(); track task.id) {
          <li
            app-task-item
            data-testid="today-task"
            dateFormat="EEE h:mm a"
            [task]="task"
            (toggled)="plans.setDone(task, true)"
          ></li>
        }
        @if (!plan().length && !tasks().length) {
          <li><app-empty>All clear. Rest well ♡</app-empty></li>
        }
      </ul>
    </app-side-card>

    <app-side-card
      class="w-full max-w-xl animate-slide xl:order-3"
      heading="Today's reminders"
      icon="bell"
      link="/quests"
      linkLabel="All reminders"
      [count]="upcoming()"
    >
      @if (alerts.permission() === 'default') {
        <button
          app-button
          variant="ghost"
          type="button"
          class="justify-self-center text-sm"
          (click)="alerts.enable()"
        >
          <app-icon name="bell" />Turn on pop-up alerts
        </button>
      }
      <ul class="grid max-h-64 gap-2 overflow-y-auto pb-1">
        @for (reminder of reminders(); track reminder.id) {
          <li app-reminder-item data-testid="today-reminder" [reminder]="reminder"></li>
        } @empty {
          <li><app-empty>All quiet for now.</app-empty></li>
        }
      </ul>
    </app-side-card>
  `,
  host: {
    class:
      'relative grid min-h-[calc(100dvh-5rem)] content-center items-center justify-items-center gap-5 px-4 py-6 xl:grid-cols-[16rem_minmax(0,1fr)_16rem]',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Room implements OnInit {
  protected readonly plans = inject(QuestStore);
  protected readonly alerts = inject(ReminderAlerts);
  protected readonly plan = computed(() => todayPlan(this.plans.weeklyPlans(), new Date()));
  protected readonly tasks = computed(() => todayTasks(this.plans.tasks(), new Date()));
  protected readonly reminders = computed(() => todayReminders(this.plans.reminders(), new Date()));
  protected readonly upcoming = computed(() => this.reminders().filter((r) => !r.delivered).length);

  ngOnInit(): void {
    this.plans.refresh();
  }
}
