import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { COMPANION_URL } from '../session/companion-session';
import { AuthService } from './auth.service';

export const signedInOnly: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (inject(COMPANION_URL) === '' || (await auth.load())) {
    return true;
  }
  return router.createUrlTree(['/welcome'], {
    queryParams: state.url === '/' ? {} : { returnUrl: state.url },
  });
};

export const signedOutOnly: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return (await auth.load()) ? router.createUrlTree(['/']) : true;
};
