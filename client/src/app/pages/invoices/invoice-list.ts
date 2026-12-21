import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { apiError, DmyPipe, InrPipe } from '../../core/format';
import { ClientListItem, InvoiceListItem } from '../../core/models';
import { Icon } from '../../shared/icon';
import { StatusBadge } from '../../shared/status-badge';

@Component({
  selector: 'app-invoice-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, InrPipe, DmyPipe, StatusBadge, Icon],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="page-title">Invoices</h1>
        <p class="page-sub">{{ rows().length }} invoice(s) · Outstanding {{ outstanding() | inr }}</p>
      </div>
      <a routerLink="/invoices/new" class="btn-primary"><app-icon name="plus" [size]="16" /> New invoice</a>
    </div>

    <div class="card mt-6 flex flex-wrap items-end gap-3 p-4">
      <div class="min-w-48 flex-1">
        <label class="label" for="q">Search</label>
        <input id="q" class="input" placeholder="Invoice number or client" [(ngModel)]="q" (ngModelChange)="reload()" />
      </div>
      <div class="w-44">
        <label class="label" for="status">Status</label>
        <select id="status" class="input" [(ngModel)]="status" (ngModelChange)="reload()">
          <option value="">All</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="partially_paid">Partially paid</option>
          <option value="paid">Paid</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>
      <div class="w-52">
        <label class="label" for="client">Client</label>
        <select id="client" class="input" [(ngModel)]="clientId" (ngModelChange)="reload()">
          <option value="">All clients</option>
          @for (c of clients(); track c.id) {
            <option [value]="c.id">{{ c.name }}</option>
          }
        </select>
      </div>
    </div>

    @if (error()) {
      <div class="card mt-4 border-red-200 bg-red-50 p-4 text-sm text-red-700">{{ error() }}</div>
    }

    <div class="card mt-4 overflow-x-auto">
      <table class="table">
        <thead>
          <tr>
            <th>Invoice #</th>
            <th>Client</th>
            <th>Issued</th>
            <th>Status</th>
            <th class="text-right">Total</th>
            <th class="text-right">Balance</th>
          </tr>
        </thead>
        <tbody>
          @for (inv of rows(); track inv.id) {
            <tr>
              <td>
                <a [routerLink]="['/invoices', inv.id]" class="font-medium text-navy-800 hover:text-teal-700">{{ inv.invoiceNumber }}</a>
              </td>
              <td>{{ inv.clientName }}</td>
              <td class="whitespace-nowrap text-slate-500">{{ inv.issueDate | dmy }}</td>
              <td><app-status-badge [status]="inv.status" [overdue]="inv.isOverdue" /></td>
              <td class="num text-right">{{ inv.total | inr }}</td>
              <td class="num text-right font-medium">{{ inv.balanceDue | inr }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6" class="py-12 text-center text-slate-500">{{ loading() ? 'Loading…' : 'No invoices match these filters.' }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class InvoiceListPage {
  private api = inject(ApiService);
  protected readonly rows = signal<InvoiceListItem[]>([]);
  protected readonly clients = signal<ClientListItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected q = '';
  protected status = '';
  protected clientId = '';
  private timer?: ReturnType<typeof setTimeout>;

  protected readonly outstanding = computed(() =>
    this.rows()
      .filter((r) => r.status === 'sent' || r.status === 'partially_paid')
      .reduce((s, r) => s + Math.round(Number(r.balanceDue) * 100), 0) / 100,
  );

  constructor() {
    // Only feeds the client filter; a failure here shows up via load() below.
    this.api.listClients().subscribe({ next: (c) => this.clients.set(c), error: () => this.clients.set([]) });
    this.load();
  }

  protected reload() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.load(), 250);
  }

  private load() {
    this.loading.set(true);
    this.api.listInvoices({ q: this.q, status: this.status, clientId: this.clientId }).subscribe({
      next: (r) => {
        this.rows.set(r);
        this.loading.set(false);
        this.error.set(null);
      },
      error: (e) => {
        this.error.set(apiError(e));
        this.loading.set(false);
      },
    });
  }
}
