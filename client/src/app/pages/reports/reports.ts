import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { addDaysIso, apiError, DmyPipe, InrPipe, monthLabel, todayIso } from '../../core/format';
import { RevenueReport } from '../../core/models';
import { BarChart } from '../../shared/bar-chart';
import { Icon } from '../../shared/icon';
import { StatCard } from '../../shared/stat-card';

type Preset = 'this_fy' | 'last_fy' | 'last_12' | 'custom';

function fyStart(iso: string): number {
  const [y, m] = iso.split('-').map(Number) as [number, number];
  return m >= 4 ? y : y - 1;
}

@Component({
  selector: 'app-reports',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, InrPipe, DmyPipe, StatCard, BarChart, Icon],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="page-title">Revenue reports</h1>
        @if (report(); as r) {
          <p class="page-sub">{{ r.from | dmy }} – {{ r.to | dmy }} · Cancelled and draft invoices excluded</p>
        }
      </div>
      <button class="btn-secondary" (click)="exportCsv()" [disabled]="!report()"><app-icon name="download" [size]="16" /> Export CSV</button>
    </div>

    <div class="card mt-6 flex flex-wrap items-end gap-3 p-4">
      <div class="inline-flex rounded-lg border border-slate-200 p-0.5" role="group" aria-label="Period">
        @for (p of presets; track p.key) {
          <button
            type="button"
            class="rounded-md px-3 py-1.5 text-sm font-medium"
            [class]="preset() === p.key ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100'"
            (click)="applyPreset(p.key)"
          >
            {{ p.label }}
          </button>
        }
      </div>
      <div>
        <label class="label" for="from">From</label>
        <input id="from" type="date" class="input" [(ngModel)]="from" (ngModelChange)="preset.set('custom'); load()" />
      </div>
      <div>
        <label class="label" for="to">To</label>
        <input id="to" type="date" class="input" [(ngModel)]="to" (ngModelChange)="preset.set('custom'); load()" />
      </div>
    </div>

    @if (error()) {
      <div class="card mt-4 border-red-200 bg-red-50 p-4 text-sm text-red-700">{{ error() }}</div>
    }

    @if (report(); as r) {
      <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <app-stat-card label="Invoiced" [value]="r.summary.invoiced | inr" hint="By invoice date" />
        <app-stat-card label="Received" [value]="r.summary.received | inr" tone="text-teal-700" hint="By payment date" />
        <app-stat-card label="Expenses" [value]="r.summary.expenses | inr" />
        <app-stat-card label="Net" [value]="r.summary.net | inr" hint="Received − expenses" />
      </div>

      <section class="card mt-6 p-5">
        <h2 class="font-semibold text-navy-900">Payments received by month</h2>
        <div class="mt-4"><app-bar-chart [data]="chartData()" ariaLabel="Payments received per month" /></div>
      </section>

      <section class="card mt-6 overflow-x-auto">
        <h2 class="px-5 pt-4 pb-2 font-semibold text-navy-900">Monthly breakdown</h2>
        <table class="table">
          <thead>
            <tr>
              <th>Month</th>
              <th class="text-right">Invoiced</th>
              <th class="text-right">Received</th>
              <th class="text-right">Expenses</th>
              <th class="text-right">Net</th>
            </tr>
          </thead>
          <tbody>
            @for (m of r.monthly; track m.month) {
              <tr>
                <td>{{ label(m.month) }}</td>
                <td class="num text-right">{{ m.invoiced | inr }}</td>
                <td class="num text-right text-teal-700">{{ m.received | inr }}</td>
                <td class="num text-right">{{ m.expenses | inr }}</td>
                <td class="num text-right font-medium" [class.text-red-600]="+m.net < 0">{{ m.net | inr }}</td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr class="bg-slate-50 font-semibold">
              <td class="px-4 py-3">Total</td>
              <td class="num px-4 py-3 text-right">{{ r.summary.invoiced | inr }}</td>
              <td class="num px-4 py-3 text-right">{{ r.summary.received | inr }}</td>
              <td class="num px-4 py-3 text-right">{{ r.summary.expenses | inr }}</td>
              <td class="num px-4 py-3 text-right">{{ r.summary.net | inr }}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      <div class="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section class="card overflow-x-auto">
          <h2 class="px-5 pt-4 pb-2 font-semibold text-navy-900">By client</h2>
          <table class="table">
            <thead><tr><th>Client</th><th class="text-right">Invoices</th><th class="text-right">Invoiced</th><th class="text-right">Received</th></tr></thead>
            <tbody>
              @for (c of r.byClient; track c.clientId) {
                <tr>
                  <td>{{ c.clientName }}</td>
                  <td class="num text-right">{{ c.invoiceCount }}</td>
                  <td class="num text-right">{{ c.invoiced | inr }}</td>
                  <td class="num text-right text-teal-700">{{ c.received | inr }}</td>
                </tr>
              } @empty {
                <tr><td colspan="4" class="py-8 text-center text-slate-500">No invoices in this period.</td></tr>
              }
            </tbody>
          </table>
        </section>

        <section class="card overflow-x-auto">
          <h2 class="px-5 pt-4 pb-2 font-semibold text-navy-900">By service (pre-tax)</h2>
          <table class="table">
            <thead><tr><th>Service</th><th class="text-right">Lines</th><th class="text-right">Amount</th></tr></thead>
            <tbody>
              @for (s of r.byService; track s.title) {
                <tr>
                  <td>{{ s.title }}</td>
                  <td class="num text-right">{{ s.lineCount }}</td>
                  <td class="num text-right">{{ s.amount | inr }}</td>
                </tr>
              } @empty {
                <tr><td colspan="3" class="py-8 text-center text-slate-500">No invoice lines in this period.</td></tr>
              }
            </tbody>
          </table>
        </section>

        <section class="card overflow-x-auto">
          <h2 class="px-5 pt-4 pb-2 font-semibold text-navy-900">Expenses by category</h2>
          <table class="table">
            <thead><tr><th>Category</th><th class="text-right">Count</th><th class="text-right">Amount</th></tr></thead>
            <tbody>
              @for (e of r.expensesByCategory; track e.category) {
                <tr>
                  <td>{{ e.category }}</td>
                  <td class="num text-right">{{ e.count }}</td>
                  <td class="num text-right">{{ e.amount | inr }}</td>
                </tr>
              } @empty {
                <tr><td colspan="3" class="py-8 text-center text-slate-500">No expenses in this period.</td></tr>
              }
            </tbody>
          </table>
        </section>

        <section class="card p-5">
          <h2 class="font-semibold text-navy-900">Tax collected on invoices</h2>
          <dl class="mt-4 space-y-2 text-sm">
            <div class="flex justify-between"><dt class="text-slate-500">Taxable value</dt><dd class="num">{{ r.tax.subtotal | inr }}</dd></div>
            <div class="flex justify-between"><dt class="text-slate-500">CGST</dt><dd class="num">{{ r.tax.cgst | inr }}</dd></div>
            <div class="flex justify-between"><dt class="text-slate-500">SGST</dt><dd class="num">{{ r.tax.sgst | inr }}</dd></div>
            <div class="flex justify-between"><dt class="text-slate-500">IGST</dt><dd class="num">{{ r.tax.igst | inr }}</dd></div>
            <div class="flex justify-between border-t border-slate-100 pt-2 font-semibold"><dt>Total tax</dt><dd class="num">{{ r.tax.taxTotal | inr }}</dd></div>
          </dl>
          <p class="mt-4 text-xs text-slate-500">Summary only — verify against your GST returns with your accountant.</p>
        </section>
      </div>
    }
  `,
})
export class ReportsPage {
  private api = inject(ApiService);
  protected readonly report = signal<RevenueReport | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly preset = signal<Preset>('this_fy');
  protected readonly presets: { key: Preset; label: string }[] = [
    { key: 'this_fy', label: 'This FY' },
    { key: 'last_fy', label: 'Last FY' },
    { key: 'last_12', label: 'Last 12 months' },
  ];
  protected readonly chartData = computed(() => (this.report()?.monthly ?? []).map((m) => ({ key: m.month, value: m.received })));
  protected readonly label = monthLabel;
  protected from = '';
  protected to = '';

  constructor() {
    this.applyPreset('this_fy');
  }

  protected applyPreset(p: Preset) {
    const today = todayIso();
    const fy = fyStart(today);
    if (p === 'this_fy') {
      this.from = `${fy}-04-01`;
      this.to = today;
    } else if (p === 'last_fy') {
      this.from = `${fy - 1}-04-01`;
      this.to = `${fy}-03-31`;
    } else if (p === 'last_12') {
      this.from = `${addDaysIso(today, -365).slice(0, 7)}-01`;
      this.to = today;
    }
    this.preset.set(p);
    this.load();
  }

  protected load() {
    if (this.from && this.to && this.from > this.to) {
      this.error.set('"From" must be on or before "To".');
      return;
    }
    this.api.revenue(this.from || undefined, this.to || undefined).subscribe({
      next: (r) => {
        this.report.set(r);
        this.error.set(null);
      },
      error: (e) => this.error.set(apiError(e)),
    });
  }

  protected exportCsv() {
    const r = this.report();
    if (!r) return;
    const lines = [
      ['Month', 'Invoiced', 'Received', 'Expenses', 'Net'].join(','),
      ...r.monthly.map((m) => [m.month, m.invoiced, m.received, m.expenses, m.net].join(',')),
      ['Total', r.summary.invoiced, r.summary.received, r.summary.expenses, r.summary.net].join(','),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `revenue_${r.from}_${r.to}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
