import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { LEAVE } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const leave = inject(LEAVE);
  if (!request.url.startsWith(environment.apiUrl)) {
    return next(request);
  }
  return next(request.clone({ withCredentials: true })).pipe(
    catchError((error: unknown) => {
      const expired =
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !request.url.includes('/auth/');
      if (expired) {
        leave();
      }
      return throwError(() => error);
    }),
  );
};
