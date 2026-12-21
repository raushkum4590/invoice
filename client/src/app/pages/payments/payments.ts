import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { apiError, DmyPipe, InrPipe } from '../../core/format';
import { PAYMENT_METHOD_LABEL, PaymentListItem } from '../../core/models';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'app-payments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, InrPipe, DmyPipe],
  template: `
    <div>
      <h1 class="page-title">Payments</h1>
      <p class="page-sub">All payments received · {{ total() | inr }} across {{ rows().length }} payment(s). Record new payments from an invoice.</p>
    </div>

    <div class="card mt-6 flex flex-wrap items-end gap-3 p-4">
      <div>
        <label class="label" for="from">From</label>
        <input id="from" type="date" class="input" [(ngModel)]="from" (ngModelChange)="load()" />
      </div>
      <div>
        <label class="label" for="to">To</label>
        <input id="to" type="date" class="input" [(ngModel)]="to" (ngModelChange)="load()" />
      </div>
    </div>

    <div class="card mt-4 overflow-x-auto">
      <table class="table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Invoice</th>
            <th>Client</th>
            <th>Method</th>
            <th>Reference</th>
            <th class="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          @for (p of rows(); track p.id) {
            <tr>
              <td class="whitespace-nowrap text-slate-500">{{ p.paymentDate | dmy }}</td>
              <td><a [routerLink]="['/invoices', p.invoiceId]" class="font-medium text-navy-800 hover:text-teal-700">{{ p.invoiceNumber }}</a></td>
              <td>{{ p.clientName }}</td>
              <td class="text-slate-600">{{ methodLabel[p.method] }}</td>
              <td class="text-slate-500">{{ p.reference || '—' }}</td>
              <td class="num text-right font-medium text-teal-700">{{ p.amount | inr }}</td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="py-12 text-center text-slate-500">{{ loading() ? 'Loading…' : 'No payments in this period.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class PaymentsPage {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  protected readonly rows = signal<PaymentListItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly methodLabel = PAYMENT_METHOD_LABEL;
  protected readonly total = computed(() => this.rows().reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0) / 100);
  protected from = '';
  protected to = '';

  constructor() {
    this.load();
  }

  protected load() {
    this.api.listPayments({ from: this.from, to: this.to }).subscribe({
      next: (r) => {
        this.rows.set(r);
        this.loading.set(false);
      },
      error: (e) => {
        this.loading.set(false);
        this.toast.error(apiError(e));
      },
    });
  }
}
