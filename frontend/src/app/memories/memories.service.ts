import { HttpClient, HttpResourceRef, httpResource } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { requestState } from '../data/request-state';
import { Memory, MemoryChanges, MemoryKind } from './memory';

@Injectable()
export class MemoriesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/memories`;

  private readonly _memories = signal<readonly Memory[]>([]);
  private readonly request = requestState();

  readonly memories = this._memories.asReadonly();
  readonly error = this.request.error;
  readonly loading = this.request.loading;
  readonly byKind = computed(() => {
    const groups = new Map<MemoryKind, Memory[]>();
    for (const memory of this._memories()) {
      groups.set(memory.kind, [...(groups.get(memory.kind) ?? []), memory]);
    }
    return groups;
  });

  one(id: () => string): HttpResourceRef<Memory | undefined> {
    return httpResource<Memory>(() => `${this.url}/${id()}`);
  }

  async load(): Promise<void> {
    await this.request.run(async () => {
      this._memories.set(await firstValueFrom(this.http.get<Memory[]>(this.url)));
    });
  }

  async update(id: string, changes: MemoryChanges): Promise<void> {
    await this.request.run(async () => {
      const updated = await firstValueFrom(this.http.patch<Memory>(`${this.url}/${id}`, changes));
      this._memories.update((all) => all.map((m) => (m.id === id ? updated : m)));
    });
  }

  async remove(id: string): Promise<void> {
    await this.request.run(async () => {
      await firstValueFrom(this.http.delete(`${this.url}/${id}`));
      this._memories.update((all) => all.filter((m) => m.id !== id));
    });
  }

  async forgetEverything(): Promise<void> {
    await this.request.run(async () => {
      await firstValueFrom(this.http.delete(this.url));
      this._memories.set([]);
    });
  }
}
