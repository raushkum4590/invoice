import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { apiError, DmyPipe, InrPipe, todayIso } from '../../core/format';
import { BusinessSettings, InvoiceDetail, PAYMENT_METHOD_LABEL, PaymentMethod } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { Icon } from '../../shared/icon';
import { Modal } from '../../shared/modal';
import { StatusBadge } from '../../shared/status-badge';
import { InvoiceSheet } from './invoice-sheet';

@Component({
  selector: 'app-invoice-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ReactiveFormsModule, InrPipe, DmyPipe, Icon, Modal, StatusBadge, InvoiceSheet],
  template: `
    @if (error()) {
      <div class="card border-red-200 bg-red-50 p-4 text-sm text-red-700">{{ error() }}</div>
    }
    @if (inv(); as inv) {
      <div class="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <a routerLink="/invoices" class="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy-800">
            <app-icon name="back" [size]="16" /> Invoices
          </a>
          <div class="flex flex-wrap items-center gap-3">
            <h1 class="page-title">{{ inv.invoiceNumber }}</h1>
            <app-status-badge [status]="inv.status" [overdue]="inv.isOverdue" />
          </div>
          <p class="page-sub">{{ inv.client.name }} · Issued {{ inv.issueDate | dmy }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          @if (inv.status === 'draft') {
            <button class="btn-navy" (click)="setStatus('sent')" [disabled]="busy()"><app-icon name="send" [size]="16" /> Mark as sent</button>
          }
          @if (inv.status !== 'cancelled') {
            <a [routerLink]="['/invoices', inv.id, 'edit']" class="btn-secondary"><app-icon name="edit" [size]="16" /> Edit</a>
          }
          <button class="btn-secondary" (click)="print()"><app-icon name="print" [size]="16" /> Print</button>
          <button class="btn-secondary" (click)="downloadDoc()" [disabled]="!settings()"><app-icon name="download" [size]="16" /> Download Word</button>
          <button class="btn-primary" (click)="downloadPdf()" [disabled]="busy()"><app-icon name="download" [size]="16" /> Download PDF</button>
        </div>
      </div>

      <div class="mt-6 grid grid-cols-1 gap-6 2xl:grid-cols-[1fr_340px]">
        <div class="overflow-x-auto rounded-xl bg-slate-200/60 p-4 sm:p-8 print:overflow-visible print:bg-white print:p-0">
          <app-invoice-sheet [invoice]="inv" [settings]="settings()!" />
        </div>

        <aside class="no-print space-y-6">
          <section class="card p-5">
            <div class="space-y-2 text-sm">
              <div class="flex justify-between"><span class="text-slate-500">Total</span><span class="num font-medium">{{ inv.total | inr }}</span></div>
              <div class="flex justify-between"><span class="text-slate-500">Received</span><span class="num font-medium text-teal-700">{{ inv.amountPaid | inr }}</span></div>
              <div class="flex justify-between border-t border-slate-100 pt-2"><span class="font-medium">Balance due</span><span class="num font-semibold text-navy-900">{{ inv.balanceDue | inr }}</span></div>
            </div>
            @if (inv.status !== 'cancelled' && +inv.balanceDue > 0) {
              <button class="btn-primary mt-4 w-full" (click)="openPayment()"><app-icon name="plus" [size]="16" /> Record payment</button>
            }
          </section>

          <section class="card p-5">
            <h2 class="font-semibold text-navy-900">Payments</h2>
            <ul class="mt-3 divide-y divide-slate-100">
              @for (p of inv.payments; track p.id) {
                <li class="flex items-start justify-between gap-3 py-3 text-sm">
                  <div>
                    <p class="num font-medium">{{ p.amount | inr }}</p>
                    <p class="text-xs text-slate-500">{{ p.paymentDate | dmy }} · {{ methodLabel[p.method] }}{{ p.reference ? ' · ' + p.reference : '' }}</p>
                  </div>
                  <button class="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600" (click)="deletePayment(p.id)" aria-label="Delete payment">
                    <app-icon name="trash" [size]="15" />
                  </button>
                </li>
              } @empty {
                <li class="py-3 text-sm text-slate-500">No payments recorded.</li>
              }
            </ul>
          </section>

          <section class="card space-y-2 p-5">
            <h2 class="font-semibold text-navy-900">Actions</h2>
            @if (inv.status === 'sent') {
              <button class="btn-secondary w-full" (click)="setStatus('draft')" [disabled]="busy()">Revert to draft</button>
            }
            @if (inv.status !== 'cancelled') {
              <button class="btn-danger w-full" (click)="cancelInvoice()" [disabled]="busy() || +inv.amountPaid > 0">Cancel invoice</button>
            } @else {
              <button class="btn-secondary w-full" (click)="setStatus('draft')" [disabled]="busy()">Restore as draft</button>
            }
            <button class="btn-danger w-full" (click)="deleteInvoice()" [disabled]="busy() || +inv.amountPaid > 0">Delete invoice</button>
            @if (+inv.amountPaid > 0) {
              <p class="text-xs text-slate-500">Invoices with payments can't be cancelled or deleted. Remove the payments first.</p>
            }
          </section>
        </aside>
      </div>

      @if (showPayment()) {
        <app-modal title="Record payment" (closed)="showPayment.set(false)">
          <form [formGroup]="paymentForm" (ngSubmit)="savePayment()" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="label" for="pdate">Date *</label>
                <input id="pdate" type="date" class="input" formControlName="paymentDate" />
              </div>
              <div>
                <label class="label" for="pamt">Amount (₹) *</label>
                <input id="pamt" class="input num text-right" inputmode="decimal" formControlName="amount" />
                <p class="mt-1 text-xs text-slate-500">Balance: {{ inv.balanceDue | inr }}</p>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="label" for="pmethod">Method</label>
                <select id="pmethod" class="input" formControlName="method">
                  @for (m of methods; track m) {
                    <option [value]="m">{{ methodLabel[m] }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="label" for="pref">Reference</label>
                <input id="pref" class="input" formControlName="reference" placeholder="UTR / cheque no." />
              </div>
            </div>
            <div>
              <label class="label" for="pnotes">Notes</label>
              <textarea id="pnotes" class="input" rows="2" formControlName="notes"></textarea>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" class="btn-secondary" (click)="showPayment.set(false)">Cancel</button>
              <button type="submit" class="btn-primary" [disabled]="busy()">Save payment</button>
            </div>
          </form>
        </app-modal>
      }
    } @else if (!error()) {
      <p class="mt-10 text-center text-sm text-slate-500">Loading…</p>
    }
  `,
})
export class InvoiceViewPage implements OnInit {
  readonly id = input.required<string>();

  private api = inject(ApiService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private fb = inject(FormBuilder).nonNullable;

  protected readonly inv = signal<InvoiceDetail | null>(null);
  protected readonly settings = signal<BusinessSettings | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly showPayment = signal(false);
  protected readonly methodLabel = PAYMENT_METHOD_LABEL;
  protected readonly methods = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];

  protected readonly paymentForm = this.fb.group({
    paymentDate: [todayIso(), Validators.required],
    amount: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
    method: this.fb.control<PaymentMethod>('bank_transfer'),
    reference: [''],
    notes: [''],
  });

  ngOnInit() {
    forkJoin({ inv: this.api.getInvoice(Number(this.id())), settings: this.api.getSettings() }).subscribe({
      next: ({ inv, settings }) => {
        this.settings.set(settings);
        this.inv.set(inv);
      },
      error: (e) => this.error.set(apiError(e)),
    });
  }

  private run(obs: ReturnType<ApiService['getInvoice']>, msg: string, after?: () => void) {
    this.busy.set(true);
    obs.subscribe({
      next: (inv) => {
        this.inv.set(inv);
        this.busy.set(false);
        this.toast.success(msg);
        after?.();
      },
      error: (e) => {
        this.busy.set(false);
        this.toast.error(apiError(e));
      },
    });
  }

  protected setStatus(status: 'draft' | 'sent') {
    this.run(this.api.setInvoiceStatus(this.inv()!.id, status), status === 'sent' ? 'Marked as sent' : 'Moved to draft');
  }

  protected cancelInvoice() {
    if (!confirm('Cancel this invoice? It will be excluded from revenue totals.')) return;
    this.run(this.api.setInvoiceStatus(this.inv()!.id, 'cancelled'), 'Invoice cancelled');
  }

  protected deleteInvoice() {
    const inv = this.inv()!;
    if (!confirm(`Permanently delete ${inv.invoiceNumber}? This cannot be undone.`)) return;
    this.busy.set(true);
    this.api.deleteInvoice(inv.id).subscribe({
      next: () => {
        this.toast.success('Invoice deleted');
        this.router.navigate(['/invoices']);
      },
      error: (e) => {
        this.busy.set(false);
        this.toast.error(apiError(e));
      },
    });
  }

  protected openPayment() {
    this.paymentForm.reset({ paymentDate: todayIso(), amount: this.inv()!.balanceDue, method: 'bank_transfer', reference: '', notes: '' });
    this.showPayment.set(true);
  }

  protected savePayment() {
    if (this.paymentForm.invalid) {
      this.paymentForm.markAllAsTouched();
      return;
    }
    const v = this.paymentForm.getRawValue();
    this.run(
      this.api.addPayment(this.inv()!.id, { ...v, reference: v.reference || null, notes: v.notes || null }),
      'Payment recorded',
      () => this.showPayment.set(false),
    );
  }

  protected deletePayment(paymentId: number) {
    if (!confirm('Delete this payment?')) return;
    this.busy.set(true);
    this.api.deletePayment(paymentId).subscribe({
      next: () => this.run(this.api.getInvoice(this.inv()!.id), 'Payment deleted'),
      error: (e) => {
        this.busy.set(false);
        this.toast.error(apiError(e));
      },
    });
  }

  protected print() {
    window.print();
  }

  protected async downloadDoc() {
    const inv = this.inv()!;
    try {
      const { buildInvoiceDoc } = await import('./invoice-doc'); // lazy: keeps docx out of the main bundle
      const url = URL.createObjectURL(await buildInvoiceDoc(inv, this.settings()!));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${inv.invoiceNumber}.docx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      this.toast.error('Could not create the Word file');
    }
  }

  protected downloadPdf() {
    const inv = this.inv()!;
    this.busy.set(true);
    this.api.downloadInvoicePdf(inv.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${inv.invoiceNumber}.pdf`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.busy.set(false);
      },
      error: (e) => {
        this.busy.set(false);
        this.toast.error(apiError(e));
      },
    });
  }
}
