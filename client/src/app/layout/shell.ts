import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';
import { Icon } from '../shared/icon';

interface NavItem {
  path: string;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `
    <div class="flex min-h-screen">
      <!-- Sidebar -->
      <aside
        class="no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-navy-900 text-navy-100 transition-transform lg:translate-x-0"
        [class.-translate-x-full]="!menuOpen()"
      >
        <div class="flex h-16 items-center gap-3 px-6">
          <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-500 font-bold text-white">RK</div>
          <div class="leading-tight">
            <p class="text-sm font-semibold text-white">Raushan Kumar</p>
            <p class="text-xs text-navy-300">Invoicing</p>
          </div>
        </div>
        <nav class="mt-4 flex-1 space-y-1 px-3">
          @for (item of nav; track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="!bg-white/10 !text-white before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-r before:bg-teal-400"
              [routerLinkActiveOptions]="{ exact: item.path === '/' }"
              class="relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-navy-200 hover:bg-white/5 hover:text-white"
            >
              <app-icon [name]="item.icon" />
              {{ item.label }}
            </a>
          }
        </nav>
        <div class="space-y-3 border-t border-white/10 p-4">
          <a routerLink="/invoices/new" class="btn-primary w-full"><app-icon name="plus" [size]="16" /> New invoice</a>
          <div class="flex items-center gap-2">
            <p class="min-w-0 flex-1 truncate text-xs text-navy-300" [title]="auth.user() ?? ''">{{ auth.user() }}</p>
            <button
              class="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-navy-200 hover:bg-white/5 hover:text-white"
              (click)="auth.logout()"
            >
              <app-icon name="logout" [size]="14" /> Sign out
            </button>
          </div>
        </div>
      </aside>

      @if (menuOpen()) {
        <div class="no-print fixed inset-0 z-30 bg-navy-950/40 lg:hidden" (click)="menuOpen.set(false)"></div>
      }

      <!-- Main -->
      <div class="flex min-w-0 flex-1 flex-col lg:pl-64 print:pl-0">
        <header class="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-8 lg:hidden">
          <button class="rounded-lg p-2 text-slate-600 hover:bg-slate-100" (click)="menuOpen.set(true)" aria-label="Open menu">
            <app-icon name="menu" />
          </button>
          <span class="font-semibold text-navy-900">Raushan Kumar · Invoicing</span>
        </header>
        <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-8 sm:py-8 print:max-w-none print:p-0">
          <router-outlet />
        </main>
      </div>
    </div>

    <!-- Toasts -->
    <div class="no-print fixed right-4 bottom-4 z-[60] flex w-80 flex-col gap-2" aria-live="polite">
      @for (t of toast.toasts(); track t.id) {
        <div
          class="flex items-start gap-3 rounded-xl border bg-white px-4 py-3 text-sm shadow-lg"
          [class]="t.kind === 'error' ? 'border-red-200' : 'border-teal-200'"
        >
          <span [class]="t.kind === 'error' ? 'text-red-600' : 'text-teal-600'">
            <app-icon [name]="t.kind === 'error' ? 'alert' : 'check'" />
          </span>
          <p class="flex-1 text-slate-700">{{ t.text }}</p>
          <button class="text-slate-400 hover:text-slate-600" (click)="toast.dismiss(t.id)" aria-label="Dismiss"><app-icon name="x" [size]="16" /></button>
        </div>
      }
    </div>
  `,
})
export class Shell {
  protected readonly toast = inject(ToastService);
  protected readonly auth = inject(AuthService);
  protected readonly menuOpen = signal(false);
  protected readonly nav: NavItem[] = [
    { path: '/', label: 'Dashboard', icon: 'dashboard' },
    { path: '/invoices', label: 'Invoices', icon: 'invoice' },
    { path: '/payments', label: 'Payments', icon: 'wallet' },
    { path: '/clients', label: 'Clients', icon: 'users' },
    { path: '/services', label: 'Services', icon: 'briefcase' },
    { path: '/expenses', label: 'Expenses', icon: 'receipt' },
    { path: '/reports', label: 'Reports', icon: 'chart' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ];

  constructor() {
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.menuOpen.set(false));
  }
}
