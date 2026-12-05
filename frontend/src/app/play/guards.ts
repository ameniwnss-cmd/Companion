import { inject } from '@angular/core';
import { CanActivateFn, CanDeactivateFn, Router } from '@angular/router';
import { PlayStore } from './play-store';

export interface RunInProgress {
  confirmLeave(): boolean | Promise<boolean>;
}

export const unlockedLevelOnly: CanActivateFn = async (route) => {
  const store = inject(PlayStore);
  const router = inject(Router);
  await store.load();
  return store.isUnlocked(Number(route.paramMap.get('level'))) || router.createUrlTree(['/play']);
};

export const leaveRunGuard: CanDeactivateFn<RunInProgress> = (page) => page.confirmLeave();
