import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { apiError } from '../../core/format';

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <div class="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div class="w-full max-w-sm">
        <div class="mb-6 flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-500 font-bold text-white">RK</div>
          <div class="leading-tight">
            <p class="font-semibold text-navy-900">Raushan Kumar</p>
            <p class="text-sm text-slate-500">Invoicing</p>
          </div>
        </div>

        <form class="card space-y-4 p-6" (ngSubmit)="submit()">
          <h1 class="text-lg font-semibold text-navy-900">Sign in</h1>

          @if (error()) {
            <p class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{{ error() }}</p>
          }

          <div>
            <label class="label" for="email">Email</label>
            <input id="email" name="email" type="email" class="input" autocomplete="username" required [(ngModel)]="email" />
          </div>
          <div>
            <label class="label" for="password">Password</label>
            <input id="password" name="password" type="password" class="input" autocomplete="current-password" required [(ngModel)]="password" />
          </div>

          <button type="submit" class="btn-primary w-full" [disabled]="busy() || !email || !password">
            {{ busy() ? 'Signing in…' : 'Sign in' }}
          </button>
        </form>
      </div>
    </div>
  `,
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);

  /** Bound from the ?returnUrl= query param (withComponentInputBinding). */
  readonly returnUrl = input<string>();

  protected email = '';
  protected password = '';
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  submit() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.login(this.email, this.password).subscribe({
      next: () => {
        const target = this.returnUrl();
        // Only follow in-app paths, never an absolute URL from the query string.
        void this.router.navigateByUrl(target && target.startsWith('/') && !target.startsWith('//') ? target : '/');
      },
      error: (e) => {
        this.busy.set(false);
        this.password = '';
        this.error.set(apiError(e));
      },
    });
  }
}
