import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BACKEND_UNREACHABLE } from '../data/request-state';
import { MenuPage } from '../layout/menu-page';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { DeleteButton } from '../ui/delete-button';
import { Empty } from '../ui/empty';
import { Icon } from '../ui/icon';
import { RelativeTimePipe } from '../ui/relative-time-pipe';
import { MemoriesService } from './memories.service';
import { MEMORY_KIND_INFO } from './memory';

@Component({
  selector: 'app-memory-detail-page',
  imports: [
    DatePipe,
    RouterLink,
    MenuPage,
    Button,
    Card,
    DeleteButton,
    Empty,
    Icon,
    RelativeTimePipe,
  ],
  template: `
    <app-menu-page
      eyebrow="ONE LITTLE MEMORY"
      heading="Memory"
      icon="diary"
      footer="♡ YOUR STORY, ONE MEMORY AT A TIME ♡"
      [error]="problem()"
    >
      <a app-button routerLink="/diary" class="mb-4">
        <app-icon name="arrow-left" />Back to the diary
      </a>
      @if (memory.hasValue()) {
        @let found = memory.value();
        <article app-card tone="plain" class="grid gap-3 p-4">
          <span class="text-xs font-bold tracking-wider text-ink-muted">
            {{ info[found.kind].tag }}
          </span>
          <p class="text-2xl leading-snug wrap-anywhere">{{ found.content }}</p>

          <section aria-labelledby="source-heading">
            <h2 id="source-heading" class="text-sm font-bold">Where it came from</h2>
            @if (found.source_quote) {
              <blockquote class="mt-1 border-l-4 border-amber pl-3 wrap-anywhere">
                You said: “{{ found.source_quote }}”
              </blockquote>
            } @else {
              <p class="mt-1 text-ink-muted">The words behind this memory weren't kept.</p>
            }
          </section>

          <footer class="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span class="text-ink-muted">
              Learned {{ found.created_at | date: 'd MMMM y' }} ({{
                found.created_at | relativeTime
              }})
              @if (found.expires_at) {
                · forgotten {{ found.expires_at | relativeTime }}
              }
            </span>
            <app-delete-button
              label="Forget memory"
              question="Forget this memory?"
              confirmLabel="Forget"
              (confirmed)="forget()"
            />
          </footer>
        </article>
      } @else if (memory.isLoading()) {
        <app-empty>Opening the page…</app-empty>
      }
    </app-menu-page>
  `,
  providers: [MemoriesService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MemoryDetailPage {
  readonly id = input.required<string>();

  private readonly store = inject(MemoriesService);
  private readonly router = inject(Router);
  protected readonly memory = this.store.one(() => this.id());
  protected readonly info = MEMORY_KIND_INFO;

  protected readonly problem = computed(() => {
    const error = this.memory.error();
    if (!error) {
      return this.store.error();
    }
    const missing = error instanceof HttpErrorResponse && [404, 422].includes(error.status);
    return missing ? "This memory isn't in your diary." : BACKEND_UNREACHABLE;
  });

  protected async forget(): Promise<void> {
    await this.store.remove(this.id());
    if (!this.store.error()) {
      await this.router.navigateByUrl('/diary');
    }
  }
}
