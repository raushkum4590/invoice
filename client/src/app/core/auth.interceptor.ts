import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** When the session expires mid-use, any API call returns 401: send the user back to sign in. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return next(req).pipe(
    catchError((err: unknown) => {
      // Login/me 401s are handled by their callers.
      if (err instanceof HttpErrorResponse && err.status === 401 && !req.url.includes('/auth/') && auth.user() !== null) {
        auth.signedOut(router.url);
      }
      return throwError(() => err);
    }),
  );
};
