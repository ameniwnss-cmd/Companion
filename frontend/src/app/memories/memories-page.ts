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
import { ConfirmDialog } from '../ui/confirm-dialog';
import { Empty } from '../ui/empty';
import { Filter, FilterOption } from '../ui/filter';
import { Icon } from '../ui/icon';
import { GameMilestones } from './game-milestones';
import { MemoriesService } from './memories.service';
import { MEMORY_KINDS, Memory, MemoryKind } from './memory';
import { MemoryCard } from './memory-card';

type KindFilter = MemoryKind | 'all';

@Component({
  selector: 'app-memories-page',
  imports: [MenuPage, Button, ConfirmDialog, Empty, Filter, Icon, MemoryCard, GameMilestones],
  templateUrl: './memories-page.html',
  providers: [MemoriesService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MemoriesPage implements OnInit {
  protected readonly store = inject(MemoriesService);
  protected readonly kind = signal<KindFilter>('all');
  protected readonly editingId = signal<string | null>(null);
  protected readonly forgetting = signal(false);

  protected readonly filters = computed<FilterOption<KindFilter>[]>(() => [
    { value: 'all', label: 'Everything' },
    ...MEMORY_KINDS.filter((k) => this.store.byKind().has(k.kind)).map((k) => ({
      value: k.kind,
      label: k.label,
    })),
  ]);
  protected readonly shown = computed(() => {
    const kind = this.kind();
    return this.store.memories().filter((m) => kind === 'all' || m.kind === kind);
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected async save(memory: Memory, draft: string): Promise<void> {
    const content = draft.trim();
    if (content && content !== memory.content) {
      await this.store.update(memory.id, { content });
    }
    this.editingId.set(null);
  }

  protected async forgetEverything(): Promise<void> {
    this.forgetting.set(false);
    await this.store.forgetEverything();
    this.kind.set('all');
  }
}
