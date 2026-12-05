import { Routes } from '@angular/router';
import { signedInOnly, signedOutOnly } from './auth/guards';
import { devRoutes } from './dev/dev.routes';
import { leaveRunGuard, unlockedLevelOnly } from './play/guards';
import { TalkPage } from './talk/talk-page';

export const routes: Routes = [
  {
    path: 'welcome',
    title: 'Welcome',
    canActivate: [signedOutOnly],
    loadComponent: () => import('./auth/welcome-page').then((m) => m.WelcomePage),
  },
  {
    path: '',
    canActivateChild: [signedInOnly],
    children: [
      { path: '', component: TalkPage, title: 'Companion' },
      {
        path: 'quests',
        title: 'Quest log',
        loadComponent: () => import('./plans/plans-page').then((m) => m.PlansPage),
      },
      {
        path: 'diary',
        title: 'Diary',
        loadComponent: () => import('./memories/memories-page').then((m) => m.MemoriesPage),
      },
      {
        path: 'diary/:id',
        title: 'Memory',
        loadComponent: () =>
          import('./memories/memory-detail-page').then((m) => m.MemoryDetailPage),
      },
      {
        path: 'play',
        title: 'Play',
        loadComponent: () => import('./play/play-page').then((m) => m.PlayPage),
      },
      {
        path: 'play/:level',
        title: 'Firefly Grove',
        canActivate: [unlockedLevelOnly],
        canDeactivate: [leaveRunGuard],
        loadComponent: () => import('./play/level-page').then((m) => m.LevelPage),
      },
      {
        path: 'account',
        title: 'Account',
        loadComponent: () => import('./account/account-page').then((m) => m.AccountPage),
      },
      ...devRoutes,
    ],
  },
  { path: '**', redirectTo: '' },
];
