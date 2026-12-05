import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { BACKEND_UNREACHABLE } from '../data/request-state';
import { DueKind } from '../session/protocol';

export interface DueItem {
  kind: DueKind;
  id: string;
  title: string;
  due_at: string;
  repeats: boolean;
  delay_left: number;
  quiet: boolean;
}

interface DueList {
  items: DueItem[];
}

export type DueAnswer =
  | { answer: 'start' | 'done' }
  | { answer: 'delay'; minutes: number }
  | { answer: 'reschedule'; day: string };

export const POLL_MS = 15_000;
export const SAFE_WAIT_MS = 120_000;

@Injectable()
export class DueWatch {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/play/due`;
  private readonly since = new Date().toISOString();
  private readonly items = signal<readonly DueItem[]>([]);
  private readonly ready = signal(false);
  private deadline: ReturnType<typeof setTimeout> | null = null;

  readonly problem = signal<string | null>(null);
  readonly waiting = computed(() => this.items().length > 0);
  readonly current = computed(() => (this.ready() ? (this.items()[0] ?? null) : null));

  constructor() {
    void this.poll();
    const timer = setInterval(() => void this.poll(), POLL_MS);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      this.stopWaiting();
    });
  }

  show(): void {
    if (this.waiting()) {
      this.stopWaiting();
      this.ready.set(true);
    }
  }

  async answer(item: DueItem, answer: DueAnswer): Promise<boolean> {
    this.problem.set(null);
    try {
      await firstValueFrom(this.http.post(`${this.url}/${item.kind}/${item.id}`, answer));
    } catch (error) {
      if (!(error instanceof HttpErrorResponse && error.status === 404)) {
        this.problem.set(BACKEND_UNREACHABLE);
        return false;
      }
    }
    this.update(this.items().filter((other) => other.id !== item.id));
    return true;
  }

  private async poll(): Promise<void> {
    try {
      const due = await firstValueFrom(
        this.http.get<DueList>(this.url, { params: { since: this.since } }),
      );
      this.update(due.items);
    } catch {
      return;
    }
  }

  private update(items: readonly DueItem[]): void {
    this.items.set([...items].sort((a, b) => Math.sign(a.delay_left) - Math.sign(b.delay_left)));
    if (!items.length) {
      this.stopWaiting();
      this.ready.set(false);
    } else if (items.some((item) => item.delay_left === 0)) {
      this.show();
    } else if (!this.ready()) {
      this.deadline ??= setTimeout(() => this.show(), SAFE_WAIT_MS);
    }
  }

  private stopWaiting(): void {
    if (this.deadline !== null) {
      clearTimeout(this.deadline);
      this.deadline = null;
    }
  }
}
