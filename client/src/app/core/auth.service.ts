import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, Observable, of, tap } from 'rxjs';
import { environment } from '../../environments/environment';

/** Session state for the single-owner login. The session itself is an httpOnly cookie set by the API. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private base = `${environment.apiBase}/auth`;

  /** Signed-in email, or null. `undefined` until the first check with the server. */
  readonly user = signal<string | null | undefined>(undefined);

  /** Resolves true if there is a valid session (asks the server once, then uses the cached answer). */
  ensureSession(): Observable<boolean> {
    const known = this.user();
    if (known !== undefined) return of(known !== null);
    return this.http.get<{ email: string }>(`${this.base}/me`).pipe(
      tap((r) => this.user.set(r.email)),
      map(() => true),
      catchError(() => {
        this.user.set(null);
        return of(false);
      }),
    );
  }

  login(email: string, password: string) {
    return this.http.post<{ email: string }>(`${this.base}/login`, { email, password }).pipe(tap((r) => this.user.set(r.email)));
  }

  logout() {
    this.http.post<void>(`${this.base}/logout`, {}).subscribe({ complete: () => this.signedOut(), error: () => this.signedOut() });
  }

  /** Called when the API says the session is gone (expired or signed out elsewhere). */
  signedOut(returnUrl?: string) {
    this.user.set(null);
    void this.router.navigate(['/login'], { queryParams: returnUrl && returnUrl !== '/' ? { returnUrl } : {} });
  }
}
