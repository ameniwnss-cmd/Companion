import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MenuPage } from '../layout/menu-page';
import { Button } from '../ui/button';
import { Empty } from '../ui/empty';
import { Filter, FilterOption } from '../ui/filter';
import { Icon } from '../ui/icon';
import { QuestDraft, QuestStore, Task } from './quest-store';
import { QuestForm } from './quest-form';
import { ReminderItem } from './reminder-item';
import { TaskItem } from './task-item';
import { WeeklyPlanCard } from './weekly-plan-card';

type TaskFilter = 'all' | 'open' | 'done';

const FILTERS: readonly FilterOption<TaskFilter>[] = [
  { value: 'all', label: 'All quests' },
  { value: 'open', label: 'In progress' },
  { value: 'done', label: 'Completed' },
];

@Component({
  selector: 'app-plans-page',
  imports: [
    MenuPage,
    Button,
    Empty,
    Filter,
    Icon,
    QuestForm,
    ReminderItem,
    TaskItem,
    WeeklyPlanCard,
  ],
  templateUrl: './plans-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlansPage implements OnInit {
  protected readonly plans = inject(QuestStore);
  protected readonly form = signal<{ task: Task | null } | null>(null);
  protected readonly saving = signal(false);
  protected readonly filters = FILTERS;
  protected readonly filter = signal<TaskFilter>('all');

  protected readonly doneCount = computed(() => this.plans.tasks().filter((t) => t.done).length);
  protected readonly shownTasks = computed(() => {
    const filter = this.filter();
    return this.plans.tasks().filter((t) => filter === 'all' || t.done === (filter === 'done'));
  });
  protected readonly empty = computed(
    () =>
      !this.plans.loading() &&
      !this.plans.error() &&
      this.plans.tasks().length +
        this.plans.reminders().length +
        this.plans.weeklyPlans().length ===
        0,
  );

  ngOnInit(): void {
    this.plans.refresh();
  }

  protected async save(draft: QuestDraft): Promise<void> {
    const open = this.form();
    this.saving.set(true);
    if (await this.plans.save(draft, open?.task?.id)) {
      this.form.set(null);
    }
    this.saving.set(false);
  }
}
