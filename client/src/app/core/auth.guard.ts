import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';

/** Lets signed-in users through; everyone else goes to /login and comes back afterwards. */
export const authGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(AuthService)
    .ensureSession()
    .pipe(map((ok) => ok || router.createUrlTree(['/login'], { queryParams: state.url !== '/' ? { returnUrl: state.url } : {} })));
};

/** Keeps signed-in users off the login page. */
export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(AuthService)
    .ensureSession()
    .pipe(map((ok) => (ok ? router.createUrlTree(['/']) : true)));
};
