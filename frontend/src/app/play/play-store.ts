import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { requestState } from '../data/request-state';
import { QuestStore } from '../plans/quest-store';

export interface LevelState {
  level: number;
  cost: number;
  unlocked: boolean;
  best_time_ms: number | null;
  best_stars: number;
  best_score: number;
  golden: boolean;
}

export interface LevelRun {
  time_ms: number;
  stars: number;
  score: number;
  golden: boolean;
}

@Injectable({ providedIn: 'root' })
export class PlayStore {
  private readonly http = inject(HttpClient);
  private readonly quests = inject(QuestStore);
  private readonly url = `${environment.apiUrl}/play/levels`;
  private readonly list = signal<readonly LevelState[]>([]);
  private readonly request = requestState();

  readonly levels = this.list.asReadonly();
  readonly loading = this.request.loading;
  readonly error = this.request.error;

  isUnlocked(level: number): boolean {
    return this.list().some((state) => state.level === level && state.unlocked);
  }

  load(): Promise<void> {
    return this.request.run(async () => {
      this.list.set(await firstValueFrom(this.http.get<LevelState[]>(this.url)));
    });
  }

  unlock(level: number): Promise<void> {
    return this.request.run(async () => {
      this.list.set(
        await firstValueFrom(this.http.post<LevelState[]>(`${this.url}/${level}/unlock`, null)),
      );
      this.quests.refreshSparks();
    });
  }

  finish(level: number, run: LevelRun): Promise<void> {
    return this.request.run(async () => {
      const saved = await firstValueFrom(
        this.http.post<LevelState>(`${this.url}/${level}/finish`, run),
      );
      this.list.update((list) => list.map((state) => (state.level === level ? saved : state)));
    });
  }
}
