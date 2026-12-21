import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { apiError, DmyPipe, InrPipe } from '../../core/format';
import { Dashboard } from '../../core/models';
import { BarChart } from '../../shared/bar-chart';
import { Icon } from '../../shared/icon';
import { StatCard } from '../../shared/stat-card';
import { StatusBadge } from '../../shared/status-badge';

@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, InrPipe, DmyPipe, StatCard, StatusBadge, BarChart, Icon],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="page-title">Dashboard</h1>
        <p class="page-sub">Overview of invoicing, collections and expenses.</p>
      </div>
      <a routerLink="/invoices/new" class="btn-primary"><app-icon name="plus" [size]="16" /> New invoice</a>
    </div>

    @if (error()) {
      <div class="card mt-6 border-red-200 bg-red-50 p-4 text-sm text-red-700">{{ error() }}</div>
    }

    @if (data(); as d) {
      <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <app-stat-card label="Total invoiced" [value]="d.totals.invoiced | inr" [hint]="d.totals.invoiceCount + ' issued invoices'" />
        <app-stat-card label="Received" [value]="d.totals.received | inr" tone="text-teal-700" hint="All payments recorded" />
        <app-stat-card
          label="Outstanding"
          [value]="d.totals.outstanding | inr"
          hint="Balance yet to be received"
        />
        <app-stat-card label="Net (received − expenses)" [value]="d.totals.net | inr" [hint]="'Expenses ' + (d.totals.expenses | inr)" />
      </div>

      <div class="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section class="card p-5 xl:col-span-2">
          <div class="flex items-center justify-between">
            <h2 class="font-semibold text-navy-900">Payments received by month</h2>
            <a routerLink="/reports" class="text-sm font-medium text-teal-700 hover:underline">Full report</a>
          </div>
          <div class="mt-4">
            <app-bar-chart [data]="chartData()" ariaLabel="Payments received per month, last 12 months" />
          </div>
        </section>

        <section class="card p-5">
          <h2 class="font-semibold text-navy-900">Invoices by status</h2>
          <ul class="mt-4 space-y-3">
            @for (s of statuses; track s) {
              <li class="flex items-center justify-between">
                <app-status-badge [status]="s" />
                <span class="num text-sm font-semibold text-slate-700">{{ d.statusCounts[s] ?? 0 }}</span>
              </li>
            }
          </ul>
        </section>
      </div>

      <section class="card mt-6 overflow-hidden">
        <div class="flex items-center justify-between px-5 py-4">
          <h2 class="font-semibold text-navy-900">Recent invoices</h2>
          <a routerLink="/invoices" class="text-sm font-medium text-teal-700 hover:underline">View all</a>
        </div>
        <div class="overflow-x-auto">
          <table class="table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Client</th>
                <th>Date</th>
                <th>Status</th>
                <th class="text-right">Total</th>
                <th class="text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              @for (inv of d.recentInvoices; track inv.id) {
                <tr>
                  <td><a [routerLink]="['/invoices', inv.id]" class="font-medium text-navy-800 hover:text-teal-700">{{ inv.invoiceNumber }}</a></td>
                  <td>{{ inv.clientName }}</td>
                  <td class="whitespace-nowrap text-slate-500">{{ inv.issueDate | dmy }}</td>
                  <td><app-status-badge [status]="inv.status" [overdue]="inv.isOverdue" /></td>
                  <td class="num text-right">{{ inv.total | inr }}</td>
                  <td class="num text-right font-medium">{{ inv.balanceDue | inr }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="py-10 text-center text-slate-500">
                    No invoices yet. <a routerLink="/invoices/new" class="font-medium text-teal-700 hover:underline">Create your first invoice</a>.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    } @else if (!error()) {
      <p class="mt-10 text-center text-sm text-slate-500">Loading…</p>
    }
  `,
})
export class DashboardPage {
  private api = inject(ApiService);
  protected readonly data = signal<Dashboard | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly statuses = ['draft', 'sent', 'partially_paid', 'paid', 'cancelled'] as const;
  protected readonly chartData = computed(() => (this.data()?.monthly ?? []).map((m) => ({ key: m.month, value: m.received })));

  constructor() {
    this.api.dashboard().subscribe({
      next: (d) => this.data.set(d),
      error: (e) => this.error.set(apiError(e)),
    });
  }
}
