import { HttpClient, HttpErrorResponse, HttpResourceRef, httpResource } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { BACKEND_UNREACHABLE } from '../data/request-state';

export interface Task {
  id: string;
  title: string;
  due_at: string | null;
  repeat_days: string[] | null;
  time_of_day: string | null;
  done: boolean;
  created_at: string;
}

export type QuestDraft = Pick<Task, 'title' | 'due_at' | 'repeat_days' | 'time_of_day'>;

export interface Reminder {
  id: string;
  title: string;
  remind_at: string;
  repeat_days: string[] | null;
  delivered: boolean;
}

export interface PlanDay {
  day: string;
  activity: string;
  minutes: number | null;
}

export interface WeeklyPlan {
  id: string;
  name: string;
  sessions: PlanDay[];
  created_at: string;
}

export interface SparkSummary {
  balance: number;
  earned_today: number;
  daily_cap: number;
}

export type Collection = 'tasks' | 'reminders' | 'weekly-plans';

function valueOf<T>(list: HttpResourceRef<T[]>): T[] {
  return list.hasValue() ? list.value() : [];
}

function takeOut<T extends { id: string }>(list: HttpResourceRef<T[]>, id: string): () => void {
  const before = valueOf(list);
  const index = before.findIndex((item) => item.id === id);
  if (index < 0) {
    return () => undefined;
  }
  list.set(before.filter((item) => item.id !== id));
  return () => {
    const now = valueOf(list);
    list.set([...now.slice(0, index), before[index], ...now.slice(index)]);
  };
}

@Injectable({ providedIn: 'root' })
export class QuestStore {
  private readonly http = inject(HttpClient);
  private readonly url = environment.apiUrl;

  private readonly taskList = this.list<Task>('tasks');
  private readonly reminderList = this.list<Reminder>('reminders');
  private readonly planList = this.list<WeeklyPlan>('weekly-plans');
  private readonly sparkSummary = httpResource<SparkSummary>(() => `${this.url}/sparks`);
  private readonly resources = [
    this.taskList,
    this.reminderList,
    this.planList,
    this.sparkSummary,
  ] as const;
  private readonly failure = signal<string | null>(null);

  readonly tasks = computed<readonly Task[]>(() => valueOf(this.taskList));
  readonly reminders = computed<readonly Reminder[]>(() => valueOf(this.reminderList));
  readonly weeklyPlans = computed<readonly WeeklyPlan[]>(() => valueOf(this.planList));
  readonly sparks = computed(() =>
    this.sparkSummary.hasValue() ? this.sparkSummary.value() : null,
  );
  readonly loading = computed(() => this.resources.some((r) => r.isLoading()));
  readonly error = computed(
    () => this.failure() ?? (this.resources.some((r) => r.error()) ? BACKEND_UNREACHABLE : null),
  );

  refresh(): void {
    this.failure.set(null);
    for (const resource of this.resources) {
      resource.reload();
    }
  }

  refreshSparks(): void {
    this.sparkSummary.reload();
  }

  async setDone(task: Task, done: boolean): Promise<void> {
    this.failure.set(null);
    this.replace({ ...task, done });
    try {
      this.replace(
        await firstValueFrom(this.http.patch<Task>(`${this.url}/tasks/${task.id}`, { done })),
      );
      this.sparkSummary.reload();
    } catch (error) {
      this.replace(task);
      this.report(error);
    }
  }

  async save(draft: QuestDraft, id?: string): Promise<boolean> {
    this.failure.set(null);
    try {
      const saved = await firstValueFrom(
        id
          ? this.http.put<Task>(`${this.url}/tasks/${id}`, draft)
          : this.http.post<Task>(`${this.url}/tasks`, draft),
      );
      if (id) {
        this.replace(saved);
      } else {
        this.taskList.set([saved, ...valueOf(this.taskList)]);
      }
      return true;
    } catch (error) {
      this.report(error);
      return false;
    }
  }

  async remove(collection: Collection, id: string): Promise<void> {
    this.failure.set(null);
    const restore = this.takeOutOf(collection, id);
    try {
      await firstValueFrom(this.http.delete(`${this.url}/${collection}/${id}`));
    } catch (error) {
      restore();
      this.report(error);
    }
  }

  private list<T>(collection: Collection): HttpResourceRef<T[]> {
    return httpResource<T[]>(() => `${this.url}/${collection}`, { defaultValue: [] });
  }

  private takeOutOf(collection: Collection, id: string): () => void {
    switch (collection) {
      case 'tasks':
        return takeOut(this.taskList, id);
      case 'reminders':
        return takeOut(this.reminderList, id);
      case 'weekly-plans':
        return takeOut(this.planList, id);
    }
  }

  private replace(task: Task): void {
    this.taskList.set(valueOf(this.taskList).map((t) => (t.id === task.id ? task : t)));
  }

  private report(error: unknown): void {
    const detail =
      error instanceof HttpErrorResponse && error.status === 422
        ? (error.error as { detail?: unknown } | null)?.detail
        : null;
    this.failure.set(typeof detail === 'string' ? detail : BACKEND_UNREACHABLE);
  }
}
