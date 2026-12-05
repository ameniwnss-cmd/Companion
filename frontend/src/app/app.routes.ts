import { Routes } from '@angular/router';
import { signedInOnly, signedOutOnly } from './auth/guards';
import { devRoutes } from './dev/dev.routes';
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
        path: 'account',
        title: 'Account',
        loadComponent: () => import('./account/account-page').then((m) => m.AccountPage),
      },
      ...devRoutes,
    ],
  },
  { path: '**', redirectTo: '' },
];
